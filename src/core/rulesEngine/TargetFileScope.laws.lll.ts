import * as path from "path"
import * as fc from "fast-check"
import { Law, Spec } from "../../public/lll.lll"
import { TargetFileScope } from "./TargetFileScope.lll"

@Spec("Checks the isolation of targeted runs with equivalent request paths.")
export class TargetFileScopeLaws {
	@Law("Relative, absolute, and normalized law requests resolve to one law-and-host pair")
	public static canonicalizesLawTargets(): fc.IProperty<[number, boolean]> {
		const root = path.dirname(require.resolve("../../../tsconfig.json"))
		return fc.property(fc.integer({ min: 1, max: 12 }), fc.boolean(),
			(copies, absoluteFirst) => {
				const dir = "src/core/rulesEngine"
				const law = `${dir}/TargetFileScope.laws.lll.ts`
				const host = `${dir}/TargetFileScope.lll.ts`
				const scenario = `${dir}/TargetFileScope.test.lll.ts`
				const alias = `${dir}/../rulesEngine/./TargetFileScope.laws.lll.ts`
				const absolute = path.resolve(root, law)
				const lead = absoluteFirst ? [absolute, law] : [law, absolute]
				const requests = lead.concat(Array<string>(copies).fill(alias))
				const scope = new TargetFileScope(requests, root)
				return scope.includes(absolute)
					&& scope.includes(path.resolve(root, host))
					&& !scope.includes(path.resolve(root, scenario))
					&& scope.describe().split(", ").length === 2
			})
	}
}
