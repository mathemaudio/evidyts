
import { Node, Statement, SyntaxKind } from "ts-morph"
import { BaseRule } from "../../core/BaseRule.lll"
import { DiagnosticObject } from "../../core/DiagnosticObject"
import { FileVariantSupport } from "../../core/variants/FileVariantSupport.lll"
import { Rule } from "../../core/rulesEngine/Rule"
import { Spec } from "../../public/lll.lll"

@Spec("Verifies that each class and method has a @Spec decorator.")

export class MustHaveSpecHeaderRule {
	@Spec("Returns the rule configuration object.")
	public static getRule(): Rule {
		return {
			id: "R2",
			title: "Must have spec decorator",
			run(sourceFile) {
				const diagnostics: DiagnosticObject[] = []
				const exportedClass = BaseRule.getExportedClass(sourceFile)

				if (exportedClass !== undefined) {
					// Check class-level @Spec decorator
					const hasClassSpec = BaseRule.hasDecorator(exportedClass, "Spec")
					if (!hasClassSpec) {
						diagnostics.push(
							BaseRule.createError(
								sourceFile.getFilePath(),
								"Missing @Spec decorator on class. @Spec expects lll string parameter: description.",
								"missing-spec-class"
							)
						)
					}

					// Check method-level @Spec decorators
					const methods = exportedClass.getMethods()
					const isTestFile = FileVariantSupport.isTestFilePath(sourceFile.getFilePath())
					const constructorDeclaration = exportedClass.getConstructors()[0]

					if (constructorDeclaration !== undefined) {
						const body = constructorDeclaration.getBody()
						const statements = body !== undefined && Node.isBlock(body) ? body.getStatements() : []
						const firstStatement = statements[0]
						const firstNonLeadingSpecStatement = statements.find((statement, index) => {
							return index > 0 && MustHaveSpecHeaderRule.isSpecCallStatement(statement)
						})

						if (firstNonLeadingSpecStatement !== undefined && !MustHaveSpecHeaderRule.isSpecCallStatement(firstStatement)) {
							diagnostics.push(
								BaseRule.createError(
									sourceFile.getFilePath(),
									"Constructor Spec(\"...\") call is optional, but when present it must be the first constructor statement. All other methods must use @Spec as a decorator.",
									"missing-spec-method",
									firstNonLeadingSpecStatement.getStartLineNumber()
								)
							)
						}
					}

					for (const method of methods) {
						const methodName = method.getName()
						const isRenderMethod = typeof method.isStatic === "function" && !method.isStatic() && methodName === "render"

						if (isTestFile && isRenderMethod) {
							continue
						}

						const hasMethodSpec = BaseRule.hasDecorator(method, "Spec")
						const hasScenarioDecorator = BaseRule.hasDecorator(method, "Scenario")
						const hasLaw = FileVariantSupport.isLawFilePath(sourceFile.getFilePath())
							&& BaseRule.hasDecorator(method, "Law")
						if (!hasMethodSpec && !hasScenarioDecorator && !hasLaw) {
							diagnostics.push(
								BaseRule.createError(
									sourceFile.getFilePath(),
									`Missing @Spec decorator on method '${methodName}'. @Spec expects lll parameter description.`,
									"missing-spec-method",
									method.getStartLineNumber()
								)
							)
						}
					}
				}

				const statements = sourceFile.getStatements()
				for (let index = 0; index < statements.length; index++) {
					const statement = statements[index]
					const typeAlias = statement.asKind(SyntaxKind.TypeAliasDeclaration)
					if (!typeAlias || !typeAlias.isExported()) {
						continue
					}
					if (!MustHaveSpecHeaderRule.requiresSpecForTypeAlias(typeAlias)) {
						continue
					}

					const previousStatement = index > 0 ? statements[index - 1] : undefined
					if (!MustHaveSpecHeaderRule.isSpecCallStatement(previousStatement)) {
						diagnostics.push(
							BaseRule.createError(
								sourceFile.getFilePath(),
								`Complex exported type '${typeAlias.getName()}' must be immediately preceded by Spec("...") call.`,
								"missing-spec-type",
								typeAlias.getStartLineNumber()
							)
						)
					}
				}

				return diagnostics
			}
		}
	}

	@Spec("Returns true when a statement is a direct top-level Spec(...) or spec(...) call.")
	private static isSpecCallStatement(statement: Statement | undefined): boolean {
		if (!statement || !Node.isExpressionStatement(statement)) {
			return false
		}

		const expression = statement.getExpression()
		if (!Node.isCallExpression(expression)) {
			return false
		}

		const callee = expression.getExpression()
		return Node.isIdentifier(callee) && ["Spec", "spec"].includes(callee.getText())
	}

	@Spec("Returns true when an exported type alias is complex enough to require Spec(...) call.")
	private static requiresSpecForTypeAlias(typeAlias: import("ts-morph").TypeAliasDeclaration): boolean {
		const lineCount = typeAlias.getEndLineNumber() - typeAlias.getStartLineNumber() + 1
		const typeNode = typeAlias.getTypeNode()
		const memberCount = typeNode !== undefined && Node.isTypeLiteral(typeNode)
			? typeNode.getMembers().length
			: 0
		return lineCount > 10 || memberCount > 10
	}
}
