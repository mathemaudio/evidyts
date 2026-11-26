import * as fc from "fast-check"
import { Project } from "ts-morph"
import { Law, Spec } from "../../public/lll.lll"
import { LawCompanionRule } from "./LawCompanionRule.lll"

@Spec("Checks the boundary between runnable law companions and production code.")
export class LawCompanionRuleLaws {
	@Law("A law factory must be public, static, synchronous, and parameterless")
	public static admitsOnlyRunnableSignatures(): fc.IProperty<[boolean, boolean, boolean, boolean]> {
		const project = new Project({ useInMemoryFileSystem: true })
		project.createSourceFile("/Widget.lll.ts", "export class Widget {}")
		return fc.property(fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(),
			(hidden, isStatic, isAsync, takesInput) => {
				const access = hidden ? "private" : "public"
				const staticPart = isStatic ? " static" : ""
				const asyncPart = isAsync ? " async" : ""
				const args = takesInput ? "n: number" : ""
				const signature = `${access}${staticPart}${asyncPart} check(${args})`
				const text = `export class WidgetLaws {
					@Law("Generated input checks")
					${signature} { return null }
				}`
				const source = project.createSourceFile("/Widget.laws.lll.ts", text, {
					overwrite: true
				})
				const valid = !hidden && isStatic && !isAsync && !takesInput
				return LawCompanionRule.getRule().run(source).length === (valid ? 0 : 1)
			})
	}

	@Law("Production files may depend on hosts but cannot directly import or re-export their laws")
	public static separatesProductionDependencies(): fc.IProperty<[number, string, boolean]> {
		const project = new Project({ useInMemoryFileSystem: true })
		const extension = fc.constantFrom("", ".ts", ".js")
		return fc.property(fc.nat(999), extension, fc.boolean(), (id, ext, reExport) => {
			const stem = `./Widget${id}`
			const production = this.dependency(`${stem}.lll${ext}`, reExport)
			const law = this.dependency(`${stem}.laws.lll${ext}`, reExport)
			const good = project.createSourceFile("/Good.lll.ts", production, {
				overwrite: true
			})
			const bad = project.createSourceFile("/Bad.lll.ts", law, {
				overwrite: true
			})
			const rule = LawCompanionRule.getRule()
			return rule.run(good).length === 0 && rule.run(bad).length === 1
		})
	}

	@Spec("Builds a module declaration without importing it at runtime.")
	private static dependency(specifier: string, reExport: boolean): string {
		return reExport ? `export * from "${specifier}"` : `import "${specifier}"`
	}
}
