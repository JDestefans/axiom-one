# Sprint 06 closeout

The accepted baseline was v0.7.0 at GitHub commit `45f8186fe5fe3d58a800a3f470c80c124ab721f6` and Vercel deployment `dpl_5QyoNro8Q9JxP1j9Udr7qiRjnDNP`. The working tree was clean. All 63 tracked source files matched the deployment. Live Supabase reported 40 public tables with RLS.

- The baseline release gate passed 20 unit tests, the dependency audit, the production build, the synthetic browser suite and the GUIDE API integration suite.
- Enrollment authentication and MFA regressions passed separately.
- Rolled-back tests against live Supabase verified ownership, isolation, private conversations, consent and summary revocation, proposal approval, deletion, rate quotas and the zero remote budget.
- Production uses the synthetic provider. A signed-in user acceptance walkthrough that exercises the live frontend and database together remains pending.

See [GUIDE acceptance and privacy](axiom-guide.md).
