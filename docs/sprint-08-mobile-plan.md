# Sprint 08 native mobile plan

Begin after CORE passes signed-in synthetic acceptance. Keep the existing web consultant portal and Supabase backend. The first native release is an iOS client companion using React Native, Expo development builds and Expo Router. Android compatibility remains an explicit interface constraint.

## Delivery sequence

1. **Shared foundation.** Add an `apps/mobile` workspace when implementation begins. Extract platform-neutral validation, units, API contracts, generated Supabase types and consent models to shared packages as they are needed. Keep browser components in the web app. Give native navigation separate signed-out, invitation activation, mandatory password change and signed-in stacks. Start with client home, goals, check-ins and GUIDE.
2. **Authentication and storage.** Reuse Supabase Auth and the current invitation-only workflow. Use verified universal links for invitation and recovery, a Keychain-backed token store, foreground session refresh, and server-side RLS checks. Store session material using Expo SecureStore or a reviewed Keychain wrapper sized for Supabase tokens. Keep biometric app unlock separate from authentication and MFA. Clear local identifiers and cached records on sign-out, user switch or confirmed consent loss.
3. **Uploads and offline behavior.** Use camera and document picker behind explicit permissions. Preserve lab originals and use existing private storage policies. Remove unnecessary EXIF from progress photos as the web flow does. Delete temporary media after upload or cancel. Start with encrypted offline drafts for a small set of nonclinical records. Reauthorize queued writes on reconnect, use idempotency keys and stop on conflict or revocation. Keep shared data and private transcripts online-only in the first build.
4. **Push notifications.** Plan optional, neutral reminders with server-side device registration, token rotation, preferences, and consent checks. Keep health details, client names and message content out of push payloads. Deep links open after session verification. Verify notification permission and deletion.
5. **HealthKit and Android.** Put HealthKit behind an iOS native adapter and granular, per-data-type opt-in. Use an Expo development build with a reviewed native module, limited read entitlements, a local sync cursor, source metadata and deduplication. Start with client-reviewed samples. Keep a platform-neutral adapter for Android Health Connect later. Treat health data import and automated sync as separate acceptance gates.
6. **TestFlight.** Use synthetic accounts and fictional data for internal TestFlight. Gate export of an iOS build on Auth, revoke access, offline conflicts, camera cleanup, notification privacy and real-device accessibility tests. Verify the visible deletion process and privacy disclosures before external testing.

## Product-owner decisions before native distribution

- Confirm the Apple Developer team, bundle identifier, signing ownership and internal TestFlight testers. Approve any enrollment, build or distribution costs before procurement.
- Confirm the initial HealthKit data types and retention limits. Approve any independent connection to a wearable vendor before enabling it.
- Choose which notifications and offline drafts are in the first release. Decide on backup and support workflows before accepting real client data.

No native app or paid mobile service was created in Sprint 07.
