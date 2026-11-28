# Inbox Zero fork: feature gates and what is on in production (2026-11-25)

Read-only research. Nothing was changed. No tests or builds were run.

## How to read this

- **Verified** = I read the code (`git show HEAD:...` / `git grep HEAD`) or queried the server. **Assumed** = inferred, not checked.
- Line numbers are from commit `ccdf57dfa`. That is the HEAD of `salem/deps`, and the same commit production is running (verified: `git log -1` on CT 357 shows `ccdf57dfa`, 2026-11-23). The working tree is mid-merge with upstream, so I read committed files, not the tree. The only new env var in the merged `env.ts` is `NEXT_PUBLIC_MAIL_APP_ENABLED` (default true, not in prod yet). Verified by diffing the variable name lists.
- Paths are relative to `apps/web/` unless they start with `packages/`.
- Production `.env` was read as key names only. Values were printed only for the boolean/enum flags named in the allowlist grep. No secret values were printed.
- Production database was queried read-only (counts only, no emails or content). It runs 4 email accounts, 3 users, 58 rules. The DB schema in prod is older than the merge tree (for example `mailGroupBySender` and `digestSchedule` columns do not exist there yet). Verified by a failed query.
- Build vs restart (assumed, standard Next.js): `NEXT_PUBLIC_*` values are inlined into the browser bundle at build time (`env.ts` reads them through `experimental__runtimeEnv`, env.ts:~590-650). A change to one needs a rebuild and restart. Server-only vars should only need a restart.

## Summary

| Group | Count (not yet effective in prod) |
|---|---|
| A. flip-only | 4 |
| B. needs credentials / third-party / paid service | 7 |
| C. app would act on mail by itself | 4 (plus 8 already on, listed separately) |
| D. dev / debug / internal / risky or pointless single-user | 31 |
| E. PostHog flag with no override (needs code change) | 0 |

Already effective in prod: 21 gates are on (table at the end).

---

## Group A: flip-only (no new credentials, no spend)

| # | Feature | What it does | Gate | file:line | Prod state | To enable |
|---|---|---|---|---|---|---|
| A1 | Sensitive-data policy default | Redacts or blocks sensitive data (card numbers, IDs and similar) before mail text goes to the AI | env `SENSITIVE_DATA_POLICY_DEFAULT` (ALLOW/REDACT/BLOCK); per-account `EmailAccount.sensitiveDataPolicy` | env.ts:154; utils/dlp/policy.server.ts:10-27; SettingsTab.tsx:72 | Key absent, so ALLOW (verified in name list and code). Per-account column not queried | Add `SENSITIVE_DATA_POLICY_DEFAULT=REDACT` to `.env` and restart. Optional `NEXT_PUBLIC_SENSITIVE_DATA_POLICY_LOCKED=true` forces it for all accounts and hides the UI setting (needs rebuild). Per-account alternative is the Assistant > Settings toggle. Caveat: redaction can lower AI quality (assumed) |
| A2 | Auto-categorize senders | Categorizes new senders with the AI as mail arrives (used by Bulk Archive and smart categories) | DB `EmailAccount.autoCategorizeSenders` | prisma/schema.prisma:195; utils/actions/categorize.ts:207; BulkArchive.tsx:42 | 1 of 4 accounts on (verified by query) | UI: the toggle on the Bulk Archive / smart categories page. SQL: `UPDATE "EmailAccount" SET "autoCategorizeSenders"=true WHERE id='<accountId>';` Effect is categories only, no mail changes (assumed from code names, not traced end to end) |
| A3 | Hidden links in AI drafts | Lets AI drafts use anchor text like "click here" | DB `EmailAccount.allowHiddenAiDraftLinks` | schema.prisma:200; utils/actions/email-account.ts:100; HiddenAiDraftLinksSetting.tsx:54 | 0 of 4 on (verified). Convenience only, hides link destination, so arguably not worth it | UI toggle under Assistant > Settings > Advanced, or `UPDATE "EmailAccount" SET "allowHiddenAiDraftLinks"=true WHERE id='<accountId>';` |
| A4 | Per-user MCP server access | Lets external MCP clients (OAuth) use this app's `/mcp` endpoint. Scopes include `mcp:send`, so a client could send mail on request | DB `User.mcpServerEnabled`, plus env `MCP_SERVER_ENABLED` and `NEXT_PUBLIC_EXTERNAL_API_ENABLED` | schema.prisma:92; utils/mcp/config.ts:13-25 | Both env flags already `true` (verified). Column on for 1 of 3 users (verified) | UI: Settings > MCP section (shown because EXTERNAL_API is on, SettingsContent.tsx:179). SQL: `UPDATE "User" SET "mcpServerEnabled"=true WHERE id='<userId>';` Needs https base URL (utils/mcp/config.ts:16-22). Already satisfied by inbox.viadelweb.site (assumed) |

