import { AUTOBAHN_IMAGE } from "./docker.ts";
import { AGENT, SUMMARY_HOST_PATH } from "./paths.ts";
import { evaluateGate } from "./gate.ts";
import { probeTarget } from "./probe-echo.ts";
import type { EchoProbe } from "./probe-echo.ts";
import { executeFromReport } from "./run-from-report.ts";
import { buildSummary, writeSummary } from "./summary.ts";
import { formatSummary } from "./summary-format.ts";
import type { AutobahnSummary } from "./summary.ts";
import { reportExists, readReportCases, resetReportDirectory, runFuzzingClient } from "./suite.ts";
import { startTarget } from "./target-process.ts";
import type { TargetProcess } from "./target-process.ts";
import type { RunOptions } from "./run-options.ts";
import { USAGE, parseOptions } from "./run-options.ts";

type Execution = {
  readonly probe: EchoProbe | null;
  readonly suiteRun: boolean;
  readonly cases: ReturnType<typeof readReportCases>;
  readonly failure: string | null;
};

const IDLE: Execution = { probe: null, suiteRun: false, cases: [], failure: null };

function blockedByProbe(probe: EchoProbe, port: number, force: boolean): Execution | null {
  if (probe.echo || force) return null;

  return {
    probe,
    suiteRun: false,
    cases: [],
    failure:
      `target on port ${port} cannot echo (${probe.detail}); ` +
      "the suite would only record timeouts. Re-run with --force to capture " +
      "that evidence anyway.",
  };
}

async function measure(target: TargetProcess, options: RunOptions): Promise<Execution> {
  const probe = await probeTarget({
    port: target.ready.port,
    engine: target.ready.engine,
    inboundLimitBytes: target.ready.maxMessageBytes,
  });

  const blocked = blockedByProbe(probe, target.ready.port, options.force);

  if (blocked !== null) return blocked;

  const code = await runFuzzingClient(options.mode);

  if (!reportExists()) {
    return {
      probe,
      suiteRun: true,
      cases: [],
      failure: `wstest wrote no report (exit ${code})`,
    };
  }

  return {
    probe,
    suiteRun: true,
    cases: readReportCases(),
    failure: code === 0 ? null : `wstest exited with code ${code}`,
  };
}

async function execute(options: RunOptions): Promise<AutobahnSummary> {
  resetReportDirectory();
  let target: TargetProcess | null = null;
  let execution: Execution = IDLE;

  try {
    target = await startTarget();
    execution = await measure(target, options);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);

    execution = { ...execution, failure: detail };
  }

  if (target !== null) await target.stop();
  const gate = execution.cases.length === 0 ? null : evaluateGate(execution.cases, options.mode);

  return buildSummary({
    ok: execution.failure === null && gate !== null && gate.ok,
    mode: options.mode,
    agent: AGENT,
    image: AUTOBAHN_IMAGE,
    target: execution.probe,
    suiteRun: execution.suiteRun,
    gate,
    cases: execution.cases,
    failure: execution.failure,
  });
}

export async function main(argv: readonly string[]): Promise<number> {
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

  const summary =
    options.fromReport !== undefined ? await executeFromReport(options) : await execute(options);

  writeSummary(options.output ?? SUMMARY_HOST_PATH, summary);
  process.stdout.write(`${formatSummary(summary)}\n`);

  return summary.ok ? 0 : 1;
}

process.exitCode = await main(process.argv.slice(2));
