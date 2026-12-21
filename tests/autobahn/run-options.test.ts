// The local runner's flag parser is the whole contract between a command line and
// the gate; a typo must fail instead of silently gating the wrong selection.

import { describe, expect, it } from "vitest";
import { parseOptions } from "../autobahn/run-options.ts";

describe("local runner options", () => {
  it("parses the selection, force, help, and report path", () => {
    const defaults = parseOptions([]);
    expect(defaults).toMatchObject({ mode: "framing", force: false, help: false });
    expect(defaults.fromReport).toBeUndefined();
    expect(parseOptions(["--help"])).toMatchObject({ help: true, mode: "framing" });
    expect(parseOptions(["--full"]).mode).toBe("full");
    expect(parseOptions(["--force"]).force).toBe(true);
    expect(parseOptions(["--from-report", "/tmp/index.json"]).fromReport).toBe("/tmp/index.json");
    expect(parseOptions(["--full", "--from-report", "/tmp/index.json"]).mode).toBe("full");
    expect(parseOptions(["--output", "/tmp/gate.json"]).output).toBe("/tmp/gate.json");
  });

  const rejected: ReadonlyArray<readonly [readonly string[], string]> = [
    [["--from-report"], "no path"],
    [["--from-report", "--full"], "no path"],
    [["--output"], "no output path"],
    [["--output", "--full"], "no output path"],
    [["--shards", "4"], "obsolete shard flag"],
    [["--nope"], "unknown flag"],
  ];

  it.each(rejected)("rejects %j (%s)", (argv) => {
    expect(() => parseOptions(argv)).toThrow(RangeError);
  });
});
