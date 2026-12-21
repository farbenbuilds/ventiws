// The Autobahn matrix must cover the full 517-case selection exactly once. Each slice has a
// unique report and artifact, and fail-fast is off so one slow slice does not hide the rest.

import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const workflow = readFileSync(
  new URL("../../.github/workflows/autobahn.yml", import.meta.url),
  "utf8",
);

// Core 301 + group 12's 90 + group 13's 126 = 517; `11.*` is folded into core so no job
// selects an empty set.
const SLICES = [
  "1.* 2.* 3.* 4.* 5.* 6.* 7.* 9.* 10.* 11.*",
  "12.*",
  "13.1.* 13.2.* 13.3.*",
  "13.4.* 13.5.* 13.6.* 13.7.*",
];

test("the matrix covers groups 1-7 and 9-13 exactly once", () => {
  const entries = [...workflow.matchAll(/- name: ([\w-]+)\n\s+cases: "([^"]+)"/gu)].map(
    ([, name, cases]) => ({ name, cases }),
  );

  expect(entries.map(({ cases }) => cases).sort()).toEqual([...SLICES].sort());
  expect(new Set(entries.map(({ name }) => name)).size).toBe(SLICES.length);
  expect(workflow).toContain("report-dir: autobahn-reports-${{ matrix.name }}");
  expect(workflow).toContain("artifact-name: autobahn-report-${{ matrix.name }}");
  expect(workflow).toContain("fail-fast: false");
});
