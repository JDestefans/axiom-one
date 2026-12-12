# AXIOM//ONE owner acceptance package

## Decisions at a glance

The connected inventory shows the existing production Supabase project and Vercel project. No authorized isolated AXIOM beta project was found. The separate inactive Supabase project is unrelated and was left alone. The synthetic tour is available through the owner's authenticated Cloud preview. Actual beta accounts require the isolated project described below.

| Owner action | Recommendation and estimate | Blocks |
| --- | --- | --- |
| Confirm Supabase organization and hosting budget | Use your AXIOM organization and retain the existing application region, US East (Ohio). Obtain the account-specific quote before provisioning. Plan USD 50–100/month for separated web, database and backup hosting until quotes are known. | Real-data beta |
| Approve private hosting and access | Create a distinct Vercel beta project under the authorized AXIOM team. Verify deployment protection on the actual owner URL. Use a beta hostname and a separate Supabase project. | Real-data beta |
| Approve legal terms and data handling | Send the draft package to California counsel. Return approved exact versions, dates and approval references. Decide retention, disclosures, support contact and operator responsibilities. Quotes required. | Real-data beta |
| Verify email | Use Resend free tier for controlled low-volume invites and recovery. USD 0/month within the applicable free limit. Reserve USD 20/month only if the published Pro plan becomes necessary and you authorize it. DNS and domain charges are separate. | Real-data beta |
| AI choice | Start with synthetic GUIDE and CORE. Optional OpenAI template selection is estimated below USD 1/month at the small-cohort example volume. | Approval blocks external AI; synthetic beta is possible |
| Verify backup and incident ownership | Name the recovery, security and privacy operators. Verify database restoration and object recovery in isolation. Complete deletion rehearsal under approved retention rules. | Real-data beta |
| Accept the target release | Complete the iPhone checklist, verify storage revocation and live invite/recovery, close applicable high findings, and sign acceptance. | Real-data beta |
| Repository privacy, insurance, billing and Apple | Confirm Vercel access and CI before changing GitHub visibility. Obtain legal/insurance and billing quotes. Apple signing and public distribution are separate work. | Commercial or native, except requirements counsel flags for beta |

Estimates are planning allowances and public list pricing, not billing commitments. The expected starting total is roughly USD 50–100/month for hosting with email and synthetic AI at zero incremental use cost, before domain, storage overages, counsel, support, insurance, and independent assessment. The exact infrastructure cost must be confirmed against the approved organization.

## Provisioning on an iPhone

