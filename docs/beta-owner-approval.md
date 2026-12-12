# Private beta owner approval packet

## Decisions that block real-data private beta

1. **Approved environment.** Identify the isolated beta Supabase project and restricted web host, the authorized deployment team, and the administrator who can verify backup retention and approve a disposable restore. Provide project references and access grants through the providers. Keep tokens and SMTP credentials out of this repository and chat.
2. **Legal and privacy.** Route the [counsel review packet](legal/private-beta-review-request.draft.md) and [draft agreement inventory](legal/drafts.md) to qualified counsel. Return the final exact text, legal entity, version, audience, effective dates and sign-off references. Approve the actual Privacy Policy and participant disclosures for biological information, AI limitations, independent decisions, emergencies and investigational-compound education. Confirm optional sharing stays optional and define retention, access, export and deletion before admitting participants.
3. **Safety and security.** Designate owners for security and incident response. Complete the beta project's restoration rehearsal, private file access and revocation checks, controlled invitation delivery, and high/critical remediation. Record approval in the separate private beta register. Assign a privacy-request operator and approve retention and identity verification before fulfilling a deletion.
4. **AI processing.** Keep the synthetic provider for the initial cohort unless you separately approve an external provider, processing agreement, data flow and budgets. Confirm the configured environment and model availability before changing provider mode.
5. **Admissions.** Authorize named adult participants and approved onboarding text after the gates pass. Instructions and distinct internal versus production decisions are in the [beta operations](private-beta.md) guide.

## Transactional email configuration

1. Choose a transactional provider and approve the plan and a dedicated sending subdomain. In that provider, verify the approved From address and sender name. Generate a scoped SMTP credential and record host, port, username and TLS requirements in the approved secret store.
2. Publish exactly the SPF, DKIM and custom return-path records supplied for the sending domain. Merge SPF mechanisms into the existing policy if needed. Confirm DMARC alignment and reporting before tightening enforcement. Verify DNS via an independent resolver and retain evidence of authentication results.
3. In the **beta** Supabase Auth configuration, set the expected Site URL and an explicit redirect allowlist for approved invite and recovery callbacks. Set custom SMTP host, port, username, password, sender and rate limits. Stage the invite and recovery templates with the service's secure confirmation link variables. Keep public signup disabled.
4. Use provider sandbox or controlled addresses to verify actual invitation delivery, activation, recovery expiry and replay protection. Confirm link scanners cannot consume a participant's one-time action unexpectedly. Verify bounce handling and make failed delivery visible to the owner.
5. Configure transactional dispatch for messages, agreement updates and beta notices through the approved provider. Use opaque events and generic content. Keep health records, message bodies and unnecessary personal details out of email and provider logs. Confirm delivery, retry, duplicate behavior and a quiet period before opening beta.

## Commercial and native decisions

Approve business entity and insurance coverage, membership price, tax and refund rules, payment-provider terms, branded domain, contractual review, and public terms before a commercial release. Apple distribution requires an authorized Apple Developer team, signing access, bundle identifiers, an Expo project and testers. Native distribution and wearable integrations are independent of web beta approval. Review GitHub private conversion by first confirming Vercel integration access, collaborator grants, CI runners and owner recovery.

Recurring costs are currently unquoted. Gather provider estimates for hosting and managed database, restorable backups, email delivery, support, optional external AI, payment processing, insurance and app signing. Compare fixed plan minimums and volume-based rates using expected member count, mail volume, storage and AI use. No plan purchase is implied by this packet.
