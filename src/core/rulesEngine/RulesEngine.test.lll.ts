import * as fs from "fs"
import * as os from "os"
import * as path from "path"
import { AssertFn, Scenario, Spec, WaitForFn, ScenarioParameter, SubjectFactory } from "../../public/lll.lll.js"
import { ProjectInitiator } from "../ProjectInitiator.lll.js"
import "./RulesEngine.lll"
import { RulesEngine } from "./RulesEngine.lll.js"
import { TargetFileScope } from "./TargetFileScope.lll.js"

@Spec("Runs registered rules over the project graph.")
export class RulesEngineTest {
	testType = "unit"

	@Scenario("Run rules on project")
	static async runRules(subjectFactory: SubjectFactory<unknown>, scenario: ScenarioParameter) {
		const input = scenario.input
		const assert: AssertFn = scenario.assert
		const waitFor: WaitForFn = scenario.waitFor
		const loader = new ProjectInitiator("./tsconfig.json", "from_imports", "src/LLLTS.lll.ts")
		const engine = new RulesEngine(loader)
		const results = engine.runAll()
		assert(Array.isArray(results), "Results should be an array")
		assert(results.length >= 0, "Diagnostics count should be numeric")
	}

	@Scenario("Fail-safe mode requires second companions and suppresses coverage debt")
	static async failSafeModeRequiresSecondCompanion(subjectFactory: SubjectFactory<unknown>, scenario: ScenarioParameter) {
		const input = scenario.input
		const assert: AssertFn = scenario.assert
		const waitFor: WaitForFn = scenario.waitFor
		const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "lllts-fail-safe-rules-"))

		try {
			const srcDir = path.join(tempRoot, "src")
			fs.mkdirSync(srcDir, { recursive: true })
			fs.writeFileSync(
				path.join(tempRoot, "tsconfig.json"),
				JSON.stringify({
					compilerOptions: {
						target: "ES2022",
						module: "CommonJS",
						moduleResolution: "Node",
						experimentalDecorators: true
					},
					include: ["src/**/*"]
				})
			)
			fs.writeFileSync(
				path.join(srcDir, "Main.lll.ts"),
				`
import { Spec } from "../../src/public/lll.lll.js"
@Spec("main")
export class Main {
	@Spec("touch")
	public static touch(): void {}
}
`
			)
			fs.writeFileSync(
				path.join(srcDir, "Main.test.lll.ts"),
				`
import "./Main.lll"
import { Scenario, Spec } from "../../src/public/lll.lll.js"
@Spec("test")
export class MainTest {
	testType = "unit"
	@Scenario("s")
	static async s() {}
}
`
			)

			const loader = new ProjectInitiator(path.join(tempRoot, "tsconfig.json"), "from_imports", "src/Main.lll.ts")
			const engine = new RulesEngine(loader)
			const failSafeResults = engine.runAll({ failSafeMode: true })
			assert(
				failSafeResults.some(result => result.message.includes("Main.test2.lll.ts")),
				"Expected fail-safe mode to require the second companion file"
			)
			assert(
				!failSafeResults.some(result => result.ruleCode === "test-coverage"),
				"Expected fail-safe mode to suppress coverage debt diagnostics"
			)
		} finally {
			fs.rmSync(tempRoot, { recursive: true, force: true })
		}
	}

	@Scenario("A narrowed run reports only the requested file and its host")
	static async narrowedRunReportsOnlyRequestedFiles(subjectFactory: SubjectFactory<unknown>, scenario: ScenarioParameter) {
		const assert: AssertFn = scenario.assert
		const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "lllts-scoped-rules-"))

		try {
			const srcDir = path.join(tempRoot, "src")
			fs.mkdirSync(srcDir, { recursive: true })
			fs.writeFileSync(
				path.join(tempRoot, "tsconfig.json"),
				JSON.stringify({
					compilerOptions: {
						target: "ES2022",
						module: "CommonJS",
						moduleResolution: "Node",
						experimentalDecorators: true
					},
					include: ["src/**/*"]
				})
			)
			RulesEngineTest.writeWideClass(path.join(srcDir, "Main.lll.ts"), "Main", ["./Other.lll"])
			RulesEngineTest.writeWideClass(path.join(srcDir, "Other.lll.ts"), "Other", [])
			fs.writeFileSync(
				path.join(srcDir, "Main.test.lll.ts"),
				`
import "./Main.lll"
import { Scenario, Spec } from "../../src/public/lll.lll.js"
@Spec("test")
export class MainTest {
	testType = "unit"
	@Scenario("s")
	static async s() {}
}
`
			)

			const loader = new ProjectInitiator(path.join(tempRoot, "tsconfig.json"), "from_imports", "src/Main.lll.ts")
			const engine = new RulesEngine(loader)
			const wholeProject = engine.runAll()
			assert(
				wholeProject.some(result => result.file.endsWith("Other.lll.ts")),
				"An untargeted run should still report every loaded file"
			)

			const scope = new TargetFileScope(["src/Main.test.lll.ts"], tempRoot)
			const narrowed = engine.runAll({ targetScope: scope })
			assert(
				narrowed.length > 0 && narrowed.every(result => !result.file.endsWith("Other.lll.ts")),
				"A narrowed run should not report files it was not asked about"
			)
			assert(
				narrowed.some(result => result.file.endsWith("Main.lll.ts")),
				"A narrowed run should still report the host file of the requested test"
			)
			assert(
				!narrowed.some(result => result.ruleCode === "test-coverage"),
				"A narrowed run should not state project-wide coverage debt"
			)
		} finally {
			fs.rmSync(tempRoot, { recursive: true, force: true })
		}
	}

	// The width rule collapses string literals before measuring, so the over-wide line is built from
	// identifiers instead; a padded string would be counted as a short line and break nothing.
	@Spec("Writes a class file whose single member breaks the line-width ceiling.")
	private static writeWideClass(filePath: string, className: string, imports: string[]) {
		const importLines = imports.map(specifier => `import "${specifier}"`).join("\n")
		const wideExpression = new Array(20).fill("wideMeasurementValue").join(" + ")
		fs.writeFileSync(
			filePath,
			`
${importLines}
import { Spec } from "../../src/public/lll.lll.js"
@Spec("${className.toLowerCase()}")
export class ${className} {
	@Spec("touch")
	public static touch(): number {
		const wideMeasurementValue = 1
		return ${wideExpression}
	}
}
`
		)
	}
}
