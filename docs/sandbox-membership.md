# Membership sandbox

The candidate includes one configurable synthetic recurring plan and a private append-only event ledger. A synthetic operator can record renewal, payment failure, scheduled cancellation, cancellation, refund and complimentary access events. Identical repeats are idempotent. Out-of-order older events remain in history and do not replace a later state. A refund entry preserves the observed subscription state. Plan currency and renewal amount are validated before writing.

Client accounts can retrieve only their own sandbox history. The aggregate business view requires an active admin with MFA. No client, consultant or public API caller may write ledger events. A restricted database operator uses the private recording routine with a verified synthetic admin identity. Populate the singleton plan and enable `NEXT_PUBLIC_AXIOM_BILLING_SANDBOX=true` only for synthetic staging. The default build hides these panels. The migration and config are staged separately from the live database and do not gate existing client enrollment or record access.

`npm run test:candidate:db` uses synthetic records to check replay, out-of-order events, refunds, complimentary status, cross-client isolation, consultant denial and administrator MFA.

## Live provider activation decisions

Approve price, currency, tax, refund rules, grace periods, billing contacts and mobile store policy before enabling a provider. A future Stripe adapter should validate signed events on raw bodies, enforce timestamp tolerance, map immutable provider account and subscription identifiers to established memberships, reconcile out-of-order delivery, and preserve a durable idempotency key. Keep provider customer data separate from health records. Compare sandbox export totals with provider statements before any live charge. Set the commercial web origin only for an approved commercial environment. No credentials, payment collection, automatic refunds or mobile purchase flows are configured.
