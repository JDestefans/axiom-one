# Claude configuration for GUIDE and CORE

The shared server API supports Claude through the Anthropic Messages API. GUIDE and CORE retain their current authorization, safety, budget and human-approval rules. The provider receives a fixed system prompt and the selected topic identifier. Client messages and records are handled locally. Research lookup continues to use the configured literature sources.

For a synthetic smoke test, apply the Anthropic provider migration to the isolated environment, then set these variables for that environment in Vercel.

- `AXIOM_AI_PROVIDER=anthropic`
- `AXIOM_AI_MODEL` set to a Claude model ID available in the authorized Anthropic workspace
- `ANTHROPIC_API_KEY` set to a new scoped key using the server-side secret field
- `AXIOM_AI_ENABLE_PAID=true` after spending is authorized and a budget has been set in the existing AI budget table

The default remains the synthetic provider. The same database spending and usage ceilings cover both remote providers. Invalid or unavailable provider output returns the local template. Live testing requires the replacement key and isolated environment. Confirm the model is available and test both roles with fictional data before any real-data pilot.

For the personal pilot, Claude is restricted to the designated authenticated GUIDE client in Preview. The private pilot budget reserves $0.005 per request against a one-time $10 allowance. It does not replenish each month. Reservations are conservative application accounting. The Anthropic account records the actual provider charges.
