# Deferred Inbox Zero plans (saved 2026-11-23)

Salem deferred these on 2026-11-23 and kept only "TickTick as a built-in integration" for now.
Two plans follow: write access for custom MCP connectors in rules (about 10-14 dev-days), and
AI-chat access to connectors plus "add this to my calendar" from chat with a suggestion chip
(about 2-4 days). Its "close out today's deploy" step was already done on 2026-11-23.

# Appendix B (deferred): write access for custom MCP connectors in rules

## Context (Appendix B)
Salem connected TickTick as a custom MCP server and wants it, and any other custom connector, usable like the built-ins: a rule such as "Actionable / To Reply / Awaiting Reply → create a TickTick task". Today that's blocked. A rule may only call write tools that a **built-in** integration lists in `ruleActionWriteTools` (`utils/ai/actions.ts:627-636`, `utils/actions/rule.validation.ts:514-535`). Custom servers never have such a list, and their tools are synced as read-only (`utils/mcp/sync-tools.ts` `buildCustomTools`). Upstream has nothing similar, so this is fork-only.

He deferred the earlier TickTick-built-in + calendar plan (kept below as the appendix, to be saved).

## How much work: about 10–14 dev-days (about 2–3 weeks), versus 1–2 days for one built-in
Built-in write tools are described by hand-written **tool specs** (`utils/mcp/tool-specs.ts:59-177`). A spec holds:
- each argument's label and control (text, select, or a picker that loads options from the server, such as Todoist projects)
- the AI fill-in prompt
- a `buildPayload` function that shapes the call

Eleven files look specs up from that fixed list. They include the rule editor (`ActionSteps.tsx:1158`), validation, risk, choose-args, rule display and the AI rule-writing schema. A custom server only gives us its tool's JSON schema (`McpTool.schema`). So the work is to **generate specs from that schema** and feed them through all 11 places as data instead of a fixed import.

Hardest parts:
1. **The spec lookup is synchronous and fixed, and it's used in browser and server code.** Custom specs must be loaded per account and passed in.
2. **Arguments:** JSON schemas vary. The MVP supports only text, enum and simple number/boolean arguments, and refuses tools whose required arguments are nested objects or arrays.
3. **Safety on an arbitrary server:** AI-filled arguments, plus no way to detect duplicates on retry (no result parser, so idempotency is skipped: `utils/integrations/idempotency.server.ts`, `executors.server.ts:12`).

## Recommended design: generated specs, per-tool opt-in
1. **Opt-in flag (S, 1 day):** new `McpTool.allowInRules Boolean @default(false)`, which is one small additive migration. I'm not reusing `isWrite`, because that flag hides a tool from the agents and the integrations list (`mcp-tools.ts:33,46`, `app/api/mcp/integrations/route.ts:27`).
   - Add an "Allow in rules" toggle beside the existing per-tool toggle in "Manage tools" (`IntegrationRow.tsx:496-545`), with a new action next to `toggleMcpToolAction` (`utils/actions/mcp.ts:157-167`).
   - Keep the flag through the delete/recreate tool sync (`sync-tools.ts:65-84`).
   - Off by default. Tools whose names look destructive (delete/remove/send) can't be opted in.
2. **Spec generation (M, 2 days):** a new `utils/mcp/custom-tool-specs.ts` builds an `IntegrationToolSpec` from `McpTool.schema`:
   - string becomes a text field with an AI prompt from the description
   - enum becomes a select
   - number/boolean values are coerced
   - `required` is respected
   - `buildPayload` passes the arguments straight through
   - an unsupported schema means the tool isn't eligible, and the toggle is disabled with the reason shown
3. **Make spec lookup data-driven (L, 3 days):** keep `getIntegrationToolSpec` for built-ins, and add a resolver that also takes the account's custom specs:
   - server side: loaded from the DB in `actions.ts`, `rule.validation.ts`, `choose-args.ts`, `rule.ts`, `mobile-rule.ts`, `risk.ts`
   - client side: the integrations route returns the opted-in tools with their schemas, and `ActionSteps.tsx`, `utils/integrations/editor.ts` and `action-item.ts` use them
