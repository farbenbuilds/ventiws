import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { ALL_BASELINE_IDS, baselineDrift } from "../autobahn/baseline.ts";
import { CAPACITY_CASES, MODE_COUNTS, exceedsInboundLimit } from "../autobahn/expected-cases.ts";
import { gateMain } from "../autobahn/gate-cli.ts";
import type { GateVerdict } from "../autobahn/gate-verdict.ts";
import { evaluateGate } from "../autobahn/gate.ts";
import { toCaseReports } from "../autobahn/report-index.ts";
import { executeFromReport } from "../autobahn/run-from-report.ts";

function report(id: string, behavior = "OK", behaviorClose = "OK") {
  return { id, behavior, behaviorClose, durationMs: 0, remoteCloseCode: null };
}

test("a known baseline failure is tolerated while a new failure fails the gate", () => {
  const baselineId = ALL_BASELINE_IDS[0] ?? "9.1.2";

  const cases = toCaseReports(
    [report(baselineId, "FAILED", "FAILED"), report("1.1.1", "FAILED", "OK")],
    exceedsInboundLimit,
  );

  const gate = evaluateGate(cases, "full");

  expect(gate.ok).toBe(false);
  expect(gate.violations).toContainEqual({
    kind: "case-regressed",
    detail: "1.1.1 behavior=FAILED behaviorClose=OK",
  });
  expect(
    gate.violations.some(
      (violation) => violation.kind === "case-regressed" && violation.detail.includes(baselineId),
    ),
  ).toBe(false);
  expect(gate.violations.some((violation) => violation.kind === "count-total")).toBe(true);
});

test("a case above the compiled cap is capacity-blocked, not a failure", () => {
  const cases = toCaseReports([report("7.1.6", "FAILED", "FAILED")], exceedsInboundLimit);
  const gate = evaluateGate(cases, "full");

  expect(cases[0]?.outcome).toBe("skipped-capacity");
  expect(gate.violations.some((violation) => violation.kind === "case-regressed")).toBe(false);
  expect(gate.violations.some((violation) => violation.kind === "count-capacity")).toBe(true);
});

test("baseline drift reports both a passed entry and a missing one", () => {
  const selected = ALL_BASELINE_IDS.filter((id) => id.startsWith("9."));
  const missing = selected[0];
  const passes = selected.slice(1);

  const cases = toCaseReports(
    passes.map((id) => report(id)),
    exceedsInboundLimit,
  );

  const drift = baselineDrift(cases, { ...MODE_COUNTS.full, groups: ["9"] });

  expect(missing).toBeDefined();
  expect(drift.stale).toContain(missing);
  expect(drift.fixed).toEqual([...passes].sort());
});

test("a report without the agent bucket fails closed", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ventiws-gate-"));
  const path = join(dir, "index.json");
  writeFileSync(path, '{"other":{}}');

  const summary = await executeFromReport({
    help: false,
    force: false,
    mode: "full",
    fromReport: path,
    output: undefined,
  });

  rmSync(dir, { recursive: true, force: true });

  expect(summary.ok).toBe(false);
  expect(summary.failure).toContain('no "ventiws" agent entry');
});

test("the gate CLI persists drift and capacity verdicts on failure without raw cases", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ventiws-verdict-"));
  const reportPath = join(dir, "index.json");
  const output = join(dir, "gate.json");
  writeFileSync(
    reportPath,
    JSON.stringify({
      ventiws: {
        "9.1.2": { behavior: "OK", behaviorClose: "OK", duration: 0, remoteCloseCode: 1000 },
      },
    }),
  );

  const code = await gateMain(["--full", "--from-report", reportPath, "--output", output]);
  const raw = readFileSync(output, "utf8");

  // SAFETY: gateMain wrote the file from buildGateVerdict's GateVerdict shape.
  const verdict = JSON.parse(raw) as GateVerdict;

  rmSync(dir, { recursive: true, force: true });
  expect(code).toBe(1);
  expect(verdict.ok).toBe(false);
  expect(verdict.capacity).toEqual({
    limitBytes: 65_536,
    expected: CAPACITY_CASES,
    blocked: 0,
    evaluated: 1,
  });
  expect(verdict.drift.fixed).toEqual(["9.1.2"]);
  expect(verdict.drift.stale.length).toBeGreaterThan(0);
  expect(verdict.violations.length).toBeGreaterThan(0);
  expect(verdict).not.toHaveProperty("cases");
});
