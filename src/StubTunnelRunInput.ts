import { Spec } from "./public/lll.lll"

Spec("The tunnel run input a stubbed client tunnel observes while compile-mode tests exercise the CLI.")
export type StubTunnelRunInput = {
	url: string
	headed: boolean
	timeoutMs: number
	testTimeoutMs?: number
	testPaths?: readonly string[] | null
	projectRoot: string
}
