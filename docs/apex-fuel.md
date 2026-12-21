# APEX in FUEL

APEX proposals start with protein at 1.0 g/lb of selected calculation weight and a provisional fat floor of 0.3 g/lb. The calculator keeps existing FUEL database bounds, including 20–40% of energy from fat. Carbohydrate fills the remaining energy by default. The preferred 0.5–1.5 g/lb carbohydrate band is displayed independently of feasible energy targets. The plan stores the calculation and a human rationale and requires both approvals. Previously approved targets stay in history.

Estimated maintenance uses the existing metabolic equations and activity input. Calibrated mode blends the intake-and-weight estimate with the equation estimate when the underlying analysis has at least 14 matched complete food days across the weight period and the estimate is within 20% of the equation. The observed estimate uses a fitted weight trend and a 7,700 kcal/kg approximation. Short-term fluid shifts, inconsistent activity and incomplete food logging limit its interpretation. Training and rest choices are calculator scenarios.

An assigned consultant with MFA and active FUEL consent can record a 14-day baseline, extend or restart it, document a waiver, review the completed period or begin a reassessment. Decisions are append-only. A restrictive policy blocks new proposals pending review or waiver when the migration is installed. The report uses dated FUEL totals, nutrition check-ins, body measurements and wellness records. It counts separately observed record groups and represents unavailable values as missing. It presents coaching observations for review.

The seven-day planner accepts source-referenced menus that the operator has reviewed. It validates approved targets, recorded exclusions, serving quantities and budget, then produces deterministic daily totals and aggregates grocery quantities by ingredient and unit. It needs reviewed composition for each meal and the operator must check allergens and cross-contact. The planner has no bundled food composition source or catalog verification service.

The protected web preview can verify deployment and render the application routes. An isolated Supabase database with the full migration chain is required for persistent APEX acceptance. Synthetic browser fixtures test the interface. PGlite tests exercise migrated authorization and local recovery. Preserve the enrollment release gate.

## Remaining acceptance

- Verify the migration and private access using signed-in synthetic accounts in an isolated managed database.
- Add standalone step counts, training detail, reminders, chart visualizations, downloadable baseline reports, and full enrollment lifecycle integration.
- Add a verified reusable recipe catalog, approved training/rest schedules, meal substitutions and saved weekly plans.
- Extend CORE with separately authorized baseline context. Conduct physical-device and human acceptance.
