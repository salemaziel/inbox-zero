# Inbox Zero upstream sync, 2026-11-15

**Result:** live on CT 357 at `a202d2801`. `/api/health` returns 200 inside the CT and publicly, and public `/login` returns 302 to Cloudflare Access. The journal has had no errors since the restart.
**Downtime:** about 4 minutes (18:22:31 to 18:26:22 PST, which is 02:22 to 02:26 UTC on 2026-11-16). The build passed first time.

## How the deployed branch was identified
- Same as the 2026-11-14 sync: the runbook (`/home/pc/proxmox-agents-vdw/notes/inbox-zero-ct-2026-10-23.md`) says CT 357 builds from `salem/deps`.
- Before changing anything: local `HEAD`, `origin/salem/deps` and the CT checkout were all `66824de13`, and the CT checkout was clean on branch `salem/deps`.
- The CT was reached as `ssh prox-vdw`, then `pct exec 357`.

## Range merged
- `upstream/main` `93fd893e9..cf30228a7` (6 commits, 75 files, mostly translation files) merged into `salem/deps`.
  - Assistant chat can now delete drafts after the user confirms (the confirm card is shared with the trash-emails card).
  - Billing: the email app is now part of the paid plans, and a new `/checkout-complete` page replaces `/welcome-upgrade`.
  - Account deletion cancels the user's Stripe subscription when they are its only user, and the settings screen skips the "cancel first" step when that happens.
  - The mail list row keeps the time on one line next to the attachment icon.
  - Dispute-cancellation evidence no longer includes the terms link.
- Merge commit `a202d2801`, authored and committed as Salem Aziel `<51006863+salemaziel@users.noreply.github.com>`, no AI attribution (checked with `git log -1 --pretty='%an <%ae> / %cn <%ce>'`).
- Pushed to origin as `66824de13..a202d2801`. Not forced. Upstream was not pushed to.

## Conflicts
**None.** The merge was automatic. Four files were changed by both our fork and upstream since the last common point, and git merged all four without conflict markers. I read the diffs to check that the fork's code is still there:
- `apps/web/utils/actions/assistant-chat-confirmation.ts` and `apps/web/components/assistant-chat/tools.tsx`: upstream's draft-deletion changes sit next to our code. The trash confirmation still works as before.
- `apps/web/app/api/user/me/route.ts`: upstream added `deletionCancelsStripeSubscription` to the premium block. Our `decisionModel` and AI-subscription fields in that route are unchanged.
- `apps/web/__tests__/playwright/emulated/onboarding/onboarding-test-helpers.ts`: test helper only.

Fork features checked:
- Multi-integration rule actions (Todoist and Trello, `INTEGRATION_TOOL_SPECS`, `integrationName` / `integrationToolName`), `create-rule-schema.ts`, `is-cold-email.ts`: upstream did not touch them in this range.
- Jev / TypeSafe decision model (`utils/decision-model/`): untouched by upstream.
- claude-code provider and the AI subscription logins (`utils/llms/`: `subscription-login.ts`, `subscription-run.ts`, `codex-tool-bridge.ts`, `codex-model-list.ts`, `config.ts`, `model.ts`): upstream changed no file under `utils/llms/`. All 62 test files under `utils/llms`, `utils/decision-model`, `utils/integrations`, `utils/ai/assistant` and `utils/actions/rule.test.ts` pass.

## Behaviour changes users or the AI will notice
- **AI-facing:** the assistant chat has a new "delete drafts" action in its manage-inbox tool. It does not run until the user confirms. Rule-creation and rule-selection prompts are unchanged.
- **Users:** the confirm card for deleting drafts reads "Delete drafts in # conversation(s)". After a successful checkout the user lands on `/checkout-complete`. Deleting an account that is the only user on a Stripe plan now cancels the Stripe subscription. We do not use Stripe billing on this server, so that path should not trigger.
- The email app is now included in paid plans upstream. No effect on this self-hosted copy.

