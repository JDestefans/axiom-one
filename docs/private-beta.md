# AXIOM//ONE private beta operating plan

The initial cohort is invited adult friends with existing informal coaching relationships. Private Beta and Complimentary Membership are free classifications. Administrators with verified MFA can classify pending invitations before sending them and manage existing client classifications. Existing clients reclassified as Private Beta are held at admission until they meet the requirements. Classification changes are audited. A profile without an explicit classification is treated as Sandbox. Commercial classification cannot initiate billing. Any future billing integration must require a fresh, versioned Commercial Membership acceptance and separate payment authorization. An administrator can move an eligible participant to Complimentary Membership without setting an expiration date.

## Enrollment and legal review

Use a distinct staging database and explicit test invitations. With the staging role enabled for synthetic testing, classify a pending invitation as Private Beta before sending. The recipient verifies the invitation, confirms adult eligibility and accepts all eight current required documents. A missing document, expired version, closed release gate, or missing adult assertion prevents activation. Existing granular consultant and module sharing permissions remain independent and default off. Review these permissions during onboarding without requiring optional sharing.

The candidate migration does not publish any document. Counsel and the owner must approve each exact version before the first real-data invitation. Use the following agreement kinds with audience `private_beta`. The participation draft is ready for the owner's designated qualified counsel.

| Kind | Document |
| --- | --- |
| `coaching_agreement` | Human Optimization Coaching Agreement |
| `nonmedical_disclaimer` | Nonmedical Services Disclaimer |
| `informed_consent` | Informed Consent and Acknowledgment |
| `limited_release` | Assumption of Risk and Limited Release |
| `privacy_policy` | Privacy Policy |
| `ai_limitations` | AI Use and Limitations Disclosure |
| `biological_data_review` | Biological Data Review Acknowledgment |
| `private_beta_participation` | Private Beta Participation Agreement |

- [Private Beta Participation Agreement draft](legal/private-beta-participation.draft.md)
- [Counsel review packet and draft transmittal](legal/private-beta-review-request.draft.md)
- [Draft legal packet](legal/drafts.md)
- [Agreement publishing and hashing](legal/operations.md)

The restricted database operator enables the release gate only on the approved beta project after the checklist below is signed off. The operator records the approval reference. The new migration initializes a closed gate. The sandbox fixture enables it only inside a transaction that rolls back. A commercial promotion remains subject to its independent readiness gates.

## Administration and feedback

The administrator sees invitation and participant classifications, current agreement counts, adult confirmation, sharing scopes, 30-day feature activity, outstanding consultant tasks, feedback and classification history. Assigned consultants with MFA and active client sharing receive the applicable feedback inbox. Feedback captures only user-entered text, optional ratings, app version, platform and optional manually shared screenshots. The web and mobile forms re-encode images as PNG, strip original file metadata and require separate unchecked permission. Withdrawal deletes the screenshot from the active private database and prevents new retrieval. Previously viewed copies and backups follow the approved retention policy. Team members should avoid including participant records or identifiers in external issue trackers.

Feature flags support Internal development, Private beta, Selected participants and General availability. Administrators configure them independently of identity, admission, MFA and consent. A new flag starts disabled. The feedback workflow is the initial connected feature. Usage records one participant-day per connected feature and user. It provides a usage signal rather than full platform analytics.

## Separate readiness decisions

Run `npm run sandbox:check`, `npm run private-beta:check` and `npm run commercial:check` independently. Synthetic sandbox tests do not authorize real-data access.

| Environment | Status | Required evidence |
| --- | --- | --- |
| Internal sandbox | Synthetic testing only | Isolated test database, fixture identities, successful web/mobile regression and synthetic restore |
| Private beta | Blocked for real health data | Verified secure auth and client isolation, DB and storage authorization, consent grant/revoke, approved agreements and privacy review, synthetic or separately approved AI handling, export/deletion fulfillment, backup restoration for the beta environment, incident response rehearsal, and cleared high/critical findings |
| Commercial production | Blocked | Separate commercial register, including billing, verified email, distribution and owner acceptance |

Private beta does not require public app-store distribution or commercial billing. The web portal can serve an approved private cohort once the real-data gates pass. Internal signed app distribution is optional and depends on Apple account access. No live enrollment or publication is performed by these changes.

After supplying counsel's approved text and privacy decision, the owner should designate the beta hosting project, responsible privacy/contact person and incident response owner. Record the precise release version, environment, dates and test evidence before sending invitations.
