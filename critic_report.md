# Stage 7: Critic Review Report

**Target:** `docs/designs/uae-school-erp-design.md` (lines 1–980)
**Reviewers:** egm-design (design critic), egm-structural (structural reviewer), egm-style (style reviewer)
**Standards applied:** feature-spec-standard (design, structural); none (style)

---

## Consolidated Findings

Findings are deduplicated across reviewers. Source tags show which reviewer(s) raised each finding.

---

### CR-1 — 🔴 Blocker — Open Questions Section Contradicts Document Body

**Sources:** design-1-5, structural-1-5, style-1-1
**Affected Scope:** Lines 117–120 versus lines 265, 346, 348, 710, 734, 735, 766, 770, 777, 951

Lines 119–120 state: "All questions from the brainstorming phase have been resolved. No open questions remain at this stage." The body contains at least eight unresolved either/or decisions:

* Line 265: EdDSA or RS256 (context token signing algorithm)
* Line 346: `unique(schoolId, name)` or dropped (School.name constraint)
* Line 348: `unique(schoolId, username)` with NULLS NOT DISTINCT or separate platform-user table
* Line 710: react-i18next "or equivalent"
* Line 735: standard SMTP or SES (email transport)
* Line 766: EKS or ECS (compute platform)
* Line 770: RDS Proxy or PgBouncer (connection pooling)
* Line 951: Redis or pg (rate-limit store)

Additional unnamed decisions: UAE SMS provider (line 734), custom domain (line 777), PDF rendering engine (line 719), connection pool size (line 965).

**Recommendation:** Either commit to one option for each decision and remove the alternatives, or rewrite the Open Questions section to list them honestly.

---

### CR-2 — 🔴 Blocker — Missing Risks and Mitigations Section

**Sources:** design-1-1, structural-1-3
**Affected Scope:** Lines 937–978 (Non-Functional Requirements) and overall document structure

The feature-spec standard requires the specification to identify potential failure modes, security implications, scalability limits, and how they will be mitigated. No dedicated Risks and Mitigations section exists. The following failure modes are visible in the design but never surfaced:

* Stripe unavailable during parent checkout
* SMS provider down — OTP delivery fails (the only parent login mechanism)
* Single-instance RDS failure during InvoiceCounter lock
* Outbox relay backlog pushing event delivery past the 10-second target
* Lost Stripe webhook for a completed payment (reconciliation job covers abandoned checkouts, not lost webhooks)
* Data-loss exposure window (Multi-AZ RDS but no backup RPO/RTO stated)
* Scalability ceiling beyond the 2,000-student bulk invoicing target (line 959)

**Recommendation:** Add a "Risks and Mitigations" section enumerating failure modes for each critical path and stating the mitigation or accepted residual risk.

---

### CR-3 — 🔴 Blocker — Alternative Rejections Attributed to "the Author" Without Linked Evidence

**Sources:** design-1-2, structural-1-1
**Affected Scope:** Lines 796, 811, 829, 869, 914

The standard's Alternatives Rule states rejection rationales must state concrete technical or scope trade-offs and must not attribute a rejection to a maintainer without linking their issue, discussion, or PR. Five alternatives use "Rejected by author" or "The author chose" as the primary or sole attribution:

* Alternative A (line 796): "Rejected by author."
* Alternative B (line 811): "Rejected by author in favour of..."
* Alternative C (line 829): "Rejected by author."
* Alternative F (line 869): "Rejected by author. The author wants..."
* Alternative I (line 914–915): "The author chose to keep..."

**Recommendation:** Remove author-attribution from every rejection. Restate each as a concrete technical trade-off. If the decision was made in a specific discussion, link it.

---

### CR-4 — 🟡 Major — Alternative F (Stripe Only) Rejection is Substantively Weak

**Sources:** design-1-3, structural-1-2
**Affected Scope:** Lines 861–871

Six of seven reviewers recommended removing Razorpay entirely (line 865–866). The sole rejection rationale is a speculative future need: "If the school later opens a branch in India or another market where Stripe is not ideal, a second gateway must be built from scratch" (lines 867–868). However, Non-Goals explicitly defers cross-branch features (lines 100, 102–104) and the Razorpay integration requires a full rewrite anyway (line 856). The spec commits to maintaining dormant, rewritten code for a hypothetical scenario that is explicitly out of scope.

**Recommendation:** Either provide a concrete present-day justification for keeping Razorpay, or accept the reviewer consensus and remove it. If kept, acknowledge the ongoing maintenance cost as a risk.

---

### CR-5 — 🟡 Major — Alternative A (Monolith) Rejection is Circular

**Sources:** structural-1-4
**Affected Scope:** Lines 784–799

The document acknowledges significant monolith benefits (no outbox, no event relay, no consumer inbox, single-transaction admission, direct joins at lines 788–790), then rejects with: "The author first chose the merge for simplicity, then reversed the decision to keep the microservice architecture." This describes a change of mind, not a concrete technical trade-off. The cons listed (shared process, schema migration locks, no independent deployment) are generic monolith trade-offs, while the pros are specific and substantial for this codebase.

**Recommendation:** Explain concretely why the microservice cons (outbox complexity, event contracts, local data copies) are acceptable relative to the monolith's elimination of them.

---

### CR-6 — 🟡 Major — No Monitoring or Observability Plan

**Sources:** design-1-6
**Affected Scope:** Lines 739–781 (Infrastructure) and overall document

