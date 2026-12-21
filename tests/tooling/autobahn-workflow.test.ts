// The Autobahn job is the RFC 6455 gate, so its pin, inputs, and gate step are
// contract data rather than prose a reader has to compare against the harness.

import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const workflow = readFileSync(
  new URL("../../.github/workflows/autobahn.yml", import.meta.url),
  "utf8",
);

const docker = readFileSync(new URL("../autobahn/docker.ts", import.meta.url), "utf8");
const packageJson = readFileSync(new URL("../../package.json", import.meta.url), "utf8");

const ACTION = "farbenbuilds/autobahn-action@3c6e929aa9edbe4e12605ded9daabd00b5b3c90a";
const FULL_CASES = "1.* 2.* 3.* 4.* 5.* 6.* 7.* 9.* 10.* 11.* 12.* 13.*";

function expectAll(source: string, needles: readonly string[]): void {
  for (const needle of needles) expect(source).toContain(needle);
}

test("the workflow runs the SHA-pinned Autobahn action with the full selection", () => {
  expectAll(workflow, [
    `uses: ${ACTION}`,
    "server-command: node tests/autobahn/target.ts",
    "url: ws://127.0.0.1:9001",
    `cases: ${FULL_CASES}`,
    "agent: ventiws",
    "report-dir: tests/autobahn/reports",
    "fail-on: never",
  ]);
  expect(workflow).not.toMatch(/uses:\s+farbenbuilds\/autobahn-action@v/u);
  expect(workflow).toContain(`# v1.0.3`);
});

test("the workflow pins the fuzzing image to the digest the local runner uses", () => {
  const image = /export const AUTOBAHN_IMAGE =\s*"([^"]+)";/u.exec(docker)?.[1];
  expect(image).toBeDefined();
  expect(workflow).toContain(`docker-image: ${image}`);
  expect(image).toMatch(/^crossbario\/autobahn-testsuite@sha256:[0-9a-f]{64}$/u);
});

test("reporting, gating, and security survive the replacement", () => {
  expectAll(workflow, [
    "permissions:\n  contents: read",
    "summary: true",
    "annotate: true",
    "upload-artifact: true",
    "artifact-name: autobahn-report",
    "retention-days: 30",
    "node tests/autobahn/gate-cli.ts",
    "--full",
    "name: Autobahn engine gate",
    "node tests/autobahn/diff-gate-cli.ts",
    ".autobahn-watermark",
  ]);
  expect(workflow).not.toContain("contents: write");
  expect(workflow).not.toContain("secrets.");
  expect(workflow).not.toContain("AUTOBAHN_SHARDS");
  expect(workflow).not.toContain("node tests/autobahn/run.ts --full");
  expect(packageJson).toContain('"test:autobahn": "node tests/autobahn/run.ts"');
});

test("the final gate verdict uploads separately after the always-running gate", () => {
  const gate = workflow.slice(
    workflow.indexOf("- name: Apply the baseline gate"),
    workflow.indexOf("- name: Upload the gate verdict"),
  );

  const upload = workflow.slice(
    workflow.indexOf("- name: Upload the gate verdict"),
    workflow.indexOf("- name: Record the tested commit"),
  );

  expect(gate).toContain("if: always()");
  expect(gate).toContain("--output tests/autobahn/reports/gate.json");
  expectAll(upload, [
    "if: always()",
    "uses: actions/upload-artifact@v4",
    "name: autobahn-gate",
    "path: tests/autobahn/reports/gate.json",
    "if-no-files-found: error",
  ]);
  expect(upload).not.toContain("path: tests/autobahn/reports\n");
});

test("the obsolete sharded runner is gone", () => {
  expect(packageJson).not.toContain("AUTOBAHN_SHARDS");
  expect(() => readFileSync(new URL("../autobahn/shard-plan.ts", import.meta.url))).toThrow();
  expect(() => readFileSync(new URL("../autobahn/shard-reports.ts", import.meta.url))).toThrow();
});
