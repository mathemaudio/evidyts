import * as fs from "fs"
import * as os from "os"
import * as path from "path"
import { spawnSync } from "child_process"
import { pathToFileURL } from "url"
import * as fc from "fast-check"
import * as ts from "typescript"
import { AssertFn, Scenario, ScenarioParameter, Spec } from "../../../public/lll.lll"
import { ProjectInitiator } from "../../ProjectInitiator.lll"
import "./LawRunner.lll"
import { LawRunner } from "./LawRunner.lll"

@Spec("Checks generated laws against emitted code and a deliberately broken implementation.")
export class LawRunnerTest {
	testType = "unit"

	@Scenario("The same generated law passes the real implementation and rejects a mutation with a replayable input")
	static async rejectsMutation(scenario: ScenarioParameter): Promise<void> {
		const assert: AssertFn = scenario.assert
		const clean = await LawRunnerTest.checkFixture(false, "commonjs")
		const broken = await LawRunnerTest.checkFixture(true, "module")
		assert(clean.length === 0, "Addition by zero should preserve every generated integer")
		assert(broken.length === 1, "The mutation should fail even though it handles zero correctly")
		const diagnostic = broken[0]
		assert(diagnostic.ruleCode === "law-failure", "Expected a law diagnostic")
		assert(diagnostic.file.endsWith("Money.laws.lll.ts") && diagnostic.line === 7, "Expected the law source location")
		assert(diagnostic.message.includes("counterexample [1]"), "Expected the small failing input")
		const replay = /seed (-?\d+), path "([\d:]+)"/.exec(diagnostic.message)
		assert(replay !== null, "Expected seed and shrink path")
		const result = fc.check(fc.property(fc.nat(100), cents => 0 === cents), {
			seed: Number(replay[1]), path: replay[2]
		})
		assert(result.counterexample?.[0] === 1, "The seed and path should replay the failure")
	}

