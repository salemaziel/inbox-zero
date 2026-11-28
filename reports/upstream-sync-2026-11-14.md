# Inbox Zero upstream sync, 2026-11-14

**Result:** live on CT 357 at `66824de13`. `/api/health` returns 200 inside the CT and publicly, and public `/login` returns 302 to Cloudflare Access. The journal has had no errors since the restart.
**Downtime:** about 7.5 minutes (08:49:36–08:57:13 UTC), longer than usual because the first build failed.

## How the deployed branch was identified
- The runbook `/home/pc/proxmox-agents-vdw/notes/inbox-zero-ct-2026-10-23.md` and `/home/pc/remember/Projects/inbox-zero/inbox-zero.md` both say CT 357 builds from `salem/deps`.
- The CT checkout was at `f5228ee3e`, the 2026-11-12 deploy, which matches `origin/salem/deps`.
- The CT was reached as `ssh prox-vdw` then `pct exec 357`, the same way as the previous deploys.

## Range merged
- `upstream/main` `e3deffe79..93fd893e9` (16 commits) merged into `salem/deps`.
  - Highlights: confirm before the chat trashes email, ask before sender categorization, a bulk-action recovery cron, send-as alias handling in drafts, a single "Draft replies" switch, 7 new UI languages, protection for established contacts in cold email, rule tool schemas shrunk by 75%, and safe candidate IDs in AI rule selection.
- Merge commit `120b711dc`, then fix `66824de13`. Both are authored and committed as Salem Aziel `<51006863+salemaziel@users.noreply.github.com>`, with no AI attribution.
- Pushed to origin as `f5228ee3e..66824de13`.

## Conflicts
1. **`apps/web/utils/ai/rule/create-rule-schema.ts`: merged both sides.**
   - Upstream rewrote the rule-action schema from a union of one object per action type into one flat object. It has a `type` enum, one `fields` object, and a check for each type's required field.
   - Upstream's version still supports only one integration tool (`getOnlyIntegrationToolSpec`). Our fork's multi-integration support needs the model to name the app and tool (`integrationName` / `integrationToolName`) across every entry in `INTEGRATION_TOOL_SPECS` (Todoist, plus Trello's create-card, add-comment and move-card).
   - Upstream did not replace that feature, so I kept it and rebuilt it on upstream's flat schema:
     - optional `integrationName` / `integrationToolName` enums, present only when integrations are enabled
     - each tool's model-settable arguments added to `fields`
     - the INTEGRATION description lists each app/tool pair
     - the check requires a listed pair
     - the integration names are cleared to null on non-integration actions
   - The fork's tests in `create-rule-schema.test.ts` (one option per tool, wrong pair rejected, missing names rejected, unexposed args stripped) all pass against it.
   - **This changes what the AI sees:** the INTEGRATION tool's wording and its two parameters now follow upstream's flat layout.
2. **`apps/web/utils/cold-email/is-cold-email.ts`: merged both sides.**
   - Upstream moved the "sender excluded" early return above the known-sender block and added a sent-mail check there. That makes our copy of the exclude block a duplicate, so I took upstream's placement.
   - I kept the fork's guard that an unparseable From address skips the prior-contact lookup and lets the AI decide. Upstream did not add that for the general path.
3. **Follow-up fix `66824de13`.** The first CT build failed type check at `create-rule-schema.ts:164`. The integration fields are spread in conditionally, so TypeScript saw the action type as a union and couldn't find `integrationName`. I now read the names through the `RuleAction` type. My local `tsc --noEmit` had reported 0 errors before the deploy and didn't catch this, though `next build` did. Use `build:ci` locally before the next deploy.

## Tests and checks
- Targeted tests: `create-rule-schema.test.ts`, `is-cold-email.test.ts` and `utils/actions/rule.test.ts` passed (4 files, 130 tests). The wider run of `utils/cold-email` and `utils/ai/rule` passed (29 files, 323 tests). `create-rule-schema.test.ts` was re-run after the fix and passed (26 tests).
- Typecheck: `tsc --noEmit` in `apps/web` showed 0 errors. The CT's `next build` was the real gate (see conflict 3 above).
- Build: `BUILD-EXIT=0` on CT 357 for `66824de13`.

## Migrations (applied on CT 357 during the first, failed build; both additive and data-safe)
- `20261113120000_follow_up_auto_draft_default_off`: changes the column default for `EmailAccount.followUpAutoDraftEnabled` to false.
- `20261113180000_clarify_notification_rule_default`: rewrites the stock Notification rule instructions. Rules whose instructions were customized are left alone.
- The second build reported "No pending migrations to apply". `prisma migrate status` says "Database schema is up to date!".
- Backup taken before: `/root/iz-backups/inboxzero-pre-120b711-20261114.dump` inside CT 357 (mode 600, 109 table-data entries).

## .env
- No new variables were required (upstream did not touch `env.ts` or `.env.example`), and none were changed.
- Backup: `apps/web/.env.bak-20261114-pre-120b711` (mode 600).

## Deploy steps and evidence
1. On prox-vdw I copied `/root/inbox-zero-deploy-f5228ee.sh` with the commit swapped, ran it in tmux, and logged to `/root/inbox-zero-deploy-<sha>.log`.
   - `120b711dc`: head-ok, then the 2 migrations applied, then the type error, `BUILD-EXIT=1`. The service started, but there was no build, so :3000 returned 000 (site down).
   - `66824de13` (fix forward, chosen because the migrations had already run): head-ok, `BUILD-EXIT=0`, `login=200`, service active since 08:57:13 UTC.
2. Checks after deploy:
   - Inside the CT, `/api/health` returns 200.
   - Public `/api/health` returns 200, and public `/login` returns 302 to Access.
   - The checkout is clean at `66824de13`.
   - The journal shows 0 error/fail lines since the restart.
   - There are 0 leftover `inbox-zero-cli-run-*` folders.
3. New cron endpoint: upstream added `/api/cron/bulk-inbox-action-recovery`, which it schedules every 10 minutes. I added it to the CT's 15-minute group in `/usr/local/bin/inbox-zero-cron` (backup `inbox-zero-cron.bak-20261114`). A manual run of `inbox-zero-cron@every15` got 200 from all four endpoints.

## Left open
- **Proxmox host `/etc/pve` is read-only.** pmxcfs has logged "database or disk is full" since Nov 13 02:52, and the host disk now has 56G free. Because of this, the deploy script's `pct set 357 --memory 12288` failed and the builds ran at 8 GiB, which turned out to be enough. Nothing under `/etc/pve` was touched; the host needs its own fix.
- Before the next deploy, run `pnpm --filter inbox-zero-ai build:ci` locally rather than plain `tsc`. It catches what the CT's `next build` catches.
- In the browser, check that an AI-created rule with a Trello or Todoist action still saves with the right app and tool.
- The SOPS copy of the server `.env` has not changed. Nothing in it needed to change.