Note on `NEXT_PUBLIC_SMART_FILING_ENABLED`: not a real gate. Only an explicit `false` hides the Attachments nav item (SideNav.tsx:188). Unset means shown. The real gate is the per-account `filingEnabled` (see C1).

---

## Group B: needs new credentials, a third-party account, or a paid service

| # | Feature | What it does | Gate | file:line | Prod state | To enable |
|---|---|---|---|---|---|---|
| B1 | Meeting notetaker (Recall.ai) | Sends a bot to calendar meetings, recaps, follow-up drafts | `NEXT_PUBLIC_MEETING_RECORDER_ENABLED` (UI) plus `RECALL_API_KEY` and `RECALL_WEBHOOK_SECRET` (both required) | env.ts:315-322, 510; utils/recall/client.ts:28-30; meetings/page.tsx:41-54; hooks/useFeatureFlags.ts:22-24 | Flag `true` (verified). Both Recall keys absent (verified, names). 1 account has `meetingRecorderEnabled=true` but cannot book bots (verified) | Paid Recall.ai account. Add `RECALL_API_KEY`, `RECALL_WEBHOOK_SECRET`, optionally `RECALL_REGION`. Webhook must reach the public URL |
| B2 | Voice (dictation, read-aloud, live) | Speech input/output in chat and compose | `NEXT_PUBLIC_VOICE_ENABLED` (default on) plus a provider key | env.ts:200-205, 511; utils/voice/factory.ts:30-48, 66-73; hooks/useVoiceStatus.ts:22 | Flag unset (so on). No `OPENAI_API_KEY` and no `GROQ_API_KEY` in env (verified), so voice is unavailable. A per-user OpenAI key in settings could also satisfy it (assumed from `resolveOpenAiApiKey(options.env, options.userAi)`) | OpenAI (dictation, TTS, live) or Groq (dictation only) key, optionally `VOICE_PROVIDER=openai\|groq`. Pay-per-use |
| B3 | Slack channel (notifications and AI chat in Slack) | Slack bot connection | `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET`, `SLACK_SIGNING_SECRET` | env.ts:413-415; app/api/user/messaging-channels/route.ts:113 | All absent (verified). 0 messaging channels in DB (verified) | Create a Slack app with those three values |
| B4 | Telegram channel | Telegram bot connection | `TELEGRAM_BOT_TOKEN` and `TELEGRAM_BOT_SECRET_TOKEN` (the pair is enforced at env.ts:653-655) | env.ts:421-422; messaging-channels/route.ts:115 | Absent (verified) | Create a bot with BotFather, then run `scripts/setup-telegram-bot.ts` (webhook registration) |
| B5 | Microsoft Teams channel | Teams bot connection | `NEXT_PUBLIC_TEAMS_ENABLED` (UI) plus `TEAMS_BOT_APP_ID`, `TEAMS_BOT_APP_PASSWORD`, `TEAMS_BOT_APP_TENANT_ID` | env.ts:418-420, 514; utils/messaging/chat-sdk/teams-config.ts:3-9; hooks/useFeatureFlags.ts:44-46; Channels.tsx:167-169 | Flag `true` (verified). Bot credentials absent (verified), so no provider shows | Azure bot registration plus the three values |
| B6 | Email stats (Tinybird) | Stats by day, sender stats, bulk-action tracking | `TINYBIRD_TOKEN` | env.ts:301-303; packages/tinybird/src/client.ts:9 (`isTinybirdEnabled`); app/api/user/stats/email-actions/route.ts:10 | Absent (verified), so stats routes return nothing (assumed from the early return at `route.ts:10`) | Tinybird account, workspace, token and datasources deployed |
| B7 | Browser-based unsubscribe | Headless-browser fallback when one-click unsubscribe fails | `UNSUBSCRIBE_WORKER_URL` (https) plus `UNSUBSCRIBE_WORKER_SECRET` (32+ chars) | env.ts:426-433, 660-664; utils/senders/unsubscribe.ts:205, 279; utils/senders/browser-unsubscribe.ts:30 | Absent (verified) | Deploy the unsubscribe worker service yourself, then set both |

