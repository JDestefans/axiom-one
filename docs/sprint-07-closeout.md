# Sprint 07 closeout

The verified starting release was web v0.8.0 at GitHub main and tag v0.8.0, commit `32495a66819244dafd5cb62f171e243f209f22df`. The production Vercel deployment was READY at `dpl_5hUs5g49m82kU7kY6dgwCmRYP4vY`. The database baseline had 43 public tables with RLS and eleven migrations.

- The web release gate passed the unit suite, dependency audit, Next.js build, Chromium browser regression and GUIDE/CORE API integration. The synthetic enrollment browser check also passed.
- Supabase authorization tests ran inside transactions that rolled back. Client intelligence, BIO, FUEL, GUIDE and CORE passed. Coverage included consultant MFA, client isolation, scoped consent and subsequent-read revocation, private records, lab normalization and review, nutrition approval, GUIDE budgets, CORE decision audits and guidance delivery.
- CORE citation tests verified records originate in simulated primary sources and retain provenance. Research-provider availability and current published findings vary. CORE and GUIDE are server-side, with synthetic responses enabled for development and no new external AI connectivity commissioned in Sprint 08.
- Sprint 08 keeps the web portal and consultant workflows. The shared nutrition plan status and public backend configuration are now used from both entry points.

Fulfillment of deletion requests, signed mobile distribution, provider integration and human device acceptance require separate verification.
