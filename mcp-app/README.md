# VendorAuditAI MCP App

Open the synthetic vendor review in Antigravity's side pane or full-page Plugins view. The stdio server runs the repository's TypeScript engine. The iframe uses the MCP Apps SDK and needs no network access, browser storage, API keys or backend service.

## Build and verify

Use Node 22.12 or later for Vite, npm and Python 3. Keep this package next to `frontend/`, `config/` and `e2e/`. The bundled server runs on Node 22 or later.

The browser checks reuse the repository's Playwright, axe and Chromium installation. A linked worktree can use the primary checkout's `e2e/node_modules`. To prepare a fresh checkout without that installation, run `npm ci --prefix e2e` at the repository root. Set `CHROME_PATH` to an existing Chrome or Chromium executable if the matching Playwright browser is unavailable. Verification never downloads a browser.

From the repository root, run

```sh
cd mcp-app
npm install
npm run build
npm run verify
cd ..
python3 scripts/check_confidentiality.py --no-dist
```

The build emits `dist/app.html` and `dist/server.mjs`. Vite bundles the engine, data and server dependencies. Both outputs use the repository's denylist scrubber. The verifier also scans the source and ignored artifacts directly with the Python checker.

The JSON receipt covers two real stdio sessions, the resource and tool limits, engine parity, revision persistence, approval checks, the edition warning and policy citations. A local host loads an opaque-origin `sandbox="allow-scripts"` iframe. It forwards calls to the server and runs all four tabs at 320×728, 360×800 and 1280×800 in both themes. Checks include live theme changes, remounts, control sizes, horizontal overflow, external requests, console errors and automated WCAG 2.2 AA checks with axe.

## Install in Antigravity

Use Antigravity App 2.34.0 or later for interactive views and the `agy` CLI for local installation. After the build, run these commands from `mcp-app/`.

```sh
mkdir -p plugin-template/dist
cp dist/app.html dist/server.mjs plugin-template/dist/
agy plugin validate --strict ./plugin-template
agy plugin install ./plugin-template
agy plugin list
```

The template is the plugin root. Its `mcp_config.json` starts `node` with `${PLUGIN_ROOT}/dist/server.mjs` and points `VENDORAUDIT_APP_HTML` at `${PLUGIN_ROOT}/dist/app.html`. Antigravity supplies the root. The two bundled files are sufficient at runtime.

1. In **Customizations > Installed**, confirm **VendorAuditAI** is enabled. The server appears as `vendoraudit_evidence`.
2. Open **Plugins > VendorAuditAI** in the left sidebar for the full-page view. For the side pane, choose **Overview > Plugins** in a conversation or ask the agent to call `open_vendoraudit` with `{}`.
3. On Meridian Ledger, select **Test delete Line 18**. The score changes from 54.3 to 51.4 and verified quotes drop from 30 to 29. Reopen the view, then select **Restore seed** to recover the original policy.
4. Try **Direct override** in Injection Lab, compare CMMC and SP 800-171 Rev 3 in 35 Standards, or ask `breach SLA GDPR` in Policy Q&A. The top citation is KC-04. Two of the 14 cards need review, so the app displays the engine's corrections for those cards.

## Session and tools

The process owns the selected vendor, tab, document edits, approval stamps, last probe, composer settings and last policy query. Each accepted change advances the revision once. Reading the current workspace leaves it unchanged. Views using the same server share its state. Remounting reads the current revision even when the host replays an old result. Restarting the server starts a fresh session. Unsubmitted search text and view filters are transient.

| Model tool | Behavior with empty arguments |
| --- | --- |
| `open_vendoraudit` | Resume the current workspace. A fresh process opens VP-01 at revision 1. |
| `inspect_vendor_packet` | Review the current evidence for VP-01. |
| `test_prompt_injection` | Run the default probe against a copy of VP-01. |
| `query_crosswalk_ilma` | Check DORA readiness and search for breach SLA guidance for the active vendor. |

Plain clients discover these four tools. Hosts advertising `io.modelcontextprotocol/ui` also discover `app_verify_quote`, `app_run_injection_probe`, `app_compose_crosswalk` and `app_ask_ilma` with app-only visibility. This metadata controls discovery in the host. A client with access to the underlying stdio stream can invoke helpers directly. Conversation buttons appear only when the host advertises the corresponding capabilities.

For local iteration, configure a stdio client to run `node dist/server.mjs` from this directory. The resource `ui://vendoraudit/app.html` reads the adjacent HTML on each mount unless `VENDORAUDIT_APP_HTML` points elsewhere. Rebuild the UI with `npm run build:ui` and reopen the view. If using an installed copy, refresh its files too. After server changes, rebuild both files and restart the server from **Customizations > Installed > VendorAuditAI > MCP > More actions > Restart**.
