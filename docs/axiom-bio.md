# AXIOM//BIO Sprint 04

BIO is a synthetic-data workspace for clients and assigned consultants. Version 0.5.0 covers manual results, CSV, PDF text candidates, original report storage, longitudinal review, and separate BIO consent.

## Data and access

- Eight RLS-protected tables separate registry entries and conversions, consent, original metadata, confirmed observations, client preferences, professional guidance, and review progress.
- Originals use the private `bio-reports-private` bucket and authenticated downloads. Uploads preserve original bytes at stable report paths. The app captures name, origin type, size, SHA-256 checksum, laboratory, and uploader. Identical report hashes are deduplicated per client. Storage has no public reads or overwrite/delete policy for BIO originals.
- Client ownership grants access to personal BIO records. Staff reads and writes require current assignment, active profiles, verified MFA, baseline sharing consent, client intelligence consent, and explicit BIO consent. All BIO record and original document requests are checked against current permissions. Reports already downloaded are copies outside the portal.
- Raw result names, values, units, lab-specific limits, and confirmed source are preserved. The database resolves aliases and allows only reviewed unit conversions from the registry. Exact duplicates use the biomarker, collection time, and canonical value rounded to four decimal places. Different values on the same date remain visible for human reconciliation.
- The chart uses normalized values. Each original lab interval retains its original units. A personal baseline is a client-entered historical comparison. A clinical threshold or professional target requires a separate staff entry with documented provenance. The registry carries no treatment advice or reference limits.

## Import and review

CSV requires `name,value,unit,collected_on`. Add `reference_low,reference_high` if available. Use ISO dates and decimal points. CSV supports at most 100 candidates. PDF candidate extraction is local in the browser and recognizes name, numeric value, and unit in the first 20 text pages. Images and scanned PDFs are preserved for human transcription. A person must check and confirm each draft before it can appear in history. Batch confirmation is atomic. The consultant review queue groups confirmed additions by original report and preserves newer activity after a review.

## Context and future integrations

Charts can overlay PROTOCOL documentation dates. The selected day shows matching protocol, adherence, wellness and body measurements. Observation notes can preserve nutrition context. VECTOR goals remain visible as related context. Sleep and weight correlations pair dates from loaded records with at least three pairs and variation on both axes. These are descriptive associations.

Future Apple HealthKit, Android Health Connect, CGM, Garmin, WHOOP, and Oura connectors can use the candidate contract in `app/bio/model.mjs`. A connector must retain provider, external identifier, raw value, unit, and collection date. Provider adapters, automated synchronization, scanned-image OCR, and automated clinical interpretation are outside this increment.

## Acceptance steps

1. As a synthetic client, select BIO and enter a test glucose result. Before confirmation, verify it is missing from history. Confirm it and verify the original and normalized values.
2. Import a synthetic CSV with a supported alternate unit and lab interval. Confirm the original downloads and its report entry lists the confirmed results. Attempt to confirm the same result and verify rejection.
3. Upload a simple text PDF and check the extracted draft against the original. Upload a synthetic image and verify the original can be downloaded and transcribed.
4. Set a personal baseline and tracking preference. Switch dates in the chart, toggle protocol markers, and inspect related VECTOR and wellness records.
5. With both existing consents on and BIO consent off, check that an MFA-verified assigned consultant cannot read BIO. Enable BIO consent and verify the review queue, report download, and provenance fields. Confirm another client cannot read any of it.
6. Record a synthetic professional target and separate clinical threshold as an authorized consultant. Verify the client sees those separately from the personal baseline and laboratory limits.
7. Revoke BIO consent and verify new consultant reads and downloads are denied. Return to the open consultant dashboard and verify BIO contents are cleared on revalidation.
