# Stage 8: Intermediate Zoom Out Review

**Target:** `docs/designs/uae-school-erp-design.md` (full file)
**Reviewer:** egm-zoom-out (Skeptical Architect)
**Prior reports referenced:** Stage 5 zoom-out, Stage 6 comprehension, Stage 7 critic

---

## Purpose

This is the intermediate zoom-out (Stage 8), not a repeat of Stage 5. The purpose is to assess whether the accumulation of findings across Stages 5, 6, and 7 reveals systemic design problems that are more than the sum of their individual parts.

---

## Systemic Findings

### S8-1 — 🔴 Blocker — Distributed System Complexity Deployed Without Operational Infrastructure

**Affected Scope:** Entire Technical Plan; absence of a Risks section; Non-Functional Requirements (lines 937–977).

The design builds a fully distributed architecture for a single-school, single-team deployment. The complexity inventory:

* 5 services, 5 databases, 1 stateless gateway
* Transactional outbox tables in 2 producer services
* Push relays polling every 5 seconds in 2 services
* Consumer inbox tables with deduplication in at least 2 services
* 7 local-copy tables in payment-service
* Lag checks that refuse operations when copies are stale
* Per-aggregate sequence ordering with event parking for out-of-order delivery
* Dead-letter state management with exponential backoff
* Service-to-service authentication via minted service-subject tokens

The document says nothing about how to operate any of this. There is no risks section, no observability strategy beyond structured logging (item 8, line 1082), no metrics, no dashboards, no alerting rules, no runbooks. The dead-letter handling (line 392) says "fire an alert" without specifying where. The lag check refuses to generate invoices if the local copy is stale, but the document does not describe how an operator detects or resolves a stale copy.

Stage 7 flagged the missing risks section and observability gap as separate findings. Taken together with the complexity inventory, they form a systemic problem: the design specifies a distributed system that no one can monitor, diagnose, or operate on day one.

---

### S8-2 — 🔴 Blocker — False Completeness: Document Asserts Confidence It Has Not Earned

**Affected Scope:** Open Questions section (lines 117–120); throughout.

Line 119 states: "All questions from the brainstorming phase have been resolved. No open questions remain at this stage." Across three review stages, the following unresolved contradictions have been identified:

1. **User-keying contradiction.** CUJ 4 (line 168) says guardian login is "keyed on schoolId + phone." The admission flow (line 618), retry-safety note (line 635), and endpoint spec (line 1213) say it is keyed on "(schoolId, studentId)." The User table has `UNIQUE(schoolId, phone)` (line 1151) and the Guardian table has `UNIQUE(schoolId, phone)` (line 1252). Phone-keying means one account per guardian; studentId-keying means one account per student (guardian with two children gets two accounts). This directly affects CUJ 5 and scope enforcement. Not resolved.

2. **Unresolved either/or choices.** EdDSA or RS256 (lines 265, 943), EKS or ECS (lines 91, 766), Redis or pg for rate limiting (lines 951, 1126), react-i18next "or equivalent" (line 711), `NULLS NOT DISTINCT` or separate PlatformUser model (line 1153). Some have different infrastructure implications.

3. **"The brief" is undefined.** Line 69 says "The 13 security defects documented in the brief." No document called "the brief" is defined, linked, or included.

4. **Weekend seed data contradicts text.** Line 692 says "UAE default: Saturday–Sunday." Line 1910 seeds `weekendDays: [5, 6]`. In JavaScript Date convention (0=Sunday, 6=Saturday), [5, 6] maps to Friday and Saturday, not Saturday–Sunday.

The claim that no open questions remain causes implementers to treat contradictions as resolved decisions rather than as ambiguities requiring clarification.

---

### S8-3 — 🟡 Major — Persistent YAGNI Pattern Across the Design

**Affected Scope:** Gateway interface (lines 571–596, 598–604); Amounts (lines 563–565); Item 43 (line 1374); Item 74 (lines 1648–1653); Tenant extension entity-scoped classification (lines 312–313); Non-Goals (line 112–113).

