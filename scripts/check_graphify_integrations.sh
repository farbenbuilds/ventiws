#!/usr/bin/env sh

set -eu

fail() {
    echo "graphify integration check failed: $*" >&2
    exit 1
}

required="
.opencode/skills/graphify/SKILL.md
.opencode/plugins/graphify.js
.codex/skills/graphify/SKILL.md
.codex/hooks.json
.claude/skills/graphify/SKILL.md
.claude/settings.json
.claude/CLAUDE.md
.agents/skills/graphify/SKILL.md
.agents/rules/graphify.md
.agents/rules/wiki.md
.agents/workflows/graphify.md
.mcp.json
.agents/mcp_config.json
"
for path in $required; do
    [ -f "$path" ] || fail "missing $path"
done

version=$(cat .opencode/skills/graphify/.graphify_version)
for path in .codex .claude .agents; do
    other=$(cat "$path/skills/graphify/.graphify_version")
    [ "$other" = "$version" ] || fail "$path graphify version $other does not match $version"
done

for path in .opencode .codex .claude .agents; do
    for reference in add-watch exports extraction-spec github-and-merge hooks query transcribe update; do
        [ -f "$path/skills/graphify/references/$reference.md" ] || fail "missing $path/skills/graphify/references/$reference.md"
    done
done

grep -q 'hook-guard search' .claude/settings.json || fail '.claude/settings.json has no graphify search hook'
grep -q 'hook-guard read' .claude/settings.json || fail '.claude/settings.json has no graphify read hook'
grep -q 'hook-check' .codex/hooks.json || fail '.codex/hooks.json has no graphify hook'
grep -q 'graphify query' .agents/rules/graphify.md || fail '.agents/rules/graphify.md lacks the graphify query rule'
grep -q 'graphify' .opencode/plugins/graphify.js || fail '.opencode/plugins/graphify.js lacks the graphify reminder'
grep -q 'mcp_servers.graphify' .codex/config.toml || fail '.codex/config.toml lacks graphify MCP config'
grep -q 'multi_agent = true' .codex/config.toml || fail '.codex/config.toml lacks multi_agent'
grep -q 'graphify-out/graph.json' .opencode/opencode.json || fail '.opencode/opencode.json lacks graphify MCP config'
grep -q 'graphify-out/graph.json' .mcp.json || fail '.mcp.json lacks graphify MCP config'
grep -q 'graphify-out/graph.json' .agents/mcp_config.json || fail '.agents/mcp_config.json lacks graphify MCP config'

for path in AGENT_DIRECTORY.md SKILL.md CLAUDE.md; do
    grep -q '.mcp.json' "$path" || fail "$path lacks the Claude MCP project config"
    grep -q '.agents/mcp_config.json' "$path" || fail "$path lacks the Antigravity workspace MCP config"
    if grep -q '~/.gemini' "$path"; then
        fail "$path writes user-global Antigravity config"
    fi
done

for path in .agents/agents/*.md; do
    grep -q 'skills/graphify' "$path" || fail "$path does not load skills/graphify"
done

for path in .agents/agents/*.md .opencode/agents/*.md .codex/agents/*.toml .claude/agents/*.md; do
    grep -q 'graphify affected' "$path" || fail "$path lacks the graph-first rule"
    grep -q 'RED' "$path" || fail "$path lacks RED test-first evidence"
    grep -q 'GREEN' "$path" || fail "$path lacks GREEN test-first evidence"
    grep -q 'No duplicate or empty edits' "$path" || fail "$path lacks the wiki edit rule"
done

for path in AGENTS.md AGENT_DIRECTORY.md CLAUDE.md .claude/CLAUDE.md .codex/TEAM_WORKFLOW.md .agents/rules/wiki.md; do
    flat=$(tr '\n' ' ' < "$path" | tr -s ' ')
    printf '%s' "$flat" | grep -qi 'update the wiki to stay true and up to date' || fail "$path lacks the wiki upkeep rule"
    printf '%s' "$flat" | grep -qi 'check and synchronize affected wiki pages' || fail "$path lacks wiki synchronization"
    printf '%s' "$flat" | grep -qi 'wiki revision' || fail "$path lacks wiki revision verification"
done

for path in AGENTS.md CLAUDE.md .codex/TEAM_WORKFLOW.md; do
    grep -q 'graphify query' "$path" || fail "$path lacks the graphify query rule"
done

echo "Graphify integrations verified for OpenCode, Codex, Claude Code, and Google Antigravity with project-scoped MCP."
