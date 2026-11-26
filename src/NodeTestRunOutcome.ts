import { Spec } from "./public/lll.lll"
import type { DiagnosticObject } from "./core/DiagnosticObject"
import type { TestInventorySummary } from "./core/testing/TestInventorySummary"
import type { TestReport } from "./core/testing/TestReport"

Spec("What a Node-side test run produced, including the files it resolved and the browser shards it sized.")
export type NodeTestRunOutcome = {
	inventory: TestInventorySummary
	scenarioDiagnostics: DiagnosticObject[]
	reports: TestReport[]
	selectedTestPaths: string[] | null
	browserShardCount: number
}
