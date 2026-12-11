# Development candidate verification

Candidate versions are web v0.8.2 and native v0.1.1. The existing development deployment remains v0.8.1. This candidate uses synthetic data and its legal agreement catalog ships empty. The agreement and sandbox membership migrations are tested in the disposable database harness. Neither has been applied to the live development database.

| Check | Evidence |
| --- | --- |
| Web release gate | Unit, Next.js build, browser workflows, authenticated intelligence integration, liveness, landing page and security header assertions |
| Agreement database gate | Existing identity and activation migrations plus the candidate migration, exercised in temporary PostgreSQL with separate client and consultant roles |
| Agreement browser flows | Required review before workspace, initially unchecked affirmation, saved receipt and plain-text download |
| Research | Each existing public catalog returned citations for a generic, non-client topic. No client context was transmitted. |
| Membership sandbox | Synthetic billing events, replay, cancellation state, refund history, owner-only records and administrator MFA checked in PostgreSQL. |
| Transactional templates | Verified generic notices omit client content and authentication links are restricted by origin, path and purpose. Sending remains disabled. |
| Export | Owner-scoped allowlisted fields, verified identities, JSON download and schema check against 25 live table definitions without reading their data |
| Mobile | TypeScript, seven contract tests, iOS and Android Expo bundles and Chromium responsive tests |
| Synthetic restore | Compressed an isolated database holding four synthetic agreement versions and one receipt. Restored in a fresh temporary instance, checked record counts and verified a second client could not see the receipt |
| Commercial guard | Candidate remains blocked on the documented acceptance register |
| Manual tests | No physical device, real payment, production email delivery, independent assessment or moderated end-user acceptance performed |

The web dependency audit passed. The mobile audit retains 22 advisories, including four high-severity entries in the Metro asset and Expo Router dependency chains. Upgrading those dependencies requires an SDK-aligned compatibility pass and device verification. The production Supabase restoration drill must additionally cover object storage, Auth configuration, runtime credentials and an interruption/rollback exercise.