---

## Group C: would make the app act on mail by itself

| # | Feature | What it does | Gate | file:line | Prod state | To enable |
|---|---|---|---|---|---|---|
| C1 | Smart filing (Attachments to Drive) | Files email attachments into Drive folders automatically; sends a confirmation email by default | DB `EmailAccount.filingEnabled` (default false); needs a Drive connection and folder setup | schema.prisma:222-226; drive/page.tsx:68-160; DriveSetup.tsx:209; utils/actions/drive.ts:67 | 0 of 4 accounts on (verified). 1 DriveConnection exists (verified) | Finish the Drive setup wizard (it sets the flag). Not a one-line SQL because folder rules and prompt are needed. Turn off `filingConfirmationSendEmail` to stop the emails (schema.prisma:226) |
| C2 | Jev for cold-email detection | Uses the TypeSafe decision model instead of the LLM to flag cold email (rule then labels or archives) | env `DECISION_MODEL_COLD_EMAIL_ENABLED` (default false) | env.ts:371; utils/cold-email/is-cold-email.ts:188-200 | Key absent (verified). `DEFAULT_DECISION_MODEL=typesafe:jev-1.13.0` and `..._ENABLED=true` are on (verified) | Add `DECISION_MODEL_COLD_EMAIL_ENABLED=true`, restart. The code comment says it is off by default because a false "cold" archives a real email and Jev could not separate personalized pitches from real outreach in evals (is-cold-email.ts:188-189). Recommend leaving off |
| C3 | "Notify sender" rule action (cold email) | Emails the cold sender on a cold-email rule | `NEXT_PUBLIC_IS_RESEND_CONFIGURED` (UI gate) | env.ts:529; utils/rule/consts.ts:412-416; RuleForm.tsx:958-966 | Flag unset (verified). `RESEND_API_KEY` and `RESEND_FROM_EMAIL` present (verified, names). Default `RESEND_FROM_EMAIL` is the upstream sender (env.ts:326), so check that yours is set to your own domain (assumed: the key exists, the value was not read) | Add `NEXT_PUBLIC_IS_RESEND_CONFIGURED=true`, rebuild. Sends unsolicited mail to strangers. Recommend leaving off |
| C4 | Multi-rule selection | Lets the AI apply more than one custom rule to one email | DB `EmailAccount.multiRuleSelectionEnabled` (default false) | schema.prisma:196; MultiRuleSetting.tsx:54-62 | 1 of 4 accounts on (verified) | UI toggle (Assistant > Settings > Advanced) or `UPDATE "EmailAccount" SET "multiRuleSelectionEnabled"=true WHERE id='<accountId>';`. All 58 rules are `automate=true` (verified), so every extra match acts without review |

