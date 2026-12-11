# AXIOM//FUEL v0.6.0

## Calculation and approval

This workspace uses synthetic adult wellness data. The default units are pounds and inches, converted to kilograms and centimeters for calculations. Inputs outside the supported adult planning model or requiring licensed review block proposals.

- Mifflin–St Jeor: `10 × kg + 6.25 × cm − 5 × age + constant`. The user chooses the published equation constant (+5 or −161).
- Katch–McArdle: `370 + 21.6 × lean kg`, used only if a user identifies the body-fat measurement as reliable.
- Estimated daily energy expenditure: selected BMR × ordinary activity factor (1.20, 1.35, 1.50 or 1.65) plus explicitly entered average extra exercise energy. Avoid counting exercise twice. The displayed ±15% band illustrates uncertainty and is not a confidence interval.
- Fat-loss proposals subtract at most 250 kcal or 10%. Muscle development adds at most 200 kcal or 8%, and endurance adds at most 150 kcal or 6%. Maintenance, recomposition and wellness start at estimated maintenance. Proposals account for energy using 4 kcal/g protein and carbohydrate and 9 kcal/g fat.
- Protein uses the selected current weight, goal weight or reliable lean mass. Goal-based multipliers are visible in the calculation. Fat starts at 28% of estimated energy. Carbohydrate fills the remaining calories. Fiber starts at 14 g per 1,000 kcal. Water starts at 30 mL/kg within 1.5–3.5 L. These are planning defaults, not universal intake requirements. Electrolyte logging does not prescribe electrolyte intake.
- Both the client and a consented, assigned MFA consultant must approve the same proposal. Adjustments are new proposals with their own rationale and decisions. No automatic change, AI prescription, or clinical interpretation occurs. Consultant overrides remain inside validation bounds.
- Weight trend uses linear regression with at least three measurements over seven days. Observed expenditure uses complete intake logs, at least four weights, at least fourteen overlapping complete dates and at least 80% coverage of the matched interval. It approximates intake minus weight slope × 7,700 kcal/kg. Fluid changes, reporting errors and glycogen make this estimate uncertain.
- Weekly calorie adherence counts complete days within 10% of the current approved target. Protein adherence counts complete days at 90% or more of that target. Symptom reports, repeated low intake, rapid loss, high hunger, low recovery and missing records modulate recommendations. Restrictive-eating concerns, pregnancy, low current or goal weight and other clinical circumstances require licensed review. This is not an emergency monitoring tool.

## Data and architecture

Seven new public tables use RLS. They hold scoped consent, client calculation inputs, food and hydration entries, check-ins, reusable items, plan proposals, and immutable decisions. Typed limits and a reusable item validator run in Postgres. The daily totals, consultant queue and context authorization RPCs run with caller permissions. FUEL consent does not grant BIO access. No private files or public links were added.

FUEL connects date-aligned records, BODY measurements, records already available through BIO with BIO consent, and the existing VECTOR goals, PROTOCOL entries, and wellness. Context and comparisons describe observed timing. They cannot establish causation. Nutrition check-ins capture activity and performance observations. The food adapter contract preserves provider, record identifier, serving and validated nutrients; no external catalog is connected.

`app/intelligence/services/context.mjs` provides a scoped session-bound loader and structured proposal envelope for AXIOM//GUIDE and AXIOM//CORE. It checks access before and after bounded caller-privileged queries. Evidence references identify their source table and record. Outputs require human review. This contract does not invoke a provider, make decisions, or persist AI results. A future operational AI integration must add purpose-specific consent, provider and model metadata, an immutable review audit, and privacy and contractual review before sending data.

## Release and repository access

Run `npm run release:check` for the unit suite, production dependency audit, build, and synthetic browser gate. Run the three SQL suites inside separate rollback transactions before applying and after deploying migrations. Verify the live alias and source hashes after deployment. The gate is version-controlled and run before releases. GitHub branch protection and an automatic Vercel promotion gate are not configured here.

GitHub is currently public. The client contains a Supabase publishable key, and sensitive records are protected by authentication and RLS. Moving to private is feasible after confirming that the Codex Connector retains Contents access and that Vercel can build or deploy privately with the team's access and plan. A visibility change also affects existing public clones and access to linked documents. Visibility was left as-is.

## Synthetic acceptance checklist

1. Complete the Sprint 03 and BIO walkthroughs with separate test sessions and verify unauthorized storage access is denied.
2. As a client, save US planning inputs. Switch to metric and verify the measurements represent the same physical values. Confirm BMR, activity multiplier, extra exercise and goal offset are visible.
3. Add food, water and nutrients, create a reusable meal, and re-log it on a different day. Submit an appetite, satiety, recovery and activity check-in. Verify daily totals and weekly completeness.
4. Propose targets. Verify the assigned consultant cannot see them with only prior consent. Enable FUEL sharing and verify the proposal appears in the MFA consultant's FUEL queue.
5. Record one approval and verify the plan stays proposed. Record the other role's approval and verify the daily dashboard shows it. Propose an override and verify the prior plan remains active while the new proposal awaits review.
6. Try planning with a review hold, a low goal weight, or synthetic symptoms and verify the planner pauses. Check that the history displays decision rationale and feedback.
7. Revoke FUEL consent and verify consultant access disappears on revalidation. Check that an unrelated client cannot access any logged entries and that BIO still follows its separate consent.
8. Inspect progress alongside synthetic weight, wellness, protocol and BIO observations. Verify low data coverage suppresses the observed expenditure estimate.

Next sprint: complete signed-in acceptance for all three sprints and add a consent-scoped, traceable food catalog adapter with source and serving reconciliation before adding device sync.
