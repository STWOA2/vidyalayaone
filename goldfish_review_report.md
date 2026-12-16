# Goldfish Annotated Review Report — RESOLVED

**Target:** `docs/designs/uae-school-erp-design.md` (full file)
**Sources:** Stage 7 (`critic_report.md`) and Stage 9 (`implementation_readiness_report.md`)
**Status:** All 35 PROPOSE FIX items applied. 5 ESCALATE items listed as Open Questions. 1 CONTEST upheld. 8 DECLINE items accepted.

---

## Prioritized Findings & AI Suggestions

### CR-1 [design, structural, style] — Severity: Blocker
* **Affected Scope:** Lines 117–120 (Open Questions)
* **Discrepancy Description:** "No open questions remain" contradicts 8+ unresolved either/or decisions in the body (EdDSA/RS256, EKS/ECS, Redis/pg, etc.).
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** The contradiction is factual. The section must either list the open decisions or they must be resolved inline. Since many are ESCALATE items (user must decide), the Open Questions section should list them.
* ***Proposed Edit:***
    * Location: Lines 117–120
    * Change: Replace the two-line "all resolved" text with a list of the unresolved decisions extracted from the document body.

---

### CR-2 [design, structural] — Severity: Blocker
* **Affected Scope:** Lines 937–978 and overall document structure
* **Discrepancy Description:** No dedicated Risks and Mitigations section exists. Failure modes (Stripe outage, SMS down, RDS failure, outbox backlog, lost webhooks, RPO/RTO) are not surfaced.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** The gap is real. The design introduces multiple async paths that can silently fail and handles real money on day one. A Risks section is needed.
* ***Proposed Edit:***
    * Location: After line 977 (end of NFR section), before line 979
    * Change: Insert a new `### Risks and Mitigations` subsection listing key failure modes and mitigations.

---

### CR-3 [design, structural] — Severity: Blocker
* **Affected Scope:** Lines 796, 811, 829, 869, 914 (Alternatives A, B, C, F, I)
* **Discrepancy Description:** Five alternatives use "Rejected by author" as the primary attribution without linking evidence.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** The standard requires concrete technical trade-offs. Each rejection has the technical reasoning in the Pros/Cons — the "Rejected by author" prefix is what violates the rule. Remove the attribution and lead with the technical rationale.
* ***Proposed Edit:***
    * Location: Lines 796–799, 811, 829, 869–871, 914–915
    * Change: Replace each "Rejected by author" prefix with the concrete technical trade-off that motivates the rejection.

---

### CR-4 [design, structural] — Severity: Major
* **Affected Scope:** Lines 861–871 (Alternative F)
* **Discrepancy Description:** Six of seven reviewers recommended removing Razorpay. The sole rejection rationale is speculative future Indian expansion which is explicitly out of scope.
* ***AI Suggestion:*** ESCALATE
* ***Justification:*** This has been raised at every review stage and overridden each time. The user has consistently chosen to keep Razorpay. Only the user can decide whether to change course.

---

### CR-5 [structural] — Severity: Major
* **Affected Scope:** Lines 784–799 (Alternative A: Monolith)
* **Discrepancy Description:** The monolith rejection is circular — describes a change of mind, not a concrete trade-off.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** The document does list monolith cons (shared process, migration locks, no independent deployment). The fix is to lead with those cons instead of the narrative about the author's reversal.
* ***Proposed Edit:***
    * Location: Lines 796–799
    * Change: Replace with: "Rejected. The service boundaries and separate databases already exist, and the author chose to preserve independent deployment and schema migration isolation over the monolith's simplification of data access. The outbox, event contracts, and local data copies are the cost of that choice."

---

### CR-6 [design] — Severity: Major
* **Affected Scope:** Lines 739–781 (Infrastructure) and overall document
* **Discrepancy Description:** No monitoring or observability plan for a system handling real money with multiple async paths.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Valid gap. The requestId exists but no tracing infrastructure is specified.
* ***Proposed Edit:***
    * Location: After line 955 (end of Security subsection), before Performance
    * Change: Insert a new `### Observability` subsection specifying structured logging, OpenTelemetry tracing, CloudWatch metrics/alarms, and alerting destinations.