1. In the [Supabase dashboard](https://supabase.com/dashboard), confirm the organization that owns AXIOM and share its display name and your monthly spend ceiling. After the quote is accepted, designate the authorized provisioning owner. Create or grant access to a fresh project called `axiom-one-beta` in US East (Ohio) where appropriate. Do not clone real member records from production.
2. In the [Vercel dashboard](https://vercel.com/dashboard), designate the team and a separate project, `axiom-one-beta`. Link only the reviewed candidate source. Configure Deployment Protection to cover the owner and an unauthorized browser test. Confirm the intended participant authentication path before sending invitations. A Cloud preview for this chat is separate from a beta site.
3. Configure the beta Vercel project for **its own** deployment target. Set `NEXT_PUBLIC_AXIOM_ENV=beta`, `NEXT_PUBLIC_AXIOM_PORTAL=https://<approved-beta-host>`, `NEXT_PUBLIC_SUPABASE_URL=https://<beta-project-ref>.supabase.co`, and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to that project's publishable key. Leave `AXIOM_AI_SUPABASE_URL` unset or set it to the same beta origin. Use verified beta project configuration for every deployment target. Keep privileged keys out of public values and source control.
4. In beta Supabase Auth, disable public signup, keep email confirmation enabled, set Site URL to the beta origin and explicitly allow the intended callback URLs. Verify AAL2 coach behavior. Deploy the existing invitation and test-account Edge Functions with `AXIOM_ENV=beta` and `AXIOM_PORTAL_URL` equal to the authorized beta HTTPS origin. Set secrets using the provider controls. The beta build guard rejects production defaults when beta mode is selected.
5. Apply the reviewed 16-file migration chain in order only after the target is confirmed and a backup/recovery plan exists. In a source-free beta project verify the migration ledger, role permissions and private buckets afterward. Confirm real-data release switch is closed. Rehearse a DB and object restore before admission. Check anonymous access to the URLs, coach MFA, wrong-role navigation, attachment revocation, signed-link exposure, export, and a complete deletion rehearsal.
6. Create only controlled synthetic invitations for the initial beta rehearsal. Use the administrator to tag Private Beta requests before sending. Keep the release gate closed for real users until the required approved documents and readiness evidence are recorded. Retain a rollback deployment and restore plan.

Developer work once authorized includes deployment, migration, SMTP tests, scoped synthetic enrollment, managed recovery verification, criteria-based acceptance documentation, and operating handover. Do not paste SMTP passwords, database passwords or AI keys in chat.

## Transactional email setup

Recommended provider: [Resend](https://resend.com/pricing). The published plans show free 3,000 messages/month and Pro USD 20/month for 50,000 messages. Check account limits before launch, including the free daily cap. Five participants suit the free tier if Auth and reminder traffic is controlled.

1. Open **Domains → Add domain** in Resend and choose a dedicated subdomain such as `notify.<owned-domain>`. Add the **exact** DNS records Resend provides, including DKIM TXT and custom return-path SPF TXT and MX. Keep SPF to one policy at each hostname. Add or review the organization's DMARC TXT policy at the appropriate `_dmarc` hostname and confirm alignment. Wait for verified sender status. Use a confirmed generic From address on the verified domain.
2. Generate a sending-only Resend key for that domain. In **beta Supabase → Authentication → Email/SMTP settings**, use host `smtp.resend.com`, port **465** for implicit TLS or **587** where STARTTLS is configured, username `resend`, the scoped API key as the password, and the approved From address and name. Keep default sender and tracking disabled where they conflict with one-time Auth links. [Resend SMTP details](https://resend.com/docs/send-with-smtp)
3. Send an invitation and a recovery or email sign-in link to controlled test inboxes, including an iPhone mailbox. Check SPF/DKIM alignment, sender display, one-time link consumption, expiry, redirects and bounce handling. Use neutral subjects and no health details. Existing transaction templates for messages and agreement updates still require a delivery workflow and production verification.

## AI recommendation and cost

Keep **synthetic** for the first acceptance pass. The current external adapter is OpenAI Chat Completions with structured output. It sends fixed system prompts and an allowlisted topic for template selection. Authorized client facts and response assembly stay in AXIOM; the external request is not a free-form clinical reasoning integration. Do not treat its use as approval for sending health information. The candidate sets `store:false`; that flag is not a zero-retention contract.

Recommend `gpt-4.1-mini` for controlled synthetic provider validation after owner approval. Published standard rates are **USD 0.40/M input tokens** and **USD 1.60/M output tokens**. At five beta clients × five requests/day × 30 days, plus 150 coach requests, **900 requests** at a 768-token reservation and up to 80 output tokens give a conservative **about USD 0.36/month** if those limits hold. At 3,000 calls the same estimate is about USD 1.21. Verify the actual model, token counts, rates and terms before enabling. [OpenAI model and pricing](https://developers.openai.com/api/docs/models/gpt-4.1-mini)

1. Review the data flow, retention, residency, security, DPA and applicable health-data terms with counsel and privacy reviewers. Consider whether any approved retention settings or contractual controls are required. Keep consent, allowed topics, MFA, source checks, fallback, human approval, and medical boundaries in place.
2. Create a separate provider project and restricted server key. Set `AXIOM_AI_PROVIDER=openai-compatible`, `AXIOM_AI_MODEL=gpt-4.1-mini`, `AXIOM_AI_API_KEY`, and, **only after approval**, `AXIOM_AI_ENABLE_PAID=true` in the **beta Vercel project's server-side environment variables**. Never prefix the key with `NEXT_PUBLIC_`. Verify access with fictional prompts before using a credential on any participant-facing release.
3. If approved for five users, a restricted beta operator can set `axiom_private.guide_budget.monthly_micros=1500000` and `request_micros=500` on its singleton row. This reserves an application-side USD 1.50/month, up to 3,000 external calls, independently of provider alerting. Keep provider project budget alerts and model permissions; alerts are not hard stops. The existing limits are five requests/hour and 20/day per actor. Verify the actual token reservation covers the deployed prompts. Leave the budget at zero and provider disabled until authorized.

## Owner testing on iPhone

Open the **authenticated Cloud acceptance tour** in your Codex account. Choose Coach or a fictional client, inspect the workflow screenshots and records, and use the checklist. The tour is a review aid with synthetic data, not a provisioned Supabase account or an iPhone Safari application test. For real sign-in UAT, reserve synthetic email addresses for the three scenarios in the isolated beta project after SMTP is verified.

Check Today and navigation, onboarding and accepted-document download, tracking and feedback, coach access and assignment boundaries, consent revocation, and settings. Record which steps you tested, your device and date. A missing beta pilot dependency leaves that gate closed.

Live baseline: web v0.8.5, commit `cd366f2917cf6b172ebbacc4ff22e3a109791da4`, Vercel `dpl_ELGQYw3ejVRFPaMi3HHooAGEHVe4`. Synthetic RC1 reference: `v0.8.6-rc.1`, commit `76fc5200e8528eee604b2cc898ee7e9e2a53145f`. Before making GitHub private, confirm that the authorized Vercel integration, CLI deploy identity, CI, collaborators, and owner recovery can still access the repository. Do not change visibility until coordinated.