	@Scenario("The CLI discovers and targets laws and preserves noTests and fail-safe behavior")
	static async checksLawsThroughTheCli(scenario: ScenarioParameter): Promise<void> {
		const assert: AssertFn = scenario.assert
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "evidyts-laws-cli-"))
		try {
			const project = LawRunnerTest.writeFixture(root, true, "commonjs")
			const compiler = path.resolve("bin/evidyts")
			const args = [compiler, "--project", project, "--entry", "src/Money.lll.ts"]
			const run = (...options: string[]) => spawnSync(process.execPath, [...args, ...options], {
				cwd: root, encoding: "utf8", timeout: 5000
			})
			const whole = run()
			assert(whole.status === 1 && whole.stdout.includes("counterexample [1]"), "Expected discovered law to fail compile")
			assert(whole.stdout.includes("1/1 primary classes"), "Law companion must not contribute to scenario coverage")
			const targeted = run("--testPath", "src/Money.laws.lll.ts")
			assert(targeted.status === 1 && targeted.stdout.includes("counterexample [1]"), "Expected targeted law to run")
			const withTunnel = run("--testPath", "src/Money.laws.lll.ts", "--clientTunnel", "http://127.0.0.1:1")
			assert(withTunnel.status === 1 && withTunnel.stdout.includes("counterexample [1]"), "Law should run in Node, not in the tunnel")
			const scenarioOnly = run("--testPath", "src/Money.test.lll.ts")
			assert(scenarioOnly.status === 0, `Expected scenario selection to ignore laws: ${scenarioOnly.stdout}`)
			assert(run("--noTests").status === 0, "Expected --noTests to skip the falsified law")
			const failSafe = run("--fail-safe")
			assert(failSafe.status === 1 && failSafe.stdout.includes("Money.test2.lll.ts"), "Law cannot replace test2")
		} finally {
			fs.rmSync(root, { recursive: true, force: true })
		}
	}

	@Scenario("A project without laws, or a scenario-only selection, never loads a law module")
	static async skipsUnselectedLaws(scenario: ScenarioParameter): Promise<void> {
		const assert: AssertFn = scenario.assert
		const project = path.resolve("tsconfig.json")
		const empty = await LawRunner.run([], project, null, false, 1000, [])
		const selected = await LawRunnerTest.checkFixture(true, "commonjs", ["src/Money.test.lll.ts"])
		assert(empty.length === 0 && selected.length === 0, "Expected no law execution")
	}

	@Spec("Creates a paired source and emitted fixture in a fresh directory so Node never reuses a previous module.")
	private static async checkFixture(
		broken: boolean, format: "commonjs" | "module", selected: string[] | null = null
	): Promise<import("../../DiagnosticObject").DiagnosticObject[]> {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "evidyts-laws-"))
		try {
			const project = LawRunnerTest.writeFixture(root, broken, format)
			const loader = new ProjectInitiator(project, "from_imports", "src/Money.lll.ts")
			return await LawRunner.run(loader.getFiles(), project, selected, false, 1000, [])
		} finally {
			fs.rmSync(root, { recursive: true, force: true })
		}
	}

	@Spec("Emits equivalent CommonJS or ESM projects that differ only in the production method body.")
	private static writeFixture(root: string, broken: boolean, format: "commonjs" | "module"): string {
		fs.mkdirSync(path.join(root, "src"))
		fs.mkdirSync(path.join(root, "dist"))
		const project = path.join(root, "tsconfig.json")
		fs.writeFileSync(project, JSON.stringify({
			compilerOptions: {
				rootDir: "src", outDir: "dist", module: format === "module" ? "ES2022" : "CommonJS",
				strict: true, experimentalDecorators: true
			},
			include: ["src/**/*.ts"]
		}))
		fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ type: format }))
		const decorators = fs.readFileSync(path.resolve("src/public/lll.lll.ts"), "utf8")
		const fastCheckPath = require.resolve("fast-check")
		const fastCheckSpecifier = format === "module" ? pathToFileURL(fastCheckPath).href : fastCheckPath
		const hostSpecifier = format === "module" ? "./Money.lll.js" : "./Money.lll"
		const sources = {
			"lll.lll.ts": decorators,
			"Money.lll.ts": `import { Spec } from "./lll.lll.js"
@Spec("Whole cents.")
export class Money {
  @Spec("Returns the original amount when adding zero.")
  public static addZero(cents: number): number {
    return ${broken ? "0" : "cents"}
  }
}
`,
			"Money.laws.lll.ts": `import fc from ${JSON.stringify(fastCheckSpecifier)}
import { Law, Spec } from "./lll.lll.js"
import { Money } from "./Money.lll.js"

@Spec("Money laws.")
export class MoneyLaws {
  @Law("Adding zero preserves cents")
  public static identity(): fc.IProperty<[number]> {
    return fc.property(fc.nat(100), (cents: number): boolean => Money.addZero(cents) === cents)
  }
}
`,
			"Money.test.lll.ts": `import "${hostSpecifier}"
import { AssertFn, Scenario, ScenarioParameter, Spec } from "./lll.lll.js"
import { Money } from "./Money.lll.js"

@Spec("Tests adding zero to zero.")
export class MoneyTest {
  testType = "unit"
  @Scenario("Zero plus zero is zero")
  public static async zeroPlusZero(scenario: ScenarioParameter): Promise<void> {
    const assert: AssertFn = scenario.assert
    assert(Money.addZero(0) === 0)
  }
}
`
		}
		for (const [name, text] of Object.entries(sources)) {
			fs.writeFileSync(path.join(root, "src", name), text)
			const { outputText } = ts.transpileModule(text, { compilerOptions: {
				module: format === "module" ? ts.ModuleKind.ES2022 : ts.ModuleKind.CommonJS,
				target: ts.ScriptTarget.ES2022, experimentalDecorators: true, esModuleInterop: true
			} })
			fs.writeFileSync(path.join(root, "dist", name.replace(/\.ts$/, ".js")), outputText)
		}
		return project
	}
}
