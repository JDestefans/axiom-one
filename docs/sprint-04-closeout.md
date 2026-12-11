# Sprint 04 closeout

Baseline: v0.5.0, GitHub commit `cba338dfb65d5cabb3c1ecd6b1672eefd4451dd3`, Vercel deployment `dpl_APTs9Kh8DzrBr21HWqP6Do7mfg5C`. All 39 deployed files matched the GitHub source. The production alias served v0.5.0.

| Check | Result |
| --- | --- |
| Existing unit tests | 10 passed |
| Sprint 03 and BIO browser regression suite | Passed on deployed assets with synthetic API responses |
| Enrollment, forced passwords and consultant MFA browser regressions | Passed on deployed assets with synthetic API responses |
| Live Supabase BIO and client intelligence assertions | Passed in rolled-back transactions using synthetic rows, including cross-client access, MFA, consent revocation, normalization, report review, messaging and photo policies |
| BIO capture | Browser tests exercised local PDF text extraction, CSV, editable drafts, manual entry, image preservation, history, and monitoring. The database tests checked source linking, conversion, duplicate rejection and consultant review |
| Storage access and expiry | Original documents and photos use authenticated downloads from private buckets. The app issues no signed URLs to expire. New reads check current RLS and consent. Copies already downloaded are outside the portal |
| Signed-in production user acceptance | Pending. Run the synthetic client and MFA consultant walkthrough through the production UI |

Use the [Sprint 03 checklist](sprint-03-acceptance.md) and [BIO acceptance steps](axiom-bio.md).