---

## Group D: dev, debug, internal, or risky/meaningless for one self-hosted user

All are gated and none is worth turning on for this setup.

| # | Gate | What it does | file:line | Prod state | Why D |
|---|---|---|---|---|---|
| D1 | `ADMINS` (comma list of emails) | Unlocks `/admin` (upgrade user, SCIM, Stripe sync, top spenders, debug labels), admin actions, SSO management | env.ts:341; utils/admin.ts:3-6; app/(app)/admin/page.tsx:28; utils/actions/safe-action.ts:236 | Absent (verified) | Admin panel is mostly billing/SCIM/SSO tooling. Flip-only if wanted, but of no use here |
| D2 | `SSO_LOGIN_ENABLED` | Shows SSO login | env.ts:425; utils/oauth/login-providers.ts:22 | Absent | Needs admin to register an SSO provider. Sign-in is gated by Cloudflare Access plus `AUTH_ALLOWED_EMAILS` |
| D3 | `AUTO_JOIN_ORGANIZATION_ENABLED` | Auto-adds new users to the organization | env.ts:395; utils/auth.ts:865 | Absent | Multi-user feature |
| D4 | `AUTO_ENABLE_ORG_ANALYTICS` | Lets org admins see member analytics | env.ts:396; utils/auth.ts:942 | Absent | Multi-user feature |
| D5 | `APP_REVIEW_DEMO_ENABLED` and `APP_REVIEW_DEMO_ACCOUNTS` | Demo login for Apple app review | env.ts:423-424; utils/app-review-demo.ts:16-18 | Absent | Review tooling |
| D6 | `NEXT_PUBLIC_COOKIE_CONSENT_ENABLED` | Cookie banner | env.ts:476; components/CookieConsent.tsx:61 | Absent | No tracking to consent to |
| D7 | `NEXT_PUBLIC_MAIL_ENGINE_TEST_INSPECT` | Test inspector in the mail engine | env.ts:477; utils/mail-engine/MailEngineHost.tsx:443 | Absent | Playwright test only |
| D8 | `ENABLE_DEBUG_LOGS` | Debug log level | env.ts:246; utils/logger.ts:84 | Absent | Debug (noisy, may log mail content: assumed) |
| D9 | `DISABLE_LOG_ZOD_ERRORS` | Silences validation logs | env.ts:244 | Absent | Debug |
| D10 | `WEBHOOK_ALLOW_PRIVATE_IPS` | Turns off the SSRF guard for webhook actions | env.ts:251 | Absent | Security guard. Only needed for LAN/Tailscale webhook targets |
| D11 | `MCP_ALLOW_PRIVATE_IPS` | Turns off the SSRF guard for custom MCP servers (allows http, private IPs) | env.ts:351 | Absent | Security guard. Only needed for LAN MCP servers |
| D12 | `MCP_SERVER_URL_OVERRIDES` | Points integrations at local emulators | env.ts:346 | Absent | Dev/test |
| D13 | `RECALL_BASE_URL` | Recall emulator | env.ts:322 | Absent | Dev/test |
| D14 | `APPLE_IAP_LOCAL_TESTING`, `APNS_TRANSPORT`, `FCM_TRANSPORT` ("fake") | Mobile test transports | env.ts:284, 295, 299 | Absent | Dev/test |
| D15 | `APNS_*`, `FCM_*` | Mobile push notifications | env.ts:289-298 | Absent | Mobile app only |
| D16 | `APPLE_*` (Sign in with Apple, IAP, `SUPERWALL_...`) | Apple login and in-app purchase | env.ts:97-103, 278-285 | Absent | Mobile app / billing |
| D17 | `STRIPE_*`, `LEMON_SQUEEZY_*`, `LICENSE_*_SEAT_VARIANT_ID`, `NEXT_PUBLIC_STRIPE_*` / `*_VARIANT_ID` | Billing and licensing | env.ts:267-275, 404-408, 434-455 | Absent | Premium is bypassed (see below), so billing is moot |
| D18 | `NEXT_PUBLIC_POSTHOG_KEY`, `POSTHOG_*`, `POSTHOG_LLM_EVALS_APPROVED_EMAILS` | Product analytics, feedback survey, LLM evals | env.ts:307-311, 462-463 | `NEXT_PUBLIC_POSTHOG_KEY` absent (verified) | Telemetry. Turning it on would also activate PostHog flags, which is unwanted |
| D19 | `SENTRY_*`, `NEXT_PUBLIC_SENTRY_DSN`, `AXIOM_*`, `NEXT_PUBLIC_AXIOM_*` | Error and log shipping | env.ts:237-243, 493-494 | Absent | Third-party telemetry |
| D20 | `LOOPS_*`, `DUB_API_KEY`, `NEXT_PUBLIC_DUB_REFER_DOMAIN`, `FB_*`, `CONVERSION_ANALYTICS_*`, `NEXT_PUBLIC_GTM_ID`, `NEXT_PUBLIC_CRISP_WEBSITE_ID` | Marketing, referral, conversion tracking | env.ts:335-340, 410, 491, 502 | Absent | Upstream marketing stack |
| D21 | `BLOG_SYNC_*`, `SANITY_API_WRITE_TOKEN` | Upstream blog sync | env.ts:331-334 | Absent | Upstream only |
| D22 | `FEEDBACK_WEBHOOK_URL`, `SALES_INQUIRY_WEBHOOK_URL` | Sends feedback / sales form to upstream-style webhooks | env.ts:312-313 | Absent | Not applicable |
| D23 | `QSTASH_*` | Upstash QStash queue | env.ts:224-227 | Absent. `QUEUE_BACKEND=internal` (verified) | Prod already has a working queue |
| D24 | `OPENAI_ZERO_DATA_RETENTION` | Adds `store:false` to OpenAI calls | env.ts:199; utils/llms/model.ts:174 | Absent | Only affects the OpenAI API, which prod does not use |
| D25 | `AI_NANO_WEEKLY_SPEND_LIMIT_USD`, `AI_TRIAL_WEEKLY_SPEND_LIMIT_USD` | Weekly AI spend caps | env.ts:151-152; utils/llms/model-usage-guard.ts:28, 166 | Absent | Prod uses subscription CLIs, so there is no per-token spend (assumed) |
| D26 | `REASONING_RETENTION_DAYS`, `DRAFT_SENT_TEXT_RETENTION_DAYS` | Deletes old AI reasoning / draft text | env.ts:257-262; app/api/cron/reasoning-retention/route.ts:13-48 | Absent | Needs something to call the cron route on a schedule. I did not check whether prod has that (a check of the crontab was blocked) |
| D27 | `CODEX_CLI_ALLOW_NPX` | Lets the Codex CLI be fetched through npx | env.ts:193 | `false` (verified) | `CODEX_CLI_PATH` is set. npx would add a supply-chain risk |
| D28 | `NEXT_PUBLIC_AI_MODEL_SETTINGS_DISABLED` | Hides all per-user AI model settings and rejects edits | env.ts:522; SettingsContent.tsx:161; utils/actions/settings.ts:89, 287, 302; utils/actions/ai-subscription.ts:84 | Absent (so off) | Would break the fork's per-user AI-login and model settings. Do not set |
| D29 | `NEXT_PUBLIC_DISABLE_REFERRAL_SIGNATURE` / DB `includeReferralSignature` / `includeSentWithSignature` | Adds an "Inbox Zero" referral or "Sent with" footer | env.ts:503; compose-signature.ts:59; schema.prisma:173-174 | `includeReferralSignature` 0 of 4; `includeSentWithSignature` 2 of 4 (verified) | Branding on outgoing mail. Not wanted. Set the env to `true` to hide the settings |
| D30 | `WHITELIST_FROM` and `HEALTH_API_KEY` | Creates a Gmail filter for upstream's sender on recent signups; protects `/api/health` | env.ts:356-357; utils/whitelist-inbox-zero.ts:17-32; app/api/health/route.ts:9 | Absent | Upstream onboarding / ops |
| D31 | `User.emailOtpEnabled`, `User.scimAccessDisabled`, early-access page (PostHog) | Email-OTP login, SCIM, PostHog early-access toggles | schema.prisma:94, 132; app/(app)/early-access/EarlyAccessFeatures.tsx:25-27 | OTP 0 of 3 (verified). Early access lists PostHog features, and there is no PostHog key in prod (verified), so it shows nothing | Single user; nothing to switch |

