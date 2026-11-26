import * as fs from "fs"
import * as os from "os"
import * as path from "path"
import * as fc from "fast-check"
import { Law, Spec } from "../public/lll.lll"
import { ProjectInitiator } from "./ProjectInitiator.lll"

@Spec("Checks how companion discovery expands an import graph.")
export class ProjectInitiatorLaws {
	@Law("Follows transitive imports and companions without loading disconnected sources")
	public static discoversOnlyTheReachableGraph(): fc.IProperty<[boolean, boolean, boolean]> {
		return fc.property(fc.boolean(), fc.boolean(), fc.boolean(),
			(useReExport, hasScenario, hasLaw) => {
				const root = fs.mkdtempSync(path.join(os.tmpdir(), "lll-graph-law-"))
				try {
					const config = path.join(root, "tsconfig.json")
					fs.writeFileSync(config, "{}")
					const edge = useReExport
						? 'export { Widget } from "./Widget.lll.js"'
						: 'import "./Widget.lll"'
					const sources = new Map([
						["Entry.lll.ts", 'import "./Bridge"'],
						["Bridge.ts", edge],
						["Widget.lll.ts", "export class Widget {}"]
					])
					if (hasScenario) {
						sources.set("Widget.test.lll.ts", "export class WidgetTest {}")
					}
					if (hasLaw) {
						sources.set("Widget.laws.lll.ts", "export class WidgetLaws {}")
					}
					for (const [file, source] of sources) {
						fs.writeFileSync(path.join(root, file), source)
					}
					fs.writeFileSync(path.join(root, "Other.lll.ts"), "export class Other {}")
					const expected = [...sources.keys()].sort()
					const actual = ProjectInitiatorLaws.loadNames(config)
					return JSON.stringify(expected) === JSON.stringify(actual)
				} finally {
					fs.rmSync(root, { recursive: true, force: true })
				}
			})
	}

	@Spec("Loads the graph without printing a verification header for each generated case.")
	private static loadNames(config: string): string[] {
		const log = console.log
		try {
			console.log = () => undefined
			const loader = new ProjectInitiator(config, "from_imports", "Entry.lll.ts")
			return loader.getFiles().map(file => file.getBaseName()).sort()
		} finally {
			console.log = log
		}
	}
}
