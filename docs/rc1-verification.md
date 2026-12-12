# AXIOM//ONE RC1 verification and handover

RC1 is the web v0.8.6 synthetic candidate. The live web baseline is v0.8.5 at `cd366f2917cf6b172ebbacc4ff22e3a109791da4`. Existing production URLs remain /coach, /client and /about. The RC1 branch preserves the web deployment until an approved isolated beta environment is available.

## What changed

- Coach navigation includes Command Center, Clients, CORE Intelligence, Review Queue, Messages, Research, Reports, Beta Management and Settings, with Enrollment retained as its own action area. The command center combines readable scope-aware portfolio counts and a short review queue. Messages and Reports open the assigned client directly.
- The client has Today, Track, GUIDE, Progress and Profile sections, with shortcuts to wellness, nutrition and check-ins. Today shows the most recent goal and wellness entries, approved consultant guidance, and daily food and water totals. The client has a branded home-screen manifest with no service worker or offline health-data cache.
- Eight branded report templates select authorized timeline sources with bounded dates. Reports contain recorded values, source tables, dates and contextual limitations, and exclude private consultant case items. The printable view rechecks access before printing. These are timeline reports. More detailed narrative summaries and formal delivery workflows remain available for later review.
- The existing candidate suspension, reactivation and termination migration carries forward. Gate closure, MFA and audit behavior are tested. Agreements still require an approved catalog entry and affirmative client acceptance. The production catalog is empty.

## Synthetic acceptance instructions

Run `NEXT_PUBLIC_AXIOM_BILLING_SANDBOX=true npm run release:check` with Chromium installed as described in the repository CI workflow. Set `AXIOM_SCREENSHOTS` to an absolute writable directory to capture the portraits, beta management view and synthetic PDFs. The browser harness signs into its intercepted fixture backend. The credentials in that script are fixture inputs and have no live account access.

The database suite applies all migration files to an isolated PGlite instance with a small Supabase auth and storage metadata stand-in. It uses:

| Persona | Executed assertions |
| --- | --- |
| A, body composition | Multiple goals, recorded weight, nutrition and hydration totals, private photo ownership |
| B, biological observations | Report metadata, two normalized biomarker results, wellness, documented intervention and authorized CORE timeline |
| C, privacy | Owner-only GUIDE thread, blocked cross-client reads, revoked sharing reported to an assigned coach |
| Coaches | AAL1 denial, authorized AAL2 readings, unassigned AAL2 denial, lifecycle audit and termination |

The individual persona assertions complement the broader browser scenario and modules. Three separate full device workflows, physical iPhone Safari, real message delivery, and approved deletion fulfillment still require acceptance in the designated environment. To provision manual test accounts there, use the administrator-only invitation flow with three distinct permitted synthetic addresses and a separate synthetic coach, then apply the cohort-specific checklist in [Private beta operations](private-beta.md). Configure and test SMTP first. Do not use real participant data in this exercise.

## Verification boundaries and corrections

The tests first rejected a missing food log date and a CSV provenance label attached to a PDF. The fixtures now use a dated food record and matching PDF provenance. A coach overview check also caught an invalid query adapter, which was replaced with a client-only nutrition component using the standard query builder. The rerun executes every SQL suite, browser and assistant integration before presenting synthetic evidence. The isolated backup exercise verifies restored legal records, biological observations, storage metadata and participant isolation. It does not restore managed Supabase services or the underlying storage bytes.

The Linux WebKit package downloaded, but the host lacked GTK, Graphene and other runtime libraries. Browser acceptance uses Chromium in desktop and mobile viewports. Platform-specific installation and physical iPhone Safari remain open. No offline sensitive content was enabled.

## Migration and rollback

The live ledger contains 15 migrations. The agreements, synthetic ledger and beta controls are already installed under `axiom_private`. The 16th migration, `20261212000450_beta_access_lifecycle.sql`, is pending an approved target and verified backup. Do not replay earlier migrations. The synthetic suite tests current dependency order, privileges, reactivation, denial on an existing session and restore.

Before applying this migration to beta, identify the target project, verify a recent restorable backup and storage recovery path, and rehearse outside production. Record the project, backup reference, migration digest, operator and timestamps. Verify the release switch is closed during rollout. Check the live ledger and RPC privileges afterward. Keep the preceding verified web artifact for rollback. If a beta access problem occurs, close the release gate and roll back the web artifact while preserving audit data. A restore involving actual client records requires incident leadership and approved recovery handling.

## Decision

Synthetic RC testing is independent of real-data acceptance. Private beta remains closed pending the designated target environment, backup and recovery, approved legal agreements, privacy and security acceptance, actual invitation delivery, and owner sign-off. Commercial production remains closed under its additional billing, business and distribution gates.

[Owner decision checklist](rc1-owner-decisions.md) · [Legal review packet](legal/private-beta-review-request.draft.md) · [Operations](production-operations.md) · [Native build and TestFlight](sprint-08-native.md) · [Commercial roadmap](production-readiness.md)