---

## Group E: PostHog flag with no override

**None. Verified.** Every PostHog-flagged hook in `hooks/useFeatureFlags.ts` also reads an env override, and the PostHog result is `||`-ed with it:

| PostHog flag | Env override | hooks/useFeatureFlags.ts |
|---|---|---|
| `inbox-cleaner` | `NEXT_PUBLIC_CLEANER_ENABLED` | :8-10 |
| `follow-up-reminders` | `NEXT_PUBLIC_FOLLOW_UP_REMINDERS_ENABLED` | :13-15 |
| `integrations` | `NEXT_PUBLIC_INTEGRATIONS_ENABLED` (returns false with no PostHog key, :30) | :27-31 |
| `integration-actions` | `NEXT_PUBLIC_INTEGRATION_ACTION_ENABLED` (also server side, utils/integration-action.server.ts:31-52) | :34-36 |
| `booking-links` | `NEXT_PUBLIC_BOOKING_LINKS_ENABLED` | :39-41 |
| `microsoft-teams` | `NEXT_PUBLIC_TEAMS_ENABLED` | :44-46 |

`useMeetingBriefsEnabled` and `useMeetingRecorderEnabled` are env-only (:18-24). All six env overrides are already `true` in prod (verified). Prod has no `NEXT_PUBLIC_POSTHOG_KEY` (verified), so a PostHog flag alone would have returned false. Grep for other flag APIs (`isFeatureEnabled`, `getFeatureFlag`, `evaluateFlags`, `flagKeys`) across `apps` and `packages` found nothing else.

