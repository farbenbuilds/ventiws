import { readdirSync } from "node:fs";
import { expect, test } from "vitest";
import { REMOVED_SKILLS, has, read, rosterPaths } from "./agent-harness-fixtures";
import { folderHash, frontmatterName } from "./skill-lock-fixtures";

type LockEntry = {
  readonly computedHash: string;
  readonly source: string;
  readonly skillPath: string;
  readonly commit?: string;
  readonly installMode?: string;
};

type Lockfile = { readonly version: number; readonly skills: Readonly<Record<string, LockEntry>> };

test("skill pack prunes superseded skills and pins exact upstream copies", () => {
  // SAFETY: skills-lock.json is checked-in JSON with a version and skills map.
  const lock = JSON.parse(read("skills-lock.json")) as Lockfile;
  expect(lock.version).toBe(2);

  for (const name of ["zig-0-17", "zig-tiger-style"]) {
    const entry = lock.skills[name];
    expect(entry?.source, name).toBe("zigcc/skills");
    expect(entry?.skillPath, name).toBe(`${name}/SKILL.md`);
    expect(entry?.commit, name).toMatch(/^[0-9a-f]{40}$/);
    expect(entry?.installMode, name).toBe("copy");
  }

  for (const name of REMOVED_SKILLS) {
    expect(has(`.agents/skills/${name}`), name).toBe(false);
    expect(lock.skills[name], name).toBeUndefined();
  }

  const dirs = readdirSync(".agents/skills", { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== "graphify")
    .map((entry) => entry.name);

  for (const dir of dirs) {
    const source = read(`.agents/skills/${dir}/SKILL.md`);
    const name = frontmatterName(source);
    const entry = lock.skills[name];
    expect(entry, dir).toBeDefined();
    expect(entry?.source, dir).toMatch(/^[^/\s]+\/[^/\s]+$/);
    expect(entry?.skillPath, dir).toMatch(/SKILL\.md$/);
    expect(entry?.computedHash, dir).toBe(folderHash(`.agents/skills/${dir}`));
    expect(source, `${dir} tachyon provenance`).not.toMatch(/tachyon/i);
    expect(source, `${dir} stale zig pointer`).not.toContain("zig-0.16");
  }

  expect(Object.keys(lock.skills)).toHaveLength(dirs.length);

  const scanned = [
    "AGENTS.md",
    "SKILL.md",
    "CLAUDE.md",
    "AGENT_DIRECTORY.md",
    ".codex/TEAM_WORKFLOW.md",
    ".codex/hooks.json",
    ".claude/settings.json",
    ".agents/rules/graphify.md",
    ".agents/workflows/graphify.md",
    ...rosterPaths(),
  ];

  for (const path of scanned) {
    const source = read(path);

    for (const name of REMOVED_SKILLS) {
      expect(source, `${path} references ${name}`).not.toContain(name);
    }
  }
});

test("Zig 0.17 guidance documents the current flake transition until native PR merges", () => {
  for (const path of ["AGENTS.md", "SKILL.md"]) {
    const source = read(path);
    expect(source, `${path} flake transition`).toContain("current flake");
    expect(source, `${path} native PR transition`).toContain("native PR");
  }
});
