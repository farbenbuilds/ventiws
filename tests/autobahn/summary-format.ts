import { KNOWN_FAILURES } from "./baseline.ts";
import { INBOUND_LIMIT_BYTES, MODE_COUNTS } from "./expected-cases.ts";
import type { GateCounts } from "./gate.ts";
import type { AutobahnSummary } from "./summary.ts";

function describeCounts(counts: GateCounts, mode: "framing" | "full"): readonly string[] {
  const expected = MODE_COUNTS[mode];

  return [
    `cases      ${counts.total} (expected ${expected.total})`,
    `passed     ${counts.passed} of ${expected.evaluated} evaluated`,
    `failed     ${counts.failed}`,
    `capacity   ${counts.capacity} of ${expected.capacity} above ${INBOUND_LIMIT_BYTES} bytes`,
    `non-strict ${counts.nonStrict}`,
  ];
}

export function formatSummary(summary: AutobahnSummary): string {
  const lines: string[] = ["autobahn: report gate"];
  lines.push(
    `mode       ${summary.mode}${summary.mode === "framing" ? " (deflate groups omitted)" : ""}`,
  );

  if (summary.target !== null) {
    lines.push(
      `target     port ${summary.target.port} engine ${summary.target.engine} echo ${String(summary.target.echo)}`,
    );
  }

  if (summary.failure !== null) lines.push(`blocked    ${summary.failure}`);

  if (!summary.suiteRun) lines.push("suite      not run");

  if (summary.counts !== null) lines.push(...describeCounts(summary.counts, summary.mode));
  lines.push(
    `baseline   ${KNOWN_FAILURES.size} known failures across ${KNOWN_FAILURES.groups.length} groups`,
  );

  if (summary.staleBaseline.length > 0)
    lines.push(`stale      ${summary.staleBaseline.join(", ")}`);

  if (summary.fixed.length > 0) lines.push(`fixed      ${summary.fixed.join(", ")}`);

  for (const group of KNOWN_FAILURES.groups) {
    lines.push(
      `  group ${group.group.padEnd(3)} ${String(group.count).padStart(3)} cases  ${group.reason}`,
    );
  }

  for (const violation of summary.violations)
    lines.push(`  [${violation.kind}] ${violation.detail}`);
  lines.push(`result     ${summary.ok ? "PASS" : "FAIL"}`);

  return lines.join("\n");
}
