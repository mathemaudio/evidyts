import { isDeepStrictEqual } from "node:util"
import * as fc from "fast-check"
import { Law, Spec } from "../../public/lll.lll"
import { ClientTunnelReportMerger } from "./ClientTunnelReportMerger.lll"
import type { ClientTunnelRunResult } from "./ClientTunnelRunResult"
import type { ClientTunnelRunStatus } from "./ClientTunnelRunStatus"

@Spec("Checks that a merged browser report keeps the data and outcome of every shard.")
export class ClientTunnelReportMergerLaws {
	@Law("Merging conserves test entries and scenario totals across any shard grouping")
	public static conservesTestsAndCounters(): fc.IProperty<[number[][]]> {
		const shard = fc.array(fc.nat(50), { maxLength: 8 })
		const shards = fc.array(shard, { minLength: 2, maxLength: 8 })
		return fc.property(shards, durations => {
			const results: ClientTunnelRunResult[] = durations.map((items, shardId) => {
				const tests = items.map((_, testId) => ({ shardId, testId }))
				const summary = {
					totalTests: tests.length,
					passedScenarios: tests.length * 2,
					failedScenarios: tests.length,
					scenarioDurationMs: items.reduce((sum, ms) => sum + ms, 0)
				}
				return { status: "failed", reportJson: { tests, summary } }
			})
			const tests = durations.flatMap((items, shardId) => {
				return items.map((_, testId) => ({ shardId, testId }))
			})
			const expected = {
				status: "failed",
				summary: {
					totalTests: tests.length,
					passedScenarios: tests.length * 2,
					failedScenarios: tests.length,
					scenarioDurationMs: durations.flat().reduce((sum, ms) => sum + ms, 0)
				},
				tests
			}
			const merge = ClientTunnelReportMerger.merge(results, 100)
			const tail = ClientTunnelReportMerger.merge(results.slice(1), 100)
			const regrouped = ClientTunnelReportMerger.merge([results[0], tail], 100)
			return isDeepStrictEqual(merge.reportJson, expected)
				&& isDeepStrictEqual(regrouped.reportJson, expected)
		})
	}

	@Law("The worst shard wins regardless of shard order")
	public static worstStatusIsIndependentOfOrder(): fc.IProperty<[ClientTunnelRunStatus[]]> {
		const status = fc.constantFrom<ClientTunnelRunStatus>(
			"passed", "failed", "console_error", "timeout", "runtime_error"
		)
		return fc.property(fc.array(status, { minLength: 1 }), statuses => {
			const expected = statuses.includes("runtime_error") ? "runtime_error"
				: statuses.includes("timeout") ? "timeout"
				: statuses.includes("console_error") ? "console_error"
				: statuses.includes("failed") ? "failed" : "passed"
			const shards = statuses.map(item => ({ status: item }))
			const forward = ClientTunnelReportMerger.merge(shards, 100)
			const reversed = ClientTunnelReportMerger.merge(shards.reverse(), 100)
			return forward.status === expected && reversed.status === expected
		})
	}
}