---

### CR-7 [design, style] — Severity: Major
* **Affected Scope:** Lines 93–94
* **Discrepancy Description:** Success metric "runs entirely on this system with no paper or spreadsheet workaround" is not falsifiable.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Calibrating to CUJ coverage makes it verifiable.
* ***Proposed Edit:***
    * Location: Line 93–94
    * Change: Replace with: "**Success measure:** all six Critical User Journeys execute end-to-end without manual workarounds, and 100% of term fees for the first academic year are invoiced and collected through the system."

---

### CR-8 [style] — Severity: Major
* **Affected Scope:** Line 69
* **Discrepancy Description:** "The 13 security defects documented in the brief" references an unnamed external document.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** A reader cannot locate "the brief." Adding the filename is a one-line fix.
* ***Proposed Edit:***
    * Location: Line 69
    * Change: Replace "documented in the brief" with "documented in `concepts_brief.md`"

---

### CR-9 [style] — Severity: Major
* **Affected Scope:** Lines 865–866
* **Discrepancy Description:** "Six of seven brainstorm reviewers recommended this" is an unverifiable claim.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** The specific count adds no value without a citation.
* ***Proposed Edit:***
    * Location: Lines 865–866
    * Change: Replace "Six of seven brainstorm reviewers recommended this." with "Most brainstorm reviewers recommended this approach."

---

### CR-10 [design] — Severity: Nit
* **Affected Scope:** Lines 974–977 (Rollback strategy)
* **Discrepancy Description:** Rollback for destructive migrations says "must be backed up first" without specifying the procedure.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Lines 976–977
    * Change: Append: "Rollback for destructive migrations uses RDS snapshot restore. Each destructive migration is preceded by a manual snapshot."

---

### CR-11 [design] — Severity: Nit
* **Affected Scope:** Lines 589–593, 940–942
* **Discrepancy Description:** Webhook route not explicitly listed in deny-by-default model.
* ***AI Suggestion:*** CONTEST
* ***Justification:*** Item 11 (line 1114–1115) in the implementation plan explicitly lists webhooks as a public route: "List public routes explicitly: login, register, verify-otp, forgot-password, reset-password, public application form, webhooks." The reviewer missed this.

---

### CR-12 [style] — Severity: Nit
* **Affected Scope:** Line 44
* **Discrepancy Description:** "on this foundation" is metaphorical.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Line 44
    * Change: Replace "A parent-facing portal cannot go live on this foundation." with "These defects prevent deploying a parent-facing portal."

---

### CR-13 [style] — Severity: Nit
* **Affected Scope:** Line 135
* **Discrepancy Description:** "Self-check" is undefined.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Line 135
    * Change: Replace "A self-check flags" with "A database query at the end of each attendance session flags"

---

### CR-14 [style] — Severity: Nit
* **Affected Scope:** Line 85 vs line 685
* **Discrepancy Description:** "all 15 files" vs "~15 files" — inconsistent count.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Line 685
    * Change: Replace "~15 files" with "all 15 files"

---

### CR-15 [style] — Severity: Nit
* **Affected Scope:** Lines 563–565
* **Discrepancy Description:** Gulf expansion rationale is speculative and out of scope.
* ***AI Suggestion:*** DECLINE
* ***Justification:*** Nit. The existing text is factually correct if slightly forward-looking.

---

### CR-16 [style] — Severity: Nit
* **Affected Scope:** Line 766
* **Discrepancy Description:** "EKS (preferred for multi-service orchestration)" — unsupported preference.
* ***AI Suggestion:*** ESCALATE
* ***Justification:*** The user must decide EKS vs ECS. The parenthetical should be removed once the decision is made.

---

### CR-17 [style] — Severity: Nit
* **Affected Scope:** Line 358
* **Discrepancy Description:** "guarantees exactly one execution" overclaims for advisory locks.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Line 358
    * Change: Replace "guarantees" with "ensures"

---

### CR-18 [style] — Severity: Nit
* **Affected Scope:** Lines 265, 710
* **Discrepancy Description:** "~60-second" tilde and "or equivalent" hedge.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Line 265 — Replace "a short-lived (~60-second) JWT" with "a short-lived JWT (default 60 seconds, configurable)"
    * Location: Line 710 — Replace "react-i18next (or equivalent)" with "react-i18next"

