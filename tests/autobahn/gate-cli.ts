#!/usr/bin/env node
/// Applies the committed baseline gate to a report the GitHub action wrote.
///
/// The action owns the container, the report files, and the artifact upload;
/// this step adds the capacity classification and baseline contract the action's
/// raw fail-on policy cannot express.
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildGateVerdict, writeGateVerdict } from "./gate-verdict.ts";
import { executeFromReport } from "./run-from-report.ts";
import { formatSummary } from "./summary-format.ts";
import { USAGE, parseOptions } from "./run-options.ts";
import type { RunOptions } from "./run-options.ts";

function appendStepSummary(text: string): void {
  const path = process.env["GITHUB_STEP_SUMMARY"];

  if (path === undefined) return;
  appendFileSync(path, `## Autobahn baseline gate\n\n\`\`\`text\n${text}\n\`\`\`\n`);
}

export async function gateMain(argv: readonly string[]): Promise<number> {
  let options: RunOptions;

  try {
    options = parseOptions(argv);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);

    process.stderr.write(`autobahn: ${detail}\n${USAGE}\n`);

    return 2;
  }

  if (options.help) {
    process.stdout.write(`${USAGE}\n`);

    return 0;
  }

  if (options.fromReport === undefined) {
    process.stderr.write(`autobahn: --from-report is required\n${USAGE}\n`);

    return 2;
  }

  const summary = await executeFromReport(options);
  const text = formatSummary(summary);

  if (options.output !== undefined) writeGateVerdict(options.output, buildGateVerdict(summary));

  process.stdout.write(`${text}\n`);
  appendStepSummary(text);

  return summary.ok ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await gateMain(process.argv.slice(2));
}
