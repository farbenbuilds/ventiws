// The Autobahn job is the RFC 6455 gate. Its pin, failure policy, case selection, and the
// target it starts are contract data, not prose a reader has to compare by hand.

import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

function read(relative: string): string {
  return readFileSync(new URL(relative, import.meta.url), "utf8");
}

function targetSource(name: string): string {
  try {
    return read(`../autobahn/${name}`);
  } catch {
    return "";
  }
}

const workflow = read("../../.github/workflows/autobahn.yml");
const packageJson = read("../../package.json");
const target = targetSource("echo-server.mjs");

const ACTION = "farbenbuilds/autobahn-action@3c6e929aa9edbe4e12605ded9daabd00b5b3c90a";
const SPLIT_CASES = ["1.* 2.* 3.* 4.* 5.* 6.* 7.* 9.* 10.*", "11.*", "12.*", "13.*"];

const REMOVED = [
  "docker.ts",
  "preflight.ts",
  "gate.ts",
  "gate-cli.ts",
  "gate-verdict.ts",
  "gate-counts.ts",
  "gate.test.ts",
  "baseline.ts",
  "baseline.json",
  "diff-gate-cli.ts",
  "diff-gate-decision.ts",
  "diff-gate.test.ts",
  "run.ts",
  "run-options.ts",
  "run-options.test.ts",
  "run-from-report.ts",
  "suite.ts",
  "summary.ts",
  "summary-format.ts",
  "report-index.ts",
  "expected-cases.ts",
  "probe-echo.ts",
  "target.ts",
  "target-runtime.ts",
  "target-echo.ts",
  "target-echo.test.ts",
  "target-lifecycle.ts",
  "target-process.ts",
  "child-process.ts",
  "paths.ts",
  "inbound-limit.ts",
  "json-reading.ts",
  "fuzzingclient.json",
  "fuzzingclient-framing.json",
  "shard-plan.ts",
  "shard-reports.ts",
] as const;

test("the workflow runs the SHA-pinned action with the full selection and a real failure policy", () => {
  for (const needle of [
    `uses: ${ACTION}`,
    "# v1.0.3",
    "server-command: node tests/autobahn/echo-server.mjs",
    "url: ws://127.0.0.1:9001",
    "cases: ${{ matrix.cases }}",
    "agent: ventiws",
    "report-dir: autobahn-reports-${{ matrix.name }}",
    "fail-on: failed",
    "summary: true",
    "annotate: true",
    "upload-artifact: true",
    "artifact-name: autobahn-report-${{ matrix.name }}",
  ]) {
    expect(workflow).toContain(needle);
  }

  expect(workflow).not.toMatch(/uses:\s+farbenbuilds\/autobahn-action@v/u);
  expect(workflow).not.toContain("fail-on: never");
});

test("the action owns startup and verdict; no local runner, gate, baseline, or sharding remains", () => {
  for (const needle of [
    "gate-cli",
    "diff-gate",
    "baseline",
    "preflight",
    "AUTOBAHN_SHARDS",
    ".autobahn-watermark",
    "tests/autobahn/run.ts",
    "Apply the baseline gate",
  ]) {
    expect(workflow).not.toContain(needle);
  }

  expect(workflow).not.toContain("contents: write");
  expect(workflow).not.toContain("secrets.");
  expect(workflow).toContain("permissions:\n  contents: read");
  expect(packageJson).not.toContain("test:autobahn");
  expect(packageJson).not.toContain("AUTOBAHN_SHARDS");
});

test("both push and pull request filters watch the public TypeScript sources", () => {
  const push = workflow.slice(workflow.indexOf("  push:"), workflow.indexOf("  pull_request:"));
  const pull = workflow.slice(workflow.indexOf("  pull_request:"), workflow.indexOf("  schedule:"));
  const blocks = { push, pull_request: pull };

  for (const name of ["push", "pull_request"] as const) {
    expect(blocks[name], name).toContain('      - "src/**"');
    expect(blocks[name], name).toContain('      - "tsdown.config.ts"');
  }
});

test("the matrix splits the full selection across disjoint, uniquely reported jobs", () => {
  const entries = [...workflow.matchAll(/- name: ([\w-]+)\n\s+cases: "([^"]+)"/gu)].map(
    ([, name, cases]) => ({ name, cases }),
  );

  expect(entries.map(({ cases }) => cases).sort()).toEqual([...SPLIT_CASES].sort());
  expect(new Set(entries.map(({ name }) => name)).size).toBe(SPLIT_CASES.length);
  expect(workflow).toContain("report-dir: autobahn-reports-${{ matrix.name }}");
  expect(workflow).toContain("artifact-name: autobahn-report-${{ matrix.name }}");
  expect(workflow).toContain("fail-fast: false");
});

test("the obsolete harness files are gone", () => {
  for (const name of REMOVED) {
    expect(() => read(`../autobahn/${name}`)).toThrow();
  }
});

test("the target imports the built public package and echoes with the original opcode", () => {
  expect(target).toContain('from "ventiws"');
  expect(target).toContain('host: "127.0.0.1"');
  expect(target).toContain("perMessageDeflate: true");
  expect(target).toContain("binary: isBinary");
  expect(target).not.toContain("target-runtime");
  expect(target).not.toContain("loadEngineAddon");
  expect(target).not.toContain("ventiws-engine");
});
