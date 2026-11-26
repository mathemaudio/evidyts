import * as path from "path"
import * as fc from "fast-check"
import { Law, Spec } from "../../public/lll.lll"
import { FileVariantSupport } from "./FileVariantSupport.lll"

@Spec("Checks that discovery and targeted runs agree on file variants.")
export class FileVariantSupportLaws {
	@Law("All three companion paths round-trip to the primary without becoming interchangeable")
	public static companionPathsRoundTrip(): fc.IProperty<[number, string]> {
		const directory = fc.constantFrom("src", "src/nested", "src space")
		return fc.property(fc.nat(), directory, (id, dir) => {
			const name = `Widget${id}`
			const host = path.join(dir, `${name}.lll.ts`)
			const law = path.join(dir, `${name}.laws.lll.ts`)
			const scenario = path.join(dir, `${name}.test.lll.ts`)
			const failSafe = path.join(dir, `${name}.test2.lll.ts`)
			const tests = FileVariantSupport.getTestFilePaths(host)
			return FileVariantSupport.getLawFilePath(host) === law
				&& tests.length === 2 && tests[0] === scenario && tests[1] === failSafe
				&& !FileVariantSupport.isTestFilePath(law)
				&& FileVariantSupport.getExpectedTestClassName(scenario) === `${name}Test`
				&& FileVariantSupport.getExpectedTestClassName(failSafe) === `${name}Test2`
				&& [scenario, failSafe, law].every(companion => {
					return FileVariantSupport.isCompanionFilePath(companion)
						&& FileVariantSupport.getPrimaryFilePath(companion) === host
						&& FileVariantSupport.getLawFilePath(companion) === null
				})
		})
	}

	@Law("Listing all scenarios and selecting them individually agree for supported and unsupported paths")
	public static singleAndMultipleLookupsAgree(): fc.IProperty<[number, string]> {
		const variant = fc.constantFrom(".lll.ts", ".test.lll.ts", ".test2.lll.ts",
			".laws.lll.ts", ".ts", ".d.ts", ".js")
		return fc.property(fc.nat(), variant, (id, ending) => {
			const host = path.join("src", `File${id}${ending}`)
			const name = `Override${id}`
			const first = FileVariantSupport.getTestFilePath(host, name)
			const second = FileVariantSupport.getTestFilePath(host, name, ".test2.lll.ts")
			const all = FileVariantSupport.getTestFilePaths(host, name)
			return JSON.stringify([first, second].filter(item => item !== null))
				=== JSON.stringify(all)
		})
	}
}
