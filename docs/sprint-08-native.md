# Sprint 08 native client

The Next.js consultant portal remains at the repository root. The Expo SDK 54 TypeScript app and its own lockfile are under `apps/mobile`. Expo Router registers screens in `app`, session and input components live in `src`, and shared backend configuration and validation live in `shared`. Native imports the existing FUEL, BIO and client intelligence models from the web source. Supabase RLS remains authoritative for both entry points. Vercel builds the web application independently.

## Run and verify

From the repository root run `npm ci` and `npm ci --prefix apps/mobile`. Native checks are `npm --prefix apps/mobile run check` and `npm --prefix apps/mobile test`. In `apps/mobile`, run `npx expo export --platform all --output-dir dist/all`. From the root, run `node scripts/mobile-browser.mjs` using Chromium. The Chromium test intercepts network calls with synthetic records. Run `npm run release:check` for the existing web gate. SQL tests use synthetic data and must be wrapped in a transaction ending with rollback. The Expo exports contain JS bundles, including Hermes bytecode for iOS and Android.

Configure `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `EXPO_PUBLIC_AXIOM_PORTAL` for a separate synthetic environment. The defaults point at the current development portal and its public API. Use invited synthetic accounts only. The server authorizes every private read and write. Keep Supabase service-role credentials and AI provider keys on the server.

## Security and device behavior

- The client confirms sessions with Supabase, starts token renewal in the foreground, and locks the private workspace following loss of connectivity. Sessions on devices use SecureStore. Preview web tokens live only in memory. The device lock supplements server authentication. Private health records and downloaded photos are held in memory. Camera and document picker cache copies are removed when consumed where supported by the platform.
- Private progress photos are owner-only. BIO uploads preserve original documents with SHA-256, byte counts and owner-scoped metadata. Report sharing remains controlled by RLS, consent and consultant MFA. The app saves a laboratory result only after explicit confirmation. Native PDF extraction and CSV import remain available through the existing web workflow.
- GUIDE reads private conversation history, uses the existing server service and displays links to the sources as record descriptions. Sharing creates a separate, revocable summary. The native history displays pending proposals. Habit approvals are native. Wellness or goal proposal review remains in the web workspace.
- Reminders are neutral local notifications. Remote push delivery, background uploads and durable offline drafts remain gated. Notification payloads should contain opaque action IDs and a generic prompt with a fresh session check on open.
- Account deletion submissions are owner-only and immutable through the app. The existing Supabase backend records requests in migration `20261211180130`. Product operations must confirm identity, process approved deletion and define linked-record and backup retention before external distribution.
- Expo dependencies still have advisories, including URI decoding via Expo Router and image-size in Metro. Use trusted local development sources and synthetic preview data. Resolve those findings and rerun device tests before distribution. The public GitHub repository contains publishable client configuration. Coordinate Vercel connection and team access before changing visibility.

## iOS distribution

Build profiles in `apps/mobile/eas.json` cover development, internal preview and production. Proposed production bundle ID is `com.axiomone.client`. Preview and development have separate identifiers. Confirm ownership with the Apple Developer team before registration. The app has an icon, splash and preliminary native privacy declarations. Review App Store Connect privacy disclosures, third-party SDK privacy manifests, encryption declaration, support and privacy URLs, Apple account deletion requirements and store metadata before submission.

1. The Apple account holder confirms membership, team access, signing ownership and invites the authorized builder and internal testers. The Expo project owner links the app with `eas init` and configures its project ID.
2. Add the environment-specific password recovery callback to Supabase Auth. Configure the apple-app-site-association file and associated domain before enabling HTTPS universal links. Existing web invitations can be completed first, followed by mobile sign-in.
3. Use `eas build --platform ios --profile preview` for an internal registered-device preview. After the native security gate, produce a store-signed iOS build with `eas build --platform ios --profile production`, which generates an IPA. Increment the iOS build number for a subsequent TestFlight upload.
4. With distribution authorization, upload the signed IPA using `eas submit --platform ios --latest` or Transporter. In App Store Connect, assign the processed build to the internal TestFlight group and send tester invitations. External beta or App Store publication is a separate approval.

No Apple signing or device testing occurred in the Linux workspace. No EAS account, charges or App Store submission were initiated.

## Acceptance checklist

Use synthetic invitations and distinct client accounts. Record the build number and device for each item.

- Complete the existing web invitation, sign in on mobile, change the temporary password and verify the active session after relaunch. Test password recovery, expired links, denied Face ID and sign-out.
- Check Today, wellness and weekly check-ins, multiple goals, protocol adherence and side-effect reporting. Verify the same records are visible in their authorized web workflows.
- Upload a synthetic PDF and a captured image. Confirm a transcribed BIO result and check history. Test oversized files, denied camera access and private progress photo upload, viewing and deletion.
- Log meals, electrolytes and hydration. Reuse a saved meal, compare the seven-day totals and inspect a previously approved plan.
- Try GUIDED intake, private history, a daily check-in and an approved habit. Share a separate summary and revoke it. Verify consultant MFA, role and consent controls. Repeat with a second client to confirm isolation.
- Verify messaging, neutral reminders, no health data on the lock screen, airplane mode, session expiry, larger type, VoiceOver and dark/light appearance.
- Use a designated synthetic account to submit a deletion request. Verify owner-only visibility and authorized review handling.

The rollback target for the web portal is the previous v0.8.0 READY deployment. Native preview releases should be tied to immutable Git tags. The deletion request migration is additive and compatible with rolling the web portal back.
