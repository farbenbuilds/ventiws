import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const ROOT = new URL("../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, ROOT), "utf8");

const EXPECTED = [
  ["github-actions", "/"],
  ["npm", "/"],
  ["npm", "/examples/bun-ventiws"],
  ["npm", "/examples/effect-rpc-ventiws"],
  ["npm", "/examples/express-session-ventiws"],
  ["npm", "/examples/hono-ventiws"],
  ["npm", "/examples/vanilla-ventiws"],
] as const;

type Update = { readonly ecosystem: string; readonly directory: string; readonly body: string };

function parseUpdates(source: string): Update[] {
  return source
    .split(/\n  - package-ecosystem: /)
    .slice(1)
    .map((chunk) => {
      const [head = "", ...lines] = chunk.split("\n");
      const body = lines.join("\n");
      const directory = /^\s+directory: "([^"]+)"/m.exec(body)?.[1] ?? "";

      return { ecosystem: head.replaceAll('"', "").trim(), directory, body };
    });
}

test("dependabot covers actions, the pnpm root, and every standalone example", () => {
  const source = read(".github/dependabot.yml");
  expect(source).toMatch(/^version: 2$/m);
  const updates = parseUpdates(source);
  expect(updates.map(({ ecosystem, directory }) => [ecosystem, directory])).toEqual(EXPECTED);
});

test("every dependabot entry is weekly UTC, grouped, quiet, and release-safe", () => {
  for (const { ecosystem, directory, body } of parseUpdates(read(".github/dependabot.yml"))) {
    expect(directory).not.toBe("");
    expect(body).toContain('interval: "weekly"');
    expect(body).toContain('day: "monday"');
    expect(body).toContain('time: "06:00"');
    expect(body).toContain('timezone: "Etc/UTC"');
    expect(body).toContain("open-pull-requests-limit: 5");
    expect(body).toMatch(
      /groups:\n\s+\S+:\n\s+patterns:\n\s+- "\*"\n\s+update-types:\n\s+- "minor"\n\s+- "patch"/,
    );
    const prefix = ecosystem === "github-actions" ? "ci(actions)" : "chore(deps)";
    expect(body).toContain(`prefix: "${prefix}"`);
    expect(body).toContain('assignees:\n      - "Coder-Blue"');
    expect(body).toContain(
      'labels:\n      - "enhancement"\n      - "release:skip"\n      - "dependencies"',
    );

    if (ecosystem === "npm") expect(body).toContain('      - "javascript"');
    else expect(body).not.toContain('"javascript"');
  }
});
