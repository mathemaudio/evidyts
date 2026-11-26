import { Project } from "ts-morph"
import { AssertFn, Scenario, ScenarioParameter, Spec } from "../../public/lll.lll"
import { FileVariantSupport } from "../../core/variants/FileVariantSupport.lll"
import "./LawCompanionRule.lll"
import { LawCompanionRule } from "./LawCompanionRule.lll"

@Spec("Checks opt-in law companion structure and separation from scenario companions.")
export class LawCompanionRuleTest {
	testType = "unit"

	@Scenario("A valid law companion does not become a primary file or a scenario suite")
	static async acceptsLawCompanion(scenario: ScenarioParameter): Promise<void> {
		const assert: AssertFn = scenario.assert
		const project = new Project({ useInMemoryFileSystem: true })
		const source = project.createSourceFile("/Money.laws.lll.ts", `export class MoneyLaws {
			@Law("Adding zero preserves cents")
			static identity(): unknown { return null }
		}`)
		project.createSourceFile("/Money.lll.ts", "export class Money {}")
		const diagnostics = LawCompanionRule.getRule().run(source)
		assert(diagnostics.length === 0, "Expected a structurally valid law companion")
		assert(FileVariantSupport.getVariantForFile(source.getFilePath()) === null, "A law is not a scenario suite or primary")
		assert(FileVariantSupport.getTestFilePaths("/Money.lll.ts").length === 2, "Fail-safe still uses two scenario suites")
	}

	@Scenario("Reports a wrong law class, bad law signature, or production import")
	static async rejectsInvalidLaws(scenario: ScenarioParameter): Promise<void> {
		const assert: AssertFn = scenario.assert
		const project = new Project({ useInMemoryFileSystem: true })
		const host = project.createSourceFile("/Money.lll.ts", 'import "./Money.laws.lll"\nexport class Money {}')
		const source = project.createSourceFile("/Money.laws.lll.ts", `export class Wrong {}`)
		const rule = LawCompanionRule.getRule()
		assert(rule.run(source).some(item => item.message.includes("class MoneyLaws")), "Expected class naming diagnostic")
		assert(rule.run(host).some(item => item.message.includes("must not import")), "Expected production import diagnostic")
		source.replaceWithText(`export class MoneyLaws {
			@Law("Adding zero preserves cents")
			async identity(): Promise<void> {}
		}`)
		assert(rule.run(source).some(item => item.message.includes("public static")), "Expected static factory signature diagnostic")
	}
}
