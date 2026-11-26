import * as fc from "fast-check"
import { Project } from "ts-morph"
import { Law, Spec } from "../../public/lll.lll"
import { NoSwitchFallthroughRule } from "./NoSwitchFallthroughRule.lll"

@Spec("Checks switch-clause diagnostics against generated control flow.")
export class NoSwitchFallthroughRuleLaws {
	@Law("A finally block that completes normally preserves the exits of try and catch")
	public static preservesAbruptCompletionThroughFinally(): fc.IProperty<[boolean, boolean, string, string]> {
		const project = new Project({ useInMemoryFileSystem: true })
		const exit = fc.constantFrom("break", "return", "throw 1")
		const cleanup = fc.constantFrom("", "cleanup()", "{ cleanup() }")
		return fc.property(fc.boolean(), fc.boolean(), exit, cleanup,
			(tryThrows, withCatch, exitStatement, finalizer) => {
				const body = tryThrows ? "throw 0" : "return"
				const handler = withCatch ? `catch { ${exitStatement} }` : ""
				const code = `function check() {
					switch (0) {
						case 0:
							try { ${body} } ${handler} finally { ${finalizer} }
							default: return
					}
				}`
				const file = project.createSourceFile("/switch.ts", code, {
					overwrite: true
				})
				return NoSwitchFallthroughRule.getRule().run(file).length === 0
			})
	}

	@Law("A catch that handles a throw can fall through unless finally exits the switch")
	public static catchesCanRestoreNormalCompletion(): fc.IProperty<[number, boolean]> {
		const project = new Project({ useInMemoryFileSystem: true })
		return fc.property(fc.nat(100), fc.boolean(), (label, finalizerExits) => {
			const finalizer = finalizerExits ? "break" : "cleanup()"
			const code = `switch (value) {
				case ${label}: try { throw 0 } catch {} finally { ${finalizer} }
				default: break
			}`
			const file = project.createSourceFile("/switch.ts", code, {
				overwrite: true
			})
			const diagnostics = NoSwitchFallthroughRule.getRule().run(file)
			return finalizerExits ? diagnostics.length === 0
				: diagnostics.length === 1 && diagnostics[0].line === 2
		})
	}

	@Law("A conditional break still falls through when the non-breaking branch can run")
	public static reportsPathsPastConditionalBreak(): fc.IProperty<[number, boolean]> {
		const project = new Project({ useInMemoryFileSystem: true })
		return fc.property(fc.nat(100), fc.boolean(), (label, alwaysLeaves) => {
			const alternate = alwaysLeaves ? "else { return }" : "else { sideEffect() }"
			const code = `function check(value: number, flag: boolean) {
				switch (value) {
					case ${label}: if (flag) { break } ${alternate}
					default: return
				}
			}`
			const file = project.createSourceFile("/switch.ts", code, {
				overwrite: true
			})
			const diagnostics = NoSwitchFallthroughRule.getRule().run(file)
			return alwaysLeaves ? diagnostics.length === 0
				: diagnostics.length === 1 && diagnostics[0].line === 3
		})
	}
}
