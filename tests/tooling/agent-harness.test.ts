import { spawnSync } from "node:child_process";
import { expect, test } from "vitest";
import {
  GRAPH_FILES,
  READ_ONLY,
  REFERENCES,
  ROLES,
  SPECIALISTS,
  has,
  read,
} from "./agent-harness-fixtures";

test("all four harnesses define the same ten roles with read-only and graph rules", () => {
  for (const role of ROLES) {
    const opencode = read(`.opencode/agents/${role}.md`);
    const codex = read(`.codex/agents/${role}.toml`);
    const claude = read(`.claude/agents/${role}.md`);
    const agents = read(`.agents/agents/${role}.md`);

    for (const [surface, source] of [
      ["opencode", opencode],
      ["codex", codex],
      ["claude", claude],
      ["agents", agents],
    ]) {
      expect(source, `${surface}:${role} graph`).toContain("graphify query");
      expect(source, `${surface}:${role} affected`).toContain("graphify affected");
      expect(source, `${surface}:${role} workflow`).toContain(
        "architect -> developer -> reviewer -> integrator",
      );
      expect(source, `${surface}:${role} red`).toContain("RED");
      expect(source, `${surface}:${role} green`).toContain("GREEN");
      expect(source, `${surface}:${role} regression`).toContain("failing regression test");
      expect(source, `${surface}:${role} agents`).toContain("AGENTS.md");
    }

    expect(codex).toContain(`name = "${role}"`);
    expect(claude).toContain("model: inherit");
    expect(claude).toMatch(/skills:\s*\n\s*- graphify/);
    expect(agents).toContain(`name: ${role}`);
    expect(agents).toContain("skills/graphify");

    if (READ_ONLY.has(role)) {
      expect(opencode, `${role} opencode read-only`).toMatch(/permission:\s*\n\s*edit: deny/);
      expect(codex, `${role} codex read-only`).toContain('sandbox_mode = "read-only"');
      expect(claude, `${role} claude read-only`).toContain("tools: Read, Grep, Glob, Bash");
      expect(agents, `${role} agents read-only`).toMatch(/tools:\s*\n\s*- view_file/);
      expect(agents, `${role} agents no write`).not.toMatch(/write_file|edit_file/);
    } else {
      expect(codex, `${role} codex writable`).toContain('sandbox_mode = "workspace-write"');
      expect(opencode, `${role} opencode writable`).not.toContain("edit: deny");
    }
  }

  for (const role of SPECIALISTS) {
    const source = read(`.opencode/agents/${role}.md`);
    expect(source, role).toContain("CODING_CONVENTION.md");
    expect(source, role).not.toContain("Core Directives (Prime Directives)");
  }
});

test("root docs own the map, graphify parity, and pruned skill catalog", () => {
  const directory = read("AGENT_DIRECTORY.md");
  const agents = read("AGENTS.md");
  const claude = read("CLAUDE.md");
  const skill = read("SKILL.md");

  for (const role of ROLES) expect(directory, role).toContain(`\`${role}\``);

  for (const tool of [
    "OpenCode",
    "Codex",
    "Claude",
    "Antigravity",
    "graphify query",
    "RED",
    "GREEN",
  ]) {
    expect(directory, tool).toContain(tool);
  }

  expect(directory).toContain("architect -> developer -> reviewer -> integrator");
  expect(claude).toContain("@AGENTS.md");
  expect(claude).toContain("graphify query");

  for (const token of [
    "OpenCode",
    "Codex",
    "Claude",
    "Antigravity",
    "AGENT_DIRECTORY.md",
    "SKILL.md",
    "graphify query",
    "test-driven-development",
    "CODING_CONVENTION.md",
  ]) {
    expect(agents, token).toContain(token);
  }

  for (const name of [
    "zig-0-17",
    "zig-tiger-style",
    "improve-codebase-architecture",
    "thermo-nuclear-code-quality-review",
    "typescript-expert",
    "tsdown",
    "install-anti-slop",
    "test-driven-development",
  ]) {
    expect(skill, name).toContain(name);
  }
});

test("graphify integrations cover all four harnesses with matching versions", () => {
  for (const path of GRAPH_FILES) expect(has(path), path).toBe(true);

  const versions = [".opencode", ".codex", ".claude", ".agents"].map((surface) =>
    read(`${surface}/skills/graphify/.graphify_version`).trim(),
  );

  expect(new Set(versions).size).toBe(1);

  for (const surface of [".opencode", ".codex", ".claude", ".agents"]) {
    for (const reference of REFERENCES) {
      expect(has(`${surface}/skills/graphify/references/${reference}.md`), reference).toBe(true);
    }
  }

  // SAFETY: opencode.json is checked-in JSON with the graphify MCP server entry.
  const config = JSON.parse(read(".opencode/opencode.json")) as {
    mcp: { servers: { graphify: { command: string[] } } };
  };

  expect(config.mcp.servers.graphify.command).toEqual(["graphify-mcp", "graphify-out/graph.json"]);
  const codexConfig = read(".codex/config.toml");
  expect(codexConfig).toContain("[mcp_servers.graphify]");
  expect(codexConfig).toContain("multi_agent = true");
  expect(read(".codex/hooks.json")).toContain("graphify hook-check");
  expect(read(".claude/settings.json")).toContain("graphify hook-guard search");
  expect(read(".claude/settings.json")).toContain("graphify hook-guard read");
  expect(read(".opencode/plugins/graphify.js")).toContain("graphify");
  expect(read(".agents/rules/graphify.md")).toContain("graphify query");
  expect(read(".agents/workflows/graphify.md")).toContain("graphify");
  expect(read(".codex/TEAM_WORKFLOW.md")).toContain("graphify query");
  const check = spawnSync("sh", ["scripts/check_graphify_integrations.sh"], { encoding: "utf8" });
  expect(check.status, `${check.stdout}${check.stderr}`).toBe(0);
});
