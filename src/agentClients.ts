export const agentNames = {
  grok: "Grok Bot",
  muse: "Muse",
  claude: "Claude",
  codex: "Codex",
} as const;
export type AgentId = keyof typeof agentNames;
