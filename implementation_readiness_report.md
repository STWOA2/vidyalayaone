# Stage 9: Implementation Readiness Report

**Target:** `docs/designs/uae-school-erp-design.md` (lines 981–end, Detailed Implementation Plan)
**Reviewers:** egm-implementation-readiness, egm-codebase-details, egm-style
**Standards applied:** implementation-readiness-standard (impl-readiness, codebase-details); none (style)
**Verdict:** FAIL — multiple blockers prevent a fresh engineer from executing this plan without making architectural decisions.

---

## Consolidated Findings

Findings are deduplicated across reviewers. Source tags show which reviewer(s) raised each finding.

---

## 🔴 Blockers

### IR-1 — No Phasing, Ordering, or Dependency Graph

**Sources:** impl-readiness-B1
**Affected Scope:** Entire plan (items 1–114)

The 114 items are listed flat, grouped by service, with no execution order, dependency chain, or phase boundary. The standard requires "logical, incremental phases" where each leaves the codebase buildable and testable. For example: items 1–3 (new packages) must exist before items 4–8 (shared middleware), which must exist before items 9–58 (service changes). Item 59 (payment-service schema) depends on the events package (item 1), the tenant extension (item 3), and calendar models (item 40). None of these dependencies are documented.

---

### IR-2 — Multiple Unresolved "X or Y" Decisions

**Sources:** impl-readiness-B3/B4/B5/B6, style-M3
**Affected Scope:** Items 2, 9, 12, 13, 21, 49, 101, 104, 106

At least eight binary choices are left open in the implementation plan:

| Item | Decision | Impact |
|------|----------|--------|
| 13 | EdDSA or RS256 | Different JWT libraries, key formats, Secrets Manager storage |
| 12 | Redis or database (rate limiting) | New infra dependency vs new table |
| 104 | Terraform or CDK | Entirely different tooling, languages, file structures |
| 104/106 | EKS or ECS | Different manifests, networking, CI/CD, autoscaling |
| 21 | bcrypt or SHA-256 (OTP hashing) | Different security properties |
| 49 | x-user-* headers or service-subject token | See IR-3 |
| 101 | eslint-plugin-react-i18n or custom | Different dependency and config |
| 104 | EKS cluster or ECS task definitions | Deployment model change |

An implementer cannot start these items without making architectural decisions the standard prohibits leaving to them.

---

### IR-3 — Item 49 Contradicts the Security Model

**Sources:** style-B1, impl-readiness-M14
**Affected Scope:** Lines 1420–1423

Item 49 says: "Add `x-user-*` headers (or use a service-subject token)." The first option directly contradicts the design: Item 9 strips all `x-user-*` headers (lines 1093–1094), and the Technical Plan (lines 259–260) states "Gateway strips all identity headers." Presenting stripped headers as a valid option in the same plan that abolishes them is a security contradiction.

---

### IR-4 — Event Payload Schemas Undefined

**Sources:** impl-readiness-B2
**Affected Scope:** Item 1 (`packages/events/`), plus items 32, 50, 73, and all event consumers

Item 1 instructs creating zod schemas for 11 events but the payload structure for each event is never specified anywhere. The event envelope is defined (lines 405–418) but the payload field is left as `payload: { ... } // typed per event`. An implementer must design 11 event payload types — deciding which fields to include, snapshot vs ID-only, versioning, and how payloads relate to the outbox row that produced them.

---

### IR-5 — Prisma Schema Details Missing for All New Payment-Service Models

**Sources:** impl-readiness-B7
**Affected Scope:** Item 59 (`apps/payment-service/prisma/schema.prisma`)

Item 59 says "Create the full fee schema as described in the Technical Plan" referencing pseudocode at lines 448–527. Critical details absent: column types (is `amount` an `Int` for fils, `BigInt`, or `Decimal`?), `@map` annotations, index definitions beyond unique constraints, FK cascade behavior, nullable vs required status, default values. An implementer must make dozens of schema-level design decisions for ~17 new models.

---

### IR-6 — Item 52 Names Wrong Controller Files for Missing `await`

**Sources:** codebase-B3
**Affected Scope:** `apps/school-service/src/controllers/`, plan lines 1438–1442

The plan identifies `createClasses.ts`, `createSections.ts`, `assignClassTeacher.ts` as the 3 school-service controllers missing `await`. All three actually DO use `await`. The actual broken call sites are:

* `createClassSubjects.ts` line 28
* `createGlobalSubjects.ts` line 28
* `createSchool.ts` line 50

