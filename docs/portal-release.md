# Coach and client portals

Web v0.8.4 separates role-specific entry points. Use /coach for assigned client work and /client for client onboarding and records. Existing invitation and recovery redirects still use the root route with links to both portals. Sign in through the portal for your account. A wrong-role session receives a link to its own portal before the other role's workspace loads.

The coach starts at Overview. Use Clients for the directory, records and messages. Review queues collects check-ins, BIO and FUEL work. CORE intelligence provides portfolio and case work. Research is available separately without opening a case. Enrollment, Beta operations and Settings each have their own tab. Linking to a section and browser Back use the page fragment.

The agreement and beta schemas now support published, versioned acceptance records and optional screenshot permission. A separate release switch remains closed until the approved real-data beta conditions are met. Existing invite-only test flows retain the no-payment access path. See the [private beta operating guide](private-beta.md) and [counsel review packet](legal/private-beta-review-request.draft.md).

## Acceptance to run with synthetic accounts

1. Sign into both portals and try the opposite role's URL. Verify the role link appears and the unauthorized workspace stays hidden.
2. For a coach, complete MFA, navigate directly to each section, and open an assigned case and messages. Revoke client consent and check subsequent data requests. Try mobile viewport navigation and keyboard focus.
3. In an isolated test project, tag a pending invitation Private Beta, confirm adulthood, accept each required approved fixture version, and download receipts. With the release gate closed, activation must fail. Staging operators can open the gate solely for synthetic test data while completing UAT.
4. Verify complimentary status never requests payment, submission of feedback with optional screenshot, and removal of screenshot access by its owner.

The database migration ledger is reconciled with source. The previous READY web deployment is the rollback target. The additive schema can remain in place on web rollback. Closing the beta gate is separate from web rollback.
