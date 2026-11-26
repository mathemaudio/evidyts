import * as fs from "fs"
import * as path from "path"
import * as ts from "typescript"
import { Spec } from "../../public/lll.lll"
import { FileVariantSupport } from "../variants/FileVariantSupport.lll"

@Spec("Narrows a compile run to the requested files and the companion files paired with them.")
export class TargetFileScope {
	private readonly scopedPaths: Set<string>
	private readonly displayPaths: string[]

	constructor(requestedPaths: readonly string[], projectRootDir: string) {
		Spec("Resolves every requested path and its companion into the files a run may report on.")
		const displayPaths: string[] = []
		const canonicalPaths = new Set<string>()
		for (const requestedPath of requestedPaths) {
			const absolutePath = path.isAbsolute(requestedPath)
				? path.resolve(requestedPath)
				: path.resolve(projectRootDir, requestedPath)
			for (const filePath of TargetFileScope.collectRelatedPaths(absolutePath)) {
				const canonical = TargetFileScope.canonicalPath(filePath)
				if (canonicalPaths.has(canonical)) {
					continue
				}
				canonicalPaths.add(canonical)
				displayPaths.push(path.relative(projectRootDir, filePath))
			}
		}
		this.displayPaths = displayPaths
		this.scopedPaths = canonicalPaths
	}

	@Spec("Reports whether a source file is one of the files this run was narrowed to.")
	public includes(filePath: string): boolean {
		return this.scopedPaths.has(TargetFileScope.canonicalPath(filePath))
	}

	@Spec("Names the narrowed files for the compile header and the success message.")
	public describe(): string {
		return this.displayPaths.join(", ")
	}

	// A companion test and its host class are edited as one pair, so reporting the test while hiding its
	// host would leave out half of the code the run was asked about.
	@Spec("Collects the requested file along with the host or companion file that belongs to it.")
	private static collectRelatedPaths(absolutePath: string): string[] {
		const hostPath = FileVariantSupport.getPrimaryFilePath(absolutePath)
		const relatedPaths = hostPath === null ? FileVariantSupport.getTestFilePaths(absolutePath) : [hostPath]
		const lawPath = FileVariantSupport.getLawFilePath(absolutePath)
		if (lawPath !== null) {
			relatedPaths.push(lawPath)
		}
		const existingRelatedPaths = relatedPaths.filter(filePath => {
			return fs.existsSync(filePath)
		})
		return [absolutePath, ...existingRelatedPaths]
	}

	@Spec("Normalizes a source path using the host file-system case and separator rules.")
	private static canonicalPath(filePath: string): string {
		const normalizedPath = path.resolve(filePath).split(path.sep).join("/")
		return ts.sys.useCaseSensitiveFileNames
			? normalizedPath
			: normalizedPath.toLowerCase()
	}
}
