import * as fs from "fs"
import * as os from "os"
import * as path from "path"
import * as ts from "typescript"
import * as fc from "fast-check"
import { Law, Spec } from "../../public/lll.lll"
import { CompiledOutputLocator } from "./CompiledOutputLocator.lll"

@Spec("Checks output lookup against TypeScript and path-component boundaries.")
export class CompiledOutputLocatorLaws {
	@Law("Resolves inherited rootDir and outDir to the same JavaScript path as TypeScript")
	public static matchesTypeScriptWithInheritedOptions(): fc.IProperty<[number, number, string]> {
		const id = fc.nat(999)
		const moduleDir = fc.constantFrom("pkg", "nested/pkg")
		return fc.property(id, id, moduleDir, (sourceId, outputId, subdir) => {
			const temp = fs.mkdtempSync(path.join(os.tmpdir(), "lll-output-law-"))
			try {
				const base = path.join(temp, "configs")
				const sourceDir = path.join(base, `source${sourceId}`)
				const outputDir = path.join(base, `output${outputId}`)
				const file = path.join(sourceDir, subdir, "Widget.laws.lll.ts")
				fs.mkdirSync(path.dirname(file), { recursive: true })
				fs.writeFileSync(file, "export class WidgetLaws {}")
				const options = {
					rootDir: path.basename(sourceDir), outDir: path.basename(outputDir)
				}
				const parentConfig = path.join(base, "base.json")
				fs.writeFileSync(parentConfig, JSON.stringify({ compilerOptions: options }))
				const config = path.join(temp, "tsconfig.json")
				const files = [path.relative(temp, file)]
				const child = { extends: "./configs/base.json", files }
				fs.writeFileSync(config, JSON.stringify(child))
				const parsed = ts.getParsedCommandLineOfConfigFile(config, {}, {
					...ts.sys,
					onUnRecoverableConfigFileDiagnostic: error => {
						throw new Error(ts.flattenDiagnosticMessageText(error.messageText, "\n"))
					}
				})
				if (parsed === undefined || parsed.errors.length > 0) {
					throw new Error("Generated tsconfig should parse cleanly")
				}
				const [js] = ts.getOutputFileNames(parsed, parsed.fileNames[0], false)
				const locator = new CompiledOutputLocator(config)
				return locator.getCompiledPath(file) === path.normalize(js)
			} finally {
				fs.rmSync(temp, { recursive: true, force: true })
			}
		})
	}

	@Law("A dot-prefixed directory inside rootDir is not a traversal out of it")
	public static separatesDotNamesFromParentTraversal(): fc.IProperty<[number]> {
		const locator = new CompiledOutputLocator(require.resolve("../../../tsconfig.json"))
		return fc.property(fc.nat(999), suffix => {
			const folder = `..cache${suffix}`
			const root = locator.getRootDir()
			const local = path.join(root, folder, "Widget.lll.ts")
			const outside = path.join(path.dirname(root), folder, "Widget.lll.ts")
			const expected = path.join(locator.getOutDir(), folder, "Widget.lll.js")
			return locator.getCompiledPath(local) === expected
				&& locator.getCompiledPath(outside) === null
		})
	}
}
