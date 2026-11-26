export type ClientTunnelRunInput = {
	url: string
	headed: boolean
	timeoutMs: number
	testTimeoutMs?: number
	scenarioTimeoutMs?: number
	testPaths?: readonly string[] | null
	shardCount?: number
	projectRoot: string
}