4. **Execution (M, 2 days):**
   - `utils/mcp/call-tool.ts:25-51` resolves through `resolveMcpIntegration`, which applies `safeMcpFetch` (an SSRF guard) to custom servers. Its allowlist comes from DB rows with `allowInRules && isEnabled`, re-checked at run time.
   - `run-integration-action.server.ts` and `connection.server.ts` accept custom integrations.
   - Token refresh already handles custom servers (`utils/mcp/oauth.ts`).
5. **AI rule creation (M, 1.5 days):** the `createRuleActionSchema` callers (`create-rule-tool.ts:41`, `update-rule-tool.ts:89`, `prompt-to-rules.ts:53`) pass the account's custom specs. Custom tools only add to the integration and tool-name enums, not to the shared `fields.*`, so the Anthropic union limit isn't touched. Their arguments are AI-filled at run time or set in the editor.
6. **Duplicates (S–M, 1 day):** a generic result parser that takes `id` / `taskId` from the JSON result, so retries can be checked for duplicates when possible. Otherwise the rule editor shows a "retries may create duplicates" note.
7. **Tests, review, merge care (M, 2 days):**
   - spec generation from real TickTick schemas (sampled from the DB rows)
   - validation accepts an opted-in custom tool and rejects one not opted in
   - an execution test with a mocked MCP call
   - editor rendering
   - add the feature to `references/fork-features.md` so upstream merges protect it

**Rejected alternative:** a generic "custom tool + raw JSON arguments" action. It's about 4–5 days, but it has no editor fields, no AI prompts per argument and no argument validation. The model guesses argument names, which makes it the least safe way to write to an outside system. It's only worth it if scope has to shrink.

**Cheaper path for TickTick alone:** add it as a built-in (appendix section 1, about 1–2 days). Both can coexist: built-in for the tools you use daily, custom write access for everything else later.

## Safety controls
- Off by default per tool. Destructive-looking tools can't be opted in. The opt-in is re-checked when the rule runs, not only when it's saved.
- The existing plan-tier gate, the integration-action feature flag and the SSRF guard stay.
- The high-risk banner for AI-filled arguments already applies (`utils/risk.ts:189-195`). Add a confirm step when saving a rule that uses a custom write tool.
- Each run is logged in `ExecutedAction` with its arguments and result, as for the built-ins.

## Verification
- targeted vitest across `utils/mcp`, `utils/integrations`, `utils/ai/rule`, `utils/actions/rule`, and the `ActionSteps` editor tests
- local build gate
- push, then ask Salem before deploying
- browser check: opt in TickTick `create_task`, build a "To Reply → TickTick task" rule, send a test email, and see the task appear once

## Housekeeping when plan mode ends (independent of approval of the above)
- **Save the deferred plan:** copy the appendix below to `projects/inbox-zero/reports/plan-deferred-ticktick-chat-calendar-2026-11-23.md` and add a pointer line in `viadelweb-workspace/next-steps_viadelweb.md`.
- **Close out today's deploy:** run `verify.sh` for `a626e6c9c`, push `4f1d731a4` (its gate passed), and write the report, runbook entry, activity line and next-steps items. These are listed in appendix step 0.

---

# Appendix: deferred plan (TickTick built-in + chat connectors + add-to-calendar)

## Context (deferred plan)
- **Deployed today:** upstream update `a626e6c9c` went live on CT 357 at 15:07 PST. The site was down about 4.5 minutes. Read-only checks pass: health 200 from the public URL, `/login` 302 to Access, the service is active, the journal has 0 errors, and the checkout is clean. Backups: `/root/iz-backups/inboxzero-pre-a626e6c-20261123.dump` and `.env.bak-20261123-pre-a626e6c`.
- **Second merge:** one later upstream commit (`d6c6fa691`, back/forward in the desktop app) is merged locally as `4f1d731a4`. It has no overlap with the fork, and its build gate PASSED. It is not pushed yet. It rides along with the next deploy.
- **New requests from Salem:**
  1. The AI chat can't use his TickTick MCP connection. Make TickTick a built-in integration (higher priority). The question of why custom servers are invisible was lower priority.
  2. Users like Todd want to add things from an email to their Outlook calendar. Salem chose the chat command now and the button later, plus a suggestion chip "Add this to my calendar" in the chat sidebar while on the email tab.