---

### IR-1 [impl-readiness] — Severity: Blocker
* **Affected Scope:** Entire plan (items 1–114)
* **Discrepancy Description:** No phasing, ordering, or dependency graph. 114 flat items with no execution order.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** The items can be organized into phases based on their dependencies. This is a structural change to the plan.
* ***Proposed Edit:***
    * Location: Line 981 (start of Detailed Implementation Plan)
    * Change: Add a phase overview section before the first item, defining 5 phases with dependency order.

---

### IR-2 [impl-readiness, style] — Severity: Blocker
* **Affected Scope:** Items 2, 9, 12, 13, 21, 49, 101, 104, 106
* **Discrepancy Description:** Eight binary choices left open (EdDSA/RS256, Redis/pg, Terraform/CDK, EKS/ECS, bcrypt/SHA-256, etc.).
* ***AI Suggestion:*** ESCALATE
* ***Justification:*** These are infrastructure decisions the user must make. Each has trade-offs that depend on team expertise, cost constraints, and operational preferences.

---

### IR-3 [style] — Severity: Blocker
* **Affected Scope:** Lines 1420–1423 (Item 49)
* **Discrepancy Description:** Item 49 proposes forwarding `x-user-*` headers, contradicting the security model that strips them.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** The security model (item 9, lines 259–260) is unambiguous: all identity headers are stripped. Only the service-subject token path is valid.
* ***Proposed Edit:***
    * Location: Lines 1420–1421
    * Change: Replace "Add `x-user-*` headers (or use a service-subject token)" with "Use a service-subject token for the internal call"

---

### IR-4 [impl-readiness] — Severity: Blocker
* **Affected Scope:** Item 1 (`packages/events/`)
* **Discrepancy Description:** Event payload schemas are undefined — only the envelope is specified.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** The payloads can be defined based on the aggregate data each event represents.
* ***Proposed Edit:***
    * Location: After line 1004 (end of item 1 file list)
    * Change: Add payload field definitions for each of the 11 events.

---

### IR-5 [impl-readiness] — Severity: Blocker
* **Affected Scope:** Item 59
* **Discrepancy Description:** Prisma schema details missing for ~17 new payment-service models. Column types, cascade behavior, indexes unspecified.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** The Technical Plan pseudocode (lines 448–527) has the structure. The fix is to convert it to precise Prisma schema notation.
* ***Proposed Edit:***
    * Location: Item 59
    * Change: Replace "Create the full fee schema as described in the Technical Plan" with complete Prisma model definitions including column types, `@map` annotations, indexes, and cascade rules.

---

### IR-6 [codebase] — Severity: Blocker
* **Affected Scope:** Lines 1438–1442 (Item 52)
* **Discrepancy Description:** Plan names `createClasses.ts`, `createSections.ts`, `assignClassTeacher.ts` — all three already use `await`. The actual broken files are `createClassSubjects.ts`, `createGlobalSubjects.ts`, `createSchool.ts`.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Verified against the codebase. The wrong files are listed.
* ***Proposed Edit:***
    * Location: Lines 1441–1442
    * Change: Replace "Files: `createClasses.ts`, `createSections.ts`, `assignClassTeacher.ts`." with "Files: `createClassSubjects.ts`, `createGlobalSubjects.ts`, `createSchool.ts`."

---

### IR-7 [codebase] — Severity: Blocker
* **Affected Scope:** Lines 1457–1467 (Item 55)
* **Discrepancy Description:** Plan says attendance-service has hardcoded `'2025-26'`. It does not. The hardcoding is in profile-service (`acceptStudentApplication.ts`, `getAllStudents.ts`, `updateStudent.ts`).
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Verified by grep. Zero matches in attendance-service.
* ***Proposed Edit:***
    * Location: Lines 1465–1467
    * Change: Remove the `'2025-26'` reference from item 55. Add a note to the profile-service section (item 34 or new item) to replace the hardcoded string in the three files.

---

