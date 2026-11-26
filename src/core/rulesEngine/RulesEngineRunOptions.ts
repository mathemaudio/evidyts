import type { TargetFileScope } from "./TargetFileScope.lll";

export type RulesEngineRunOptions = {
	skipTestRules?: boolean;
	skipTestCoverageDebt?: boolean;
	failSafeMode?: boolean;
	targetScope?: TargetFileScope | null;
};
