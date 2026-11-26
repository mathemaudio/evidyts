import * as path from "path"
import * as ts from "typescript"
import { Spec } from "../../public/lll.lll"

@Spec("Maps TypeScript source files to their compiled JavaScript output using the effective tsconfig.")
export class CompiledOutputLocator {
	private readonly projectRoot: string
	private readonly rootDir: string
	private readonly outDir: string

	constructor(tsconfigPath: string) {
		Spec("Resolves the source root and output folder from the effective tsconfig.")
		const configPath = path.resolve(tsconfigPath)
		this.projectRoot = path.dirname(configPath)
		const config = this.parseConfig(configPath)
		this.rootDir = this.resolveRootDir(config)
		this.outDir = path.resolve(this.projectRoot, config.options.outDir ?? "dist")
	}

	@Spec("Returns the resolved output folder holding compiled JavaScript.")
	public getOutDir(): string {
		return this.outDir
	}

	@Spec("Returns the resolved source root that compiled output mirrors.")
	public getRootDir(): string {
		return this.rootDir
	}

	@Spec("Maps a source file path to its compiled JavaScript output, or null when it lies outside the root.")
	public getCompiledPath(sourcePath: string): string | null {
		const relative = path.relative(this.rootDir, sourcePath)
		if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
			return null
		}
		const parsed = path.parse(relative)
		return path.join(this.outDir, parsed.dir, `${parsed.name}.js`)
	}

	@Spec("Parses options with TypeScript so paths inherited through extends keep their original base.")
	private parseConfig(configPath: string): ts.ParsedCommandLine {
		const config = ts.readConfigFile(configPath, ts.sys.readFile)
		if (config.error !== undefined) {
			throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, "\n"))
		}
		return ts.parseJsonConfigFileContent(config.config, ts.sys, this.projectRoot, undefined, configPath)
	}

	@Spec("Resolves the effective source root, matching TypeScript when rootDir is omitted.")
	private resolveRootDir(parsed: ts.ParsedCommandLine): string {
		const configured = parsed.options.rootDir
		if (configured !== undefined) {
			return path.resolve(this.projectRoot, configured)
		}
		const commonSourceDirectory = (ts as unknown as {
			getCommonSourceDirectory: (
				options: ts.CompilerOptions,
				emittedFiles: () => string[],
				currentDirectory: string,
				getCanonicalFileName: (fileName: string) => string
			) => string
		}).getCommonSourceDirectory(
			parsed.options,
			() => parsed.fileNames,
			this.projectRoot,
			ts.sys.useCaseSensitiveFileNames ? fileName => fileName : fileName => fileName.toLowerCase()
		)
		if (commonSourceDirectory.length > 0) {
			return path.resolve(commonSourceDirectory)
		}

		return path.resolve(this.projectRoot, "src")
	}
}