## What the investigation found
- **The chat loads no MCP tools at all, for any connector.** The tools object in `utils/ai/assistant/chat.ts:322-376` is fixed. `createMcpToolsForAgent` (`utils/ai/mcp/mcp-tools.ts:19`) is only called for draft replies (`utils/ai/mcp/mcp-agent.ts:129`) and meeting briefs (`utils/ai/meeting-briefs/generate-briefing.ts:281`).
  - Todoist and Trello work only as rule actions. The chat can create a rule that adds a Todoist task, but it can't add a task directly.
  - This one gap is the root cause for both TickTick and custom servers.
- **Salem's TickTick is connected** as a custom server (`custom_5fe2951f…`, https://mcp.ticktick.com, active). It has more than 40 tools, all enabled, and **all stored as read-only, `delete_task` included**. Custom-server sync sets `isWrite: false` for everything (`utils/mcp/sync-tools.ts` `buildCustomTools`).
  - Wiring the chat to load tools as they are stored would let the AI delete or change tasks unasked. The built-in entry has to classify the tools explicitly.
- **The calendar write layer already exists and is tested:** `createCalendarEvent` in `utils/calendar/event-writer.ts:30`, with Microsoft and Google providers. Today it is only used by booking links.
  - Calendar OAuth scopes already include `Calendars.ReadWrite` and `calendar.events` (`utils/outlook/scopes.ts:24`, `utils/gmail/scopes.ts:27`).
  - The chat already has a read-only `getCalendarEvents` (`utils/ai/assistant/chat-calendar-tools.ts`, gated in `chat.ts:354`).
- **Chips:** the chat's suggestion chips are `CHAT_EXAMPLES` / `NewChatView` in `components/assistant-chat/chat.tsx:370-470`.
  - The mail screen sends `mailView` (`providers/ChatProvider.tsx:153,227,500`, schema `mailViewContextSchema` in `utils/ai/assistant/chat-context-validation.ts:111`, with selectedThreads).
  - That value is held in a ref, so the UI can't react to it yet.

## Plan

### 0. Close out today's deploy (records only, no server change)
- Run `verify.sh a626e6c9c9bf232c07d6030511b81aa65c351367` and push `4f1d731a4` to origin. The gate already passed. No force.
- Write the records:
  - `reports/upstream-sync-2026-11-23.md`
  - the runbook entry, which is the twelfth update. Also back-fill a missing short entry for the 2026-11-15 eleventh deploy.
  - the activity log line
  - next-steps items: a browser check of the new onboarding order, a Todoist/Trello rule created through chat, and the 5 s test timeout in `assistant-chat.server-action-boundary.test.ts`

### 1. TickTick as a built-in integration, usable from chat (about 1–2 days)
- **Registry:** add a `ticktick` entry to `MCP_INTEGRATIONS` in `utils/mcp/integrations.ts`:
  - `serverUrl: "https://mcp.ticktick.com"`, `authType: "oauth"`, dynamic client registration as the custom connection already proved
  - `allowedTools`: the read tools (`list_projects`, `get_project_with_undone_tasks`, `filter_tasks`, `get_task_by_id`, `list_undone_tasks_by_date`, `list_tags`, …)
  - a new `chatWriteTools` list: `create_task`, `batch_add_tasks`, `complete_task`, `update_task` / `batch_update_tasks`, `move_task`
  - `delete_task`, habits, focus and project-structure tools are left out
  - add a favicon/display name like the other entries
- **Chat loader:** in `utils/ai/assistant/chat.ts`, call `createMcpToolsForAgent(emailAccountId, { reservedToolNames })` and spread the read tools in. Call `cleanup()` when the stream finishes (`app/api/chat/route.ts`).
  - Built-in integrations only for now. Custom servers stay out until they can be classified (deferred, see below).
  - This also makes Notion, Linear, Todoist, etc. readable from chat when connected.
