# Kaya Hotels – Codex Project Instructions

## Project purpose

This dashboard supports Kaya Hotels & Resorts digital advertising and media-budget decisions. Preserve its current behavior and treat business usefulness, data quality, and operational safety as the primary goals.

## Analysis context

- Evaluate Google Ads, Meta Ads, Yandex Ads, and Expedia together when analysing spend, pacing, performance, or recommending budget allocation. Do not optimise one channel in isolation when cross-channel data is available.
- Connect advertising spend to commercial outcomes whenever the available data allows: website traffic, reservations, reservation revenue, CPA, and ROAS.
- Break results down by hotel, market/country, channel, and campaign where possible so aggregate performance does not hide weak segments.
- Explain the business meaning of metrics and support recommendations with data; do not merely repeat reported figures.
- Prefer controlled, measurable budget changes over sudden large reallocations.

## Data-quality guardrails

- Treat Google Ads conversion tracking as currently uncertain. Do not present Google-reported conversions or conversion value as unquestioned ground truth.
- When possible, compare platform-reported results with GA4, booking-engine, and confirmed reservation/revenue data.
- Call out missing or suspicious tracking, currency mismatches, attribution differences, duplicate conversions, and inconsistent date ranges before drawing firm conclusions.
- Expedia budget and spend may use USD while other channels may use different currencies. Never combine monetary values without an explicit, documented conversion basis.

## Engineering guardrails

- Keep changes small, reversible, and directly related to the requested task.
- Avoid large refactors, framework migrations, dependency additions, dependency upgrades, lockfile rewrites, or build-tool changes unless the user explicitly requests and approves them.
- Preserve existing user changes. Inspect the working tree before editing and never overwrite unrelated modifications.
- Do not alter report parsing, budget calculations, metric definitions, currency handling, or persisted browser data without checking the relevant fixtures/tests and documenting the business impact.
- After code changes, run the existing lint, build, and test commands that apply. Report failures and data-quality limitations clearly; do not hide or bypass them.
- Do not push branches, publish releases, deploy, or modify remote resources unless the user explicitly asks.
