# Development candidate verification

Candidate versions are web v0.8.2 and native v0.1.1. The existing development deployment remains v0.8.1. This candidate uses synthetic data and its legal agreement catalog ships empty. The agreement migration is tested in the disposable database harness. It has not been applied to the live development database.

| Check | Evidence |
| --- | --- |
| Web release gate | Unit, Next.js build, browser workflows, authenticated intelligence integration, liveness, landing page and security header assertions |
| Agreement database gate | Existing identity and activation migrations plus the candidate migration, exercised in temporary PostgreSQL with separate client and consultant roles |
| Agreement browser flows | Required review before workspace, initially unchecked affirmation, saved receipt and plain-text download |
| Export | Owner-scoped allowlisted fields, verified identities, JSON download and schema check against 25 live table definitions without reading their data |
| Mobile | TypeScript, seven contract tests, iOS and Android Expo bundles and Chromium responsive tests |
| Synthetic restore | Compressed an isolated database holding four synthetic agreement versions and one receipt. Restored in a fresh temporary instance, checked record counts and verified a second client could not see the receipt |
| Commercial guard | Candidate remains blocked on the documented acceptance register |
| Manual tests | No physical device, real payment, production email delivery, independent assessment or moderated end-user acceptance performed |

The web dependency audit passed. The mobile audit retains 22 advisories, including four high-severity entries in the Metro asset and Expo Router dependency chains. Upgrading those dependencies requires an SDK-aligned compatibility pass and device verification. The production Supabase restoration drill must additionally cover object storage, Auth configuration, runtime credentials and an interruption/rollback exercise.
