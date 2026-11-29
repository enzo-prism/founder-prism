import { claudeConnectorUrl } from "../claudeConnect";

// How to connect each AI app to the server, checked against each vendor's
// docs on 2026-11-28. Keep the steps short: the picker shows one app at a time.

export type ConnectClient = {
  id: string;
  name: string;
  group: "chat" | "code";
  /** A link that installs or opens a prefilled install. */
  install?: (endpoint: string) => string;
  /** Copied instead of, or as well as, a link. */
  copy?: (endpoint: string) => { text: string; label: string };
  steps: string[];
  note?: string;
  /** Prefills the test prompt in the app, where it has a documented link. */
  ask?: (prompt: string) => string;
  guide?: string;
  docs?: string;
};

const url = (endpoint: string) => ({ text: endpoint, label: "server URL" });

export const CLIENTS: ConnectClient[] = [
  {
    id: "claude",
    name: "Claude",
    group: "chat",
    install: claudeConnectorUrl,
    steps: [
      "Choose Add to Claude. Claude opens Customize → Connectors with Founder Prism filled in.",
      "Check the name and URL, then choose Add. There is no sign-in.",
      "Ask a founder question in a new chat. Claude calls Founder Prism and links each quote to its moment.",
    ],
    note: "Every plan, including Free (one custom connector). On Team and Enterprise an owner adds it under Organization settings → Connectors. Once added on the web or desktop it also works in the phone apps.",
    ask: (prompt) => "https://claude.ai/new?q=" + encodeURIComponent(prompt),
    guide: "/agents/claude",
    docs: "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp",
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    group: "chat",
    copy: url,
    steps: [
      "On chatgpt.com (web only), open Plugins and choose +, then Add custom MCP server.",
      "Name it Founder Prism and paste the server URL. Choose No authentication.",
      "Accept the notice and choose Create as a plugin. Then turn it on from the + menu in a chat.",
    ],
    note: "Which plans can add custom MCP servers is set by OpenAI and changes; check its help article. Founder Prism also provides the search and fetch tools ChatGPT uses for deep research and company knowledge.",
    ask: (prompt) => "https://chatgpt.com/?hints=search&q=" + encodeURIComponent(prompt),
    docs: "https://help.openai.com/en/articles/12584461",
  },
  {
    id: "grok",
    name: "Grok",
    group: "chat",
    copy: url,
    steps: [
      "Open grok.com/connectors and choose New Connector, then Custom.",
      "Name it Founder Prism, paste the server URL and save. Leave authentication empty.",
    ],
    note: "Works on the web and in the iOS and Android apps.",
    ask: (prompt) => "https://grok.com/?q=" + encodeURIComponent(prompt),
    docs: "https://docs.x.ai/grok/connectors",
  },
  {
    id: "perplexity",
    name: "Perplexity",
    group: "chat",
    copy: url,
    steps: [
      "In Perplexity, open Plugins, choose Add custom, then Add MCP connector.",
      "Choose Remote, paste the server URL, set authentication to None and the transport to Streamable HTTP.",
    ],
    note: "In an organization, an admin may need to allow custom connectors first.",
    ask: (prompt) => "https://www.perplexity.ai/search?q=" + encodeURIComponent(prompt),
    docs: "https://www.perplexity.ai/help-center/en/articles/13915507",
  },
  {
    id: "lechat",
    name: "Le Chat",
    group: "chat",
    copy: url,
    steps: [
      "In Le Chat, open Connectors and choose + Add Connector, then Custom MCP Connector.",
      "Name it Founder Prism and paste the server URL. Le Chat detects that no sign-in is needed.",
    ],
    note: "In an organization, adding custom connectors needs admin rights.",
    docs: "https://docs.mistral.ai/le-chat/knowledge-integrations/connectors/mcp-connectors",
  },
  {
    id: "claude-code",
    name: "Claude Code",
    group: "code",
    copy: (endpoint) => ({
      text: "claude mcp add --transport http --scope user founder-prism " + endpoint,
      label: "Claude Code command",
    }),
    steps: [
      "Run the command in a terminal. --scope user makes Founder Prism available in every project.",
      "Run /mcp in Claude Code to see it connected.",
    ],
    docs: "https://code.claude.com/docs/en/mcp",
  },
  {
    id: "codex",
    name: "Codex",
    group: "code",
    copy: (endpoint) => ({ text: "codex mcp add founder-prism --url " + endpoint, label: "Codex command" }),
    steps: [
      "Run the command in a terminal with the Codex CLI installed.",
      "Start a new Codex session and run /mcp to see its tools.",
    ],
    guide: "/agents/codex",
    docs: "https://developers.openai.com/codex/mcp/",
  },
  {
    id: "cursor",
    name: "Cursor",
    group: "code",
    install: (endpoint) =>
      "cursor://anysphere.cursor-deeplink/mcp/install?name=founder-prism&config=" +
      encodeURIComponent(btoa(JSON.stringify({ url: endpoint }))),
    steps: ["Choose Add to Cursor. Cursor opens its MCP settings with Founder Prism filled in; choose Install."],
    docs: "https://cursor.com/docs/context/mcp/install-links",
  },
  {
    id: "vscode",
    name: "VS Code",
    group: "code",
    install: (endpoint) =>
      "vscode:mcp/install?" +
      encodeURIComponent(JSON.stringify({ name: "founder-prism", type: "http", url: endpoint })),
    steps: ["Choose Add to VS Code. VS Code shows the server for review; choose Install, then use it from Copilot Chat in agent mode."],
    docs: "https://code.visualstudio.com/docs/copilot/customization/mcp-servers",
  },
  {
    id: "gemini",
    name: "Gemini CLI",
    group: "code",
    copy: (endpoint) => ({
      text: "gemini mcp add --transport http -s user founder-prism " + endpoint,
      label: "Gemini CLI command",
    }),
    steps: ["Run the command in a terminal, then /mcp in Gemini CLI lists the tools."],
    docs: "https://www.geminicli.com/docs/tools/mcp-server",
  },
  {
    id: "kiro",
    name: "Kiro",
    group: "code",
    install: (endpoint) =>
      "https://kiro.dev/launch/mcp/add?name=founder-prism&config=" +
      encodeURIComponent(JSON.stringify({ url: endpoint })),
    steps: ["Choose Add to Kiro and confirm in Kiro."],
    docs: "https://kiro.dev/docs/mcp/share/",
  },
  {
    id: "goose",
    name: "Goose",
    group: "code",
    install: (endpoint) =>
      "goose://extension?url=" +
      encodeURIComponent(endpoint) +
      "&type=streamable_http&id=founder-prism&name=" +
      encodeURIComponent("Founder Prism") +
      "&description=" +
      encodeURIComponent("Founder advice with exact quotes and timestamped video links"),
    steps: ["Choose Add to Goose and confirm the extension in Goose."],
    docs: "https://goose-docs.ai/docs/getting-started/using-extensions",
  },
  {
    id: "lmstudio",
    name: "LM Studio",
    group: "code",
    install: (endpoint) =>
      "lmstudio://add_mcp?name=founder-prism&config=" +
      btoa(JSON.stringify({ url: endpoint })).replaceAll("=", "%3D"),
    steps: ["Choose Add to LM Studio and confirm in LM Studio's MCP settings."],
    docs: "https://lmstudio.ai/docs/app/mcp/deeplink",
  },
  {
    id: "antigravity",
    name: "Antigravity",
    group: "code",
    copy: (endpoint) => ({
      text: JSON.stringify({ mcpServers: { "founder-prism": { serverUrl: endpoint } } }, null, 2),
      label: "Antigravity MCP config",
    }),
    steps: [
      "Open MCP Servers → Manage MCP Servers → View raw config (mcp_config.json).",
      "Merge the founder-prism entry above and refresh tools. No API key needed.",
    ],
  },
  {
    id: "windsurf",
    name: "Windsurf",
    group: "code",
    copy: (endpoint) => ({
      text: JSON.stringify({ mcpServers: { "founder-prism": { serverUrl: endpoint } } }, null, 2),
      label: "Windsurf MCP config",
    }),
    steps: [
      "Open Windsurf Settings → Cascade → MCP Servers → View raw config.",
      "Add the founder-prism entry above and click Refresh.",
    ],
  },
  {
    id: "raycast",
    name: "Raycast",
    group: "code",
    copy: url,
    steps: [
      "Open Raycast → Install Server (MCP) → Remote HTTP.",
      "Name it Founder Prism, paste the server URL, leave authentication blank and save.",
    ],
  },
  {
    id: "other",
    name: "Something else",
    group: "code",
    copy: url,
    steps: [
      "Add the server URL as a remote MCP server using Streamable HTTP. There is no key, header or sign-in.",
      "Apps that take JSON can use the configuration below. Zed uses \"context_servers\" with a url, and Gemini CLI settings use httpUrl.",
    ],
  },
];

export const TEST_PROMPT =
  "Use Founder Prism to answer: how do I hire my first engineers? Give me three founders' advice, each with a short quote and a link to the exact moment.";
