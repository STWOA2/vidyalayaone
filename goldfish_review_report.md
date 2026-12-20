# Goldfish Annotated Review Report

**Target:** "NOVIQ ERP: Backend for Frontend-Only Modules" (Draft, 2026-12-14), pasted in chat (`full file`).
The document is not saved in the repository, so each scope below names a section header instead of line numbers.
**Findings source:** a single check of the doc's claims against the code on branch `phase-0-shared-packages` (HEAD `1b66a1b`). No Goldfish subagents were run.

## Prioritized Findings & AI Suggestions

### [Issue 1] [`design`] - Severity: Blocker
*   **Affected Scope:** Overview, Goals 1 and 5, Non-Goals, Open Questions, Service layout, Fee service, Calendar service, Alternative B
*   **Discrepancy Description:** The draft contradicts [docs/designs/uae-school-erp-design.md](docs/designs/uae-school-erp-design.md) (Status: Reviewed, 2026-12-16, which is newer than this draft). That design puts fees inside payment-service. Its Alternative C explicitly rejects a separate `fee-service`. It drops the subscription tables, uses AED in fils with VAT and Stripe for online payment, includes a parent portal, and adds `AcademicYear` and `Term` tables to school-service to replace the free-text `academicYear` string. This draft instead creates `fee-service` and `calendar-service`, uses INR in paise, and keys everything on the `academicYear` string.
*   **Rationale:** Two designs for the same modules disagree on service ownership, currency, tax and the academic-year model. Implementing either one invalidates the other. Phase 0 of the UAE design is already in progress on this branch (`context-token`, `tenant-extension` and `events` packages, and the parent OTP login).
*   ***AI Suggestion:*** ESCALATE
*   ***Justification:*** Only the user can say which design governs, or whether this draft is meant for a different market (India) than the UAE one. If the UAE design governs, this draft should be cut down to exams, timetable, substitutes and admission statistics, which the UAE design lists as non-goals. It should then reuse that design's `AcademicYear` and `Term` in school-service instead of a new calendar-service.
*   ***Proposed Edit:***
    *   Location: Overview, plus a new "Relationship to other designs" paragraph
    *   Change: Wait for the user's decision. Then either (a) supersede the UAE design and state why, or (b) remove fees and calendar from scope, refer to the UAE design for both, and renumber the phases.

