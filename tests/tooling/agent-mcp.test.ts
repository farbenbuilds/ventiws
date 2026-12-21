import { expect, test } from "vitest";
import { read } from "./agent-harness-fixtures";

test("project-scoped MCP configs cover Claude and Antigravity without global writes", () => {
  // SAFETY: the Claude project config is checked-in JSON with mcpServers maps.
  const claude = JSON.parse(read(".mcp.json")) as {
    mcpServers: { graphify: { command: string; args: string[] } };
  };

  expect(claude.mcpServers.graphify.command).toBe("graphify-mcp");
  expect(claude.mcpServers.graphify.args).toEqual(["graphify-out/graph.json"]);

  // SAFETY: the Antigravity workspace config is checked-in JSON with an mcpServers map.
  const antigravity = JSON.parse(read(".agents/mcp_config.json")) as {
    mcpServers: { graphify: { command: string; args: string[] } };
  };

  expect(antigravity.mcpServers.graphify.command).toBe("graphify-mcp");
  expect(antigravity.mcpServers.graphify.args).toEqual(["graphify-out/graph.json"]);

  for (const path of ["AGENT_DIRECTORY.md", "SKILL.md", "CLAUDE.md"]) {
    const source = read(path);
    expect(source, `${path} claude mcp`).toContain(".mcp.json");
    expect(source, `${path} antigravity mcp`).toContain(".agents/mcp_config.json");
    expect(source, `${path} no global mcp writes`).not.toContain("~/.gemini");
  }
});
