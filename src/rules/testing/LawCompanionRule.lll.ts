import * as path from "path"
import { Node, Scope, type MethodDeclaration, type SourceFile } from "ts-morph"
import { BaseRule } from "../../core/BaseRule.lll"
import type { DiagnosticObject } from "../../core/DiagnosticObject"
import type { Rule } from "../../core/rulesEngine/Rule"
import { FileVariantSupport } from "../../core/variants/FileVariantSupport.lll"
import { Spec } from "../../public/lll.lll"

@Spec("Validates optional law companions without changing scenario or coverage requirements.")
export class LawCompanionRule {
	@Spec("Checks law companions, decorator placement, and production imports.")
	public static getRule(): Rule {
		return { id: "law-companion", title: "Law companion", run: source => this.validate(source) }
	}

	@Spec("Reads the literal title of a declared property law.")
	public static getTitle(method: MethodDeclaration): string | null {
		const decorators = method.getDecorators().filter(decorator => decorator.getName() === "Law")
		const args = decorators.length === 1 ? decorators[0].getArguments() : []
		const title = args[0]
		if (args.length !== 1 || !Node.isStringLiteral(title)) {
			return null
		}
		const text = title.getLiteralText().trim()
		return text.length > 0 ? text : null
	}

	@Spec("Validates a law file or enforces the boundary in other checked sources.")
	private static validate(source: SourceFile): DiagnosticObject[] {
		const file = source.getFilePath()
		if (FileVariantSupport.isLawFilePath(file)) {
			return this.validateCompanion(source)
		}
		const diagnostics: DiagnosticObject[] = []
		for (const declaration of source.getClasses()) {
			for (const method of declaration.getMethods()) {
				if (BaseRule.hasDecorator(method, "Law")) {
					diagnostics.push(BaseRule.createError(file, "@Law must be declared in a .laws.lll.ts companion.",
						"law-companion", method.getStartLineNumber()))
				}
			}
		}
		if (!FileVariantSupport.isCompanionFilePath(file)) {
			diagnostics.push(...this.validateProductionImports(source))
		}
		return diagnostics
	}

	@Spec("Rejects direct imports and re-exports of laws from production sources.")
	private static validateProductionImports(source: SourceFile): DiagnosticObject[] {
		const diagnostics: DiagnosticObject[] = []
		for (const declaration of [...source.getImportDeclarations(), ...source.getExportDeclarations()]) {
			const specifier = declaration.getModuleSpecifierValue() ?? ""
			const target = declaration.getModuleSpecifierSourceFile()?.getFilePath() ?? ""
			if (/\.laws\.lll(?:\.[jt]s)?$/.test(specifier) || FileVariantSupport.isLawFilePath(target)) {
				diagnostics.push(BaseRule.createError(source.getFilePath(),
					`Production code must not import or re-export law companion '${specifier}'.`,
					"law-companion", declaration.getStartLineNumber()))
			}
		}
		return diagnostics
	}

	@Spec("Requires the paired host class, a matching companion class, and runnable law factories.")
	private static validateCompanion(source: SourceFile): DiagnosticObject[] {
		const file = source.getFilePath()
		const hostPath = FileVariantSupport.getPrimaryFilePath(file) ?? ""
		const hostName = path.basename(hostPath, ".lll.ts")
		const hostFile = source.getProject().getSourceFile(hostPath)
		const diagnostics: DiagnosticObject[] = []
		if (hostFile === undefined || BaseRule.getExportedClass(hostFile)?.getName() !== hostName) {
			diagnostics.push(BaseRule.createError(file,
				`Law companion needs a sibling '${hostName}.lll.ts' that exports class '${hostName}'.`, "law-companion"))
		}
		const lawClass = BaseRule.getExportedClass(source)
		if (lawClass === undefined || lawClass.isDefaultExport() || lawClass.getName() !== `${hostName}Laws`) {
			diagnostics.push(BaseRule.createError(file,
				`Law companion must have a named export 'class ${hostName}Laws'.`, "law-companion"))
			return diagnostics
		}
		const methods = lawClass.getMethods()
		const laws = methods.filter(method => BaseRule.hasDecorator(method, "Law"))
		if (laws.length === 0) {
			diagnostics.push(BaseRule.createError(file, "Declare at least one static @Law method.", "law-companion"))
		}
		for (const method of methods) {
			const problem = this.getMethodProblem(method)
			if (problem !== null) {
				diagnostics.push(BaseRule.createError(file, problem, "law-companion", method.getStartLineNumber()))
			}
		}
		return diagnostics
	}

	@Spec("Identifies ambiguous or unsupported scenario and law signatures.")
	private static getMethodProblem(method: MethodDeclaration): string | null {
		if (BaseRule.hasDecorator(method, "Scenario")) {
			return "Keep @Scenario methods in scenario companions; this file runs @Law methods only."
		}
		if (!BaseRule.hasDecorator(method, "Law")) {
			return null
		}
		const name = method.getName()
		if (this.getTitle(method) === null) {
			return `Declare @Law once on '${name}' with a non-empty string literal description.`
		}
		if (!method.isStatic() || method.isAsync() || method.isGenerator() || method.getScope() !== Scope.Public
			|| method.getParameters().length !== 0 || !Node.isIdentifier(method.getNameNode()) || method.getBody() === undefined) {
			return `@Law '${name}' must be a public static, synchronous, parameterless method returning fc.property(...).`
		}
		return null
	}
}