### [Issue 2] [`codebase-details`] - Severity: Blocker
*   **Affected Scope:** Technical Plan → Tenant and user context; Internal calls; NFR Security and tenancy
*   **Discrepancy Description:** The draft says the gateway sets `x-school-id` and `x-user-*` headers, and that services read them with `getSchoolContext(req)` and `getUser(req)`. The current gateway does not set those headers. [authMiddleware.ts:50-63](apps/api-gateway/src/middleware/authMiddleware.ts#L50-L63) mints a signed, audience-bound `X-Context-Token`. Services verify it with `contextTokenMiddleware(serviceName)` and check permissions with `requirePermission(...)` ([contextToken.ts](packages/common-middleware/src/contextToken.ts)). `getSchoolContext()` now takes no argument and reads AsyncLocalStorage ([schoolContext.ts](packages/common-utils/src/schoolContext.ts)). Prisma clients are wrapped in `tenantExtension`, which adds the `schoolId` filter automatically ([school-service database.ts:12-14](apps/school-service/src/services/database.ts#L12-L14)).
*   **Rationale:** An implementer following the draft would read headers that never arrive, and would write manual `schoolId` filters that the extension already adds.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Proposed Edit:***
    *   Location: "Tenant and user context"
    *   Change: Replace the first paragraph with: "Every new service mounts `contextTokenMiddleware('<service-name>')` and protects each route with `requirePermission(PERMISSIONS.X.Y)`. The gateway mints the context token with the target service as audience. The Prisma client is wrapped in `tenantExtension`. Every tenant table is listed as `scoped` or `entityScoped`, so `schoolId` is filtered automatically. An unclassified model throws at query time. A record of another school is therefore not found, and the service returns 404." In NFR Security, replace "gateway-provided `schoolId`" with "`schoolId` from the verified context token".

### [Issue 3] [`codebase-details`] - Severity: Blocker
*   **Affected Scope:** The Problem (second-problem paragraph); Goal 8; CUJ 8; Internal calls item 1; Detailed Plan items 1, 2 and 12
*   **Discrepancy Description:** The security problem described no longer exists in that form. School-service is registered with `isProtected: true`. The gateway registers only explicit routes ("no catch-all", [app.ts](apps/api-gateway/src/app.ts)), and anything else reaches `notFound`. `/internal/subjects/bulk` is not in the registry, so it already returns 404. The real remaining gap is that [serviceRegistry.ts:72-73](apps/api-gateway/src/services/serviceRegistry.ts#L72-L73) exposes `/internal/classes-sections/:schoolId` and `/internal/class/:classId` to **any authenticated user**. The internal routers also accept user context tokens, not only service tokens. Item 2's "lines 66–67" are actually lines 72–73.
*   **Rationale:** CUJ 8 ("without a token → 404") already passes today; the gateway returns 401. The test in item 12 would pass before the fix, so it proves nothing.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Proposed Edit:***
    *   Location: The Problem, second paragraph
    *   Change: "The gateway registers two school-service internal routes (`/internal/classes-sections/:schoolId`, `/internal/class/:classId`) as protected public routes, so any signed-in user can call them with a user context token. Internal routers accept user tokens as well as service tokens."
    *   Location: CUJ 8
    *   Change: Given/When: "a signed-in teacher requests `GET /api/v1/school/internal/classes-sections/<id>` with a valid JWT". Then: "404, without contacting school-service".
    *   Location: Item 1 rationale
    *   Change: "Defense in depth: future registry entries or prefix routes cannot expose `/internal/` paths."
    *   Location: Item 2
    *   Change: "lines 66–67" → "lines 72–73".
    *   Location: Item 12
    *   Change: Send the request with a valid JWT, and also test `/internal/class/x`.

### [Issue 4] [`design`] - Severity: Blocker
*   **Affected Scope:** Internal calls item 2; Detailed Plan items 5, 6, 7, 11, 13, 17, 19, 20, 25
*   **Discrepancy Description:** `requireInternalToken` with a shared `INTERNAL_SERVICE_TOKEN` duplicates a mechanism that already exists. `contextTokenMiddleware` accepts `svc:`-prefixed service tokens, verified with `verifyServiceToken(token, key, serviceName)`, and `context-token` exports a service-token minter ([mint.ts:29-41](packages/context-token/src/mint.ts#L29-L41)). No service calls the minter yet: existing callers forward the user's token ([externalServiceClient.ts:25](apps/attendance-service/src/services/externalServiceClient.ts#L25)). That token's `aud` is the calling service, so it fails the audience check at the callee. Item 20's "mount on this route only, so existing callers are unaffected" ignores that [profile-service app.ts:61-64](apps/profile-service/src/app.ts#L61-L64) already puts `contextTokenMiddleware` on the whole internal router.
*   **Rationale:** A second auth scheme adds a secret to distribute and rotate, and leaves the audience-bound design unused. Copying the forward-the-user-token pattern into the new services would make every cross-service call return 401.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Proposed Edit:***
    *   Location: Internal calls item 2, items 5, 6 and 11
    *   Change: Replace with: "Add `requireServiceToken` to `common-middleware`. On internal routers it rejects user context tokens and accepts only `svc:` tokens. Item 7's `createInternalClient(baseURL, audience, timeout)` mints a service token for `audience` and sends `X-Context-Token: svc:<token>` and `X-Request-ID`. Because service tokens carry no `schoolId`, internal endpoints keep taking `schoolId` explicitly and run their queries under `runAsSchool(schoolId)`." Then remove `INTERNAL_SERVICE_TOKEN` from items 13, 17, 19, 20 and 25. Add a note that the private key used to mint service tokens must be in each calling service's Secret.

### [Issue 5] [`implementation-readiness`] - Severity: Major
*   **Affected Scope:** Detailed Plan items 13, 21, 26, 32 ("copy of attendance-service")
*   **Discrepancy Description:** The template now depends on `@noviq/tenant-extension` and `context-token`, and requires `CONTEXT_TOKEN_PUBLIC_KEY`. Every Prisma model must be classified, or queries throw. The draft never mentions this. Child tables (`FeeStructureItem`, `StudentInstallment`, `PaymentAllocation`, `TimetableEntry`, `Mark`, `CalendarEvent`) have no `schoolId`, which contradicts "Every table has a `schoolId` column". The draft also does not say whether these tables are `entityScoped` or get a `schoolId`.
*   **Rationale:** Without this, an implementer gets runtime errors, or tables that leak across tenants.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Proposed Edit:***
    *   Location: Each service's data model
    *   Change: Add a `schoolId` column to every child table and list it as `scoped`. Alternatively, mark each child table `entityScoped` and state which parent check enforces the tenant. Add `CONTEXT_TOKEN_PUBLIC_KEY` to every configmap item.

### [Issue 6] [`codebase-details`] - Severity: Major
*   **Affected Scope:** Non-Goals (online payment); Future Improvements
*   **Discrepancy Description:** "There is no parent login" is false. Parent OTP login exists ([parentOtpLogin.ts](apps/auth-service/src/controllers/parentOtpLogin.ts), with `/parent/request-otp` and `/parent/verify-otp` in the gateway registry).
*   **Rationale:** The non-goal rests on a premise that is false.
*   ***AI Suggestion:*** PROPOSE FIX (depends on Issue 1)
*   ***Proposed Edit:***
    *   Location: Non-Goals, first bullet
    *   Change: Replace the first sentence with "Parent OTP login exists, but online fee checkout is out of scope here (see the UAE design)", or drop the bullet if Issue 1 removes fees from scope.

### [Issue 7] [`codebase-details`] - Severity: Major
*   **Affected Scope:** The Problem (timetable bullet); Detailed Plan items 27, 28, 30
*   **Discrepancy Description:** [schoolRoutes.ts](apps/school-service/src/routes/schoolRoutes.ts) no longer contains a timetable import or route, commented or not. "Lines 22 and 54" do not exist. Only the controller file `getSectionTimetable.ts` remains. The gateway still routes `/:schoolId/classes/:classId/sections/:sectionId/timetable` to school-service ([serviceRegistry.ts:79](apps/api-gateway/src/services/serviceRegistry.ts#L79)), which now answers it with 404.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Proposed Edit:***
    *   Location: Item 27
    *   Change: "Delete the unused `getSectionTimetable.ts` controller." Drop the `schoolRoutes.ts` change.
    *   Location: The Problem, timetable bullet
    *   Change: "…the school-service section-timetable controller is a mock with no route. The gateway still lists its path."

### [Issue 8] [`codebase-details`] - Severity: Nit
*   **Affected Scope:** Open Questions → Payment-service ownership
*   **Discrepancy Description:** The UAE design answers this question: payment-service becomes the fee service, and its subscription tables are dropped. It is still true that payment-service has no k8s manifest or CI workflow.
*   ***AI Suggestion:*** DECLINE (resolved by whatever is decided on Issue 1)
*   ***Proposed Edit:*** none

### Verified claims (no change needed)
*   The mock files exist: `mockFeesAPI.ts`, `mockAdmissionAPI.ts`, `mockAdmissionApplicationAPI.ts`, `mockAPI.ts` and `exams.ts`.
*   `pages/calendar/CalendarPage.tsx` is 0 lines.
*   `TeacherAttendanceStatus` has `PRESENT`, `ABSENT`, `LEAVE` and `HALF_DAY`.
*   `StudentEnrollment` has `isCurrent` and `rollNumber`.
*   The permission strings `fee.*`, `exam.*`, `academic_calendar.*`, `class.manage_timetable` and `substitute_teacher.*` exist. `fee.manage_concessions`, `exam.publish_results` and `exam.manage_grade_scale` do not, as the draft says.
*   The role seed is in `apps/auth-service/src/controllers/seedRoles.ts`.
*   Payment-service has no k8s manifest or CI workflow.
*   `profile-service/src/routes/internalRoutes.ts` already exists, and item 20 correctly says "Modify".
