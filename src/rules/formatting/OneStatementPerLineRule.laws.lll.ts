import * as fc from "fast-check"
import { Project } from "ts-morph"
import { Law, Spec } from "../../public/lll.lll"
import { BreadthRuleLimits } from "../limits/BreadthRuleLimits"
import { OneStatementPerLineRule } from "./OneStatementPerLineRule.lll"

@Spec("Checks that statement density follows line boundaries, not punctuation.")
export class OneStatementPerLineRuleLaws {
	@Law("Splitting executable statements across lines removes the packed-line diagnostic")
	public static unpackingRemovesDiagnostic(): fc.IProperty<[number, number]> {
		const project = new Project({ useInMemoryFileSystem: true })
		const { max } = BreadthRuleLimits.getConfig().statementsPerLine
		return fc.property(fc.nat(8), fc.nat(6), (extra, blanks) => {
			const padding = "\n".repeat(blanks)
			const parts = Array.from({ length: max + 1 + extra }, (_, id) => {
				return `console.log("semicolon; in string", ${id})`
			})
			const packed = project.createSourceFile("/Packed.lll.ts",
				padding + parts.join("; "), { overwrite: true })
			const split = project.createSourceFile("/Split.lll.ts",
				padding + parts.join("\n"), { overwrite: true })
			const rule = OneStatementPerLineRule.getRule()
			const diagnostics = rule.run(packed)
			return diagnostics.length === 1
				&& diagnostics[0].ruleCode === "multiple-statements-per-line"
				&& diagnostics[0].line === blanks + 1
				&& rule.run(split).length === 0
		})
	}
}