---

## Already on in production (verified values, allowlist grep)

| Gate | Value | What it turns on | Nature |
|---|---|---|---|
| `NEXT_PUBLIC_BYPASS_PREMIUM_CHECKS` | true | Skips every premium/tier check: `hooks/usePremium.ts:22`, `utils/premium/index.ts:73,101,113,136,221,231,252,278`, `utils/premium/server.ts:257`, `utils/user/get.ts:179`, `utils/webhook/validate-webhook-account.ts:303`. The Premium table has 0 rows (verified), so nothing relies on a tier. `tier` is returned as PROFESSIONAL_ANNUALLY for the client | flip (A) |
| `NEXT_PUBLIC_INTEGRATIONS_ENABLED` | true | Integrations page and sidebar item (Notion, Linear, Todoist, TickTick, Trello, Composio apps) | A |
| `NEXT_PUBLIC_INTEGRATION_ACTION_ENABLED` | true | "Integration" rule action (Todoist/Trello/TickTick create-task) | C |
| `NEXT_PUBLIC_CLEANER_ENABLED` | true | Inbox cleaner (bulk archive or mark-read of old mail) | C |
| `NEXT_PUBLIC_FOLLOW_UP_REMINDERS_ENABLED` | true | Follow-up reminders (awaiting reply / needs reply) | A |
| `NEXT_PUBLIC_DIGEST_ENABLED` | true | Digest action and digest settings | A |
| `NEXT_PUBLIC_MEETING_BRIEFS_ENABLED` | true | Meeting briefs, 2 of 4 accounts on, 2 calendar connections exist | A |
| `NEXT_PUBLIC_MEETING_RECORDER_ENABLED` | true | Notetaker UI (inert without Recall keys, see B1) | B |
| `NEXT_PUBLIC_BOOKING_LINKS_ENABLED` | true | Booking links (2 exist) | A |
| `NEXT_PUBLIC_DELETE_EMAIL_ACTION_ENABLED` | true | "Delete/trash" rule action (utils/delete-email-action.ts:7; rule-action-types.ts:52). Currently 0 DELETE actions in use (verified) | C |
| `NEXT_PUBLIC_EXTERNAL_API_ENABLED` | true | External API v1, API keys UI, llms.txt (0 API keys exist) | A |
| `MCP_SERVER_ENABLED` | true | OAuth MCP server at `/mcp` (needs per-user toggle, A4) | A |
| `NEXT_PUBLIC_CONTACTS_ENABLED` | true | Contact suggestions. Adds the Google `contacts` scope (utils/gmail/scopes.ts:20-23), so accounts consented before the flag need to reconnect (assumed) | A |
| `NEXT_PUBLIC_GMAIL_OTHER_CONTACTS_ENABLED` | true | "Other contacts" search, same re-consent note | A |
| `NEXT_PUBLIC_TEAMS_ENABLED` | true | Teams UI (inert, see B5) | B |
| `CLI_LLM_ENABLED` | true | Claude Code and Codex subscription logins (fork feature) | A |
| `DEFAULT_DECISION_MODEL` / `DEFAULT_DECISION_MODEL_ENABLED` | `typesafe:jev-1.13.0` / true | Jev decides rules for users who have not chosen. All 3 users have `decisionModelEnabled` null, so all follow it (verified) | A |
| `QUEUE_BACKEND` | internal | In-process queue | internal |

