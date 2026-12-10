# Data Plan

## Context provenance
- `consegue fazer pra mim um sistema de budget mensal? É mais um app de controle financeiro onde consigo colocar entrada, saída e budget mensal, facilitando o controle. E vamos pensar uma forma de integrar você a esse app` (verbatim build request; defines the core: entradas, saídas, orçamento mensal, e a integração com a Miku)
- `Approved a separated December 2026 budget on 2026-12-07: R$ 2,500/month for day-to-day only (food/markets R$ 1,300, transport R$ 750, pharmacy R$ 100, other R$ 350), with card installments, crypto and yen tracked separately` (MEMORY.md, user-approved fact; used ONLY as a one-time seed of the December 2026 budget categories, inserted by a post-submit bootstrap action only when no budget exists yet — never overwritten afterwards, fully editable/deletable in the UI)
- `Prefers to converse in Portuguese` (MEMORY.md preference; the whole UI is in pt-BR, values in BRL)

## Edit 2026-12-10 — impostos, investimentos e planejamento assistido
- Verbatim ask: `vamos adicionar uma área de cálculo de impostos, investimentos e planning de orçamento assistido (onde você pode ajudar também)` with the parent brief's guardrails: education/simulation/organization only, no real money movement, no specific investment recommendation.
- **Impostos**: client-side estimators over the user's own inputs (nothing stored). Salary calculator uses the official Brazilian tables as known constants in code: INSS 2025 progressive brackets (7,5%/9%/12%/14%, teto R$ 8.157,41) and the IRPF monthly table in force since May/2025 (parcela a deduzir per bracket, R$ 189,59 per dependent, R$ 607,20 monthly simplified discount — the calculator picks whichever gives less tax). The UI labels it an educational estimate and notes the Lei nº 15.270/2025 change (exemption up to R$ 5.000/month from 2026, gradual reduction to R$ 7.350) with a pointer to check Receita Federal's current table. Second calculator: regressive IR table on fixed-income earnings (22,5%/20%/17,5%/15% by days held), with notes on come-cotas and exempt types (poupança, LCI/LCA).
- **Investimentos**: user-entered registry (name, type, amount applied, current value, optional start date) in the `investments` table; totals and earnings are computed from those rows. No broker sync, no prices fetched, no recommendations.
- **Planejamento**: `generatePlan` runs ctx.inference over the base month's real recorded numbers (same provenance as the month insight) and saves one plan per target month in the `plans` table (suggested total ceiling, savings goal, per-category distribution with notes, adjustments). The user can apply a saved plan as the target month's budget via the existing `setBudget` action. Regenerating replaces the saved plan for that target month.

## Tested sources
No external data sources. All data is user-entered in the app (transactions, budgets, categories) plus the one user-approved December 2026 budget seed above. The Miku insight is generated server-side with ctx.inference from the user's own recorded month data — no web fetch, no external hosts.

## Long-term data behavior
- **Refresh policy**: none; data changes only through user actions in the UI. No scheduled refresh.
- **Growth**: one budget row per month (year-month key) with per-category limits; transactions accumulate per month; categories are a small user-managed list. Investments accumulate as user-registered rows (no month key); plans keep at most one row per target month.
- **Ordering**: transactions newest-first within the selected month; months navigated by prev/next controls.
- **Time semantics**: transaction dates are plain calendar dates (no timezone conversion); the selected month is a year-month pair, defaulting to the current month in America/Sao_Paulo.

## Rejected approaches
- **Seeding sample transactions**: rejected — the user gave no transactions; the list starts empty with an honest empty state. Only the budget he actually approved is seeded.
- **Bank/connector sync**: rejected — no source was requested or connected for this; manual entry is the requested workflow.
