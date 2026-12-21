import { expect, test } from "vitest";
import { ROLES, WIKI_RULE, has, pathsForRole, read } from "./agent-harness-fixtures";

const HARNESS_DOCS = [
  "AGENTS.md",
  "AGENT_DIRECTORY.md",
  "CLAUDE.md",
  ".claude/CLAUDE.md",
  ".codex/TEAM_WORKFLOW.md",
  ".agents/rules/wiki.md",
];

const EDITOR_ROLES = new Set(
  ROLES.filter((role) => !["architect", "reviewer", "refactor-auditor"].includes(role)),
);

const flat = (source: string): string => source.replace(/\s+/g, " ");

test("central guides and every harness carry the wiki upkeep rule", () => {
  for (const path of HARNESS_DOCS) {
    expect(has(path), path).toBe(true);
    const source = flat(read(path));
    expect(source, `${path} rule`).toContain(WIKI_RULE);
    expect(source, `${path} sync`).toContain("check and synchronize affected wiki pages");
    expect(source, `${path} duplicates`).toContain("No duplicate or empty edits");
    expect(source, `${path} review`).toContain("reviewer");
    expect(source, `${path} publishing`).toContain("authorization");
    expect(source, `${path} revision`).toContain("wiki revision");
  }
});

test("every role handoff states its wiki duty without widening read-only access", () => {
  for (const role of ROLES) {
    for (const path of pathsForRole(role)) {
      const source = flat(read(path));
      expect(source, `${path} rule`).toContain(WIKI_RULE);
      expect(source, `${path} duplicates`).toContain("No duplicate or empty edits");

      if (EDITOR_ROLES.has(role)) {
        expect(source, `${path} sync`).toContain("check and synchronize affected wiki pages");
      }

      if (role === "reviewer") {
        expect(source, `${path} accuracy`).toContain("wiki accuracy");
      }

      if (role === "integrator") {
        expect(source, `${path} authorization`).toContain("authorization");
        expect(source, `${path} revision`).toContain("wiki revision");
      }
    }
  }
});
