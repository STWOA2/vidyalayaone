# Stage 6: Comprehension Test

**Target:** `docs/designs/uae-school-erp-design.md`
**Reviewer:** egm-comprehension (direct, no GoldfishContext, no document standard)
**Date:** 2026-12-16

---

## Feature Spec Paraphrase

The document proposes converting VidyalayaOne — an archived, never-deployed
pnpm monorepo of five Node.js/Express/Prisma microservices originally built for
Indian schools — into a production management system for a new Abu Dhabi school.
The work has four pillars: (1) build a complete fee-collection system from
scratch inside payment-service (card via Stripe, cash, cheque, post-dated
cheque, bank transfer, with VAT-inclusive bilingual invoicing and gap-free
document numbering); (2) close a set of security defects by replacing the
open-by-default gateway and broken permission checks with a deny-by-default
gateway that mints short-lived asymmetric context tokens verified independently
by each service; (3) finish the half-built admissions flow using a
transactional outbox so that accepting an application provisions a parent login
without orphan records; (4) add a parent portal (phone OTP login, dues view,
online payment) inside the existing school-frontend, fully bilingual
English/Arabic with RTL. All data is isolated per school branch through a
Prisma extension that injects schoolId on every query and fails closed when no
context is set. Services communicate through outbox-driven push events over
HTTP (no message broker). The entire stack moves from GKE references to AWS
me-central-1 (EKS or ECS, RDS, S3, Secrets Manager).

The existing codebase has five microservices (auth, profile, school, attendance,
payment), an API gateway, and two React frontends. The gateway marks three
services as unprotected and has a catch-all proxy that forwards unlisted routes
without authentication. Eighteen controllers call an async hasPermission without
await, so every permission check silently passes. The JWT is signed with a
shared HS256 secret (which the gateway logs on every request) and carries no
schoolId. The payment-service handles platform subscription billing in INR
through Razorpay; the fee pages read from mock data. Admissions acceptance
creates a login over HTTP before saving the student record, risking orphan
logins. Documents are saved with empty URLs. The academic year is a hardcoded
string. Document types are Indian-specific. There is no parent role, no
guardian login link, no i18n, and no RTL support.

## Implementation Plan Paraphrase

The detailed plan lists 114 numbered work items. Three new shared TypeScript
packages are created: `packages/events/` (zod schemas for every day-one event),
`packages/context-token/` (mint and verify context tokens and service-to-service
tokens), and `packages/tenant-extension/` (Prisma extension with $allModels
hooks, runAsSchool/runAsSystem helpers, AsyncLocalStorage).

Existing shared packages are modified: common-middleware gains context-token
verification and requirePermission; common-utils makes hasPermission synchronous;
the logger adds structured JSON with requestId/schoolId/userId.

The API gateway strips identity headers, mints context tokens, switches to
isProtected:true default, removes the catch-all, and fixes rate limiting.
Auth-service adds schoolId to Otp/RefreshToken, adds PARENT role, adds parent
OTP login, adds internal /provision-user endpoint, hardens OTPs, and separates
reset-token signing. Profile-service implements outbox-driven admission accept,
replaces GCS with S3, and adds UAE document types. School-service adds
AcademicYear/Term/LegalEntity/SchoolSettings, replaces global subjects with
per-school, and creates an outbox relay. Attendance-service adds 7 missing
permission checks and replaces the hardcoded year.

Payment-service is largely rewritten: existing subscription tables dropped, full
fee schema created (19+ tables plus local-copy tables), new services for
payments, fee structures, discounts, invoicing, withdrawals, reports, gateway
interface (Stripe active, Razorpay disabled), webhooks, PDF generation in a
dedicated worker, local-copy event consumer, reconciliation, and VAT settings.

School-frontend adds react-i18next, a /parent route tree, real API clients
replacing mocks, UAE document types, and wraps ~40 files in t() calls.
Infrastructure removes GKE, creates AWS IaC, updates CI, and standardizes
Dockerfiles. Testing covers packages, payment-service, cross-tenant isolation,
and parent-scope verification.

---

## Findings

### C-1: Undefined reference — "the brief" — Major

**Scope:** Lines 69, 843; also "the brainstorming phase" at line 119 and
"six of seven brainstorm reviewers" at line 865.

The Goals section states "The 13 security defects documented in the brief are
closed." The Alternatives section references "defects documented in the brief."
The Open Questions section says "All questions from the brainstorming phase have
been resolved." None of these reference documents are provided, linked, or
summarized inline. A reader cannot verify what those 13 defects are or what the
reviewers recommended. The design presents itself as self-contained but depends
on an external brief for a critical claim.

### C-2: Undefined acronyms — ADEK, TRN, FTA, TDRA — Major

**Scope:** ADEK at line 17; TRN at lines 89, 548, 698, 1400; FTA at line 107;
TDRA at line 734.

Four UAE-specific acronyms are used without expansion. ADEK (Abu Dhabi
Department of Education and Knowledge) regulates the school. TRN (Tax
Registration Number) appears in the data model. FTA (Federal Tax Authority)
is referenced in the e-invoicing non-goal. TDRA (Telecommunications and Digital
Government Regulatory Authority) governs SMS sender IDs. These are
domain-specific and should be defined for a reader unfamiliar with UAE
regulatory bodies.