## Tests and checks
- Targeted tests (merge-touched and fork-sensitive): 12 files / 138 tests passed (draft-deletion confirm, premium, delete user, Stripe account deletion, `create-rule-schema`, `utils/cold-email`, mail page, checkout-complete page). Wider run: 62 files / 898 tests passed.
- Typecheck: `tsc --noEmit` in `apps/web` runs out of memory at the default heap, so it needed `--max_old_space_size=8192`. It then reports 1,242 errors, nearly all in `*.test.ts` and `__tests__/` files (mock/Prisma type drift, such as `processHistory` missing from the email-provider mock). That test-file noise is repo-wide debt that `AGENTS.md` warns about. I did not compare it against the previous commit. Non-test source files have none.
- Because plain `tsc` missed a real error last time, I also ran `next build` locally (type-check build, `NODE_OPTIONS=--max_old_space_size=8192`): "Compiled successfully in 3.1min" then "Finished TypeScript in 3.4min". I stopped it during "Collecting page data", since the CT build is the deploy gate. `build:ci` itself was not run (it needs a 16 GB heap).
- CT build: `BUILD-EXIT=0` (turbo build 3m37s).

## Migrations
**None applied.** The merge brought no new migration files and the deploy log says "323 migrations found in prisma/migrations / No pending migrations to apply". `prisma migrate status` afterwards says "Database schema is up to date!". The only database command the deploy ran was the normal `prisma migrate deploy` inside `pnpm build`, which did nothing.
- Backup taken before: `/root/iz-backups/inboxzero-pre-a202d28-20261115.dump` inside CT 357 (mode 600, 109 table-data entries).

## .env
- No new variables needed (upstream did not touch `env.ts`, `.env.example`, `turbo.json`, `package.json` or the lockfile in this range). Nothing was changed.
- Backup: `apps/web/.env.bak-20261115-pre-a202d28` (copied with `cp -p`).

## Deploy steps and timeline (all times PST, CT is on UTC)
1. 18:2x: wrote `/root/inbox-zero-deploy-a202d28.sh` on prox-vdw (the 66824de script with the commit and log name swapped, via `sed` into a new file). Took the DB dump and `.env` backup.
2. 18:22:31: script started in tmux `iz-deploy-a202d28`. It set CT memory to 12 GiB, stopped `inbox-zero-web`, fast-forwarded the CT checkout to `a202d2801` (`head-ok`), ran `pnpm install --frozen-lockfile`, `prisma generate` and `pnpm build`. `BUILD-EXIT=0`.
3. 18:26:22 (02:26:22 UTC): `inbox-zero-web` started. `login=200` inside. Memory set back to 8192. Script finished 18:26:39.
4. `pct set --memory` worked both times this run. `/etc/pve` is writable again, unlike last sync.

## Verification output
```
inside health=200
inside login=200
public health=200
public login=302 -> https://viadelweb.cloudflareaccess.com/cdn-cgi/access/login/inbox.viadelweb.site?kid=...
active since: Mon 2026-11-16 02:26:22 UTC
active
journal lines since restart: 7, matching error|fail|fatal: 0
CT checkout: a202d2801, 0 uncommitted files, 0 leftover inbox-zero-cli-run-* folders
prisma migrate status: 323 migrations found / Database schema is up to date!
CT memory: 8192
```
Codex and Claude subscription logins (checked without any real Codex run):
- Server `.env` still has `CLI_LLM_ENABLED`, `CODEX_CLI_PATH`, `CLI_LLM_OWNER_EMAILS` and `CLI_LLM_SHARED_EMAILS` (names only). `CODEX_CLI_PATH` points to a binary that answers `codex --version` as `codex-cli 0.164.0`, and `~/.codex/auth.json` is present.
- `AiSubscriptionLogin` rows: `codex-cli | connected | 1` and `claude-code | connected | 1`.
- The built app still has the `api/user/ai-subscription` route. The journal has no codex/error lines since the restart.

## Left open
- **Not verified:** the Codex model listing itself. It runs when a signed-in user opens the AI settings (it spawns the Codex CLI), so I could not trigger it without a session or a real Codex run. In the browser, open Settings, then AI, and check that Codex shows with its model list. Then look at the journal for errors.
- Not verified in the browser: that an AI-created rule with a Trello or Todoist action still saves with the right app and tool. Nothing in this range touched that code, but the check from last time is still open.
- The runbook (`/home/pc/proxmox-agents-vdw/notes/inbox-zero-ct-2026-10-23.md`) was not updated with this deploy. I wasn't asked to edit it.
- `reports/` is still untracked in the repo, as before.