Stage 5 flagged four individual YAGNI violations. Stage 7 reinforced ZO-1. Taken together, these form a systematic pattern of designing for speculative futures:

* **Razorpay implementation** (item 68, line 1598): built, tested, maintained for a market where the school does not operate
* **Multi-currency decimal storage** (line 564–565): for Gulf expansion that is explicitly out of scope
* **Entity-scoped tenant classification** (line 312–313): for multiple legal entities when the school is a single entity
* **SubjectUpserted** (line 1374): "reserved for future use" with no consumer
* **Full ledger-to-Stripe reconciliation** (line 1651): specified alongside day-one-sufficient abandoned-checkout detection

Each adds small complexity; collectively they add cognitive overhead of dead code, unused event types, and storage formats designed for currencies that are not used.

---

### S8-4 — 🟡 Major — Reviewer Feedback Structurally Neutralized

**Affected Scope:** Alternatives A, E, F (lines 784–871); Open Questions (lines 117–120).

Across four review touchpoints:

* **Razorpay removal:** six of seven brainstorm reviewers recommended it. Stage 5 flagged as YAGNI. Stage 7 flagged the rejection as weak. No change.
* **Monolith merge:** multiple reviewers recommended it. Author first accepted, then reversed. Flagged at every stage. No change.
* **Open questions:** Stage 7 flagged the contradiction. No change.

The review process identifies issues, the document records the override, and the design does not change. The process has become a recording exercise rather than a feedback mechanism.

---

### S8-5 — 🟡 Major — Implementation Detail Masks Architectural Gaps

**Affected Scope:** Detailed Implementation Plan (lines 981–1976).

Stage 5 flagged the 114-item implementation plan as below design altitude. The intermediate review reveals a more specific harm: the implementation detail creates false completeness masking genuine architectural gaps.

The document specifies exact line deletions, pg-boss cron expressions, eslint plugin names, and file paths for 114 changes — but does not resolve:

* Whether user provisioning is keyed on phone or studentId
* How event parking works when seq 3 arrives before seq 2 (mechanism unspecified)
* What "fire an alert" means for dead-letter events
* Whether EKS or ECS is used (changes deployment model, networking, service discovery)
* Whether EdDSA or RS256 is used (changes key management and library dependencies)

The 1000-line implementation plan gives the impression of thoroughness while the architecture above it contains unresolved choices.

---

### S8-6 — 🟢 Nit — Permission Namespace Divergence With Existing Codebase

**Affected Scope:** Items 27 and 108 (lines 1229–1233, 1900–1904); `packages/common-utils/src/permissions.ts`.

The existing `PERMISSIONS` constant defines `FEE.VIEW_OWN` (value `"fee.view_own"`), `FEE.COLLECT` (value `"fee.collect"`), etc. Items 27 and 108 propose seeding the PARENT role with `view_own_fees`, `pay_fees`, `view_own_attendance` — different string values. The design does not state whether existing constants are replaced, extended, or ignored.

---

## Complexity Budget Assessment

The design's complexity is dominated by two author decisions: retaining five microservices with separate databases, and keeping a disabled Razorpay implementation. The microservice decision drives outbox, relay, inbox, local-copy, lag-check, and event-parking infrastructure. The Razorpay decision adds a second gateway that must be built, tested, and maintained where it cannot operate.

The complexity is not justified by the operational context (single entity, single team, day-one deployment). The design builds the hard part (distributed coordination) without the part that makes it operable (distributed observability).

---

## Summary

| ID | Severity | Finding |
|:---|:---------|:--------|
| S8-1 | 🔴 Blocker | Distributed complexity with no operational infrastructure |
| S8-2 | 🔴 Blocker | False completeness — claims no open questions while containing unresolved contradictions |
| S8-3 | 🟡 Major | Persistent YAGNI pattern — 5+ speculative features contradicting non-goals |
| S8-4 | 🟡 Major | Reviewer feedback structurally neutralized across 4 review touchpoints |
| S8-5 | 🟡 Major | Implementation detail masks unresolved architectural questions |
| S8-6 | 🟢 Nit | Permission namespace divergence with existing codebase |
