import * as fc from "fast-check"
import { Project } from "ts-morph"
import { Law, Spec } from "../../public/lll.lll"
import { NoAssignmentInConditionsRule } from "./NoAssignmentInConditionsRule.lll"

@Spec("Checks assignments in generated condition forms without mistaking comparisons for mutations.")
export class NoAssignmentInConditionsRuleLaws {
	@Law("The same mutation is flagged in a condition but allowed as a separate statement")
	public static checksOnlyConditionPositions(): fc.IProperty<[string, number, number]> {
		const project = new Project({ useInMemoryFileSystem: true })
		const operator = fc.constantFrom(
			"=", "+=", "-=", "*=", "**=", "/=", "%=", "<<=", ">>=", ">>>=",
			"&=", "|=", "^=", "||=", "&&=", "??="
		)
		const form = fc.integer({ min: 0, max: 4 })
		const rhs = fc.integer({ min: 1, max: 9 })
		return fc.property(operator, form, rhs, (op, variant, value) => {
			const update = `count ${op} ${value}`
			const embedded = this.wrap(variant, `(${update}) > 0`)
			const separate = this.wrap(variant, "count > 0")
			const before = "let count = 0\n"
			const inside = project.createSourceFile("/inside.ts", before + embedded, {
				overwrite: true
			})
			const outside = project.createSourceFile("/outside.ts",
				`${before}${update};\n${separate}`, { overwrite: true })
			const rule = NoAssignmentInConditionsRule.getRule()
			const [diagnostic, ...extras] = rule.run(inside)
			return diagnostic?.ruleCode === "assignment-in-conditions"
				&& diagnostic.line === 2 && diagnostic.message.includes(`'${op}'`)
				&& extras.length === 0 && rule.run(outside).length === 0
		})
	}

	@Spec("Places an expression in one of the five supported condition positions.")
	private static wrap(form: number, expression: string): string {
		return [
			`if (${expression}) {}`,
			`while (${expression}) {}`,
			`do {} while (${expression})`,
			`for (; ${expression};) {}`,
			`const result = ${expression} ? 1 : 0`
		][form]
	}
}
