import type { SuiteMode } from "./expected-cases.ts";

/// How much of the suite a run selects, and whether a target that cannot echo
/// is still measured.
export type RunOptions = {
  readonly help: boolean;
  readonly force: boolean;
  readonly mode: SuiteMode;
  /// An existing `servers/index.json` to gate instead of running the suite.
  ///
  /// Generation needs the digest-pinned fuzzing client, which is a frozen Python 2.7
  /// image and therefore a Docker-capable host. Evaluation needs nothing: the gate
  /// takes a case list and nothing else, so a report can be gated anywhere.
  readonly fromReport: string | undefined;
  /// Where to write a machine-readable summary or gate verdict.
  readonly output: string | undefined;
};

export const USAGE = [
  "usage: node tests/autobahn/run.ts [--full] [--force]",
  "       node tests/autobahn/run.ts [--full] --from-report PATH",
  "",
  "Starts tests/autobahn/target.ts, measures whether it can echo, and runs the",
  "digest-pinned Autobahn fuzzing client against it. The report and a",
  "machine-readable summary are written on every exit path.",
  "",
  "  --full      select all 517 cases, including the per-message-deflate groups.",
  "              The default, framing, omits those two groups, which are 216 of",
  "              the 517, for a faster run.",
  "  --force     run the fuzzing client even when the probe shows the target",
  "              cannot echo, so a failing run still captures suite evidence",
  "",
  "  --from-report PATH",
  "              gate an existing servers/index.json instead of running the suite.",
  "              Needs no container, no target, and no network: the gate is a pure",
  "              function of the report, so this is how a baseline is re-recorded and",
  "              how a gate change is tested locally. The report must come from the",
  "              digest-pinned client, since the case set is only meaningful against",
  "              that exact image.",
  "",
  "  --output PATH",
  "              write the machine-readable summary or gate verdict to PATH.",
].join("\n");

/// Parses argv into the local runner's options.
export function parseOptions(argv: readonly string[]): RunOptions {
  const flags = new Set(argv);
  const reportIndex = argv.indexOf("--from-report");
  const outputIndex = argv.indexOf("--output");

  for (const arg of argv) {
    if (isFlagValue(argv, "--from-report", reportIndex, arg)) continue;

    if (isFlagValue(argv, "--output", outputIndex, arg)) continue;

    if (!FLAGS.has(arg)) throw new RangeError(`unknown argument ${arg}; run with --help`);
  }

  const mode: SuiteMode = flags.has("--full") ? "full" : "framing";

  return {
    help: flags.has("--help"),
    force: flags.has("--force"),
    mode,
    fromReport: reportIndex === -1 ? undefined : requiredValue(argv, "--from-report", reportIndex),
    output: outputIndex === -1 ? undefined : requiredValue(argv, "--output", outputIndex),
  };
}

const FLAGS: ReadonlySet<string> = new Set([
  "--force",
  "--help",
  "--full",
  "--from-report",
  "--output",
]);

/// True for the value that follows a flag, so a bare word in argv is not rejected as
/// an unknown flag.
function isFlagValue(argv: readonly string[], flag: string, index: number, arg: string): boolean {
  return index !== -1 && index + 1 < argv.length && argv[index + 1] === arg && argv[index] === flag;
}

/// A flag present with no value is an error rather than a default, because a typo
/// that silently became the default would gate the wrong report, or none.
function requiredValue(argv: readonly string[], flag: string, index: number): string {
  const value = argv[index + 1];

  if (value === undefined || value.startsWith("--")) {
    throw new RangeError(`${flag} expects a path, got no value`);
  }

  return value;
}
