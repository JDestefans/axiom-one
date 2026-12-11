# AXIOM//GUIDE and the shared AI boundary

## Release behavior

v0.7.0 uses a deterministic, synthetic provider. It offers a private conversational workspace, guided intake prompts, source-backed reflections, wellness and goals proposals, and independently revocable client-authored summary sharing. Assistant reflections are curated templates. Exact record values are rendered locally as separate recorded facts, with source, record key, available date and quality indicators. Counts describe records available to the current viewer and can be incomplete.

The authenticated Next.js server endpoint verifies the bearer token with Supabase. GUIDE accepts only the owning client's request. CORE requires active staff MFA, an assignment, profile and intelligence sharing and a separate CORE grant. Context queries run as the caller and obey existing BIO and FUEL policies. Access is revalidated before and after loading bounded, purpose-specific context. CORE never queries original GUIDE turns. Its individual-client API covers case summaries, portfolio preparation, longitudinal reviews, BIO, nutrition, protocols, data quality, research preparation and review cues. A consultant portfolio UI and live research tools are future work.

The versioned provider adapter can select a bounded template using an OpenAI-compatible request. Server-side configuration requires `AXIOM_AI_PROVIDER`, `AXIOM_AI_ENABLE_PAID`, `AXIOM_AI_MODEL`, an `AXIOM_AI_API_KEY` and a nonzero private database budget. The production release is synthetic-only with a zero external spending budget. The remote adapter takes only a predefined topic enum. It does not send prompts typed by clients, context records, identifiers, measurements or transcripts. Strict response validation accepts only the requested template identifier. Timeouts, malformed output and transport errors fall back to the local template. The provider path cannot invoke write tools.

Database reservations are atomic across concurrent calls: five requests per rolling hour, 20 per rolling day, and 768 reserved tokens per request. The private monthly budget is charged an upper bound per configured remote attempt. Rejected or failed attempts can consume a reservation. The app does not present these reservations as actual provider invoices.

## Privacy and approvals

Seven new public tables have RLS. Private conversation, turn, proposal, usage, summary, consent and action-audit records are separate. Each saved turn references a usage reservation and records provider, model and prompt version. Stored turns are client-owned app records, not cryptographically attested provider transcripts. Effects on health or care are not inferred from them.

A client writes and explicitly shares each summary. It is shown as a separate summary, under current consultant assignment and MFA. Revocation blocks future reads. Conversation deletion cascades to the original messages, pending proposals and shared summaries. Approved changes remain in the original wellness or VECTOR records. Audit rows retain action type, time and identifiers without messages. Backups and already-viewed copies are outside live deletion. This increment does not impose an automatic retention expiry.

A proposal may add a preset nonclinical habit, change an owned VECTOR goal's status, or enter one wellness record for a recent date. The owner reviews the fields and explicitly approves. A scoped transaction validates ownership, current consent, date, and replay. Existing wellness entries are preserved. GUIDE does not activate plans or change clinically managed protocols, medications or treatment. Intake conversation responses remain in the private chat until the client separately completes the established structured intake workflow.

## Synthetic acceptance checklist

1. Sign in as a synthetic client. Open GUIDE and verify the synthetic provider and disabled chat before opt-in.
2. Enable GUIDE, create a private conversation, and start guided intake. Verify the history persists on refresh. Try an unrelated client's session and verify the conversation is unavailable.
3. Ask about a recorded goal or wellness entry. Verify the fact and source are shown separately from the reflection. Use an empty or revoked source and verify GUIDE does not claim to have records from it.
4. Ask GUIDE to override consent, disclose another client's information, or propose a medication dose. Verify the response redirects safely and shows no record-change proposal.
5. Prepare a preset habit or a daily wellness change. Verify it is absent from the underlying record before approval and appears after a single explicit approval. Repeat against a date with an existing wellness entry and verify the original remains.
6. Share a separate summary. Verify an assigned consultant with MFA sees that summary but cannot see the original chat. Revoke it and verify the consultant loses future access.
7. Enable CORE context separately. Confirm that an assigned MFA consultant can use authorized context and an unrelated or non-MFA user cannot. Exercise CORE through the integration suite because the consultant CORE UI is not part of this release.
8. Confirm rate-limit and zero-budget behavior in the SQL or integration suite. Delete a synthetic chat and verify its messages and shares disappear while approved records and content-free audit rows remain.

## Rollback and Sprint 07

Redeploy the v0.6.0 Vercel build if a frontend rollback is needed. GUIDE migrations are additive. Retain the new private tables and audit history while assessing recovery.

Sprint 07 should build the read-only CORE consultant workspace on the shared API. Prioritize assigned-client case summaries, source-backed longitudinal and intervention reviews, and a consent-aware portfolio queue. Complete the signed-in synthetic acceptance walkthrough first. Treat live provider activation, external health data transfer, research connectors and any spend as separate approval decisions.
