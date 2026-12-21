import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { INBOUND_LIMIT_BYTES } from "./expected-cases.ts";
import { MODE_COUNTS } from "./expected-cases.ts";
import type { GateResult } from "./gate.ts";
import type { CaseReport } from "./report-index.ts";
import type { EchoProbe } from "./probe-echo.ts";

/// Everything needed to diagnose a local run in one file. The suite's own HTML
/// and JSON reports land next to it under `reports/servers`, but they only exist
/// once `wstest` has run, so this summary is written on every exit path.
export type AutobahnSummary = {
  /// Which case selection produced this run, so a report says what it covered.
  readonly mode: "framing" | "full";
  readonly ok: boolean;
  readonly agent: string;
  readonly image: string;
  readonly inboundLimitBytes: number;
  readonly expected: {
    readonly total: number;
    readonly capacity: number;
    readonly evaluated: number;
  };
  readonly target: EchoProbe | null;
  readonly suiteRun: boolean;
  readonly counts: GateResult["counts"] | null;
  readonly violations: GateResult["violations"];
  readonly staleBaseline: readonly string[];
  readonly fixed: readonly string[];
  readonly cases: readonly CaseReport[];
  readonly failure: string | null;
};

export function buildSummary(input: {
  readonly ok: boolean;
  readonly mode: "framing" | "full";
  readonly agent: string;
  readonly image: string;
  readonly target: EchoProbe | null;
  readonly suiteRun: boolean;
  readonly gate: GateResult | null;
  readonly cases: readonly CaseReport[];
  readonly failure: string | null;
}): AutobahnSummary {
  const expected = MODE_COUNTS[input.mode];

  return {
    ok: input.ok,
    mode: input.mode,
    agent: input.agent,
    image: input.image,
    inboundLimitBytes: INBOUND_LIMIT_BYTES,
    expected: {
      total: expected.total,
      capacity: expected.capacity,
      evaluated: expected.evaluated,
    },
    target: input.target,
    suiteRun: input.suiteRun,
    counts: input.gate?.counts ?? null,
    violations: input.gate?.violations ?? [],
    staleBaseline: input.gate?.staleBaseline ?? [],
    fixed: input.gate?.fixed ?? [],
    cases: input.cases,
    failure: input.failure,
  };
}

export function writeSummary(path: string, summary: AutobahnSummary): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
}
