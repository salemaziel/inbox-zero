# Inbox Zero upstream sync, 2026-11-23

**Result:** live on CT 357 at `a626e6c9c`. `/api/health` returns 200 inside the CT and publicly, public `/login` returns 302 to Cloudflare Access, the service is active, migrations are up to date and both AI subscription logins are connected. `verify.sh` printed FAIL on one line only: 19 journal error lines. These are a known Outlook error that was already happening before the deploy (see Verification).
**Downtime:** about 4.5 minutes (15:03:02 to 15:07:35 PST, 23:03 to 23:07 UTC). The server build passed first time. The *local* build gate failed once first (a type error from the merge), and that was fixed before anything was pushed.

## How the deployed branch was identified
- Runbook says CT 357 builds from `salem/deps`.
- Before changing anything: local `HEAD`, `origin/salem/deps` and the CT checkout were all `a202d2801`; CT checkout clean (preflight.sh, re-checked just before deploy).

## Range merged
- `upstream/main` `cf30228a7..254c80d5c` (46 commits) merged into `salem/deps`. Highlights:
  - **Onboarding redesign (#4657):** Welcome screen and product tour come first, then the "what do you want" question, then the survey (skipped on self-hosted), then AI setup. The team-invite step is gone.
  - **Rule creation:** the create-rule schema stays under Anthropic's 16-union limit (#4666), and an AI-picked zero-minute delay now means no delay (#4664).
  - **Outlook:** forwarded mail keeps every To and Cc in the header (#4483), non-advancing pagination loops are stopped (`fcb50238b`), message batches are fetched with bounded concurrency (#4371), and folder sync recovers from a stale checkpoint.
  - **Chat:** chat history replay fix (#4673); consecutive messages are merged so some models don't error (dd3117890); one shared confirmation path for chat pending actions (#4647); working steps collapse and messages sent mid-reply are queued (#4654).
  - **Mail:** split inbox "All" view changes (#4659, #4660), CSV attachment preview (#4677), and Slack public channels as notification targets (#4667).
  - **Security:** nodemailer upgraded to 10.4.1 (#4589).
  - Plus desktop-app-only changes, stats fixes, and more meeting-brief and Gmail quota handling.
- Merge commit `cae0b1d25`, plus type fix `a626e6c9c`. Authored and committed as Salem Aziel `<51006863+salemaziel@users.noreply.github.com>`, no AI attribution.
- Pushed to origin as `a202d2801..a626e6c9c`. Not forced.
- **Second merge, not deployed:** one later upstream commit, `d6c6fa691` (back/forward through opened emails in the desktop app, #4682), merged as `4f1d731a4`. No overlap with fork files and no migration/env/cron changes. Shortcut tests 49/49, local build gate PASS. It rides with the next deploy.

## Conflicts
Twelve files. In each case the fork's behaviour was kept on top of upstream's new structure.
1. `utils/llms/model.ts`: kept the fork's user model choice / reasoning effort imports and upstream's `coalesceConsecutiveMessagesMiddleware`.
2. `utils/outlook/mail.ts`: kept the fork's recipient helpers and added upstream's `formatRecipientsList` import.
3. `app/api/chat/route.ts`: kept the fork's safe stream error text and upstream's `convertChatHistoryToModelMessages`.
4. `utils/rule/mobile-rule.ts`: kept the fork structure (a rule needing editor picks is saved disabled) and switched to `delayInMinutes: action.delayInMinutes || null`.
5. `utils/rule/mobile-rule.test.ts`: kept the 3 fork tests and upstream's zero-delay test.
6. `utils/ai/rule/create-rule-schema.ts`:
   - uses the fork's integration tool specs, with upstream's `omittable()` wrappers
   - the fork's `integrationName`/`integrationToolName` also moved from `.nullish()` to `omittable()`, so they don't add unions
7. `utils/actions/assistant-chat-confirmation.ts`: upstream's shared `persistConfirmedRule`, plus the fork's Todoist/Trello setup message.
   - **Post-merge fix `a626e6c9c`:** this function now returns from two places, so the fork's conditional spread made TypeScript infer `message` as `{}`, which broke `components/assistant-chat/tools.tsx:1026` in the build. The fix returns `message: setupMessage ?? undefined`. Six related test files (75 tests) pass.
8. `onboarding/onboardingFlow.ts`: upstream's new order with the fork's "Connect your AI account" step added at the start of the AI setup steps. The fork's hide-when-AI-settings-disabled filter and old numeric-link fallback are kept. The unused `isOptionalOnboardingStep` was removed.
9. `onboarding/OnboardingContent.tsx`: the step map has upstream's email-app step and the fork's Connect AI step. The team step is dropped, and the fork's generic skip handler is kept.
10. `onboarding/onboardingFlow.test.ts`: rebuilt from upstream's version, plus fork tests:
    - Connect AI comes before the AI setup steps
    - it's hidden when AI settings are disabled
    - it's left out for mail-client-only users
    - the legacy numeric link fallback still works
11. `__tests__/playwright/emulated/onboarding/background-scans.spec.ts`: took upstream's version, because Connect AI is no longer on those paths.
12. `__tests__/playwright/emulated/onboarding/control-onboarding.spec.ts`: the Connect AI step is passed before the labels step.

Clean merges also read: `app/api/user/me/route.ts` (fork decision fields intact; upstream added `premiumChecksBypassed`) and `rule.validation.ts` (`delayInMinutesLlmSchema` lost `.nullish()`; used only by create-rule-schema).

Fork features checked: integration rule actions (Todoist/Trello), the Jev/TypeSafe decision model, AI subscription logins, and the Connect AI onboarding step. All are intact, and both subscription logins are connected after deploy.

## Behaviour changes users or the AI will notice
- **AI-facing:** the create-rule tool schema now uses omittable fields (same meaning, fewer unions). Chat history is replayed differently and consecutive same-role messages are merged.
- **Users:** the new onboarding order (Welcome → tour → intent → survey on hosted only → Connect AI → labels → …), the team step removed, split inbox "All" controls, CSV previews, and full To/Cc kept on Outlook forwards.
- Billing/premium bypass flag for native apps: no effect on this self-hosted copy.

## Tests and checks
- Targeted tests: 2,511 of 2,512 passed (165 of 166 files). The one failure is `utils/actions/assistant-chat.server-action-boundary.test.ts`, which times out at the default 5 s because its dynamic import takes 5–11 s. It passes with `--testTimeout=60000`, so this is timing, not behaviour. After the type fix, the 6 chat-confirmation test files passed (75 tests).
- Local build gate:
  - first run FAIL (type error above)
  - after the fix, PASS (compile about 69 s, TypeScript 5.1 min)
- CT build: `BUILD-EXIT=0`.

## Usage check before deploy (Salem asked: deploy only if nobody is using it)
At 23:01 UTC:
- 0 open connections to the app
- 0 chat messages in 15 minutes
- the only requests since 22:45 were scheduled background jobs (meeting briefs, sender-pattern analysis, Outlook notifications, follow-up reminders)
- one login session last refreshed at 22:49

Judged idle, and deployed.

## Migrations
None applied. `prisma migrate status`: up to date.
- Backup taken before: `/root/iz-backups/inboxzero-pre-a626e6c-20261123.dump` inside CT 357 (109 table-data entries).

## .env
- No new variables needed.
- Backup: `apps/web/.env.bak-20261123-pre-a626e6c`.

## Cron
- No new cron routes.

## Deploy timeline (PST; CT is on UTC)
1. 15:03:02: script started in tmux `iz-deploy-a626e6c`. DB dump and `.env` backup OK, web stopped.
2. 15:07:35: web started (`BUILD-EXIT=0`, `login=200`). 15:07:53: script `done`. Memory back at 8192.

## Verification output
```
PASS public /api/health: 200
PASS public /login: 302
PASS public /login redirect -> Cloudflare Access
PASS inside /api/health: 200
PASS inside /login: 200
PASS service: active
INFO active since (UTC): Mon 2026-11-23 23:07:35 UTC; journal lines since: 30827
FAIL journal error lines since restart (stats keys + known Jev fallback excluded): got '19', want '0'
            4   "error": "The specified object was not found in the store., The store ID provided isn't an ID of an item.",
            2 [outlook/webhook]: Non-retryable error encountered {
            2 [outlook/webhook]: Email provider operation failed {
            2   "code": "ErrorItemNotFound",
PASS CT checkout commit: a626e6c9c9bf232c07d6030511b81aa65c351367
PASS CT tracked changes: 0
PASS prisma migrate status up to date: 1
INFO leftover inbox-zero-cli-run folders: 0
INFO CT memory: 8192 (expect 8192)
INFO AI subscription logins: codex-cli:connected claude-code:connected
PASS codex-cli login connected
PASS claude-code login connected
VERIFY: FAIL
```
The 19 lines are 2 events, both Outlook `ErrorItemNotFound`: a notification arrived for a message that was moved or deleted before it was fetched. This isn't caused by the deploy. The same error appeared 8 times in the 4 hours before the deploy (19:07–23:03 UTC) and 2 times after. `verify.sh` could learn to exclude it, as it already does for the Jev fallback.

## Left open
- Browser checks for Salem:
  - run through the new onboarding order once
  - create a Todoist or Trello rule through chat and confirm the setup message still shows
- The `assistant-chat.server-action-boundary.test.ts` default-timeout failure (timing only).
- `4f1d731a4` (desktop back/forward) is merged and its gate passed, but it isn't deployed. It goes with the TickTick built-in change.
- The 2026-11-15 deploy (`a202d2801`) had a report but no runbook entry. It was back-filled in the runbook today.

---

## Second deploy, same day: `a626e6c9c` → `ccdf57dfa` (TickTick built-in + desktop back/forward)
**Result:** live, `VERIFY: PASS` on every line, including 0 journal errors since the 01:45:15 UTC restart.
**Downtime:** about 3 minutes (17:42:05 to 17:45:15 PST).
- **Contents:**
  - `4f1d731a4`: merge of upstream `d6c6fa691`, back/forward through opened emails in the desktop app (#4682). No overlap with fork files.
  - `ccdf57dfa`: **TickTick as a built-in integration.**
    - `ticktick` entry in `utils/mcp/integrations.ts` (https://mcp.ticktick.com, OAuth, read tools `list_projects`, `filter_tasks`, `get_task_by_id`, `get_project_with_undone_tasks`, `list_undone_tasks_by_date`, rule write tool `create_task`)
    - "Add TickTick task" rule action spec in `utils/mcp/tool-specs.ts`: title, description, project picker, due date, priority
    - translations in all 12 locales
- **Design note:** TickTick reuses Todoist's arg keys (`content` = title, `description`, `dueString`), so the AI rule schema stays under Anthropic's 24-optional-field limit. Now 22/24 for Microsoft and 21/24 for Google; only `priority` is new. Added to `fork-features.md`.
- **Review:** one separate review (no blocking defects), then one fix pass: key reuse, tolerant select values, extra project-list shapes, and more tests. Targeted tests 58 files / 1,071 passed. Local build gate PASS.
- **Known limit:** an AI-filled due date can land a day off for evening emails, because the arg-filling prompt only gets the email's UTC date, not the user's time zone. This is shared with Todoist and was left alone.
- **Unconfirmed:** the shape of TickTick's `list_projects` response. The parser accepts several shapes. If the project picker only shows "Inbox", that's the cause.
- **Usage check:** the only activity was Salem's own account (mail app sync from 17:34). Salem said to wait until it finished. Deploy started after 5 quiet minutes.
- **Backups:** `/root/iz-backups/inboxzero-pre-ccdf57d-20261123.dump` (109 table-data entries), `.env.bak-20261123-pre-ccdf57d`. No migrations, no `.env` keys, no cron changes.
