# Production operations draft

## Architecture and data boundaries

```mermaid
flowchart LR
  C[Expo client] --> A[Supabase Auth]
  W[Next.js client and consultant portal] --> A
  C --> P[Supabase PostgREST and RPCs]
  W --> P
  P --> R[(Postgres and RLS)]
  C --> S[Private storage]
  W --> S
  S --> R
  C --> I[Intelligence API]
  W --> I
  I --> P
  I --> F[Synthetic response provider]
  P --> L[Private agreement catalog and receipts]
```

The portal and native app use client publishable configuration. Supabase verifies identity and owns row access decisions. Consultants must still satisfy MFA, active assignment and the relevant consent scopes. GUIDE threads stay owner-only. The separate shared summary travels through its explicitly authorized read path. The optional intelligence provider adapter receives a constrained template topic. Any future provider flow that sends real client data requires a separate approved design and contract.

| Data class | Location | Review needed |
| --- | --- | --- |
| Identity and authentication | Supabase Auth and profile records | Minimum fields, recovery sessions, administrative access |
| Client wellness, biological and coaching records | RLS-protected tables | Data export scope, retention and deletion |
| Photos and reports | Private object storage | Lifecycle, redaction, file screening, cached or signed links |
| Conversations and approvals | GUIDE, CORE and messaging tables | Private transcript retention, summaries, processor changes |
| Legal evidence | Private catalog and acceptance records | Immutable text, identity minimization and retention |
| Billing and contact | Future processor and account data | Vendor contracts, refund authority, protected notices |
| Backups and operational logs | Service operators | Retention, regional access and sensitive-field masking |

## Release procedure

Run the web release gate, Expo export checks, SQL assertions against a disposable synthetic environment and the manual matrix. Produce a commit, migration ledger, rollback candidate and exact source comparison. The public liveness route reports only whether its handler responded. Keep database and provider checks private and alert on status independently. Use `npm run commercial:check` before commercial promotion. Fill acceptance evidence with a dated owner, artifact and exact release. Record any approved scope deferrals separately from mandatory gates.

## Incident response and support

1. Assign a primary incident lead and owner/processor escalation contacts. Restrict incident evidence to approved staff. Record time, account and system identifiers, scope and actions without copying health information into broadly accessible tickets.
2. Contain using the affected system’s controls. Revoke sessions or file access when appropriate, pause relevant sends or integrations, rotate confirmed exposed secrets and prevent further data handling while investigating. Preserve evidence with access logs and restricted storage.
3. Determine affected records and clients and evaluate notification obligations with qualified counsel. Use approved communications that omit unnecessary health details. Track deadlines and decisions.
4. Restore from a verified release or backup, recheck RLS, assignments, consent, private bucket policies and uploads, and confirm no unresolved high findings before reopening.
5. Support staff should verify identity through an approved channel for account export or deletion. Document request dates, processor follow-up, applicable retention and notices. Do not include biomarker values, symptoms or message excerpts in ordinary email.

## Recovery drill and monitoring

Recovery objectives require owner approval. In a disposable separately authorized environment, restore a synthetic database backup and storage snapshot. Record backup timestamp, checksum, migration ledger and restore duration. Compare table counts and sample relationship integrity. Verify authentication setup, policy functions, safe upload/download, consent revocation, agreement integrity and private storage. Record observed recovery time and recovered data interval against agreed objectives. Tear down synthetic copies under the approved retention process.

Set separate alerts for public uptime, application errors, database availability, failed notifications, provider latency and AI spending. Use counts and status codes instead of payloads. Confirm access review and incident paging through a synthetic alert drill. A disposable agreement database was successfully restored with synthetic records and a cross-client isolation check. The production restoration and monitoring alert drills remain open.

Set distinct `AXIOM_STAGING_SUPABASE_ORIGIN`, `AXIOM_STAGING_WEB_ORIGIN`, `AXIOM_COMMERCIAL_SUPABASE_ORIGIN` and `AXIOM_COMMERCIAL_WEB_ORIGIN` in the commercial promotion environment. The gate checks these against the existing development origins and supports explicit `AXIOM_DEVELOPMENT_SUPABASE_ORIGIN` and `AXIOM_DEVELOPMENT_WEB_ORIGIN`. Verify separately that each client bundle and server actually uses the matching project and environment variables. Origin validation alone cannot establish physical data isolation, credentials, backup access or private service routing.
