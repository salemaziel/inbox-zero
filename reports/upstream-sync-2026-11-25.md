# Upstream sync 2026-11-25

Deployed `b17b1c311` (was `ccdf57dfa`) to CT 357. Downtime 05:27:31 to 05:30:37 PST (about 3 min).

## Upstream (5 commits)
- Outlook sync keeps moving past messages Graph refuses to read (#4689)
- Weekly summary links and cold-email feedback; mark-not-cold now takes a sender id (#4686)
- macOS window controls kept clear of search (#4685)
- New `NEXT_PUBLIC_MAIL_APP_ENABLED` (default true) to hide the email app (#4684)
- Inbox groups mail from one sender into one row; migration `20261123120000_add_mail_group_by_sender` (#4683)

## Conflicts
Onboarding (`onboardingFlow.ts`, `OnboardingContent.tsx`, `onboardingFlow.test.ts`): upstream added `mailAppEnabled`, the fork has `aiModelSettingsDisabled`. Kept both; fork tests now pass `mailAppEnabled: true`.

## Tests
Targeted vitest over onboarding, actions, cold-email, llms, decision-model, integrations, assistant: all pass. Two tests time out at 5s under full-batch load and pass alone with a 60s timeout.

## Tooling note
`overlap-report.sh` printed "new migrations: 0" although the merge added one. Fix the migration count in the script.

## Feature gates (same day, see reports/feature-gates-2026-11-25.md)
Env added: `ADMINS` (Salem's two logins), `NEXT_PUBLIC_IS_RESEND_CONFIGURED=true`. Backups `.env.bak-features-20261125`, `.env.bak-features2-20261125`.
DB, Salem's accounts only: autoCategorizeSenders, multiRuleSelectionEnabled on; mcpServerEnabled on for both his users; filingEnabled on for salem@viadelweb.com (Drive, prompt and 4 folders were already set).
Turned on then reverted at Salem's request: sensitive-data redaction, hidden draft links, cookie banner, org auto-join, org analytics, Jev cold-email detection.

## Verify
VERIFY: PASS (health 200 inside and public, /login 302 to Cloudflare Access, service active, 0 journal errors, checkout clean at b17b1c311, migrations up to date, codex-cli and claude-code connected).

## Left for Salem
- Load the unpacked Tabs extension in Vivaldi (`/home/pc/workspace/projects/inbox-zero-tabs-unpacked`) and try "Sync to browser extension".