- **Writes need a confirmation card.** Each `chatWriteTools` tool is wrapped so the model's call returns a pending action. The user confirms in a card, and only then does the server call the MCP tool.
  - Reuse the shared chat pending-action confirmation path (upstream #4647, `utils/actions/assistant-chat-confirmation.ts`; card UI in `components/assistant-chat/tools.tsx`), the same way `createRule` does.
  - The card is web-only, like `bulkManageInbox`. Messaging surfaces get read tools only.
- **TickTick as a rule action (like Todoist):**
  - Set `ruleActionWriteTools: ["create_task"]` on the entry.
  - Add a tool spec for `create_task` (title from the email subject; optional project, due date and priority) in the fork's integration spec files (`utils/mcp/tool-specs.ts` and `tool-specs-messages.ts`), following the Todoist `add-tasks` spec.
  - Then rules such as "Actionable / To Reply / Awaiting Reply → add a TickTick task" can be created in the rule editor or through chat.
  - Today this is impossible. Rule writes are limited to built-ins with an approved write list (`utils/ai/actions.ts:627-636`), and custom servers never have one.
  - Tests: spec test, plus a rule-action run with a mocked MCP call (`utils/integrations/run-integration-action.server.test.ts` pattern).
- **Moving Salem's own connection:** after deploy he connects TickTick from the built-in list (one OAuth login) and removes the old custom TickTick server. I won't do a DB migration of the custom row.
- **Tests:** a registry entry test; the chat loader includes built-in read tools, excludes custom ones, and never exposes `delete_task`; a confirm path test.

### 2. "Add this to my calendar" from chat (about 1–2 days)
- **Tool:** a new `createCalendarEvent` chat tool in `utils/ai/assistant/chat-calendar-tools.ts`. It wraps `event-writer.createCalendarEvent`, takes an ISO start/end with the user's timezone (fallback `EmailAccount.timezone`), and is gated on `calendarConnection.state === "connected"` beside `getCalendarEvents`.
  - It returns a pending action. Confirming in a card creates the event, and a toast links to `eventUrl`. Same confirmation path as above.
  - The model reads the email with the existing `readEmail`, so no separate extraction step is needed.
- **No calendar connected:** the tool is absent. The capabilities text tells the user to connect a calendar on the Calendars page.
- **All-day events:** `CalendarEventWriteInput` has no all-day flag. Add one through the Microsoft (`isAllDay`) and Google (`date` instead of `dateTime`) providers. This is small but touches upstream files, so it's a merge hotspot to note in fork-features.
- **Chip:** expose a reactive `mailViewActive` / `hasOpenEmail` state from `ChatProvider` (set inside `setMailView`). When the chat is new and the user is on the mail tab with a thread selected or open, `NewChatView` shows the chip "Add this to my calendar" (Lingui `msg`, plus translations in each locale's `messages.po` via `intl:extract`).
  - Clicking it sends that text. `mailView.selectedThreads` already tells the AI which email.
- **Tests:** a tool test with a mocked `createCalendarEvent`; the chip shows only on the mail screen with an email selected.
- **Later, not now:** the one-click "Add to calendar" button with an editable pre-filled form in `MessageActionsMenu.tsx`, about 3–5 days. Goes to next-steps.

### 3. Deferred: custom MCP servers in chat
The root cause is fixed by step 1's loader. The remaining issue is safety: custom tools have no read/write classification. Later option: include custom-server tools in chat only when the server annotated them `readOnlyHint` (store that flag at sync), and treat all others as needing confirmation. Goes to next-steps, not built now.

### Execution
- Delegate the build to executor agents (sonnet), one for TickTick and the chat loader and one for calendar plus the chip, since they touch different files. The shared confirmation path is coordinated first.
- One separate code review pass, then one fix pass.
- Commits are Salem Aziel / noreply with no AI attribution.

## Verification
- Targeted vitest: `utils/mcp`, `utils/ai/mcp`, `utils/ai/assistant`, `utils/calendar`, `components/assistant-chat`, plus the new tests.
- Local build gate passes (`local-build-gate.sh`).
- Push, then **ask Salem before deploying**, after the same "is anyone using it" check.
- After deploy, run `verify.sh`. Then browser checks for Salem:
  - connect built-in TickTick
  - ask the chat "what's due today in TickTick", then "add a task …", confirm the card, and check the task appears in TickTick
  - open an email, see the chip, click it, confirm, and check the event appears in Outlook/Google calendar at the right time
