import * as fs from "fs"
import * as os from "os"
import * as path from "path"
import { AssertFn, Scenario, Spec, ScenarioParameter, SubjectFactory } from "../../public/lll.lll.js"
import "./TargetFileScope.lll"
import { TargetFileScope } from "./TargetFileScope.lll.js"

@Spec("Verifies which files a narrowed compile run is allowed to report on.")
export class TargetFileScopeTest {
	testType = "unit"

	@Scenario("Requested test file and its host are in scope")
	static async requestedPairIsInScope(subjectFactory: SubjectFactory<unknown>, scenario: ScenarioParameter) {
		const assert: AssertFn = scenario.assert
		const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "lllts-target-scope-"))

		try {
			const sourceDir = path.join(projectRoot, "src")
			fs.mkdirSync(sourceDir, { recursive: true })
			const hostPath = path.join(sourceDir, "Codec.lll.ts")
			const testPath = path.join(sourceDir, "Codec.test.lll.ts")
			fs.writeFileSync(hostPath, "")
			fs.writeFileSync(testPath, "")

			const scope = new TargetFileScope(["src/Codec.test.lll.ts"], projectRoot)
			assert(scope.includes(testPath), "Requested test file should be in scope")
			assert(scope.includes(hostPath), "Host file of the requested test should be in scope")
			assert(
				scope.describe().includes("Codec.lll.ts"),
				"Scope description should name the host file it also reports on"
			)
		} finally {
			fs.rmSync(projectRoot, { recursive: true, force: true })
		}
	}

	@Scenario("Holds every requested file and each of their hosts, listing each file once")
	static async holdsManyRequestedFiles(subjectFactory: SubjectFactory<unknown>, scenario: ScenarioParameter) {
		const assert: AssertFn = scenario.assert
		const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "lllts-target-scope-many-"))

		try {
			const sourceDir = path.join(projectRoot, "src")
			fs.mkdirSync(sourceDir, { recursive: true })
			for (const name of ["Codec", "Editor"]) {
				fs.writeFileSync(path.join(sourceDir, `${name}.test.lll.ts`), "")
				fs.writeFileSync(path.join(sourceDir, `${name}.lll.ts`), "")
			}
			const unrelatedPath = path.join(sourceDir, "Viewport.lll.ts")
			fs.writeFileSync(unrelatedPath, "")

			const scope = new TargetFileScope(
				["src/Codec.test.lll.ts", "src/Editor.test.lll.ts", "src/Codec.test.lll.ts"],
				projectRoot
			)
			assert(scope.includes(path.join(sourceDir, "Codec.test.lll.ts")), "First requested test should be in scope")
			assert(scope.includes(path.join(sourceDir, "Codec.lll.ts")), "First requested host should be in scope")
			assert(scope.includes(path.join(sourceDir, "Editor.test.lll.ts")), "Second requested test should be in scope")
			assert(scope.includes(path.join(sourceDir, "Editor.lll.ts")), "Second requested host should be in scope")
			assert(!scope.includes(unrelatedPath), "A file nobody asked about should stay out of scope")
			assert(
				scope.describe().split(", ").length === 4,
				"A file requested twice should be named once in the scope line"
			)
		} finally {
			fs.rmSync(projectRoot, { recursive: true, force: true })
		}
	}

	@Scenario("Unrelated project files are out of scope")
	static async unrelatedFilesAreOutOfScope(subjectFactory: SubjectFactory<unknown>, scenario: ScenarioParameter) {
		const assert: AssertFn = scenario.assert
		const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "lllts-target-scope-other-"))

		try {
			const sourceDir = path.join(projectRoot, "src")
			fs.mkdirSync(sourceDir, { recursive: true })
			fs.writeFileSync(path.join(sourceDir, "Codec.test.lll.ts"), "")
			fs.writeFileSync(path.join(sourceDir, "Codec.lll.ts"), "")
			const unrelatedPath = path.join(sourceDir, "Editor.lll.ts")
			fs.writeFileSync(unrelatedPath, "")

			const scope = new TargetFileScope(["src/Codec.test.lll.ts"], projectRoot)
			assert(!scope.includes(unrelatedPath), "Files the run was not asked about should be out of scope")
			assert(
				!scope.includes(path.join(sourceDir, "Editor.test.lll.ts")),
				"Companions of unrelated files should be out of scope too"
			)
		} finally {
			fs.rmSync(projectRoot, { recursive: true, force: true })
		}
	}

	@Scenario("Absolute request paths resolve to the same scope")
	static async absoluteRequestPathsResolve(subjectFactory: SubjectFactory<unknown>, scenario: ScenarioParameter) {
		const assert: AssertFn = scenario.assert
		const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "lllts-target-scope-absolute-"))

		try {
			const sourceDir = path.join(projectRoot, "src")
			fs.mkdirSync(sourceDir, { recursive: true })
			const testPath = path.join(sourceDir, "Codec.test.lll.ts")
			fs.writeFileSync(testPath, "")

			const scope = new TargetFileScope([testPath], projectRoot)
			assert(scope.includes(testPath), "An absolute request path should still be in scope")
			assert(
				!scope.includes(path.join(sourceDir, "Other.lll.ts")),
				"An absolute request path should not widen the scope"
			)
		} finally {
			fs.rmSync(projectRoot, { recursive: true, force: true })
		}
	}
}
