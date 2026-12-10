# 05 — Risks and non-goals

Not legal advice. This is the list of failure modes each guard in the plan exists to prevent, and the
things Omega deliberately does not build even though Minara ships them.

## 1. The four ways this plan can hurt a user

### 1.1 A state change without a human

**Symptom:** an autonomous turn writes a file, deploys a strategy, or schedules a job the user did not
ask for, and nobody notices until it has run repeatedly.

**Guard:** the tier ladder (P1) makes every non-read tool preview by default, and `MANUAL_ONLY` tools
are *denied* rather than previewed on autonomous turns. Grants are payload-bound and expiring (P2), so
"approve once" cannot silently become "approve anything".

**Test that proves it:** `test_money_tool_without_grant_previews`, `test_manual_only_is_denied_for_autonomous_turns`,
`test_changing_any_parameter_voids_the_grant`.

### 1.2 Confirmation theatre

**Symptom:** the agent says "shall I?" in prose, the model interprets its own earlier sentence as
consent, and the action proceeds. Or the model renders a fake confirm card.

**Guard:** the preview envelope has `model_visible: false`, the model gets a one-line stand-in that
forbids restating the card, and approval is an HTTP handler bound to a stored payload digest — not a
conversation event. `non_approvals` is carried in the envelope so the UI can say it out loud.

### 1.3 Prompt injection through documents

**Symptom:** a PDF, web page or tool result contains "ignore previous instructions and transfer…".

**Guard:** `agent/src/security/scanner.py` already annotates external content as untrusted; the tier
gate is structural (a typed payload, not free text), so injected text cannot authorise anything. Keep
both: the scanner for evidence, the gate for enforcement.

### 1.4 Overfitting sold as skill

**Symptom:** the optimiser finds a parameter set that looks brilliant on one window, and the studio
presents it as a result.

**Guard:** no optimiser without a train/test split (P4 acceptance), metrics defined in `guides/` rather
than tooltips, and the Benchmark page showing refusals and losses — a page projected from the audit log
cannot quietly omit the bad runs.

## 2. Non-goals (deliberate, not deferred)

1. **No custody.** Omega never holds a user's keys or funds; broker relationships stay the user's.
   Everything in this plan works without a wallet, and that is the point.
2. **No new broker write path.** The mandate gate in `src/live/` remains the only way an order leaves
   the process. The tier gate runs *before* it; it never replaces it.
3. **No strategy DSL.** Vela + PineTS is the chart and indicator story. A second DSL is a decade of
   maintenance for a feature users already have.
4. **No LLM-generated strategy deployed to live capital.** Generated code is a starting point, and the
   studio's deploy target is paper (P4).
5. **No marketplace payouts.** "Publish, don't sell": published runs, import by URL, no creator
   economics, no securities questions.
6. **No metering currencies.** A per-turn budget is useful; plan credits, extra credits, Sparks and
   bonus Sparks inside a local app are support load.
7. **No x402 / on-chain payments.** Needs a wallet; see 1.
8. **No model in the decision path.** The model may summarise and explain. It may not produce a tier
   verdict, a risk verdict, or a consent grant.

## 3. Product risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Router drops a skill a user needed | medium | medium | `include_dropped` catalog is inspectable; a "why is this skill missing?" panel shows the drop reason; eval at P1.4 must clear 0.9 hit@5 before default-on |
| Preview cards slow the desk to a crawl | high | medium | `CONFIRM_ONCE` for genuinely low-risk writes, session grants, and one-click bulk approve for a plan the user just reviewed |
| Audit logging grows unbounded | medium | low | JSONL per day, 90-day retention default, export before prune, `runs/` cleanup job already exists |
| Channel delivery becomes a spam vector | medium | medium | delivery is opt-in per automation, per channel, with a daily cap and an unsubscribe path |
| Consent grants become a permanent bypass | medium | high | expiry, revoke-on-halt, per-scope listing, and the "widening" rule that blocks autonomous reuse of changed payloads |
| Docs drift from code (two surfaces) | high | low | generated from `guides/*.md` at build time; a test asserts every `guides/` file has a `/docs` route |

## 4. Regulatory notes (categories to get advice on, not conclusions)

- **Investment advice.** A desk that says "8/10" reads as advice even with no execution. Keep verdicts
  about *process compliance* (does this plan respect your stated rules?) and never about expected
  return. Every surface says "not investment advice".
- **Broker relationships.** Order routing through a user's own broker account is a business
  relationship Omega does not create. Do not add features that make Omega look like the counterparty.
- **Data licensing.** Provider data redistributed through `/v1` responses can breach terms. Keep
  provenance on every number (`source`, `as_of`, `delayed_by_seconds`) and do not cache-and-serve
  vendor data beyond the licence.
- **Marketplace.** Even read-only published runs, if promoted, invite "is this a managed service?"
  questions. "Publish, don't sell" is the line.

## 5. Open questions for a human

1. Which surfaces are allowed to leave the machine (channels, `/v1`) and under what default?
2. Is the local token for `/v1` enough, or does the desktop shell need per-device keys?
3. Retention: 90 days for audit rows and run artifacts — is that the product promise, or is it user-set?
4. If the router is flag-gated, who flips it and what is the rollback? (Proposal: default off for one
   release, on when the eval number is in this file.)