An implementer would modify the wrong files and leave the actual broken call sites untouched.

---

### IR-7 — Item 55 Attributes Hardcoded `'2025-26'` to Wrong Service

**Sources:** codebase-B4
**Affected Scope:** `apps/attendance-service/`, plan lines 1457–1467

The plan says attendance-service has the hardcoded `'2025-26'` academic year string. A codebase grep returns zero matches in attendance-service. The hardcoded string exists in profile-service:

* `acceptStudentApplication.ts` line 230
* `getAllStudents.ts` line 29
* `updateStudent.ts` line 294

The plan directs the implementer to fix this in the wrong service. Profile-service items (31, 34, 39) do not mention removing this hardcoding either.

---

### IR-8 — Item 55 Lists Dead-Code File, Misses Live Controller

**Sources:** codebase-B5, codebase-M2, impl-readiness-M9
**Affected Scope:** `apps/attendance-service/src/controllers/`

The plan lists `attendanceController.ts` among controllers needing permission checks. This file is dead code — `attendanceRoutes.ts` does not import from it. Meanwhile, `updateAttendanceRecord.ts` IS imported and used (router line 7 and 32) and has no permission check, but is omitted from the plan. An implementer would add checks to a dead file and skip a live endpoint.

---

### IR-9 — Items 15 and 30 Claim Fields Must Be "Added" That Already Exist

**Sources:** codebase-B1, codebase-B2
**Affected Scope:** `apps/auth-service/prisma/schema.prisma`, `apps/profile-service/prisma/schema.prisma`

* Item 15 says "Add `phone` field to `User`" and "Add `schoolId` to `User`." Both already exist in the auth-service schema.
* Item 30 says "Add `Guardian.phone`." `Guardian.phone` already exists in the profile-service schema (`phone String? @db.VarChar(20)`, line 63).

An implementer would attempt to add columns that are already present, causing Prisma migration failures.

---

## 🟡 Major

### IR-10 — Item 19 Specifies Wrong Token Type Claim

**Sources:** codebase-M1
**Affected Scope:** `apps/auth-service/src/controllers/`, plan lines 1175–1177

The plan says "Include a `type: 'reset'` claim." The existing code uses `type: 'reset-password'` (set in `verifyOtpForPasswordReset.ts` line 17, checked in `resetPassword.ts` line 31). If an implementer follows the plan, the verification will reject all reset tokens.

---

### IR-11 — Item 28 References X-Internal-Request Checks That Don't Exist

**Sources:** codebase-M3
**Affected Scope:** `apps/auth-service/src/app.ts`, plan lines 1234–1237

The plan says "Remove any `X-Internal-Request` header checks" in auth-service's `app.ts`. Neither `app.ts` nor `internalRoutes.ts` contain any such check. The header is set by calling services (profile-service, school-service) when making requests TO auth-service. The plan directs modification of code that does not exist; the actual callers that set this header are not listed.

---

### IR-12 — VatSetting Classified entity-scoped but Schema Has `schoolId`, Not `legalEntityId`

**Sources:** style-M1
**Affected Scope:** Line 1705 (item 79)

Item 79 classifies `VatSetting` as `entity-scoped`, defined (lines 312–314) as "filtered by `legalEntityId`." The data model (lines 518–519) defines VatSetting with `schoolId`, not `legalEntityId`. The tenant extension would inject a `legalEntityId` filter on a table lacking the column.

---

### IR-13 — Item 82 Removes razorpay Dependency While Item 68 Imports It

**Sources:** style-M2
**Affected Scope:** Lines 1598–1604 (item 68), lines 1725–1726 (item 82)

Item 82 says "Remove `razorpay` as a direct dependency." Item 68 creates `gateway/razorpay.ts`, a rewrite that must import the Razorpay SDK. Removing the dependency while keeping an importing file breaks the build.

---

### IR-14 — Password-Reset Token Check Location Mismatch

**Sources:** style-M6
**Affected Scope:** Items 19/20 vs NFR section (line 953–954)

Items 19/20 place password-reset token type checking in auth-service. The NFR section says "checked for token type at the gateway." No gateway item (9–13) describes this check. The gap means gateway-level rejection of reset tokens used as access tokens is not assigned to any item.

---

### IR-15 — User Classified Global but Has `schoolId` — Cross-Tenant Leakage Risk

**Sources:** style-M7
**Affected Scope:** Items 15, 29

