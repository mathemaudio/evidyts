import * as fs from "fs"
import * as path from "path"
import { pathToFileURL } from "url"
import * as fc from "fast-check"
import type { SourceFile } from "ts-morph"
import { LawCompanionRule } from "../../../rules/testing/LawCompanionRule.lll"
import { Spec } from "../../../public/lll.lll"
import { BaseRule } from "../../BaseRule.lll"
import { CompiledOutputLocator } from "../../config/CompiledOutputLocator.lll"
import type { DiagnosticObject } from "../../DiagnosticObject"
import { FileVariantSupport } from "../../variants/FileVariantSupport.lll"

@Spec("Runs optional generated-input laws on compiled TypeScript in Node, separately from scenarios.")
export class LawRunner {
	private static readonly seed = 42
	private static readonly runs = 100

	@Spec("Checks selected law files, returning compiler diagnostics for load errors and falsified laws.")
	public static async run(
		files: SourceFile[], projectPath: string, selectedPaths: readonly string[] | null,
		verbose: boolean, timeLimitMs: number, ruleDiagnostics: DiagnosticObject[]
	): Promise<DiagnosticObject[]> {
		const root = path.dirname(path.resolve(projectPath))
		const selected = selectedPaths === null ? null : new Set(selectedPaths.map(file => path.resolve(root, file)))
		const blocked = new Set(ruleDiagnostics.filter(item => item.severity === "error").map(item => path.resolve(item.file)))
		const companions = files.filter(source => {
			const file = path.resolve(source.getFilePath())
			if (!FileVariantSupport.isLawFilePath(file) || (selected !== null && !selected.has(file))) {
				return false
			}
			const host = FileVariantSupport.getPrimaryFilePath(file)
			return !blocked.has(file) && (host === null || !blocked.has(host))
		})
		if (companions.length === 0) {
			return []
		}
		const locator = new CompiledOutputLocator(path.resolve(projectPath))
		const diagnostics: DiagnosticObject[] = []
		for (const source of companions) {
			diagnostics.push(...await this.runCompanion(source, locator, verbose, timeLimitMs))
		}
		return diagnostics
	}

	@Spec("Loads a compiled companion once and executes each declared law factory without instantiating the class.")
	private static async runCompanion(
		source: SourceFile, locator: CompiledOutputLocator, verbose: boolean, timeLimitMs: number
	): Promise<DiagnosticObject[]> {
		const file = source.getFilePath()
		const lawClass = BaseRule.getExportedClass(source)
		const className = lawClass?.getName()
		if (lawClass === undefined || className === undefined) {
			return []
		}
		let runtimeClass: object
		try {
			runtimeClass = await this.loadClass(locator.getCompiledPath(file), className)
		} catch (error) {
			return [BaseRule.createError(file, `Could not load ${className}: ${this.formatError(error)}`,
				"law-failure", lawClass.getStartLineNumber())]
		}
		const diagnostics: DiagnosticObject[] = []
		for (const method of lawClass.getMethods()) {
			const title = LawCompanionRule.getTitle(method)
			if (title === null) {
				continue
			}
			const message = this.check(runtimeClass, method.getName(), timeLimitMs)
			if (message !== null) {
				diagnostics.push(BaseRule.createError(file, `Law "${title}": ${message}`,
					"law-failure", method.getStartLineNumber()))
			} else if (verbose) {
				console.log(`Law passed: ${className}.${method.getName()} — ${title}`)
			}
		}
		return diagnostics
	}

	@Spec("Loads emitted CommonJS or native Node ESM using Node's own module resolution.")
	private static async loadClass(compiledPath: string | null, className: string): Promise<object> {
		if (compiledPath === null || !fs.existsSync(compiledPath)) {
			throw new Error(`Missing compiled JavaScript (${compiledPath ?? "outside rootDir"}). Run TypeScript emit first.`)
		}
		// TypeScript lowers import() to require() in the compiler's CommonJS build.
		// Keep this call native so it can also load the project's ESM output.
		const importModule = new Function("url", "return import(url)") as (url: string) => Promise<Record<string, unknown>>
		const exports = await importModule(pathToFileURL(compiledPath).href)
		const commonJs = exports.default
		const runtimeClass: unknown = exports[className] ?? (
			typeof commonJs === "object" && commonJs !== null ? Reflect.get(commonJs, className) : undefined
		)
		if (typeof runtimeClass !== "function") {
			throw new Error(`Expected named class export '${className}' in '${compiledPath}'.`)
		}
		return runtimeClass
	}

	@Spec("Runs a synchronous fast-check property with a repeatable seed and reports its shrunk counterexample.")
	private static check(runtimeClass: object, methodName: string, timeLimitMs: number): string | null {
		try {
			const factory: unknown = Reflect.get(runtimeClass, methodName)
			if (typeof factory !== "function") {
				return `Missing compiled static method '${methodName}'. Rerun TypeScript emit.`
			}
			const property: unknown = Reflect.apply(factory, runtimeClass, [])
			if (!this.isSyncProperty(property)) {
				return "Law method must return a synchronous fc.property(...)."
			}
			const result = fc.check(property, {
				seed: this.seed, numRuns: this.runs, path: "", examples: [],
				interruptAfterTimeLimit: timeLimitMs, markInterruptAsFailure: true
			})
			if (result.counterexample !== null) {
				const input = fc.stringify(result.counterexample)
				return `counterexample ${input}; seed ${result.seed}, path ${JSON.stringify(result.counterexamplePath)}.`
					+ (result.errorInstance === null ? "" : ` ${this.formatError(result.errorInstance)}`)
			}
			if (result.interrupted) {
				return `Only ${result.numRuns} generated cases completed before the time limit (${timeLimitMs}ms).`
			}
			return result.failed ? `Too many inputs were skipped (seed ${result.seed}).` : null
		} catch (error) {
			return this.formatError(error)
		}
	}

	@Spec("Recognizes a synchronous property without requiring the project and CLI to share one library instance.")
	private static isSyncProperty(value: unknown): value is fc.IProperty<unknown> {
		return typeof value === "object" && value !== null
			&& "generate" in value && typeof value.generate === "function"
			&& "run" in value && typeof value.run === "function"
			&& "shrink" in value && typeof value.shrink === "function"
			&& "isAsync" in value && typeof value.isAsync === "function" && value.isAsync() === false
	}

	@Spec("Formats a runtime failure without replacing the law source location with a JS stack.")
	private static formatError(error: unknown): string {
		return error instanceof Error ? error.message : fc.stringify(error)
	}
}