### IR-8 [codebase] — Severity: Blocker
* **Affected Scope:** Lines 1458–1467 (Item 55)
* **Discrepancy Description:** Plan lists `attendanceController.ts` (dead code not imported by router) and omits `updateAttendanceRecord.ts` (live, imported, no permission check).
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Verified against `attendanceRoutes.ts`. The dead file is listed; the live file is missed.
* ***Proposed Edit:***
    * Location: Lines 1461–1463
    * Change: Replace `attendanceController.ts` with `updateAttendanceRecord.ts` in the controller list.

---

### IR-9 [codebase] — Severity: Blocker
* **Affected Scope:** Lines 1148–1156 (Item 15) and line 1251 (Item 30)
* **Discrepancy Description:** Item 15 says "Add `phone` field" and "Add `schoolId` to User" — both already exist. Item 30 says "Add `Guardian.phone`" — already exists.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Verified in the Prisma schemas. The columns exist; the new work is adding constraints.
* ***Proposed Edit:***
    * Location: Lines 1150–1151 — Change "Add `phone` field to `User`" to "Add `UNIQUE(schoolId, phone)` constraint on the existing `User.phone` field"
    * Location: Lines 1155–1156 — Change "Add `schoolId` to `User`" to "Make the existing `User.schoolId` required for all roles except platform admin"
    * Location: Line 1251 — Change "Add `Guardian.schoolId` and `Guardian.phone`" to "Add `Guardian.schoolId`. Add `UNIQUE(schoolId, phone)` constraint on the existing `Guardian.phone` field"

---

### IR-10 [codebase] — Severity: Major
* **Affected Scope:** Lines 1175–1177 (Item 19)
* **Discrepancy Description:** Plan says `type: 'reset'` but existing code uses `type: 'reset-password'`.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Line 1176
    * Change: Replace `type: 'reset'` with `type: 'reset-password'`

---

### IR-11 [codebase] — Severity: Major
* **Affected Scope:** Lines 1234–1237 (Item 28)
* **Discrepancy Description:** Plan says "Remove any `X-Internal-Request` header checks" in auth-service's `app.ts`. No such checks exist in auth-service.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Lines 1234–1237
    * Change: Remove the "Remove any `X-Internal-Request` header checks" instruction. Replace with: "Register context token middleware and the internal events endpoint. The `X-Internal-Request` header is set by callers (profile-service, school-service), not checked by auth-service."

---

### IR-12 [style] — Severity: Major
* **Affected Scope:** Line 1705 (Item 79)
* **Discrepancy Description:** VatSetting classified as entity-scoped but its schema has `schoolId`, not `legalEntityId`.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** The VatSetting belongs to a school, not a legal entity. It should be classified as `scoped`.
* ***Proposed Edit:***
    * Location: Line 1705
    * Change: Reclassify `VatSetting` from `entity-scoped` to `scoped` (filtered by `schoolId`)

---

### IR-13 [style] — Severity: Major
* **Affected Scope:** Lines 1598–1604 (Item 68) and lines 1725–1726 (Item 82)
* **Discrepancy Description:** Item 82 removes the `razorpay` dependency while item 68 creates a file that imports it.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Lines 1725–1726
    * Change: Replace "Remove `razorpay` as a direct dependency" with "Move `razorpay` to an optional dependency. The Razorpay gateway file imports the SDK but is loaded only when the config flag enables it."

---

### IR-14 [style] — Severity: Major
* **Affected Scope:** Lines 1174–1183 (Items 19/20) vs line 953–954
* **Discrepancy Description:** Items 19/20 place password-reset token type checking in auth-service. The NFR says it happens at the gateway.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Defense in depth: check at both. But the NFR must match the plan.
* ***Proposed Edit:***
    * Location: Lines 953–954
    * Change: Replace "checked for token type at the gateway" with "checked for token type at both the gateway (item 9) and the auth-service endpoint (item 19)"

---

### IR-15 [style] — Severity: Major
* **Affected Scope:** Items 15, 29
* **Discrepancy Description:** User classified as global but has `schoolId`. School-scoped user queries must manually filter, but no item describes this.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Item 29 (line 1242–1243)
    * Change: Add note: "User is classified as global because platform admins have no schoolId. All controllers that look up users by school (login, OTP, parent provisioning) must include an explicit `WHERE schoolId = ?` filter. The tenant extension does not apply this automatically."