On by default, not in prod `.env`: `NEXT_PUBLIC_EMAIL_SEND_ENABLED` (REPLY/FORWARD/SEND_EMAIL rule actions, rule-action-types.ts:~41-47; kill switch), `NEXT_PUBLIC_WEBHOOK_ACTION_ENABLED` (CALL_WEBHOOK action, kill switch), `AI_SENDER_PATTERN_LEARNING_ENABLED` (true, env.ts:401, skipped for accounts using Jev), `NEXT_PUBLIC_SMART_FILING_ENABLED` (nav shown), `NEXT_PUBLIC_VOICE_ENABLED` (see B2). Also `NEXT_PUBLIC_MAIL_APP_ENABLED` (default true) arrives with the merge.

Per-account settings already on (counts of 4 accounts, verified): meeting briefings 2, meeting recorder 1, follow-up auto-draft 3, mail bundle inbox 1, digest email 4, multi-rule 1, auto-categorize 1.

## Premium and tier gating

Verified: `isPremium`, `hasAiAccess`, `hasUnsubscribeAccess`, `isActivePremium`, `hasTierAccess` all short-circuit to true on `NEXT_PUBLIC_BYPASS_PREMIUM_CHECKS` (listing above). Exceptions I did not trace: `utils/mcp/tier-access.ts:24` (requires PLUS tier for MCP) and `utils/actions/clean.ts:48`, `app/api/clean/controller.ts:72`, `utils/automation-jobs/execute.ts:154`, which call `isActivePremium`. That function bypasses at `utils/premium/index.ts:113` (verified), so they pass. `tier-access.ts` is **assumed** to pass through the `hasTierAccess` bypass at `index.ts:252` (the call sits in a file I did not read in full).

## Things I could not check

- Crontab or timers on CT 357 (the command was blocked by the permission classifier), so I do not know whether the retention cron or other cron routes are scheduled.
- The values of `RESEND_FROM_EMAIL` and the per-account `sensitiveDataPolicy` column (not queried, to avoid printing values or content).
- Whether the Google Cloud project has the People API and Drive API enabled, which B-group and contact flags depend on.
