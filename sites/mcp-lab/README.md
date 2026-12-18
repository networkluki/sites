# MCP lab

An interactive page that shows how AI assistants talk to tools with the **Model Context Protocol (MCP)**. It lists every JSON-RPC 2.0 message between a client and a server.

## What you can do

- **Step through a session:**
  1. `initialize`, then the `notifications/initialized` notification.
  2. `tools/list` and `tools/call`.
  3. `resources/list` and `resources/read`.
  4. `prompts/list` and `prompts/get`.
- **Trigger errors:** an unknown tool, or arguments that break the JSON Schema (both JSON-RPC −32602). A call before the handshake gives −32002.
- **Call the tools yourself:** edit the arguments as JSON, and see the result the AI would get.
- **Connect to a real server:** give the address of a remote MCP server that uses Streamable HTTP and allows CORS (for example `nqu97-mcp` on Cloudflare Workers). An access key is optional. The page then sends real `POST` requests, handles JSON and SSE answers, and shows images the tools return.

## Voice control

Where the browser supports the Web Speech API, you can say commands in Swedish or English, such as "steg ett", "lista verktyg", "spela upp allt", "list tools" or "start over". They are matched against the steps; å, ä and ö are normalised before matching.

## How it works

- **Demo server:** about 100 lines of JavaScript in `script.js` that run in the page. It has five tools (calculator and unit converter from Clauder's `engine.js`, subnet calculator, dice, Swedish holidays), two resources and one prompt. It checks the argument schema the same way a real server does.
- **Remote mode:** a minimal MCP client over `fetch`. It sends the `MCP-Protocol-Version` header, and `Mcp-Session-Id` for servers that keep sessions.
- **Safety:** everything a server sends is escaped before it is shown. Images are only shown as base64 PNG, JPEG, GIF or WebP. A Content-Security-Policy allows scripts only from the site itself.

SV/EN and light/dark mode.