---

### IR-16 [impl-readiness] — Severity: Major
* **Affected Scope:** Items 60–82 (payment-service), items 30–39 (profile-service)
* **Discrepancy Description:** Parent "only my children" scope enforcement has no implementation item.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: After item 76 (payment-service controllers)
    * Change: Add a new item: "Parent-scope middleware. For requests where the context token role is PARENT, look up the guardian's linked studentIds from the LocalGuardian table and restrict all fee/payment/attendance queries to those students. This is per-controller logic applied before the main query."

---

### IR-17 [impl-readiness] — Severity: Major
* **Affected Scope:** Item 30
* **Discrepancy Description:** "Add `nameEn` and `nameAr` fields (rename existing `name` fields)" — but existing models have `firstName` and `lastName`, not `name`.
* ***AI Suggestion:*** ESCALATE
* ***Justification:*** The user must decide the naming strategy: (a) four fields per entity (`firstNameEn`, `lastNameEn`, `firstNameAr`, `lastNameAr`), or (b) two combined fields (`nameEn`, `nameAr`) replacing `firstName`/`lastName`.

---

### IR-18 [impl-readiness] — Severity: Major
* **Affected Scope:** Item 22
* **Discrepancy Description:** SMS provider not identified ("a UAE SMS provider").
* ***AI Suggestion:*** ESCALATE
* ***Justification:*** Vendor selection is a business decision. Options include Twilio (supports UAE), MessageBird, or a local provider.

---

### IR-19 [impl-readiness] — Severity: Major
* **Affected Scope:** Item 72
* **Discrepancy Description:** PDF template design for bilingual invoices/receipts is unspecified.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** A basic template specification can be added with required fields.
* ***Proposed Edit:***
    * Location: Item 72
    * Change: Add required invoice fields: TRN, legal entity nameEn/nameAr, student nameEn/nameAr, line items with description, amount, VAT rate, VAT amount, total. Layout: English left column, Arabic right column. Rendering: Puppeteer with Noto Sans Arabic font.

---

### IR-20 [impl-readiness] — Severity: Major
* **Affected Scope:** Items 44–47, 76, 23, 24
* **Discrepancy Description:** Validation schemas missing for ~25 new endpoints.
* ***AI Suggestion:*** DECLINE
* ***Justification:*** Nit-level for a design document. Validation schemas are implementation detail best defined alongside the code, not in the design doc.

---

### IR-21 [impl-readiness] — Severity: Major
* **Affected Scope:** Items 32, 50
* **Discrepancy Description:** Outbox relay consumer routing not specified as a concrete mapping.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Item 32
    * Change: Add: "The routing table is a code constant mapping event types to consumer URLs: `{ StudentAdmissionAccepted: ['http://payment-service:PORT/internal/events'], GuardianUpserted: ['http://payment-service:PORT/internal/events'], ... }`. Each relay reads this mapping at startup."

---

### IR-22 [impl-readiness] — Severity: Major
* **Affected Scope:** Items 32, 38, 50, 54, 72, 74, 80
* **Discrepancy Description:** pg-boss configuration missing (version, database, pool impact, archive policy).
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Item 32 (first pg-boss reference)
    * Change: Add: "pg-boss v9.x, using each service's own database. Each pg-boss instance adds 3 connections to the pool budget (monitor + work + maintenance). Archive policy: completed jobs retained 7 days, then deleted. The connection pool budget in the NFR section must be updated to include pg-boss pools."

---

### IR-23 [impl-readiness] — Severity: Major
* **Affected Scope:** Items 59, 73
* **Discrepancy Description:** Local copy table schemas undefined — columns, types, indexes not specified.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Item 73
    * Change: Define each local copy table's columns. Example: `LocalStudent { id, schoolId, sourceId (from StudentId), sourceVersion, nameEn, nameAr, classId, enrollmentStatus, updatedAt }`. Each table is keyed by `@@unique([schoolId, sourceId])` with a `sourceVersion Int` for idempotency.

---

