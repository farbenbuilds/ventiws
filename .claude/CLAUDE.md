@AGENTS.md

# Claude Code Project Notes

- Agents live in `.claude/agents/`; read-only roles keep the restricted tool
  list. Graphify is loaded from `.claude/skills/graphify/` and its project MCP
  entry is `.mcp.json`; Antigravity uses `.agents/mcp_config.json` without
  global writes.
- After any update, update the wiki to stay true and up to date; check and
  synchronize affected wiki pages. No duplicate or empty edits. The reviewer
  checks wiki accuracy; the integrator owns wiki publishing only with explicit
  authorization and verifies the wiki revision. Read-only roles stay read-only.

# graphify
- **graphify** (`.claude/skills/graphify/SKILL.md`) - any input to knowledge graph. Trigger: `/graphify`
When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.
