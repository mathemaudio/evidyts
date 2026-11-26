import { Spec } from "./public/lll.lll"
import type { ProjectInitiator } from "./core/ProjectInitiator.lll"
import type { ScenarioTimingReport } from "./core/testing/ScenarioTimingReport.lll"

Spec("Everything one Node-side test run needs: the loaded project, the files asked for, and the timing knobs.")
export type NodeTestRunInput = {
	loader: ProjectInitiator
	projectPath: string
	requestedTestPaths: string[] | null
	skipNodeTestExecution: boolean
	testTimeoutMs: number
	scenarioTimeoutMs: number
	workerCount: number
	timingReport: ScenarioTimingReport | null
}
