# Sprint 03 acceptance checklist

The Sprint 03 closeout baseline is v0.4.2, GitHub commit `a8458f7c8bc8923f33f9d41f51f10d0548914bbd`. Vercel source hashes matched all 29 tracked files. Live Supabase reported RLS on all 18 public tables. The original v0.3.3 release passed its 12 user acceptance tests.

Automated closeout covered the deployed browser build with synthetic responses, enrollment and MFA regressions, and rolled-back tests against the live Supabase policies. The checklist below exercises the production UI and backend together. Use only synthetic accounts and sample images. Keep the administrator and client in separate browser profiles. Never share screenshots of temporary passwords.

1. [ ] Sign in as a consultant before MFA. The client directory and records are unavailable. Complete MFA and confirm the authorized staff view opens.
2. [ ] Use an administrator to create a manual test account. As the client, change the temporary password, sign in again, and activate. Confirm the enrollment audit shows acceptance.
3. [ ] Save a synthetic client profile. Submit the structured intake and review the answers shown in its history.
4. [ ] Save twelve optimization ratings. Confirm the displayed average can be reproduced and the result is described as non-diagnostic.
5. [ ] Add a VECTOR goal as the client. After both sharing grants are enabled, update it as the assigned consultant and verify the change as the client.
6. [ ] Document a synthetic PROTOCOL entry as the consultant. As the client, add an adherence log, a synthetic side-effect report, and an outcome. Check the consultant queue and inspect the underlying entry.
7. [ ] Record a measurement and a daily wellness entry. Submit a weekly check-in. Verify the dashboard shows the current entries.
8. [ ] Keep profile and goals sharing on and Client intelligence sharing off. From the assigned consultant account, verify the weekly check-in does not appear in the review queue or client workspace.
9. [ ] Enable Client intelligence sharing. Verify the consultant can see the check-in and exchange messages. Verify an unassigned consultant and unrelated client cannot see the record or thread.
10. [ ] Upload a synthetic progress photo and open it as the owner. Confirm progress photos are unavailable to the assigned consultant even with both sharing grants on. Confirm the owner can remove it.
11. [ ] Revoke Client intelligence sharing while the consultant dashboard is open. Verify the workspace and review queue clear on focus or the next visible refresh. Verify the client retains their own data.
12. [ ] Confirm consultant review opens the relevant section. Cancel one review confirmation, then confirm another and verify the queue reflects only unreviewed activity.
