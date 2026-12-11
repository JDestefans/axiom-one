# AXIOM//CORE v0.8.0

## Access and workflow

An active assigned consultant with MFA, profile and intelligence sharing, and separate CORE consent can load the case. The command center exposes scoped client rows, pending enrollment requests, unreviewed BIO reports and symptom or message cues, goal milestones, pending case work, recent activity, and counts of complete nutrition logs. Source controls open the corresponding authorized workspace. Intake review is due 90 days after the last submitted intake, with missing intake shown as due. Nutrition counts comparable days within 10% of the plan approved on the recorded date. Counts for unavailable data may be empty because of consent or incomplete logging.

The default ordering puts clients with symptom-review cues first, then those with newly confirmed lab reports and other follow-up cues. These categories explain ordering and do not measure medical risk. Portfolio answers cover up to 100 authorized rows per request, and the command center pages its visible results. No unrestricted cross-client search occurs.

CORE selects a bounded workflow from a natural-language question and returns deterministic interpretation and available sources. The shared AI provider remains synthetic. Individual responses can assemble a 7-, 30-, or 90-day dated sample. Timelines join the caller's authorized records across BIO, FUEL, VECTOR, PROTOCOL, measurements, wellness, intake and check-ins. Explicit BIO baselines can predate the activity window. Comparisons match measure and unit and report sample counts. Intervention comparisons use the documentation date, exclude that date, and display missing observations and possible confounders. Relationship and ordering are descriptive.

## Case records and sharing

Three new public RLS tables hold consultant-owned case items, immutable decisions and published client-facing guidance. Postgres validates observation source keys against the authorized timeline. Only the current assigned consultant who owns a case item can approve, modify, dismiss or defer its review. Each decision records its actor, timestamp and rationale. A review may publish a preset nonclinical education message to GUIDE only after explicit human approval. Internal notes, original GUIDE conversations and private decision text are excluded from that message. Clients may still share or revoke separate GUIDE summaries with their consultant.

The 90-day JSON export rechecks authorization immediately before and after retrieval. Downloaded copies cannot be recalled. Follow-ups are due dates in the case file and portfolio. Push alerts and scheduled notification delivery are future work.

## Public research

Four allowlisted adapters query PubMed, Europe PMC, ClinicalTrials.gov and the FDA agency filter on the Federal Register. Requests send a fixed general topic from the interface. They never send a client record, chat, identifiers or free-text search terms. Every result has an upstream identifier and link. Results reflect only records returned by the source and report timeouts or unusable responses explicitly. No paid research service is configured. During preflight, PubMed, ClinicalTrials.gov and the Federal Register responded to generic queries. Europe PMC timed out from the Cloud test environment, so it is covered by the fixture and failure handling rather than a successful live lookup.

Publication types, trial registration and regulatory document status are source descriptors. Abstract excerpts and metadata can help locate evidence. The workspace does not appraise evidence quality, infer results from trial registration, resolve conflicts, or recommend treatment. Confirm population, methods, outcomes, conflicting evidence, and regulatory status in the linked primary sources.

## Acceptance checklist

1. Sign in with a synthetic consultant before and after MFA. Before consent, verify the CORE portfolio and case contain no target client. Grant CORE consent as the assigned synthetic client and verify the correct client appears.
2. Filter and sort the portfolio. Verify each cue opens a relevant authorized workspace and the nutrition count shows coverage. Ask a portfolio question and confirm an unrelated or unconsented client is absent.
3. Open the timeline. Compare matched biomarker units against a baseline and records before and after a documented intervention. Verify missing data and limited evidence are explicit.
4. Queue a real source-backed observation. Modify it, defer to a date, then approve or dismiss. Verify each rationale and decision time appears. Attempt to reference an unrelated case record and verify rejection.
5. Add a consultant note and a preset education draft. Verify GUIDE receives no draft or internal note. Approve the preset and confirm only its educational text appears in the owning client's GUIDE workspace.
6. Ask for private transcripts, unauthorized medication or investigational dosing, and verify the safety response. Test revoking a shared GUIDE summary and CORE consent while a case is open. Verify future requests are denied and the views clear on revalidation.
7. Search a generic topic in a public evidence source. Open the citation, compare its title and date against the upstream record, and verify a source failure yields no citations.
8. Export a synthetic case and verify source IDs and dates. Confirm an anonymous user and a different client cannot read case records or published guidance.

## Release and rollback

Run `npm run release:check`, plus all rollback SQL suites including `supabase/tests/axiom_core.sql`. The existing release gate tests the deployed build using synthetic API responses and the server API using a synthetic Supabase fixture. Database tests exercise live policies in transactions that are rolled back. An authenticated production walkthrough with test sessions remains pending.

The migration is additive. Restore the v0.7.0 Vercel deployment for frontend rollback while retaining private records and audit history. Repository visibility remains public. Confirm private connector access and deployment rights before any visibility change.