### C-3: Weekend days seed data contradicts stated UAE default — Major

**Scope:** Line 691 vs. line 1910.

Line 691 states the UAE default weekend is "Saturday–Sunday." Line 1910 seeds
weekendDays as `[5, 6]`. In ISO 8601 numbering (1=Monday), 5 and 6 map to
Friday and Saturday, not Saturday and Sunday. The UAE officially moved to
Saturday–Sunday in January 2022. The seed data appears to encode the old
Friday–Saturday weekend. Either the array values or the descriptive text is
wrong.

### C-4: Conflicting user-keying strategies for parent provisioning — Major

**Scope:** Lines 619, 1213 vs. lines 349, 1151.

The admission accept flow says auth creates a user keyed on `(schoolId,
studentId)`, meaning idempotency is per student. But the User table has a
unique constraint `(schoolId, phone)`, and parent OTP login is by phone number.
A guardian with two children would have two users by the studentId key but
should be one user by the phone key. CUJ 4 (line 168) says "guardian's login
(keyed on schoolId + phone)" which contradicts the "(schoolId, studentId)" key
in the same flow's detail.

### C-5: Unresolved design choices presented as decisions — Major

**Scope:** Lines 345–348, 766–767, 951, 1126, 1134.

Several items present two alternatives without choosing:
- `School.name` unique constraint: "unique(schoolId, name) or dropped" — unresolved.
- `User.username` constraint: "NULLS NOT DISTINCT (Postgres 15+) or a separate
  platform-user table" — two mutually exclusive approaches.
- Compute: "EKS (preferred) or ECS" — not decided.
- Rate-limit store: "Redis or pg" / "Redis or database" — not decided, and
  Redis does not appear in the infrastructure section.
- Context token algorithm: "EdDSA or RS256" — listed as options throughout,
  no final selection.

### C-6: Parked event processing mechanism unspecified — Major

**Scope:** Line 421.

The ordering guarantee states: "A consumer that receives seq 3 before seq 2
parks the event and processes it when seq 2 arrives." No mechanism is described
for how parked events are stored, retrieved, or retried when the missing
sequence arrives. The InboxEvent table only has a unique constraint for
deduplication; no "parked" status or retry mechanism is described.

### C-7: Undefined project-specific terms — pg-boss, AsyncLocalStorage — Nit

**Scope:** pg-boss first used at line 324; AsyncLocalStorage at line 278.

pg-boss (a PostgreSQL-backed job queue for Node.js) is a core component for
outbox relays, PDF workers, and scheduled jobs but is never introduced.
AsyncLocalStorage (a Node.js core API for context propagation across async
calls) is central to tenant isolation but never explained.

### C-8: Item 49 contradicts the security model — Nit

**Scope:** Lines 1420–1423 (item 49).

Item 49 says to fix getSectionStudents by adding "x-user-* headers (or use a
service-subject token)." The first option directly contradicts the core design
which strips all such headers on ingress. The parenthetical alternative is
correct; the leading suggestion should be removed.

### C-9: Platform-frontend purpose unexplained — Nit

**Scope:** Line 13, lines 1850–1854.

Platform-frontend is introduced as one of two React frontends and later marked
as dormant, but its original purpose is never stated. A reader knows it exists
and is not changed, but not what it was for.

### C-10: Parent portal entry-point navigation unclear — Nit

**Scope:** Lines 643–669, 1793–1803.

The parent portal lives at `/parent` inside school-frontend. The document does
not explain how a parent knows to navigate there. Is there a link on the
school's homepage? A separate subdomain? A redirect after OTP login based on
role? Staff and parents share the same frontend origin.

### C-11: Backfill and lag-check mechanisms are vague — Nit

**Scope:** Lines 439–440 (backfill), line 884 (lag check).

Backfill "replays events from cursor 0 or uses a paginated snapshot endpoint"
with no detail on how the snapshot endpoint works, how cursor 0 replay
interacts with inbox deduplication, or how a consumer triggers a backfill. The
lag check "refuses to run if the copy is too far behind" without defining how
lag is measured or what threshold triggers refusal.

### C-12: "Open Questions" claims none remain despite unresolved choices — Nit

**Scope:** Lines 117–120.

The section states "No open questions remain" but Finding C-5 identifies at
least five unresolved design decisions within the document itself. Either they
should be resolved or the section should acknowledge them.

---

## Summary

| ID | Severity | Finding |
| :--- | :--- | :--- |
| C-1 | Major | "The brief" referenced but not linked or summarized |
| C-2 | Major | ADEK, TRN, FTA, TDRA undefined |
| C-3 | Major | Weekend seed data [5,6] contradicts "Saturday–Sunday" |
| C-4 | Major | Conflicting user-keying: (schoolId, studentId) vs (schoolId, phone) |
| C-5 | Major | Five "X or Y" choices left unresolved |
| C-6 | Major | Parked event storage and retry mechanism unspecified |
| C-7 | Nit | pg-boss and AsyncLocalStorage never introduced |
| C-8 | Nit | Item 49 suggests x-user-* headers, contradicting security model |
| C-9 | Nit | Platform-frontend purpose unexplained |
| C-10 | Nit | Parent portal entry-point navigation unclear |
| C-11 | Nit | Backfill and lag-check mechanisms vague |
| C-12 | Nit | Open Questions section claims none, but C-5 contradicts |
