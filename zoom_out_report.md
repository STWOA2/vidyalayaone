# Stage 5: Initial Zoom Out Review

**Target:** `docs/designs/uae-school-erp-design.md`
**Reviewers:** egm-zoom-out, egm-inventive-catalyst
**Date:** 2026-12-16

---

## Context Sufficiency — PASS

The document clearly states the objective (turn an archived Indian school ERP
into a working system for a UAE school), the motivation (the school opens and
needs fee collection, admissions, parent access, and bilingual support on day
one), and the constraints (ADEK regulation, single legal entity, no existing
data, AWS UAE region). A fresh reader can understand what is being built and
why.

---

## Zoom-Out Findings

### ZO-1: Keeping Razorpay as a Disabled Implementation — Major

**Scope:** Gateway interface section (lines 573–596); Alternative F (lines
861–871); Items 67–68 in the implementation plan.

Razorpay cannot operate in the UAE, cannot settle in AED, and the existing code
is built for INR subscription billing with an entirely different interface. The
design requires it to be "rewritten against the same interface" — meaning new
code that ships disabled. Item 68 creates `gateway/razorpay.ts` from scratch,
item 112 demands tests for it ("even though disabled; the tests verify the
interface contract"), and ongoing maintenance includes keeping it in sync with
the `PaymentGateway` interface as it evolves. Six of seven brainstorm reviewers
recommended removing it. Building, testing, and maintaining a disabled gateway
implementation for a speculative "if the school later opens a branch in India"
scenario is a YAGNI violation. The `PaymentGateway` interface is the right
abstraction; a Razorpay implementation can be written if and when a branch in
India materializes.

### ZO-2: Multi-Currency Amount Storage for Gulf Expansion — Major

**Scope:** Fees data model section, "Amounts: stored in fils" (lines 563–565).

The design stores amounts in fils with a currency code and decimal places "if
the school expands to other Gulf countries" (KWD, BHD, OMR with 3 decimals).
The school operates in Abu Dhabi, bills in AED, and the non-goals explicitly
exclude cross-branch features. Designing amount storage to handle currencies
with different decimal-place semantics introduces complexity in every
calculation, display, rounding, and report. Storing amounts in fils (integer,
AED, 2 decimal places) is correct for day one. The currency code column is
fine as a label, but the "decimal places stored alongside" mechanism for
3-decimal Gulf currencies is speculative engineering.

### ZO-3: Implementation Plan Drops to File-Level Altitude — Major

**Scope:** Detailed Implementation Plan section (lines 981–1976), items 1–114.

The implementation plan lists 114 items specifying individual file paths,
function signatures, method names, seed data values, specific line numbers,
parameters, and pg-boss cron expressions. This is implementation-level detail
that belongs in task tickets or PR descriptions, not a design document. The
architectural decisions (outbox, Prisma extension, context tokens, fee data
model, event contracts) are well articulated in the Technical Plan above it.
The 114-item plan restates those decisions at the file level, adding bulk
without adding architectural clarity. Per the Anti-Weeds criterion, a design
document should focus on architecture, interfaces, and data flows. The plan
risks becoming stale as file names and line numbers shift during implementation.

### ZO-4: SubjectUpserted Event Reserved for Future Use — Nit

**Scope:** Item 43, `createSubjects.ts` (line 1375).

The item says "Emit SubjectUpserted if other services need it (not in day-one
event list; reserved for future use)." An event with no consumers should not be
emitted. Add it when a consumer appears.

### ZO-5: LegalEntity Ownership and Cross-Service Versioned Copy — Nit

**Scope:** Legal entity section (lines 696–707); Alternative I (lines 902–915).

The design places `LegalEntity` in school-service and maintains a versioned
local copy in payment-service. The document's own Alternative I analysis
acknowledges that "every field on LegalEntity is used only for invoicing." For
a single-entity school, this means an outbox, an event, a consumer, an inbox
row, and a version-lag check — all to synchronize data that only one service
reads. The author's rejection rationale ("school-service is the reference-data
owner") is an organizational preference, not a technical requirement.

### ZO-6: Reconciliation Job Scope Creep — Nit

**Scope:** Item 74, `reconciliation.ts` (lines 1648–1653).

The reconciliation job "flags any discrepancy between Stripe's records and the
local ledger." Full ledger-to-Stripe reconciliation is broad. For day one,
detecting abandoned checkout sessions is sufficient. Full discrepancy detection
adds complexity without a proven operational need. Clarify whether this is
day-one or deferred.

### ZO-7: Permission Namespace Collision Risk — Nit

**Scope:** Item 27, `seedRoles.ts` (lines 1229–1233); Item 108, auth seed
(lines 1902–1905).

The existing `packages/common-utils/src/permissions.ts` defines a `FEE`
permission group with `VIEW_OWN` and `COLLECT`, and an `ATTENDANCE` group with
`VIEW_OWN`. Items 27 and 108 propose seeding the PARENT role with differently
named permissions (`view_own_fees`, `pay_fees`, `view_own_attendance`,
`view_own_children`). This risks creating a parallel permission namespace. The
design should reuse the existing permission constants or explicitly state that
the PERMISSIONS constant is being replaced.

