import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { GateCounts, Violation } from "./gate.ts";
import type { AutobahnSummary } from "./summary.ts";

/// The compact final verdict: the action's summary.json cannot see the baseline
/// gate, so this artifact carries the authoritative outcome without duplicating
/// the raw report tree.
export type GateVerdict = {
  readonly schemaVersion: 1;
  readonly ok: boolean;
  readonly mode: "framing" | "full";
  readonly agent: string;
  readonly image: string;
  readonly failure: string | null;
  readonly counts: GateCounts | null;
  readonly capacity: {
    readonly limitBytes: number;
    readonly expected: number;
    readonly blocked: number;
    readonly evaluated: number;
  };
  readonly drift: {
    readonly stale: readonly string[];
    readonly fixed: readonly string[];
  };
  readonly violations: readonly Violation[];
};

export function buildGateVerdict(summary: AutobahnSummary): GateVerdict {
  const counts = summary.counts;

  return {
    schemaVersion: 1,
    ok: summary.ok,
    mode: summary.mode,
    agent: summary.agent,
    image: summary.image,
    failure: summary.failure,
    counts,
    capacity: {
      limitBytes: summary.inboundLimitBytes,
      expected: summary.expected.capacity,
      blocked: counts?.capacity ?? 0,
      evaluated: counts === null ? 0 : counts.passed + counts.failed,
    },
    drift: {
      stale: summary.staleBaseline,
      fixed: summary.fixed,
    },
    violations: summary.violations,
  };
}

export function writeGateVerdict(path: string, verdict: GateVerdict): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(verdict, null, 2)}\n`, "utf8");
}
