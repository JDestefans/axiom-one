# AXIOM//ONE

Development portal for synthetic data. v0.3.3 is the accepted baseline at commit `b820c1a2c64b4986f46676db78dd877b8c0ff5b6`. Sprint 03 builds on its deployed Supabase schema, enrollment functions, MFA and sharing controls.

## Development

Run `npm ci`, `npm test` and `npm run build`. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` together in `.env.local` to connect a development Supabase project, then run `npm run dev`. The browser suite uses synthetic mocked responses. With a local build running, use `AXIOM_LOCAL=http://localhost:3000 npm run test:browser` and set `AXIOM_CHROMIUM` if Chromium is installed outside `/usr/bin/chromium`. The deployed enrollment Edge Functions accept calls from the configured production origin.

Sprint migrations live under `supabase/migrations/`. The historical migrations and enrollment Edge Function source were recovered from the accepted Supabase deployment. Apply migrations in order on a fresh Supabase project. On the production project, apply only migrations absent from its migration ledger. Deploy the enrollment Edge Functions with JWT verification enabled and configure their deployment origin before using them in another project. To run the database assertions, execute `supabase/tests/client_intelligence.sql` inside a transaction that ends with `rollback;` against an isolated development database or the verified baseline. The SQL uses synthetic records and exercises the real policies with several authenticated roles.

## Release

1. Fetch `origin/main` and verify the tested revision is based on the current release.
2. Run the automated tests and production build. Verify the SQL migration and assertions against the intended schema in a rolled-back transaction.
3. Push the tested revision. Apply the reviewed Supabase migration through the migration ledger.
4. Deploy the tested source to Vercel, verify its source matches the Git commit, then check the production origin, browser session and authorized data paths. Keep prior releases available for rollback.

## Client intelligence

Client intelligence sharing requires the original profile and goals consent plus a separate opt-in. Staff must have an active assignment and verified MFA. Private progress photos remain client-only. Standard Supabase transport and RLS protect messaging. It is an asynchronous portal inbox.

The interview guide may select an approved unanswered prompt. The default guide is deterministic. No external AI model receives client answers, writes records, offers treatment advice or manages care. Optimization ratings are self-reported, equally weighted and non-diagnostic. The review queue sorts new side-effect observations ahead of recent check-ins and messages.

See [Sprint 03 acceptance](docs/sprint-03-acceptance.md) and [AXIOM//BIO architecture and acceptance](docs/axiom-bio.md). Run `supabase/tests/axiom_bio.sql` in a rolled-back transaction to verify the BIO data policies.

See [Sprint 04 closeout](docs/sprint-04-closeout.md) and [FUEL architecture and acceptance](docs/axiom-fuel.md). Run `npm run release:check` and the rollback SQL suite in `supabase/tests/axiom_fuel.sql` before deploying FUEL changes.

See [Sprint 05 closeout](docs/sprint-05-closeout.md) and [GUIDE architecture and acceptance](docs/axiom-guide.md). The release gate includes `npm run test:integration` for the assistant API with a synthetic Supabase fixture. Run `supabase/tests/axiom_guide.sql` in a rolled-back transaction to verify real database authorization, quotas and approval behavior.

See [Sprint 06 closeout](docs/sprint-06-closeout.md), [CORE architecture and acceptance](docs/axiom-core.md), and the [Sprint 08 native mobile plan](docs/sprint-08-mobile-plan.md). Verify the additive CORE migration with `supabase/tests/axiom_core.sql` inside a rolled-back transaction.

## Commercial readiness

- [Private beta operations and separate readiness gates](docs/private-beta.md)
- [Production readiness register](docs/production-readiness.md)
- [Release, incident response and recovery](docs/production-operations.md)
- [Agreement publishing and acceptance controls](docs/legal/operations.md)
- [Synthetic membership and billing handoff](docs/sandbox-membership.md)
- [Native build and TestFlight preparation](docs/sprint-08-native.md)

Run `npm run commercial:check` for the mandatory acceptance gate. Development regression checks remain available through `npm run release:check`. Approved agreement versions are managed separately from source-controlled legal drafts.