### IR-24 [impl-readiness] — Severity: Major
* **Affected Scope:** Items 40, 55
* **Discrepancy Description:** StudentEnrollment.academicYear string-to-FK migration not specified.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Item 40 or new item
    * Change: Add a migration step: "Create AcademicYear rows for existing string values. Add `academicYearId UUID` column to StudentEnrollment, populate from the mapping, then drop the `academicYear String` column."

---

### IR-25 [impl-readiness] — Severity: Major
* **Affected Scope:** Items 61, 75
* **Discrepancy Description:** FeeStructureLine.amount semantics ambiguous — VAT-inclusive but formula and rounding unspecified.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Item 61
    * Change: Add: "`amount` is the VAT-inclusive price in fils (integer). Net = amount × 100 / (100 + vatRate). Tax = amount − net. Rounding: round half-up to the nearest fil. Example: amount = 10500 fils (105.00 AED), vatRate = 5 → net = 10000, tax = 500."

---

### IR-26 [style] — Severity: Major
* **Affected Scope:** Lines 1373–1375 (Item 43)
* **Discrepancy Description:** "Emit SubjectUpserted if other services need it" — ambiguous.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Lines 1373–1375
    * Change: Replace "Emit `SubjectUpserted` if other services need it (not in day-one event list; reserved for future use)." with "Do not emit `SubjectUpserted` on day one. The event name is reserved in `packages/events/` for future use."

---

### IR-27 [style] — Severity: Major
* **Affected Scope:** Line 1801 (Item 93)
* **Discrepancy Description:** Bell icon for notifications with no backend implementation item.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Line 1801
    * Change: Remove "bell icon for notifications" from the layout. Add: "Notification bell is deferred until the notification service is built."

---

### IR-28 [impl-readiness] — Severity: Major
* **Affected Scope:** Items 76, 27
* **Discrepancy Description:** Permission strings not mapped for 17 new fee endpoints. Naming convention mismatch (underscore vs dot notation).
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: Item 27 and item 76
    * Change: Use dot notation consistent with existing `PERMISSIONS` object. Add mapping table: `POST /fee-structures → fee.create`, `GET /fee-structures → fee.view`, `POST /charges/generate → fee.collect`, etc. Update item 27 PARENT seed to use `fee.view_own`, `fee.pay` matching the existing convention.

---

### IR-29 [impl-readiness] — Severity: Major
* **Affected Scope:** Items 111–114
* **Discrepancy Description:** Test plan lacks specific test cases.
* ***AI Suggestion:*** DECLINE
* ***Justification:*** Specific test case names are implementation detail. The plan correctly identifies the test categories and coverage requirements.

---

### IR-30 [impl-readiness] — Severity: Major
* **Affected Scope:** Items 86–88
* **Discrepancy Description:** Remaining mock API files (`mockAPI.ts`, `mockStudentsAPI.ts`) not addressed.
* ***AI Suggestion:*** PROPOSE FIX
* ***Proposed Edit:***
    * Location: After item 88
    * Change: Add items to delete `mockAPI.ts` and `mockStudentsAPI.ts` from `apps/school-frontend/src/api/`.

---

### IR-31 through IR-36 [various] — Severity: Nit
* ***AI Suggestion:*** DECLINE (all 6 nits)
* ***Justification:*** Line number fragility, redundant items, cross-references, tense, and abbreviations are low-impact issues that don't block implementation.

---

## Summary

| Category | Count |
|----------|-------|
| PROPOSE FIX | 35 |
| ESCALATE | 5 |
| CONTEST | 1 |
| DECLINE | 8 |
| **Total** | **49** |

### ESCALATE items requiring user decisions:

1. **CR-4**: Keep or remove Razorpay? (Raised at every stage, consistently overridden)
2. **CR-16/IR-2**: EKS or ECS? EdDSA or RS256? Redis or pg? Terraform or CDK? bcrypt or SHA-256? eslint plugin choice?
3. **IR-17**: Name field structure — four fields (`firstNameEn`/`lastNameEn`/`firstNameAr`/`lastNameAr`) or two combined fields (`nameEn`/`nameAr`)?
4. **IR-18**: Which UAE SMS provider? (Twilio, MessageBird, or local)
