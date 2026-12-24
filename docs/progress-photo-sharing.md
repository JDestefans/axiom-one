# Login checklist and coach photo sharing

The checklist uses agreement and eligibility state at the sign-in gate, then saved goals and completed intake on Today. GUIDE remains available for conversations.

Progress photos are optional and start private. A client can grant access to one photo for an assigned coach, revoke that grant, or delete the photo. Profile sharing, coaching-record consent, an active assignment and coach MFA are required on each coach request. Coach viewing uses authenticated binary delivery through the axiom-shared-photo Edge Function. Coaches have no direct storage read policy. Viewing in the workspace does not prevent a coach from capturing an image already displayed.

Before enabling live sharing, apply the progress photo migration to an authorized synthetic environment, deploy the Edge Function, and configure AXIOM_PHOTO_PORTAL_ORIGINS with exact approved origins, separated by commas. Use signed-in synthetic client and coach accounts to verify explicit sharing, MFA denial, cross-client denial, rejection of direct storage access, revocation and deletion. Repeat with a representative private file after recovery. Existing galleries stay usable when sharing tables are unavailable. Review and publish approved photo language through the versioned agreement workflow before inviting real clients.

The stable protected pilot at https://axiom-one-claude-pilot.vercel.app is the default permitted Edge Function origin. The sandbox pilot uses a private allowlist of client IDs. Enrollment in the sandbox by itself does not permit photo sharing. Signed-in verification with an assigned coach is required before extending access to other users.