---

## Inventive Catalyst Findings

### IC-1: Microservice Architecture vs. Data Consistency — Major

**Scope:** Service topology section; Transactional outbox section; Alternative A.

**False Compromise:** The design retains five separate microservices with five
separate databases for a single-school, single-team deployment, then accepts
the full complexity of distributed data consistency as the unavoidable cost.
That cost: transactional outbox tables in every producer, pg-boss push relays
polling every 5 seconds, consumer inbox tables with deduplication, seven
local-copy tables in payment-service, lag checks, aggregate-level sequence
ordering with event parking, and dead-letter handling. The admission-accept
flow — conceptually a single operation ("mark student active, create login,
generate charges") — is spread across three services with asynchronous relay,
up to 10 seconds of latency, and multiple failure-retry states.

Alternative A was rejected on four grounds, all of which are weak for this
deployment: (1) slow PDF renders blocking API calls — already resolved by the
dedicated worker container; (2) schema migrations lock one database — manageable
at this scale with concurrent index creation; (3) teams cannot deploy
independently — no second team exists; (4) existing service boundaries — a
sunk-cost argument.

**Proposed resolution (Segmentation pattern):** Restructure into a modular
monolith: a single deployable process with strict module boundaries (one per
current service), sharing one PostgreSQL database with schema-level separation.
Each module keeps its own Prisma schema. Cross-module calls become in-process
function invocations. The admission-accept flow becomes one database
transaction. The outbox, relay, inbox, local-copy tables, lag checks, and
dead-letter handling are eliminated. The tenant extension and context token work
identically.

**Secondary liabilities:** A crash in one module affects all others.
Independent per-module scaling is lost (though no scenario requires it at
current scale). Module boundaries must be enforced by linting and code review.
If the team grows to multiple squads needing independent deployment, services
would need to be re-extracted.

**Note from the orchestrator:** The author explicitly decided to keep the
microservice architecture during the brainstorming phase. This finding was also
raised in the first round of brainstorming reviews and the author reversed from
a merge decision back to microservices. The finding is recorded for
completeness but the architecture is a settled author decision.

### IC-2: Custom Event Delivery vs. Managed Messaging — Nit

**Scope:** Transactional outbox section; Infrastructure section.

**Contingent on microservices being retained:** The design builds custom event
delivery infrastructure (pg-boss relay, exponential backoff, dead-letter state
management, hard-coded producer-to-consumer HTTP routing) to avoid a "message
broker." But the target platform (AWS me-central-1) already provides SQS with
dead-letter queues, automatic retry, fan-out via SNS+SQS, and zero operational
overhead. The design already uses RDS, S3, Secrets Manager, SES, CloudFront,
and ALB.

**Proposed resolution (Intermediary pattern):** Keep the transactional outbox.
Replace the custom HTTP push relay with a relay that publishes to SQS queues
per consumer. SQS handles retry, backoff, and dead-letter routing. The relay
simplifies to: read outbox, publish to SQS, mark delivered.

**Secondary liabilities:** Additional AWS service (marginal cost at this
volume). FIFO queues needed for strict per-aggregate ordering (300 msg/s per
group ceiling — well above this system's needs). Consumer inbox deduplication
must remain (at-least-once delivery).

No false compromise detected beyond IC-1 and IC-2.

---

## Positive Observations

* **Root problem focus is strong.** The three problems (no fee system, open
  gateway, half-finished admissions) are clearly identified with specific
  codebase evidence.
* **Non-goals are well defined.** Exams, platform billing, cross-branch
  reports, e-invoicing, WhatsApp, Arabic admin, native mobile, and RLS are all
  explicitly deferred.
* **Alternatives Considered is thorough.** Ten alternatives with pros, cons,
  and rejection rationale.
* **No new services introduced.** The design reuses the five existing services.
* **The outbox pattern is appropriate** given the microservice constraint.
* **No premature optimization.** No caching layers, Redis clusters, or read
  replicas beyond what is structurally necessary.

---

## Summary

| ID | Severity | Finding |
| :--- | :--- | :--- |
| ZO-1 | Major | Disabled Razorpay implementation is YAGNI |
| ZO-2 | Major | Multi-currency decimal handling is speculative |
| ZO-3 | Major | 114-item implementation plan is below design altitude |
| IC-1 | Major | Microservice complexity for single-school single-team (author decision) |
| ZO-4 | Nit | SubjectUpserted event with no consumer |
| ZO-5 | Nit | LegalEntity cross-service sync for single-entity use |
| ZO-6 | Nit | Reconciliation job scope unclear (day one vs deferred) |
| ZO-7 | Nit | Permission namespace collision risk |
| IC-2 | Nit | Custom relay vs AWS SQS (contingent on microservices) |
