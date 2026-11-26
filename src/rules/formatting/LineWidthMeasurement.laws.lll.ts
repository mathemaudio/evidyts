import * as fc from "fast-check"
import { Project } from "ts-morph"
import { Law, Spec } from "../../public/lll.lll"
import { LineWidthMeasurement } from "./LineWidthMeasurement.lll"

@Spec("Checks that line widths count surrounding code and preserve source line numbers.")
export class LineWidthMeasurementLaws {
	@Law("Collapsing a regex removes only its pattern, keeping both slashes and all flags")
	public static preservesRegexDelimitersAndFlags(): fc.IProperty<[string, string]> {
		const project = new Project({ useInMemoryFileSystem: true })
		const atom = fc.constantFrom("a", "b", "c", "\\/", "[a/]")
		const pattern = fc.stringOf(atom, { minLength: 1, maxLength: 12 })
		const flags = fc.constantFrom("", "g", "i", "gi", "dgimsuy")
		return fc.property(pattern, flags, (body, suffix) => {
			const text = `const r = /${body}/${suffix}`
			const file = project.createSourceFile("/regex.ts", text, {
				overwrite: true
			})
			const raw = LineWidthMeasurement.measure(file, 4, "raw")
			const collapsed = LineWidthMeasurement.measure(
				file, 4, "collapseStringLiterals"
			)
			return raw[0]?.width === text.length
				&& collapsed[0]?.width === text.length - body.length
		})
	}

	@Law("LF and CRLF give the same widths and source line numbers")
	public static preservesWidthsAcrossLineEndings(): fc.IProperty<[string[], number]> {
		const project = new Project({ useInMemoryFileSystem: true })
		const line = fc.constantFrom("// a", "  // b", "\t// c", "", "\t ")
		const tabWidth = fc.integer({ min: 1, max: 8 })
		return fc.property(fc.array(line), tabWidth, (lines, width) => {
			const lf = project.createSourceFile("/lf.ts", lines.join("\n"), {
				overwrite: true
			})
			const crlf = project.createSourceFile("/crlf.ts", lines.join("\r\n"), {
				overwrite: true
			})
			return JSON.stringify(LineWidthMeasurement.measure(lf, width, "raw"))
				=== JSON.stringify(LineWidthMeasurement.measure(crlf, width, "raw"))
		})
	}
}