Item 15 adds `schoolId` to `User` (required for all roles except platform admin). Item 29 classifies `User` as global (tenant extension won't auto-filter by `schoolId`). Every school-scoped user query (login lookup, OTP, parent provisioning) must manually filter by `schoolId`. No item describes this. Cross-tenant user leakage is unaddressed.

---

### IR-16 — Parent "Only My Children" Scope Enforcement Has No Implementation Item

**Sources:** impl-readiness-M2
**Affected Scope:** Payment-service items 60–82, profile-service items 30–39

CUJ 5 says "Payment-service and profile-service look up the guardian's linked students and restrict all queries to those students. Enforced at the service level." No implementation item specifies how this lookup and filter work. Does payment-service call profile-service on every parent request? Does the local copy include the student link? Is this middleware or per-controller logic?

---

### IR-17 — Student/Guardian Name Field Migration Ambiguous

**Sources:** impl-readiness-M3
**Affected Scope:** Item 30

The plan says "Add `nameEn` and `nameAr` fields (rename existing `name` fields)." The existing models have `firstName` and `lastName` (two fields), not a single `name`. The plan doesn't specify whether to add four fields (`firstNameEn`, `lastNameEn`, `firstNameAr`, `lastNameAr`), replace with combined `nameEn`/`nameAr`, or something else. This affects every query, form, event, and PDF template.

---

### IR-18 — SMS Provider Not Identified

**Sources:** impl-readiness-M4
**Affected Scope:** Item 22

Item 22 says "Replace Fast2SMS with a UAE SMS provider" but names no provider. This requires vendor selection, SDK dependency, API endpoints, auth mechanism, delivery status handling, and config parameters.

---

### IR-19 — PDF Template Design Unspecified

**Sources:** impl-readiness-M5
**Affected Scope:** Item 72

Item 72 says the PDF worker "generates bilingual PDFs from HTML templates" for invoices, receipts, credit notes, and statements. No template design, layout, field mapping, or font choices are provided. UAE invoices must include TRN, bilingual legal names, line-item tax breakdowns, and specific formatting.

---

### IR-20 — Validation Schemas Missing for ~25 New Endpoints

**Sources:** impl-readiness-M6
**Affected Scope:** Items 44–47, 76, 23, 24

The existing codebase uses zod for input validation. The plan defines ~25 new endpoints but specifies no request body schemas, query parameter schemas, or response shapes.

---

### IR-21 — Outbox Relay Consumer Routing Not Concrete

**Sources:** impl-readiness-M7
**Affected Scope:** Items 32, 50

The relay needs a concrete in-code mapping (event type → consumer service URLs). The event table at lines 425–437 lists consumers but the relay needs the mapping format (config file, code constant, env var) and exact structure.

---

### IR-22 — pg-boss Configuration Missing Across Five Services

**Sources:** impl-readiness-M8
**Affected Scope:** Items 32, 38, 50, 54, 72, 74, 80

Five services will run pg-boss. Version, database placement, connection config, pool impact, archive/expiry policies, and monitoring schema are unspecified. The NFR connection pool budget (line 965: 100 connections) does not account for pg-boss pools.

---

### IR-23 — Local Copy Table Schemas Undefined

**Sources:** impl-readiness-M10
**Affected Scope:** Items 59, 73

Item 59 lists 7 local copy tables but does not define their columns. Item 73 says they're "keyed by `(schoolId, sourceId)` with `sourceVersion`" but which source fields to copy, column types, and indexes are left to the implementer.

---

### IR-24 — StudentEnrollment.academicYear String-to-FK Migration Unspecified

**Sources:** impl-readiness-M11
**Affected Scope:** Items 40, 55

The existing `StudentEnrollment` table has `academicYear String` (freeform like "2025-26"). The plan adds `AcademicYear` as a proper model with UUID IDs. No item specifies how the existing string is migrated to a foreign key reference.

---

### IR-25 — FeeStructureLine.amount Semantics Ambiguous

**Sources:** impl-readiness-M13
**Affected Scope:** Items 61, 75

The Technical Plan says "Prices are VAT-inclusive" but `FeeStructureLine` has `amount` not `grossAmount`. Item 61 says `generateCharges` "splits net/tax using VatSetting" but the formula is not specified. Rounding mode for half-fil values (round half up? banker's rounding?) is undefined. For a financial system, this matters.

---

### IR-26 — SubjectUpserted Emit/Don't-Emit Ambiguous

**Sources:** style-M4
**Affected Scope:** Lines 1373–1375

"Emit `SubjectUpserted` if other services need it (not in day-one event list; reserved for future use)." The hedging phrase makes it unclear whether to implement the emission code. Should state do or do not.

---

### IR-27 — Bell Icon With No Backend Implementation

**Sources:** style-M5
**Affected Scope:** Line 1801

Item 93 includes a "bell icon for notifications" in the parent layout. No item creates a notification service, event subscription, WebSocket/SSE endpoint, or database table for in-app notifications. Either add an implementation item or remove the bell icon.

---

### IR-28 — Permission Strings Not Mapped for New Endpoints

**Sources:** impl-readiness-M1
**Affected Scope:** Items 76, 27

Item 76 lists 17 new fee endpoints requiring permission checks but never specifies which permission string guards each one. Item 27 seeds PARENT with underscore naming (`view_own_fees`) while existing `PERMISSIONS` uses dot notation (`fee.view`). The convention and endpoint-to-permission mapping are undefined.

---

### IR-29 — Test Plan Lacks Specific Test Cases

**Sources:** impl-readiness-M12
**Affected Scope:** Items 111–114

The standard requires specific test cases (happy path and edge cases). Items 111–114 describe tests at directory/category level but don't specify individual test names, assertions, edge cases, or file paths.

---

### IR-30 — Remaining Mock API Files Not Addressed

**Sources:** impl-readiness-M15
**Affected Scope:** Items 86–88

Items 86–88 delete three mock files but the codebase also has `mockAPI.ts` and `mockStudentsAPI.ts` that are not addressed.

---

## 🟢 Nit

### IR-31 — Line Number References Are Fragile

**Sources:** impl-readiness-N1
**Affected Scope:** Items 9, 12, 18

References to specific line numbers will drift with any earlier edit. Describing the code pattern would be more durable.

---

### IR-32 — Items 41 and 42 Are Redundant

**Sources:** style-N1
**Affected Scope:** Lines 1360–1367

Item 41 already states the deletion that item 42 repeats as a separate line item.

---

### IR-33 — Item 50 Missing Cross-Reference

**Sources:** style-N2
**Affected Scope:** Line 1428

"Same pattern as profile-service relay" should say "Same pattern as the outbox relay in item 32."

---

### IR-34 — hasPermission Async Bug: 18 Callers Have No Effective Permission Enforcement

**Sources:** codebase-N2
**Affected Scope:** `packages/common-utils/src/permissions.ts`

The function is `async` but its body is synchronous. The 18 call sites that omit `await` get a `Promise<boolean>` which is always truthy — meaning permission checks effectively always pass. The plan correctly fixes this but does not call out the security severity for implementer awareness.

---

### IR-35 — "CUJ" and "EGM" Undefined in Implementation Plan Section

**Sources:** style-N5, style-N6
**Affected Scope:** Lines 1962, 1976

Both abbreviations are used without expansion within the implementation plan section.

---

### IR-36 — Item 68 Uses Present Tense for Future State

**Sources:** style-N4
**Affected Scope:** Line 1602

"The implementation is complete but the webhook route returns 404" — this file does not exist yet.

---

## Summary

| Severity | Count |
|----------|-------|
| 🔴 Blocker | 9 |
| 🟡 Major | 21 |
| 🟢 Nit | 6 |
| **Total** | **36** |

**Failed Reviewers:** None.

### Failure Axes

The plan fails the Implementation Readiness Standard on three axes:

1. **Codebase inaccuracies** (IR-6, IR-7, IR-8, IR-9): The plan names wrong files, claims absent fields exist, and attributes bugs to the wrong services. An implementer following the plan literally would modify wrong files and leave actual defects untouched.

2. **Unresolved decisions** (IR-2, IR-3): Eight binary choices and a security contradiction are left open. An implementer cannot start these items without making architectural decisions the standard prohibits leaving to them.

3. **Insufficient schema-level specificity** (IR-4, IR-5, IR-23, IR-25): Event payloads, Prisma models, local copy tables, and financial amount semantics are undefined. An implementer cannot write the data layer without making dozens of design choices.

The plan demonstrates strong domain knowledge and thorough problem coverage, but reads as a thorough architecture document rather than an implementation-ready task list. To pass, it would need: (a) explicit phases with dependency order, (b) all "or" decisions resolved, (c) complete Prisma schema definitions for new models, (d) typed event payload definitions, (e) corrected file/service references verified against the codebase, and (f) concrete endpoint-to-permission mappings.