For a system handling real money on day one (fee collection, Stripe payments, VAT invoicing), there is no mention of logging infrastructure, metrics collection, dashboards, or alerting. The design introduces multiple asynchronous paths (outbox relay, webhook inbox, pg-boss jobs, PDF worker queue) that can silently fail. The `requestId` in the context token (line 270) suggests tracing was considered, but no tracing infrastructure is specified. The dead-letter alert (line 392) mentions "fire an alert" without saying where.

**Recommendation:** Add an observability subsection specifying logging, metrics, tracing, and alerting. At minimum, define how dead-lettered events, failed webhooks, bounced cheques, and exhausted connection pools will be detected.

---

### CR-7 — 🟡 Major — Success Metric is Qualitative and Unmeasurable

**Sources:** design-1-8, style-1-2
**Affected Scope:** Lines 93–94

The sole success metric is: "the school runs entirely on this system with no paper or spreadsheet workaround." This is aspirational but not falsifiable. "Entirely" and "no workaround" cannot be verified without defining which workflows must be covered.

**Recommendation:** Calibrate to list specific workflow coverage (e.g., "all six Critical User Journeys execute end-to-end without manual workarounds") or add a quantitative metric (e.g., "100% of term fees invoiced and collected through the system by end of first term").

---

### CR-8 — 🟡 Major — "The Brief" Referenced Without Citation

**Sources:** style-1-3
**Affected Scope:** Line 69

"The 13 security defects documented in the brief are closed" references an external document with no link, filename, or section reference. A reader who has just joined the project cannot locate it.

**Recommendation:** Inline the list, link to the brief, or give its full filename and location.

---

### CR-9 — 🟡 Major — Unverified Reviewer Count Claim

**Sources:** style-1-4
**Affected Scope:** Lines 865–866

"Six of seven brainstorm reviewers recommended this" is a factual claim about specific people and their recommendations, with no citation or link.

**Recommendation:** Reference the brainstorm session document, or reword to remove the specific count (e.g., "Most reviewers preferred removing Razorpay entirely").

---

### CR-10 — 🟢 Nit — Rollback Strategy Incomplete for Destructive Migrations

**Sources:** design-1-7
**Affected Scope:** Lines 974–977

The spec acknowledges `prisma migrate` down does not work for destructive migrations and says "must be backed up first" but does not specify the actual rollback procedure (snapshot restore, manual SQL, tested rollback scripts).

---

### CR-11 — 🟢 Nit — Webhook Route Not Listed in Deny-by-Default Model

**Sources:** design-1-9
**Affected Scope:** Lines 589–593, 940–942

The webhook endpoint receives Stripe requests with no login token (Stripe signature is the only auth). The security model says every public route must be explicitly listed, but the webhook route is not included in that list.

---

### CR-12 — 🟢 Nit — Metaphorical Language

**Sources:** style-1-6
**Affected Scope:** Line 44

"A parent-facing portal cannot go live on this foundation" — replace with direct statement: "These defects prevent deploying a parent-facing portal."

---

### CR-13 — 🟢 Nit — "Self-check" Undefined

**Sources:** style-1-7
**Affected Scope:** Line 135

"A self-check flags any enrolled student who was missed" — is this a validation query, a batch job, a UI warning? Name the mechanism.

---

### CR-14 — 🟢 Nit — Inconsistent File Count

**Sources:** style-1-8
**Affected Scope:** Line 85 vs line 685

Line 85 says "all 15 files." Line 685 says "~15 files." Same set of files — pick one and use it consistently.

---

### CR-15 — 🟢 Nit — Speculative Gulf Expansion Rationale

**Sources:** style-1-11
**Affected Scope:** Lines 563–565

The 3-decimal currency support rationale cites Gulf expansion which is not in scope. Restate as a factual design property: "Storing the currency code and decimal places per amount supports currencies with different minor-unit sizes."

---

### CR-16 — 🟢 Nit — Unsupported EKS Preference Claim

**Sources:** style-1-12
**Affected Scope:** Line 766

"EKS (preferred for multi-service orchestration)" — the parenthetical is an unsupported preference. State why (e.g., team expertise, Helm chart reuse) or omit the parenthetical.

---

### CR-17 — 🟢 Nit — "Guarantees" Overclaimed for pg-boss

**Sources:** style-1-13
**Affected Scope:** Line 358

"which guarantees exactly one execution across replicas" — advisory locks are not crash-proof guarantees. Consider "ensures at most one execution" or "limits execution to a single replica."

---

### CR-18 — 🟢 Nit — Informal Tilde and Hedge Language

**Sources:** style-1-9, style-1-10
**Affected Scope:** Lines 265, 710

Line 265: "~60-second" — if configurable, write "default 60 seconds, configurable"; if fixed, write "60-second."
Line 710: "react-i18next (or equivalent)" — commit to the library or state the selection criteria.

---

## Summary

| Severity | Count |
|----------|-------|
| 🔴 Blocker | 3 |
| 🟡 Major | 6 |
| 🟢 Nit | 9 |
| **Total** | **18** |

**Failed Reviewers:** None.

The three blockers converge on a credibility issue: the document claims all questions are resolved while containing unresolved decisions, lacks a required Risks section, and attributes design choices to "the author" without evidence. The major findings target weak alternative rejections (especially Razorpay and monolith), missing observability, an unmeasurable success metric, and uncited references. Nits address precision, consistency, and language.
