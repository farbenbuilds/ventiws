// The perf history job is the one workflow that writes a branch, which is a publishing
// concern: it must stay limited to trusted `main` runs.

import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

const PERF = readFileSync(new URL("../../.github/workflows/perf.yml", import.meta.url), "utf8");
const PUBLISH_HISTORY = PERF.split(/\n {2}(?=publish-history:)/)[1] ?? "";

const COMPARE_JOB =
  PERF.split(/\n {2}(?=echo-throughput:)/)[1]?.split(/\n {2}(?=publish-history:)/)[0] ?? "";

function expectAll(source: string, needles: readonly string[]): void {
  for (const needle of needles) expect(source).toContain(needle);
}

test("only the trusted history job receives write permission and publishes as the bot", () => {
  expect(PERF).toMatch(/permissions:\n {2}contents: read/);
  expect(PUBLISH_HISTORY).toMatch(/permissions:\n {6}contents: write/);
  expect(COMPARE_JOB).not.toContain("contents: write");
  expectAll(PUBLISH_HISTORY, [
    "github.event_name != 'pull_request'",
    "refs/heads/main",
    "github-actions[bot]",
    "41898282+github-actions[bot]@users.noreply.github.com",
    "git -C history push origin HEAD:benchmark-data",
  ]);

  for (const path of [
    "bench/contracts/echo_throughput_v2.env",
    "bench/contracts/echo_throughput_v2.schema.json",
    "bench/contracts/CONTRACT-v2.md",
    "scripts/publish-bench-history.mjs",
  ]) {
    expect(existsSync(new URL(path, new URL("../../", import.meta.url)))).toBe(true);
    expect(PERF).toContain(path);
  }

  expectAll(PERF, ["name: echo-throughput", "schedule:", "cron:", "run: pnpm run bench"]);
  expect(PERF).not.toMatch(/pnpm run bench --gate/);
});
