# Private beta verification matrix

The approved synthetic suite uses separate coach and client sessions, browser network fixtures and PostgreSQL authorization fixtures. Results below are scoped to the paths exercised. Fixture success does not verify mail delivery, an approved legal policy, deployment backup restoration, or real participant handling.

| Workflow | Evidence |
| --- | --- |
| Coach sign-in with MFA | Browser enrollment regression against live v0.8.4 verified MFA before showing enrollments, both administrator and consultant behavior. |
| Create and receive a beta invitation | PostgreSQL fixture created an invitation, classified it and verified eligibility. Browser fixture exercised ordinary enrollment history. External delivery remains pending on SMTP setup. |
| Activate, accept contracts, receive receipts | PostgreSQL tests passed actor binding, affirmative acceptance, content hashes, missing and outdated agreements, activation gating and mandatory reacceptance. Browser downloaded a synthetic accepted document. |
| Configure sharing | Browser grant and revoke passed for intelligence, BIO, FUEL and CORE. Separate PostgreSQL tests verified role and consent predicates. |
| Intake, assessment and goals | Browser submitted structured intake, optimization and goal records. Multi-goal acceptance with distinct personas remains open. |
| Measurements and photos | Browser saved measurements and uploaded and removed a synthetic private photo. Physical device capture remains open. |
| Laboratory report and confirmation | Browser preserved PDF, CSV and image fixtures, proposed recognized values, and saved only upon explicit confirmation. |
| Nutrition, hydration, interventions and wellness | Browser entered food, water, protocol documentation, observations and check-in records. Approved target negotiation and revocation passed in fixtures. |
| GUIDE and CORE | Browser and API suites tested bounded synthetic replies, shared summaries, authorized portfolio and timeline, source links, review decisions and approved educational guidance. Synthetic output and external research records are distinct. |
| Messages | Browser passed client-to-coach delivery through authorized fixtures and hid records after consent withdrawal. A real notification delivery drill remains pending. |
| Progress report | Existing authorized JSON export uses fresh authorization checks. The candidate adds a printable branded document with fresh authorization before print. |
| Beta feedback | Browser attached and withdrew an explicitly permitted screenshot. PostgreSQL checks exercised ownership, reviewer MFA, and consent and screenshot revocation. |
| Export and deletion | Browser downloaded owner-scoped JSON. The existing owner-only deletion request path was tested in a rolled-back database fixture. Fulfillment and backup retention require approved procedures. |
| Suspension and reactivation | Candidate PostgreSQL fixtures cover MFA, denial after suspension with the same session, eligible reactivation, terminal closure and audit history. |
| Interrupted sessions and unauthorized access | Browser wrong-role navigation and synthetic denial tests passed. A device-level session and actual Safari acceptance run remains open. |

## Migration and environment reconciliation

The three requested migrations are in the live Supabase ledger at versions 20261211231741, 20261211231749 and 20261211231756. They created 13 protected tables under `axiom_private`. Looking at public tables alone will still show 44. The live gate is closed and the agreement catalog has zero published documents. There is no reason to replay the three migrations.

The approved legal and beta controls stay closed while engineering changes are tested. Synthetic PostgreSQL restore does not verify recovery from the managed project's backup. Verify a representative export or restoration in an approved isolated environment before applying the candidate lifecycle migration. Follow the [owner approval packet](beta-owner-approval.md).

## RC1 owner acceptance closeout

| Gate | Executed evidence | Remaining beta verification |
| --- | --- | --- |
| Release checks | 44 unit tests, 10 PostgreSQL suites, browser workflows and GUIDE/CORE API integration passed on the closeout candidate. Dependency audit reported zero known vulnerabilities. | Repeat against the deployed beta revision and document iPhone Safari acceptance. |
| Private storage and authorization | Live production BIO and Client Intelligence authorization suites passed in rolled-back fixtures. Report and progress-photo reads use authenticated Storage downloads. | Exercise actual beta object upload, removal of consent, subsequent download denial and stale cache behavior. Verify expiration and post-revocation behavior for any signed links introduced elsewhere. |
| Consent, agreements and membership | Local database tests passed client isolation, consent, authenticated acceptance, reacceptance, membership, suspension and audited reactivation. Browser tests exercised consent and routes with fixtures. | Verify the managed beta project with two restricted client sessions and a consultant at both MFA levels. Publish approved agreements only after review. The lifecycle migration remains held from production. |
| Export and account deletion | Browser owner export passed in fixtures. The live deletion request suite passed with rollback. | Verify beta exports and rehearse deletion fulfillment against approved retention rules, including backups and files. |
| Recovery and incident response | Local PostgreSQL restoration exercise passed. The owner packet defines the provisioning, incident and recovery sequence. | Restore an actual managed beta backup plus representative private objects and document recovery time and authorized access after restore. |
| AI, email and demo | Synthetic GUIDE/CORE and API regressions passed. The owner walkthrough contains fictional personas and screenshots from the running candidate at desktop and iPhone viewport widths. | The owner walkthrough is read-only. Verify actual isolated account sign-in and transactional delivery. External AI remains gated. |
