# VidyalayaOne UAE: Fees, Admissions and Parent Portal

* **Author:** asifhameedn1
* **Status:** Reviewed
* **Date:** 2026-12-16

---

## Overview

VidyalayaOne is a pnpm monorepo with five Node.js / Express / Prisma
microservices (auth, profile, school, attendance, payment), an API gateway, and
two React frontends (school-frontend and platform-frontend). The codebase was
built for Indian schools, is archived, and has never run in production.

This design turns it into the management system a new school in Abu Dhabi will
use from its first day. The school is regulated by ADEK, has no existing data,
and operates as a single legal entity that may later open additional branches.

The work adds fee collection, finishes the half-built admissions flow, gives
parents their own login to view and pay fees, and makes the interface bilingual
(English and Arabic). The microservice architecture stays. Each service keeps
its own PostgreSQL database, deployed on AWS in the UAE region (me-central-1).

## The Problem

The school needs a system that handles fee collection, attendance, admissions
and parent access on the day it opens. VidyalayaOne has the structural
skeleton — services, roles, students, classes, attendance — but cannot be used
as-is for three reasons:

1. **No fee system exists.** The payment-service records platform subscription
   billing (a school paying the platform for a plan) in Indian rupees through
   Razorpay. No frontend calls it. The fee pages in school-frontend read from
   mock data files. Collecting fees from parents requires a new schema, a
   ledger, invoice numbering, VAT handling, offline payment tracking, and a
   payment gateway that works in the UAE.

2. **The gateway is open by default.** Auth, school and profile services are
   marked `isProtected: false`. The catch-all proxy forwards every unlisted
   route without a login check. Eighteen controllers call an async
   `hasPermission` without `await`, so permission checks always pass. The JWT
   carries no `schoolId`, so a token for one branch works on another. The
   gateway logs the signing secret on every request. These defects prevent
   deploying a parent-facing portal.

3. **Admissions is half-finished and the codebase assumes India.** Accepting an
   application creates a login over HTTP before saving the student record; a
   failure leaves an orphan login. Documents are saved with an empty URL.
   The academic year is a hardcoded string. Document types are Indian (Aadhaar,
   PAN). There is no parent role, no guardian-to-login link, no translation
   library, and no right-to-left layout support.

The proposed solution: fix the security model first, then build fees from
scratch inside payment-service, finish admissions with an outbox-driven
accept flow, and add a parent login — all bilingual, isolated per branch by
`schoolId`, and deployed on AWS in the UAE.

## Goals

* **Fee collection from day one.** Parents can see what they owe and pay by
  card (Stripe), cash, cheque, post-dated cheque, or bank transfer. Staff can
  record offline payments, apply discounts, track overdue balances, process
  withdrawals with pro-rata credit notes, and generate bilingual tax invoices
  and receipts.
* **A secure, deny-by-default gateway.** Every route requires authentication
  unless explicitly listed as public. Each service verifies an asymmetrically
  signed context token that carries user, role, permissions and `schoolId`.
  The 13 security defects documented in `concepts_brief.md` are closed.
* **Finished admissions.** A parent submits an application, staff accepts or
  rejects it, and acceptance provisions a login through an outbox-driven flow
  that cannot leave orphan records. Documents go to S3. UAE document types
  replace Indian ones.
* **Parent portal.** A parent logs in by phone OTP, sees their children's
  dues and receipts, and pays online. Both guardians linked to a student can
  log in and pay. The portal is fully bilingual (English and Arabic with RTL).
* **Branch isolation.** Every query filters by `schoolId`. A Prisma extension
  injects the filter on every model operation and fails closed when no context
  is set. Tables that currently lack `schoolId` get it. Unique constraints
  become per-school.
* **Cross-service consistency.** Services communicate through a transactional
  outbox with a push relay and a shared event contract. No saga needed: no
  current flow requires undoing a committed change in another service.
* **Academic calendar.** Academic years and terms have real dates, set per
  school. The hardcoded `'2025-26'` string is swept from all 15 files.
* **VAT-inclusive invoicing.** Tuition is zero-rated (0%) under ADEK.
  Non-tuition items are at 5%. Tax rules are configured in the database.
  Invoices are bilingual and gap-free. Corrections are made only through
  credit notes. The data model supports future UAE e-invoicing.
* **Deployment on AWS me-central-1.** Remove GKE manifests, hardcoded domain,
  and GCS references. Run on ECS with RDS (one instance, separate
  database per service), S3, and Secrets Manager. Infrastructure managed
  with CDK (TypeScript).
* **Success measure:** all six Critical User Journeys execute end-to-end
  without manual workarounds, and 100% of term fees for the first academic
  year are invoiced and collected through the system.

## Non-Goals

* **Exams, grading and timetable.** Deferred to a later phase.
* **Platform subscription billing.** The platform and the school are the same
  legal entity. Selling the platform to other schools is a later phase. New
  branches are added by admin script or admin screen.
* **Cross-branch reports or unified parent accounts.** A parent with children
  in two branches has two accounts, two statements and two receipts. Sibling
  discounts across branches are not possible.
* **Bank statement import.** Transfers are matched by hand.
* **UAE e-invoicing integration.** The data model leaves room for it, but
  connecting to the FTA system is not built.
* **Accounting exports beyond CSV.**
* **WhatsApp and push notifications.** Deferred. SMS and email on day one.
* **Arabic admin portal.** The staff side is English-only on day one. The
  i18n framework is in place for a later translation pass.
* **Razorpay payments in production.** Razorpay is kept as a disabled second
  implementation of the gateway interface.
* **Postgres row-level security.** Optional hardening, not day one.
* **Native mobile app.** The parent portal is a web application.

## Open Questions

All questions have been resolved:

| # | Question | Decision | Rationale |
| :--- | :--- | :--- | :--- |
| 1 | Container orchestration | **ECS** | Simpler to operate for 5 services; no Kubernetes expertise required at single-school scale. One ECS service per microservice + one for the PDF worker. |
| 2 | Context token signing | **EdDSA (Ed25519)** | Faster signing and verification than RS256, smaller keys (32 bytes vs 256+), no legacy JWT consumers to support. |
| 3 | Rate-limit / session store | **PostgreSQL** | Avoids adding Redis as a separate infrastructure component. A `rate_limit` table with `(key, window_start, count)` and a `SELECT ... FOR UPDATE` handles single-school traffic. Revisit if request volume exceeds ~500 req/s. |
| 4 | Infrastructure-as-code | **CDK (TypeScript)** | Same language as the application code. The team maintains one toolchain. |
| 5 | OTP hash | **SHA-256** | OTPs are 6 digits with a 10-minute expiry and 5-attempt limit. The brute-force window is too small for bcrypt's slow hashing to matter. SHA-256 is sufficient and faster. |
| 6 | i18n lint plugin | **eslint-plugin-i18next** | Maintained community plugin. Rejects raw strings in JSX and enforces `t()` calls. |
| 7 | Razorpay | **Keep as disabled second gateway** | Implemented against `PaymentGateway` interface, disabled by config flag. The cost is maintaining the implementation; the benefit is a ready-made gateway for future markets. |
| 8 | Name fields | **Four fields per entity** | `firstNameEn`, `lastNameEn`, `firstNameAr`, `lastNameAr`. UAE government forms (ADEK, Emirates ID) require separated first name and family name. Two combined fields would lose this structure. |
| 9 | SMS provider | **Twilio** | Global coverage including UAE, TDRA-registered sender ID support, well-documented Node.js SDK. Abstracted behind an interface so the provider can be swapped by configuration. |

## Critical User Journeys (CUJs)

### CUJ 1: Staff creates fee structure and generates charges

* **Given**: An academic year, terms with dates, and classes with enrolled
  students exist in the system. Staff is logged in with fee-management
  permissions.
* **When**: Staff creates a fee structure for a class and academic year,
  assigning fee items (tuition, transport, books) to each term with due dates
  and tax categories. Staff then runs "generate charges" for a term.
* **Then**: The system creates a charge row for every enrolled student in that
  class, one per fee item per term. Each charge carries the net amount, VAT
  amount, tax category, and due date. The parent portal shows the new balance.
  A database query at the end of each attendance session flags any enrolled
  student who was missed.

### CUJ 2: Parent pays fees online (Stripe)

* **Given**: A parent is logged in by phone OTP. Their child has unpaid
  charges for the current term.
* **When**: The parent selects charges to pay and clicks "Pay now".
* **Then**: The system creates a payment intent with the total, redirects to
  Stripe hosted Checkout. On success, Stripe sends a webhook. The system
  records the payment, allocates it to the selected charges (oldest first if
  partial), generates a receipt with a gap-free number, and shows the updated
  balance. The parent receives an email with the receipt PDF attached.

### CUJ 3: Staff records a post-dated cheque

* **Given**: A parent hands the school office a cheque dated for next month.
* **When**: Staff logs the cheque (number, bank, amount, cheque date, student)
  in the system.
* **Then**: The cheque is recorded as RECEIVED. The student's balance is
  unchanged (the charge is still unpaid). When the cheque date arrives, the
  system flags it on the staff dashboard. Staff deposits it and marks it
  DEPOSITED. When the bank confirms clearance, staff marks it CLEARED: the
  system records a payment, allocates it to the student's charges, and issues
  a receipt. If the cheque bounces, the payment is reversed and the charge
  returns to unpaid.

### CUJ 4: Staff accepts an admission application

* **Given**: A parent has submitted an application through the public form.
  Staff is reviewing applications.
* **When**: Staff clicks "Accept" on the application.
* **Then**: Profile-service saves the student as ACCEPTING and writes an
  outbox row in one transaction. The relay calls auth-service's internal
  endpoint, which creates the guardian's login (keyed on schoolId + phone)
  and sends an OTP invite. Auth confirms, profile sets the student to ACTIVE
  and emits `StudentAdmissionAccepted` and `StudentEnrolled` events.
  Payment-service picks up the enrolment event and can generate charges once
  a fee structure exists. If auth fails, the student stays in
  PROVISIONING_FAILED and staff sees a retry option.

### CUJ 5: Parent logs in and views dues

* **Given**: The school has accepted the parent's child. The guardian's phone
  number is registered.
* **When**: The parent opens the school portal, enters their phone number, and
  submits the OTP they receive by SMS.
* **Then**: Auth-service verifies the OTP, issues a JWT with
  `{userId, schoolId, role: PARENT}`. The gateway mints a context token. The
  parent sees only their own children's dues, receipts, and attendance — the
  "only my children" check is enforced by filtering on the guardian-student
  link.

### CUJ 6: Staff applies a discount and processes a withdrawal

* **Given**: A student is enrolled with charges for the full year.
* **When**: Staff applies a 10% sibling discount to the student's tuition
  charges for all terms. Later, the student withdraws mid-Term 2.
* **Then**: Each affected charge line is recalculated: the discount reduces
  the net amount before VAT. For the withdrawal, the system calculates the
  unused portion of Term 2 and Term 3 fees, creates a credit note against
  the original invoices, and shows the refundable amount. Staff can override
  the amount. The actual bank refund is processed offline; staff marks the
  credit note as settled when done.

## Technical Plan (Architecture)

### Service topology

The five existing services and the gateway stay. No services are added or
removed. The responsibility of each service after this work:

| Service | Owns | Database |
| :--- | :--- | :--- |
| **api-gateway** | Routing, authentication, context-token minting, rate limiting, subdomain-to-school resolution | None (stateless) |
| **auth-service** | Users, roles, permissions, OTP, refresh tokens, password reset, parent login provisioning | `auth_db` |
| **profile-service** | Students, guardians, enrolment, documents, admission applications, outbox for admission accept | `profile_db` |
| **school-service** | Schools, classes, sections, subjects, academic years, terms, legal entities, school settings | `school_db` |
| **attendance-service** | Daily attendance records | `attendance_db` |
| **payment-service** | Fee items, fee structures, charges, payments, allocations, ledger, cheques, invoices, receipts, credit notes, discounts, VAT settings, invoice counters, gateway interface (Stripe/Razorpay), webhook inbox, reports | `payment_db` |

```
                        ┌─────────────────┐
                        │  school-frontend │
                        │  (staff + parent)│
                        └────────┬────────┘
                                 │ HTTPS
                        ┌────────▼────────┐
                        │   api-gateway    │
                        │  (deny-by-default│
                        │   context token) │
                        └──┬──┬──┬──┬──┬──┘
              ┌────────────┘  │  │  │  └────────────┐
              ▼               ▼  │  ▼               ▼
        ┌──────────┐  ┌────────┐ │ ┌───────────┐ ┌───────────┐
        │auth-service│ │profile-│ │ │attendance-│ │payment-   │
        │           │  │service │ │ │service    │ │service    │
        └─────┬─────┘  └───┬───┘ │ └─────┬─────┘ └─────┬─────┘
              │             │     │       │             │
              ▼             ▼     │       ▼             ▼
          [auth_db]    [profile_db]│  [attendance_db] [payment_db]
                                  │
                           ┌──────▼──────┐
                           │school-service│
                           └──────┬──────┘
                                  ▼
                            [school_db]
```

**Synchronous calls** (HTTP): only the gateway calls services, and services
call each other's `/internal/events` endpoint (push relay) and auth's
internal provisioning endpoint (admission accept). No service calls the
gateway.

**Asynchronous communication** (outbox + push relay): profile-service emits
admission and enrolment events. School-service emits calendar and
legal-entity events. Payment-service consumes both. Each producer pushes
events to consumers over HTTP; there is no message broker.

### Verified context token

The current system uses a shared HS256 JWT and trusts identity headers set by
the gateway. Services have no way to verify those headers, and any pod in the
cluster can set them. The fix:

1. **Gateway strips all identity headers** (`x-user-*`, `x-school-id`,
   `x-context`, `x-subdomain`, `x-internal-request`) from every incoming
   request before proxying.

2. **Gateway verifies the user's JWT** (login token). If valid, it **mints a
   context token**: a short-lived JWT (default 60 seconds, configurable) signed with an asymmetric
   key (EdDSA / Ed25519). The context token carries:

   * `sub` (userId)
   * `role` (roleName)
   * `permissions` (array)
   * `schoolId`
   * `requestId` (UUID, for tracing)
   * `aud` (target service name)
   * `iat`, `exp`

   The TTL is 60 seconds by default, configurable via environment variable.

3. **Every service runs shared middleware** (from `packages/common-middleware`)
   that verifies the context token using the cached public key. The middleware
   writes the verified claims into `AsyncLocalStorage` for the duration of the
   request. All downstream code — permissions, the tenant extension, the
   logger — reads from there.

4. **Internal service-to-service calls** use a service-subject token signed
   with the same private key, with `sub: "service:<name>"` and
   `aud: "<target>"`. This replaces the current `X-Internal-Request: true`
   header.

5. **The signing key pair** lives in AWS Secrets Manager. The public key is
   cached in each service process with a TTL. The gateway holds the private
   key.

```
  Client        Gateway              Service
    │               │                    │
    │──login JWT───▶│                    │
    │               │ verify login JWT   │
    │               │ strip headers      │
    │               │ mint context token │
    │               │ (Ed25519, 60s TTL)  │
    │               │───context token───▶│
    │               │                    │ verify with public key
    │               │                    │ write to AsyncLocalStorage
    │               │                    │ Prisma extension reads schoolId
    │               │◀──response────────│
    │◀──response────│                    │
```

### Tenant isolation (Prisma extension)

Each service classifies every Prisma model into one of three categories:

* **Scoped**: filtered by `schoolId` on every read, injected on every write.
  Most models (Student, Charge, Payment, Attendance, etc.).
* **Global**: no filter. Only `User` in auth-service (users span schools if
  they are platform admins) and configuration tables.
* **Entity-scoped**: filtered by `legalEntityId`. Invoice counters, VAT
  settings.

The extension is built with `Prisma.defineExtension` using generic
`$allModels` hooks (`@prisma/client` ^6.10 as a peer dependency). It reads
`schoolId` from `AsyncLocalStorage`.

**Fail-closed**: if no context is set and the model is scoped, the query
throws. This prevents accidental cross-tenant reads from background jobs or
misconfigured routes.

**System scope**: background jobs (outbox relays, event consumers, pg-boss
jobs, webhooks, reconciliation) use `runAsSchool(schoolId, fn)` to set the
context, taking `schoolId` from their payload. `runAsSystem(reason, fn)` sets
a system context with an audited reason string; its import is restricted by
a lint rule. Jobs that process multiple schools loop one at a time.

**Tables that need `schoolId` added:**

| Service | Table | Current state |
| :--- | :--- | :--- |
| school-service | `Section` | No `schoolId`; relies on join through `Class` |
| profile-service | `StudentGuardian` | No `schoolId` |
| profile-service | `Document` | No `schoolId` |
| auth-service | `Otp` | No `schoolId` |
| auth-service | `RefreshToken` | No `schoolId` |
| auth-service | `User` | `schoolId` is nullable |

**Unique constraints that become per-school:**

| Table | Current constraint | New constraint |
| :--- | :--- | :--- |
| `School.name` | Unique across all schools | `unique(schoolId, name)` or dropped |
| `Subject.name` | Unique across all schools | `unique(schoolId, name)` |
| `Subject.code` | Unique across all schools | `unique(schoolId, code)` |
| `User.username` | Unique across all schools | `unique(schoolId, username)` with `NULLS NOT DISTINCT` (Postgres 15+) or a separate platform-user table |
| Guardian phone | Not unique | `unique(schoolId, phone)` |

A CI test fails on any Prisma model not classified into one of the three
categories.

### Transactional outbox and event delivery

Each producer service writes an outbox row in the same transaction as the
state change. A relay (a pg-boss recurring job using `schedule()`, which
ensures exactly one execution across replicas) reads the outbox and
pushes events to each consumer's `/internal/events` endpoint over HTTP,
authenticated with a service-subject token.

**Outbox table** (per producer service):

```
OutboxEvent
  id            UUID        PK
  eventType     String      e.g. "StudentEnrolled"
  version       Int         schema version
  schoolId      String
  aggregateType String      e.g. "Student"
  aggregateId   String
  aggregateSeq  Int         ordering within the aggregate
  payload       JSONB
  occurredAt    DateTime
  requestId     String
  status        Enum        PENDING | DELIVERED | DEAD_LETTER
  retryCount    Int         default 0
  nextRetryAt   DateTime?
  deliveredAt   DateTime?
  createdAt     DateTime
```

**Relay behaviour:**

1. `SELECT ... FOR UPDATE SKIP LOCKED` from the outbox where
   `status = PENDING` and `nextRetryAt <= now()`.
2. POST each event to the consumer's `/internal/events` endpoint.
3. On success: set `status = DELIVERED`, `deliveredAt = now()`.
4. On failure: increment `retryCount`, set `nextRetryAt` with exponential
   backoff (1s, 4s, 16s, 64s, ...).
5. After a configurable number of failures (default 10): set
   `status = DEAD_LETTER` and fire an alert.
6. `SKIP LOCKED` prevents contention when multiple replicas of the relay
   run, though `schedule()` already limits execution to one.

**Consumer inbox:**

Each consumer has an `InboxEvent` table with
`UNIQUE(consumer, eventId)`. Processing an event and inserting the inbox
row happen in the same transaction. If the event arrives again, the unique
constraint catches it and the consumer returns 200 (idempotent).

**Event envelope** (shared `packages/events` with zod schemas):

```
{
  eventId:       UUID
  type:          string    // e.g. "StudentEnrolled"
  version:       number
  schoolId:      string
  aggregateType: string
  aggregateId:   string
  aggregateSeq:  number
  occurredAt:    ISO 8601
  requestId:     string
  payload:       { ... }   // typed per event
}
```

**Ordering**: per-aggregate using `aggregateSeq`. A consumer that receives
seq 3 before seq 2 parks the event and processes it when seq 2 arrives.

**Day-one events:**

| Producer | Event | Consumers |
| :--- | :--- | :--- |
| profile-service | `StudentAdmissionAccepted` | payment-service |
| profile-service | `StudentEnrolled` | payment-service |
| profile-service | `EnrolmentChanged` | payment-service |
| profile-service | `StudentWithdrawn` | payment-service |
| profile-service | `GuardianUpserted` | payment-service |
| profile-service | `UserProvisioned` | — (logged) |
| profile-service | `UserProvisioningFailed` | — (logged) |
| school-service | `ClassUpserted` | payment-service |
| school-service | `AcademicYearUpserted` | payment-service |
| school-service | `TermUpserted` | payment-service |
| school-service | `LegalEntityUpdated` | payment-service |

**Backfill**: replays events from cursor 0 or uses a paginated snapshot
endpoint. The same code path handles both live sync and backfill.

### Fees and payment data model

Fees live inside `payment-service`. The existing subscription-billing tables
(`SchoolPayment`, `ReceiptLog`, `PaymentWebhook`) are dropped. The fee
schema starts with a fresh first migration.

**Core tables:**

```
FeeItem
  id, schoolId, nameEn, nameAr, taxCategory (ZERO_RATED | STANDARD),
  isRefundable, sortOrder

FeeStructure
  id, schoolId, academicYearId, classId

FeeStructureLine
  id, feeStructureId, feeItemId, termId, amount (fils),
  currency (AED), dueDate, taxCategory, taxRateSnapshot

Charge
  id, schoolId, studentId, feeStructureLineId, feeItemId, termId,
  netAmount, taxAmount, grossAmount, currency, dueDate,
  status (UNPAID | PARTIALLY_PAID | PAID | CREDITED | WRITTEN_OFF),
  invoiceId?, createdAt

Discount
  id, schoolId, studentId, feeItemId?, termId?,
  type (SIBLING | SCHOLARSHIP | STAFF_CHILD | MANUAL),
  mode (PERCENTAGE | FIXED), value, approvedBy, reason,
  appliesToAllTerms, createdAt

Payment
  id, schoolId, studentId, method (CASH | CHEQUE | PDC | TRANSFER | CARD),
  grossAmount, gatewayFee, netAmount, currency,
  idempotencyKey (unique), status, externalRef?, createdAt

Allocation
  id, paymentId, chargeId, amount, createdAt

ChequeDetail
  id, paymentId, chequeNumber, bank, chequeDate, depositedAt?,
  status (RECEIVED | DEPOSITED | CLEARED | BOUNCED | CANCELLED),
  bounceReason?, bounceFee?

BankTransferDetail
  id, paymentId, referenceNumber?, confirmedBy?, confirmedAt?,
  status (PENDING | CONFIRMED)

Invoice
  id, schoolId, legalEntityId, studentId, invoiceNumber (gap-free),
  series, fiscalYear, issueDate (tax point), totalNet, totalTax,
  totalGross, currency, trnSnapshot, legalNameEnSnapshot,
  legalNameArSnapshot, status (ISSUED | CANCELLED), createdAt

InvoiceLine
  id, invoiceId, chargeId, feeItemNameEn, feeItemNameAr,
  netAmount, taxRate, taxCategory, taxAmount, grossAmount

CreditNote
  id, schoolId, legalEntityId, invoiceId, creditNoteNumber (gap-free),
  series, fiscalYear, reason, totalNet, totalTax, totalGross,
  currency, status (ISSUED), createdAt

CreditNoteLine
  id, creditNoteId, invoiceLineId, netAmount, taxAmount, grossAmount

Receipt
  id, schoolId, paymentId, receiptNumber (gap-free),
  series, fiscalYear, createdAt

InvoiceCounter
  id, legalEntityId, documentType (INVOICE | RECEIPT | CREDIT_NOTE),
  series, fiscalYear, lastNumber, updatedAt
  UNIQUE(legalEntityId, documentType, series, fiscalYear)

VatSetting
  id, schoolId, taxCategory, rate, effectiveFrom, createdAt

StudentAccount (materialized view or query, not stored)
  studentId, totalCharged, totalPaid, totalCredit, balance

AuditLog
  id, schoolId, userId, action, entityType, entityId,
  before (JSONB), after (JSONB), reason?, createdAt
```

**Ledger rules:**

* Every money event is an immutable row: charges, payments, allocations,
  reversals, credit notes.
* Balances are calculated from those rows, never stored and edited.
* Any balance can be recalculated for any past date.

**Invoice numbering:**

* One gap-free series per legal entity per fiscal year per document type.
* The `InvoiceCounter` row is locked with `SELECT ... FOR UPDATE` inside a
  minimal transaction: read counter, increment, insert the invoice, commit.
* PDFs are rendered after commit, never inside the counter transaction.

**VAT handling:**

* Prices are VAT-inclusive. The net and tax amounts are split at charge
  creation time using the rate in `VatSetting` for the charge's tax category.
* Discounts reduce the gross amount first; the net-tax split is recalculated.
* Each invoice line saves the rate, tax category, net, tax, TRN, and
  legal-entity name used at the time of issue. These are snapshots — changing
  a VAT rate or TRN only affects future invoices.
* Rounding is per line. Each line's tax is rounded to the nearest fil.

**Payment method lifecycles:**

| Method | Flow | When balance changes |
| :--- | :--- | :--- |
| **Cash** | Staff records → allocated immediately | On recording |
| **Cheque** | RECEIVED → DEPOSITED → CLEARED or BOUNCED | On CLEARED (bounced reverses) |
| **Post-dated cheque** | RECEIVED → system flags approaching date → DEPOSITED → CLEARED or BOUNCED | On CLEARED |
| **Bank transfer** | PENDING → CONFIRMED by staff with reference | On CONFIRMED |
| **Card (Stripe)** | Checkout session created → Stripe webhook confirms → allocated | On webhook confirmation |

**Amounts:** stored in fils (smallest unit of AED). The currency code and
decimal places are stored alongside. This handles AED (2 decimals), KWD, BHD,
OMR (3 decimals) if the school expands to other Gulf countries.

**Idempotency:** every request that moves money carries an idempotency key.
The `Payment.idempotencyKey` column is unique. Webhooks are deduplicated by
(provider, eventId) in the webhook inbox table.

### Gateway interface (Stripe and Razorpay)

A `PaymentGateway` interface defines the contract:

```
interface PaymentGateway {
  createCheckoutSession(input: CheckoutInput): Promise<CheckoutResult>
  verifyWebhook(rawBody: Buffer, signature: string): WebhookEvent
  refund(paymentIntentId: string, amount: number): Promise<RefundResult>
}
```

* **Stripe implementation** uses hosted Checkout (reduces PCI scope). It
  creates a Checkout Session, not a PaymentIntent, so the school never
  touches card numbers.
* **Razorpay implementation** is rewritten against the same interface and
  disabled. Its webhook route returns 404 when disabled. Config flag per
  legal entity enables a gateway.
* **Webhook inbox**: a webhook arrives on one exact public route with all
  identity headers stripped. The Stripe signature is the authentication.
  The inbox writes `(provider, eventId)` with a unique constraint. Processing
  looks up the school from payment-service's own session or payment-intent
  row, then runs inside the tenant scope.
* **Reconciliation job**: a pg-boss scheduled job checks Stripe for payment
  intents that were created but never confirmed (abandoned checkouts).

### Admission accept flow

The current code creates a login over HTTP before saving the student. This
design replaces it with an outbox-driven flow:

```
  Staff clicks Accept
        │
        ▼
  profile-service:
    BEGIN TRANSACTION
      student.status = ACCEPTING
      INSERT outbox row (StudentAdmissionAccepted)
    COMMIT
    return 202 Accepted
        │
        ▼
  relay picks up outbox row
        │
        ▼
  POST auth-service /internal/provision-user
    auth creates user keyed on (schoolId, studentId)
    auth sends OTP invite to primary guardian
    auth returns userId
        │
     success?
    ┌───┴────┐
    yes      no
    │        │
    ▼        ▼
  profile:  profile:
    student.userId = userId    student.status = PROVISIONING_FAILED
    student.status = ACTIVE    (staff sees retry option)
    EMIT StudentEnrolled
    EMIT GuardianUpserted
```

**Retry safety**: auth's provisioning endpoint is idempotent by
`(schoolId, studentId)`. If the user already exists, it returns the existing
userId. The relay retries with exponential backoff.

**No plaintext passwords**: auth issues an OTP activation link or invite,
not a generated password. The primary guardian (from the admission form)
receives the invite. Staff can invite the second guardian later.

### Parent portal

The parent portal lives inside `school-frontend` under a `/parent` route.
It is not a separate application.

**Login flow:**
1. Parent enters phone number.
2. Auth-service sends OTP by SMS (UAE provider, registered sender ID).
3. Parent enters OTP. Auth-service issues a JWT with
   `{userId, schoolId, role: PARENT}`.
4. The gateway mints a context token as usual.

**Scope enforcement ("only my children"):**
The context token carries `role: PARENT` and `userId`. Payment-service and
profile-service look up the guardian's linked students and restrict all
queries to those students. This is enforced at the service level, not by
the frontend.

**What the parent sees:**
* List of children and their enrolment status.
* Outstanding dues per child, broken down by term and fee item.
* Payment history with receipts (downloadable PDF).
* "Pay now" button that starts a Stripe Checkout session.
* Attendance summary.
* Admission application status (if still pending).

**Both guardians can log in and pay.** Each guardian linked to a student has
their own account. A payment by either one updates the balance immediately.

### Academic calendar

School-service gets new tables:

```
AcademicYear
  id, schoolId, name (e.g. "2026-27"), startDate, endDate,
  isCurrent, createdAt

Term
  id, schoolId, academicYearId, name (e.g. "Term 1"),
  startDate, endDate, sortOrder, createdAt
```

The hardcoded `'2025-26'` string in all 15 files is replaced with a foreign
key to `AcademicYear`. Attendance, enrolment, and fee structures all
reference the academic year by ID.

The academic year start month is configurable per school (some run Apr–Mar,
others Jan–Dec). Weekend days are stored in school settings (UAE default:
Saturday–Sunday).

### Legal entity

School-service holds `LegalEntity`:

```
LegalEntity
  id, nameEn, nameAr, trn, settlementAccount, address,
  createdAt, updatedAt

School.legalEntityId → LegalEntity.id
```

Payment-service keeps a versioned local copy, updated through
`LegalEntityUpdated` events. It refuses to issue invoices if the copy
is behind the latest version.

### Bilingual (English and Arabic)

* **i18n library**: `react-i18next` added to school-frontend. A lint rule
  bans raw strings in JSX.
* **Parent portal**: fully bilingual. Language toggle between English and
  Arabic. RTL layout when Arabic is selected.
* **Admin portal**: English-only on day one. The i18n framework is in place;
  Arabic keys can be added later as a translation pass.
* **PDFs**: always bilingual, English and Arabic side by side. Arabic fonts
  are bundled. PDFs are rendered from HTML using a shared browser instance
  (not one per PDF). A job queue in a dedicated worker container prevents
  the API pods from running out of memory during bulk generation.
* **Data fields**: student name, guardian name, fee item name, school name,
  legal entity name, and invoice line descriptions are stored in both
  English and Arabic. Person names use four fields (`firstNameEn`,
  `lastNameEn`, `firstNameAr`, `lastNameAr`); entity names use two
  (`nameEn`, `nameAr`).

### Notifications

| Channel | Use | Timing |
| :--- | :--- | :--- |
| **SMS** | OTP for login, payment confirmation | Immediate |
| **Email** | Invoices (PDF attached), receipts (PDF attached), overdue reminders, admission status | On event or scheduled |
| **In-app** | Fee due dates, attendance alerts, admission progress | On event |
| **Staff dashboard** | Pending cheques, overdue accounts, bounced cheques, failed provisioning | Live query |

SMS provider: Twilio with a TDRA-registered sender ID (replaces Fast2SMS).
Abstracted behind an interface so the provider can be swapped by
configuration. Email: SES from me-central-1.

WhatsApp and push notifications are deferred.

### Infrastructure (AWS me-central-1)

```
                  ┌──────────────┐
                  │  CloudFront  │
                  │  (frontend)  │
                  └──────┬───────┘
                         │
                  ┌──────▼───────┐     ┌───────────┐
                  │     ALB      │────▶│    ECS     │
                  │              │     │  (services) │
                  └──────────────┘     └──────┬──────┘
                                              │
                    ┌─────────────┬────────────┼────────────┐
                    │             │            │            │
              ┌─────▼─────┐ ┌────▼────┐ ┌─────▼─────┐ ┌───▼───┐
              │ RDS Proxy  │ │   S3    │ │ Secrets   │ │  SES  │
              │           │ │(docs,   │ │ Manager   │ │(email)│
              │     │     │ │ PDFs)   │ │(keys,     │ └───────┘
              │ ┌───▼───┐ │ └─────────┘ │ creds)    │
              │ │  RDS   │  │            └───────────┘
              │ │Multi-AZ│  │
              │ │(5 DBs) │  │
              │ └────────┘  │
              └─────────────┘
```

* **Compute**: ECS with one service per task definition. Two replicas
  minimum per service. A separate worker task for PDF generation.
* **Database**: one RDS Multi-AZ Postgres instance with five databases
  (auth_db, profile_db, school_db, attendance_db, payment_db). RDS Proxy
  in front. Budget the connection pool: 5 services × 2 replicas ×
  connection pool size + pg-boss pools + relay pools.
* **Storage**: S3 for documents (admission files, generated PDFs). Pre-signed
  URLs for downloads.
* **Secrets**: AWS Secrets Manager for the Ed25519 key pair, Stripe keys,
  database credentials, Twilio keys.
* **DNS**: a custom domain (not `vidyalayaone.com`) with subdomain per branch
  (e.g., `main.schoolname.ae`, `branch2.schoolname.ae`).
* **What is removed**: GKE manifests, hardcoded `vidyalayaone.com`, GCS
  references, Fast2SMS.

## Alternatives Considered

### Alternative A: Merge into a single backend application and one database

* **Mechanism**: Collapse the five services and the gateway into one Express
  app with one Prisma schema and one PostgreSQL database.
* **Pros**: No outbox, no event relay, no consumer inbox. Admission accept is
  one database transaction. Fee charges can join directly against student and
  calendar tables. Deployment is one container. The connection pool is
  straightforward.
* **Cons**: Every endpoint shares one process. A slow PDF render blocks an
  unrelated API call unless moved to a worker. Schema migrations lock one
  large database. Teams (if the team grows) cannot deploy independently. The
  service boundaries and separate databases already exist in the codebase.
* **Reason for Rejection**: The service boundaries and separate databases
  already exist. Preserving independent deployment and schema migration
  isolation outweighs the monolith's simpler data access. The outbox, event
  contracts, and local data copies are the cost of that choice.

### Alternative B: One database per school (per branch)

* **Mechanism**: Each branch gets its own set of five databases. No
  `schoolId` filter needed; isolation is at the database level.
* **Pros**: Strong isolation. No risk of cross-tenant data leaks from a
  missing filter. Database-level backup and restore per branch.
* **Cons**: Connection pool multiplied by branch count. Schema migrations
  must run on every branch database. Cross-branch queries (even simple ones
  like "how many total students") require fan-out. Adding a branch means
  provisioning 5 new databases.
* **Reason for Rejection**: Separating branches by `schoolId` within each
  service's database avoids the operational overhead. The school starts
  with one branch and may add up to 10; per-school databases would create
  up to 50 databases on the same RDS instance with no operational benefit
  at that scale.

### Alternative C: A separate fee service apart from payment-service

* **Mechanism**: Create a new `fee-service` with its own database for fee
  structures, charges, discounts, and invoices. `payment-service` handles
  only payment collection and gateway integration.
* **Pros**: Clean separation of concerns. Fee logic does not share a
  codebase with gateway integration. Each can be deployed and scaled
  independently.
* **Cons**: Recording a payment and allocating it to charges becomes a
  cross-service operation that needs an outbox or saga. A crash between the
  two can leave a parent who has paid but still shows as overdue. Receipt
  numbering, which must be gap-free, would span two databases.
* **Reason for Rejection**: Fees and payments share one database so that a
  payment and the charges it pays off are saved in one transaction. Splitting
  them would require a cross-service outbox or saga for every payment
  allocation. The payment-service name is kept.

### Alternative D: Reuse payment-service's existing tables for fees

* **Mechanism**: Extend `SchoolPayment`, `ReceiptLog`, and
  `PaymentWebhook` with fee-specific columns.
* **Pros**: No schema migration from scratch. Faster initial development.
* **Cons**: The existing tables were built for subscription billing (a
  school paying the platform for a plan). They carry Razorpay-specific
  columns, INR assumptions, and the defects documented in the brief (no
  PAID check on refund, verify endpoint flips status, duplicate webhook
  processed twice). Adapting them is more work than starting fresh, and the
  tables hold no production data.
* **Reason for Rejection**: Rejected. The existing tables serve a different
  purpose, have known defects, and contain no data. The fee schema starts
  fresh.

### Alternative E: Online payments through Razorpay

* **Mechanism**: Use Razorpay as the primary payment gateway, since the
  codebase already has a Razorpay integration.
* **Pros**: Less new code. The webhook handling, order creation, and
  signature verification patterns already exist.
* **Cons**: Razorpay does not operate in the UAE. It supports INR
  settlements. The existing code is tied to subscription billing, not fees.
  It would need a full rewrite regardless.
* **Reason for Rejection**: Rejected. Razorpay cannot settle in AED or
  operate in the UAE. Stripe is the active gateway. Razorpay stays as a
  disabled second implementation for markets where it is available.

### Alternative F: Stripe only, no Razorpay implementation

* **Mechanism**: Remove Razorpay entirely and implement only Stripe.
* **Pros**: One implementation to build, test, and maintain. No cost of
  keeping a dormant integration in sync. Most brainstorm reviewers
  recommended this approach.
* **Cons**: If the school later opens a branch in India or another market
  where Stripe is not ideal, a second gateway must be built from scratch.
* **Reason for Rejection**: Razorpay is kept as a second gateway behind a
  config flag, implemented against the same `PaymentGateway` interface but
  disabled in production. The cost is maintaining two implementations; the
  benefit is a ready-made gateway for markets where Stripe is not ideal.

### Alternative G: Synchronous calls to profile and school on every charge calculation

* **Mechanism**: When payment-service generates charges, it calls
  profile-service for student and enrolment data and school-service for
  calendar and class data, over HTTP.
* **Pros**: No local data copy. No event sync. Data is always fresh.
* **Cons**: Bulk term invoicing for 2,000 students makes hundreds of HTTP
  calls. If profile-service is down, no charges can be generated. Latency
  adds up. Network errors during bulk operations leave partial results.
* **Reason for Rejection**: Rejected. Payment-service keeps an event-fed
  local copy of the data it needs (students, enrolments, classes, terms,
  guardians). Bulk invoicing runs locally. A lag check refuses to run if
  the copy is too far behind.

### Alternative H: Parent portal as a third frontend application

* **Mechanism**: Build a separate React app for parents, alongside
  school-frontend and platform-frontend.
* **Pros**: Clean separation. Parents and staff have independent build and
  deploy cycles. Smaller bundle for parents.
* **Cons**: Shared components (attendance display, receipt view, language
  toggle) must be duplicated or extracted into a package. A third frontend
  adds CI time, another deployment target, and another subdomain to manage.
  The parent's needs (view dues, pay, view attendance) are a small subset
  of the existing frontend.
* **Reason for Rejection**: Rejected. The parent portal goes inside
  school-frontend under a `/parent` route. The build is shared. Route-level
  code splitting keeps the parent bundle small.

### Alternative I: LegalEntity owned by payment-service only

* **Mechanism**: Since every field on `LegalEntity` (TRN, legal names,
  settlement account) is used only for invoicing, put it in
  payment-service instead of school-service.
* **Pros**: No cross-service sync for legal-entity data. Payment-service
  reads it from its own database. Simpler.
* **Cons**: School-service is the reference-data owner for school
  configuration. Splitting configuration between services (school settings
  in school-service, legal entity in payment-service) makes it harder to
  find where data lives. If a future feature needs legal-entity data
  outside invoicing, it must call payment-service.
* **Reason for Rejection**: Not adopted. School-service is the reference-data
  owner for all school configuration. Splitting configuration between
  services makes it harder to locate data. Payment-service holds a versioned
  local copy updated through events instead.

### Alternative J: Shared secret and network isolation instead of a context token

* **Mechanism**: Services trust the gateway's headers because the gateway
  is the only caller that can reach them (network policy or private
  subnets). A shared HMAC secret signs headers for verification.
* **Pros**: Less infrastructure than asymmetric key management. No context
  token to mint and verify on every request. Lower latency.
* **Cons**: Every service shares the same secret, so any compromised
  service can forge headers for all others. Network isolation depends on
  correct infrastructure configuration; a misconfigured security group
  opens all services. The current codebase already has this problem
  (shared HS256 secret, no network policy). It does not meet the
  requirement that each service independently verifies the caller.
* **Reason for Rejection**: Not adopted. Raised by reviewers as a cheaper
  alternative. The asymmetric context token was chosen because it lets
  each service verify identity using only the public key, without being
  able to mint tokens.

## Non-Functional Requirements

### Security

* Deny-by-default gateway. Every public route is listed explicitly; all others
  require a valid context token.
* Context tokens are signed with EdDSA (Ed25519). The private key stays in
  the gateway; services verify with the public key. No service can mint
  tokens.
* All identity headers stripped on ingress. No request ever trusts a
  client-sent `x-user-*`, `x-school-id`, or `x-internal-request`.
* OTPs generated with `crypto.randomBytes`, stored hashed, with an attempt
  counter (max 5) and a 10-minute expiry.
* Rate limiting keyed by `(userId, route)` with `trust proxy` set for ALB.
  Stored in PostgreSQL (not in-memory).
* Refresh tokens reloaded from the database, not copied from the old token.
* Password-reset tokens signed with a separate secret and checked for token
  type at both the gateway (item 9) and the auth-service endpoint (item 19).
* The signing secret and password hashes are never logged.

### Observability

* Structured JSON logging in production via the shared `packages/logger`.
  Every log line includes `requestId`, `schoolId`, and `userId` from
  `AsyncLocalStorage`.
* OpenTelemetry tracing: each service exports spans to an OTLP collector.
  The `requestId` is set as the trace baggage at the gateway so traces span
  services. Instrument HTTP calls, Prisma queries, and pg-boss jobs.
* CloudWatch metrics and alarms:
  * Outbox relay: `outbox.pending` gauge, `outbox.dead_letter` counter.
    Alarm if dead-letter count > 0 or pending count > 100.
  * Payment webhook: `webhook.received`, `webhook.processed`,
    `webhook.failed` counters. Alarm if failed > 0.
  * Invoice counter lock wait time (p99). Alarm if > 500ms.
  * RDS connection count vs. pool budget. Alarm at 80%.
* Alerting: CloudWatch alarms → SNS → email (day one). PagerDuty or Slack
  integration deferred.

### Performance

* Invoice generation for 2,000 students in bulk: target under 60 seconds for
  charge creation, under 5 minutes for PDF generation (queued in a worker).
* The `InvoiceCounter` lock is held for one row; the transaction is minimal
  (increment + insert). PDF rendering happens after commit.
* The outbox relay checks every 5 seconds (configurable). Event delivery
  latency under normal conditions is under 10 seconds.
* Connection pool budget: 5 services × 2 replicas × 10 connections = 100
  connections, plus pg-boss pools. RDS Proxy sits in front.

### Rollout and rollback

* The fee schema is new (no data to migrate). Other schema changes add
  columns and tables; none drop columns in the first migration.
* Each stage has its own migration files. Stages can be deployed
  independently as long as dependencies are met.
* Feature flags are not used. Each stage is deployed when ready. Rollback
  means reverting the deployment and running `prisma migrate` down (supported
  only for column additions; destructive migrations like dropping tables must
  be backed up first). Rollback for destructive migrations uses RDS snapshot
  restore. Each destructive migration is preceded by a manual snapshot.

### Risks and Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Stripe outage** | Parents cannot pay online | Offline methods (cash, cheque, transfer) remain available. The reconciliation job detects abandoned sessions. |
| **SMS provider outage** | OTP login fails for parents | Retry with exponential backoff. Staff can manually trigger re-send. Email fallback for non-urgent messages. |
| **RDS failover** | All services unavailable during failover (~60s) | Multi-AZ deployment. Connection retry with backoff in each service. Health check endpoints return 503 during failover so ALB routes to healthy replicas. |
| **Outbox relay backlog** | Events delayed; local copies stale | `outbox.pending` CloudWatch alarm triggers investigation. Lag check in payment-service refuses bulk invoicing if local copy is too far behind. Dead-letter alert after 10 failures. |
| **Lost or duplicate webhook** | Payment recorded twice or not at all | Idempotency by `(provider, eventId)` in `WebhookInbox`. Reconciliation job cross-checks Stripe records daily. |
| **RPO/RTO** | Data loss or extended downtime after a disaster | RDS automated backups with 7-day retention. RPO: 5 minutes (automated backup interval). RTO: 30 minutes (restore from snapshot + redeploy). S3 versioning for documents. |
| **Context token key compromise** | Attacker can mint tokens for any user | Key pair stored in Secrets Manager with rotation support. Rotate the key pair: deploy new public key to all services, then rotate the private key in the gateway. Old tokens expire within 60 seconds. |
| **PDF generation memory pressure** | API pods OOM during bulk invoice generation | PDF worker runs in a dedicated container with its own memory limit. Job queue (pg-boss) rate-limits concurrent renders. |

---

## Detailed Implementation Plan

### Implementation phases

The 114 items below are organized into five phases. Each phase's
prerequisites must be complete before its items begin.

| Phase | Name | Items | Prerequisites |
| :--- | :--- | :--- | :--- |
| **0** | Shared packages | 1–8 | None |
| **1** | Security & gateway | 9–14 | Phase 0 |
| **2** | Service hardening | 15–58 (auth, profile, school, attendance) | Phase 1 |
| **3** | Payment-service (fees) | 59–82 | Phase 2 (events flowing, tenant extension live) |
| **4** | Frontend & infrastructure | 83–114 | Phase 3 for fee pages; Phase 1 for auth pages |

Within each phase, items are independent unless a later item references an
earlier one (e.g., item 32 depends on item 1 for event schemas).

### New packages

#### 1. `packages/events/` (Create)

* **Type / Scope**: Shared TypeScript package (zod schemas)
* **Proposed Changes**: Create a new package that exports the event envelope
  type and zod schemas for each event. Every service imports this package.

  Files to create:
  * `packages/events/package.json` — name: `@vidyalayaone/events`, peer dep
    on `zod`
  * `packages/events/tsconfig.json`
  * `packages/events/src/index.ts` — re-exports
  * `packages/events/src/envelope.ts` — `EventEnvelope` zod schema (eventId,
    type, version, schoolId, aggregateType, aggregateId, aggregateSeq,
    occurredAt, requestId, payload)
  * `packages/events/src/profile-events.ts` — schemas for
    `StudentAdmissionAccepted`, `StudentEnrolled`, `EnrolmentChanged`,
    `StudentWithdrawn`, `GuardianUpserted`, `UserProvisioned`,
    `UserProvisioningFailed`
  * `packages/events/src/school-events.ts` — schemas for `ClassUpserted`,
    `AcademicYearUpserted`, `TermUpserted`, `LegalEntityUpdated`

  **Event payload fields (day-one events):**

  | Event | Payload fields |
  | :--- | :--- |
  | `StudentAdmissionAccepted` | `studentId`, `schoolId`, `classId`, `guardianPhone`, `guardianFirstNameEn`, `guardianLastNameEn`, `guardianFirstNameAr`, `guardianLastNameAr`, `guardianEmail?` |
  | `StudentEnrolled` | `studentId`, `schoolId`, `classId`, `academicYearId`, `enrollmentId` |
  | `EnrolmentChanged` | `studentId`, `schoolId`, `enrollmentId`, `oldClassId`, `newClassId`, `reason` |
  | `StudentWithdrawn` | `studentId`, `schoolId`, `enrollmentId`, `effectiveDate`, `reason` |
  | `GuardianUpserted` | `guardianId`, `schoolId`, `studentId`, `phone`, `firstNameEn`, `lastNameEn`, `firstNameAr`, `lastNameAr`, `email?`, `relation` |
  | `UserProvisioned` | `userId`, `schoolId`, `studentId`, `guardianPhone` |
  | `UserProvisioningFailed` | `schoolId`, `studentId`, `guardianPhone`, `errorCode`, `errorMessage` |
  | `ClassUpserted` | `classId`, `schoolId`, `name`, `section?`, `academicYearId` |
  | `AcademicYearUpserted` | `academicYearId`, `schoolId`, `name`, `startDate`, `endDate`, `isCurrent` |
  | `TermUpserted` | `termId`, `schoolId`, `academicYearId`, `name`, `startDate`, `endDate`, `sortOrder` |
  | `LegalEntityUpdated` | `legalEntityId`, `nameEn`, `nameAr`, `trn`, `settlementAccount`, `address`, `version` |

#### 2. `packages/context-token/` (Create)

* **Type / Scope**: Shared TypeScript package (JWT minting and verification)
* **Proposed Changes**: Create a package that exports:
  * `mintContextToken(claims, privateKey)` — signs a context token (Ed25519,
    ~60s TTL)
  * `verifyContextToken(token, publicKey)` — verifies and returns claims
  * `mintServiceToken(serviceName, audience, privateKey)` — for
    service-to-service calls
  * `ContextClaims` type (sub, role, permissions, schoolId, requestId, aud)

  Files to create:
  * `packages/context-token/package.json`
  * `packages/context-token/tsconfig.json`
  * `packages/context-token/src/index.ts`
  * `packages/context-token/src/mint.ts`
  * `packages/context-token/src/verify.ts`
  * `packages/context-token/src/types.ts`

#### 3. `packages/tenant-extension/` (Create)

* **Type / Scope**: Shared TypeScript package (Prisma extension)
* **Proposed Changes**: Create a Prisma extension using
  `Prisma.defineExtension` with `$allModels` hooks. Peer dep on
  `@prisma/client` ^6.10.

  Exports:
  * `tenantExtension(config)` — takes a model classification map
    (`{scoped: [...], global: [...], entityScoped: [...]}`) and returns the
    extension
  * `runAsSchool(schoolId, fn)` — sets `schoolId` in `AsyncLocalStorage`
    for the duration of `fn`
  * `runAsSystem(reason, fn)` — sets a system context with an audit reason
  * `getSchoolId()` — reads from `AsyncLocalStorage`; throws if not set
  * `getRequestContext()` — returns full context (userId, schoolId, role,
    requestId)

  Files to create:
  * `packages/tenant-extension/package.json`
  * `packages/tenant-extension/tsconfig.json`
  * `packages/tenant-extension/src/index.ts`
  * `packages/tenant-extension/src/extension.ts`
  * `packages/tenant-extension/src/context.ts` — AsyncLocalStorage setup
  * `packages/tenant-extension/src/types.ts`

### Shared packages (Modify)

#### 4. `packages/common-middleware/src/errorHandler.ts` (Modify)

* **Proposed Changes**: Log errors in all environments, not just development.
  Use the structured logger with `requestId`, `schoolId`, and `userId` from
  AsyncLocalStorage. Never include stack traces or internal details in the
  HTTP response body (only a generic message and the requestId for
  correlation).

#### 5. `packages/common-middleware/src/index.ts` (Modify)

* **Proposed Changes**: Export new middleware:
  * `contextTokenMiddleware` — verifies context token, writes claims to
    AsyncLocalStorage
  * `requirePermission(permission)` — middleware factory that checks the
    claim's permissions array (synchronous, no database call)

#### 6. `packages/common-utils/src/permissions.ts` (Modify)

* **Proposed Changes**: Make `hasPermission` synchronous (return `boolean`,
  not `Promise<boolean>`). It reads permissions from the context token
  claims in AsyncLocalStorage. All 18 call sites that currently use it
  without `await` will then work correctly.

#### 7. `packages/common-utils/src/schoolContext.ts` (Modify)

* **Proposed Changes**: Replace the current header-based school context with
  a read from AsyncLocalStorage (populated by the context token middleware).

#### 8. `packages/logger/src/index.ts` (Modify)

* **Proposed Changes**: Add structured logging with automatic `requestId`,
  `schoolId`, and `userId` fields from AsyncLocalStorage. Output JSON in
  production. Log level configurable by environment variable.

### api-gateway

#### 9. `apps/api-gateway/src/middleware/authMiddleware.ts` (Modify)

* **Proposed Changes**:
  * Remove the `console.log` that prints the JWT signing secret (line 6).
  * After verifying the user's login JWT, strip all identity headers from
    the request (`x-user-*`, `x-school-id`, `x-context`, `x-subdomain`,
    `x-internal-request`).
  * Mint a context token using `@vidyalayaone/context-token` and attach it
    as a header (`x-context-token`) to the proxied request.
  * Set `schoolId` from the user's JWT claim (now included in the login
    token).

#### 10. `apps/api-gateway/src/middleware/resolveSchool.ts` (Modify)

* **Proposed Changes**:
  * Remove the `x-context` and `x-subdomain` development backdoor.
  * Remove the substring match that skips resolution for `/webhook` paths.
    Webhook routes are listed explicitly in the route table.
  * Cache the subdomain-to-school mapping with a TTL (default 5 minutes).
    Invalidate on a school-update event (or on TTL expiry).

#### 11. `apps/api-gateway/src/services/serviceRegistry.ts` (Modify)

* **Proposed Changes**:
  * Change the default to `isProtected: true` for all services.
  * List public routes explicitly: login, register, verify-otp,
    forgot-password, reset-password, public application form, webhooks.
  * Fix the route name mismatch: register
    `/update-admin-with-schoolId` as the protected route (not
    `/update-admin-with-subdomain`).
  * Remove the unprotected catch-all.

#### 12. `apps/api-gateway/src/app.ts` (Modify)

* **Proposed Changes**:
  * Remove the catch-all proxy at lines 146–152.
  * Set `trust proxy` for ALB so rate limiting sees real client IPs.
  * Change rate limiting from in-memory to PostgreSQL, keyed by
    `(userId, route)` instead of IP.
  * Register the Stripe webhook route explicitly (raw body parsing,
    no auth, signature verification only).
  * Return 404 for any route not in the registry.

#### 13. `apps/api-gateway/src/config/config.ts` (Modify)

* **Proposed Changes**: Add configuration for the Ed25519 key pair (loaded
  from AWS Secrets Manager via environment variable), context token TTL,
  subdomain cache TTL, and rate limit store connection.

#### 14. `apps/api-gateway/Dockerfile` (Modify)

* **Proposed Changes**: Update to use the same multi-stage build pattern as
  other services. Ensure `pnpm` workspace dependencies are copied correctly.

### auth-service

#### 15. `apps/auth-service/prisma/schema.prisma` (Modify)

* **Proposed Changes**:
  * Add `schoolId` to `Otp` and `RefreshToken` models.
  * Add `PARENT` to the `Role` seed data.
  * Add `UNIQUE(schoolId, phone)` constraint on the existing `User.phone`
    field (for parent OTP login).
  * Change `User.username` unique constraint to `@@unique([schoolId,
    username])`. Use `NULLS NOT DISTINCT` (Postgres 15+) or add a separate
    `PlatformUser` model for null-schoolId admin accounts.
  * Make the existing `User.schoolId` required for all roles except platform
    admin.

#### 16. `apps/auth-service/src/controllers/login.ts` (Modify)

* **Proposed Changes**: Include `schoolId` in the JWT payload. The login
  flow must know the school: for staff, from the subdomain; for parents,
  from the phone+school lookup.

#### 17. `apps/auth-service/src/controllers/refreshToken.ts` (Modify)

* **Proposed Changes**: Reload user, role, permissions, and schoolId from
  the database instead of copying from the old refresh token's claims.

#### 18. `apps/auth-service/src/utils/fetchUserBasedOnContext.ts` (Modify)

* **Proposed Changes**: Remove the log that prints the full user row
  including passwordHash (line 26).

#### 19. `apps/auth-service/src/controllers/forgotPassword.ts` (Modify)

* **Proposed Changes**: Sign the password-reset token with a separate secret
  (not the access token secret). Include a `type: "reset-password"` claim.

#### 20. `apps/auth-service/src/controllers/resetPassword.ts` (Modify)

* **Proposed Changes**: Verify the reset token with the separate reset
  secret. Check the `type` claim.

#### 21. `apps/auth-service/src/services/otpService.ts` (Modify)

* **Proposed Changes**:
  * Generate OTPs with `crypto.randomBytes` instead of `Math.random`.
  * Store OTP hashed (SHA-256), not plaintext.
  * Add an attempt counter (max 5 attempts per OTP).
  * Set a 10-minute expiry.
  * Add `schoolId` to OTP records.

#### 22. `apps/auth-service/src/services/smsService.ts` (Modify)

* **Proposed Changes**: Replace Fast2SMS with Twilio. Abstract behind an
  interface so the provider can be swapped by configuration.

#### 23. `apps/auth-service/src/controllers/parentOtpLogin.ts` (Create)

* **Type / Scope**: New controller for parent phone OTP login
* **Proposed Changes**:
  * `POST /auth/parent/request-otp` — takes `{phone, schoolId}`, sends OTP.
  * `POST /auth/parent/verify-otp` — takes `{phone, schoolId, otp}`,
    verifies, issues JWT with `{userId, schoolId, role: PARENT}`.
  * Rate-limited per phone number.

#### 24. `apps/auth-service/src/controllers/provisionUser.ts` (Create)

* **Type / Scope**: Internal endpoint for admission accept
* **Proposed Changes**:
  * `POST /internal/provision-user` — takes `{schoolId, studentId, phone,
    guardianName, email?}`.
  * Creates user keyed on `(schoolId, studentId)`. Idempotent: if user
    exists, returns existing userId.
  * Sends OTP invite to the primary guardian's phone.
  * Authenticated by service-subject token (verified by the context token
    middleware with `sub: "service:profile-service"`).

#### 25. `apps/auth-service/src/routes/authRoutes.ts` (Modify)

* **Proposed Changes**: Add routes for `parentOtpLogin` (request-otp,
  verify-otp). Mark them as public in the service registry.

#### 26. `apps/auth-service/src/routes/internalRoutes.ts` (Modify)

* **Proposed Changes**: Add `/internal/provision-user` route. Verify
  service-subject token (not `X-Internal-Request: true`).

#### 27. `apps/auth-service/src/controllers/seedRoles.ts` (Modify)

* **Proposed Changes**: Add `PARENT` role with permissions: `fee.view_own`,
  `fee.pay`, `attendance.view_own`, `student.view_own`.

#### 28. `apps/auth-service/src/app.ts` (Modify)

* **Proposed Changes**: Register context token middleware and the internal
  events endpoint. The `X-Internal-Request` header is set by callers
  (profile-service, school-service), not checked by auth-service. Apply the
  tenant extension.

#### 29. `apps/auth-service/src/services/database.ts` (Modify)

* **Proposed Changes**: Apply the tenant extension to the Prisma client.
  Classify models: `User` as global (admin accounts span schools),
  `Otp` and `RefreshToken` as scoped. User is classified as global because
  platform admins have no schoolId. All controllers that look up users by
  school (login, OTP, parent provisioning) must include an explicit
  `WHERE schoolId = ?` filter. The tenant extension does not apply this
  automatically.

### profile-service

#### 30. `apps/profile-service/prisma/schema.prisma` (Modify)

* **Proposed Changes**:
  * Add `schoolId` to `StudentGuardian` and `Document`.
  * Add `Guardian.schoolId`. Add `UNIQUE(schoolId, phone)` constraint on the
    existing `Guardian.phone` field.
  * Add `firstNameEn`, `lastNameEn`, `firstNameAr`, `lastNameAr` fields to
    `Student` and `Guardian` (rename existing `firstName`/`lastName` fields).
  * Replace Indian document types (AADHAAR_CARD, PAN_CARD, etc.) with UAE
    types: EMIRATES_ID, PASSPORT, RESIDENCE_VISA, TRANSFER_CERTIFICATE,
    BIRTH_CERTIFICATE, MEDICAL_RECORD, PHOTO.
  * Remove `category` and `religion` fields from `Student`.
  * Change `Student.userId` default from random UUID to nullable (null until
    provisioned).
  * Add admission states: `PENDING`, `ACCEPTING`, `ACTIVE`,
    `PROVISIONING_FAILED`, `REJECTED`, `WITHDRAWN`.
  * Add `OutboxEvent` table (see outbox schema in Technical Plan).
  * Add `InboxEvent` table (for consuming school-service events).

#### 31. `apps/profile-service/src/controllers/acceptStudentApplication.ts` (Modify)

* **Proposed Changes**: Replace the current HTTP-then-transaction flow with
  the outbox-driven accept:
  * In one transaction: set student status to `ACCEPTING`, write outbox row
    with `StudentAdmissionAccepted` event.
  * Return 202 Accepted.
  * Remove the direct HTTP call to auth-service.
  * Remove the `Math.random` password generation.
  * Remove the email send before the transaction.

#### 32. `apps/profile-service/src/relay/outboxRelay.ts` (Create)

* **Type / Scope**: pg-boss scheduled job
* **Proposed Changes**: Create the outbox relay:
  * Registered with `pgBoss.schedule('profile-outbox-relay', '*/5 * * * * *')`
    (every 5 seconds).
  * Reads PENDING events with `SELECT ... FOR UPDATE SKIP LOCKED`.
  * For `StudentAdmissionAccepted`: POST to auth-service
    `/internal/provision-user`.
  * On auth success: update student with userId, set status to ACTIVE,
    emit `StudentEnrolled` and `GuardianUpserted` events.
  * On auth failure: set student status to `PROVISIONING_FAILED`.
  * For other events: POST to each consumer's `/internal/events` endpoint.
  * Retry with exponential backoff; dead-letter after 10 failures.

  **Outbox relay routing table** (code constant loaded at startup):

  ```
  {
    StudentAdmissionAccepted: ['http://auth-service:PORT/internal/provision-user'],
    StudentEnrolled:          ['http://payment-service:PORT/internal/events'],
    EnrolmentChanged:         ['http://payment-service:PORT/internal/events'],
    StudentWithdrawn:         ['http://payment-service:PORT/internal/events'],
    GuardianUpserted:         ['http://payment-service:PORT/internal/events'],
    UserProvisioned:          [],
    UserProvisioningFailed:   []
  }
  ```

  **pg-boss configuration**: pg-boss v9.x, using each service's own database.
  Each pg-boss instance adds 3 connections to the pool budget (monitor + work
  + maintenance). Archive policy: completed jobs retained 7 days, then
  deleted. The connection pool budget in the NFR section must account for
  pg-boss pools.

#### 33. `apps/profile-service/src/routes/internalRoutes.ts` (Modify)

* **Proposed Changes**: Add `/internal/events` endpoint for consuming
  school-service events (AcademicYearUpserted, ClassUpserted, etc. if
  profile-service needs them). Verify service-subject token.

#### 34. `apps/profile-service/src/controllers/createStudentApplication.ts` (Modify)

* **Proposed Changes**: Remove the random UUID default for `Student.userId`.
  Set `userId` to null for pending applications. Add `schoolId` to the
  application. Store UAE document types.

#### 35. `apps/profile-service/src/controllers/documents/uploadDocument.ts` (Modify)

* **Proposed Changes**: Switch from Google Cloud Storage to AWS S3. Use
  pre-signed URLs for uploads. Store the S3 key (not an empty string) in the
  `Document.url` field.

#### 36. `apps/profile-service/src/services/storage.ts` (Modify)

* **Proposed Changes**: Replace GCS client with AWS S3 client
  (`@aws-sdk/client-s3`). Same interface: `uploadFile`, `getSignedUrl`,
  `deleteFile`.

#### 37. `apps/profile-service/src/services/database.ts` (Modify)

* **Proposed Changes**: Apply the tenant extension. Classify models: Student,
  Guardian, StudentGuardian, StudentEnrollment, Document as scoped.

#### 38. `apps/profile-service/src/app.ts` (Modify)

* **Proposed Changes**: Register context token middleware. Initialize pg-boss
  and the outbox relay on startup.

#### 39. All 14 profile-service controllers that call `hasPermission` without `await` (Modify)

* **Proposed Changes**: After `hasPermission` is made synchronous (item 6),
  remove the `async`/`await` pattern. The calls already work correctly once
  the function is synchronous.

  Files: `getAllStudents.ts`, `getStudent.ts`, `createStudent.ts`,
  `updateStudent.ts`, `deleteStudents.ts`, `getAllTeachers.ts`,
  `getTeacher.ts`, `createTeacher.ts`, `updateTeacher.ts`,
  `deleteTeachers.ts`, `getStudentApplications.ts`,
  `getStudentApplication.ts`, `acceptStudentApplication.ts`,
  `rejectStudentApplication.ts`.

### school-service

#### 40. `apps/school-service/prisma/schema.prisma` (Modify)

* **Proposed Changes**:
  * Add `schoolId` to `Section`.
  * Add `schoolId` to `Subject`. Change unique constraints from
    `@@unique([name])` and `@@unique([code])` to `@@unique([schoolId, name])`
    and `@@unique([schoolId, code])`.
  * Add `nameEn` and `nameAr` to `Subject`.
  * Add `AcademicYear` model (id, schoolId, name, startDate, endDate,
    isCurrent).
  * Add `Term` model (id, schoolId, academicYearId, name, startDate,
    endDate, sortOrder).
  * Add `LegalEntity` model (id, nameEn, nameAr, trn, settlementAccount,
    address).
  * Add `School.legalEntityId` foreign key.
  * Add `SchoolSettings` model (id, schoolId, timezone, currency,
    weekendDays, academicYearStartMonth).
  * Add `OutboxEvent` table.
  * **Migration step for `StudentEnrollment.academicYear`**: Create
    `AcademicYear` rows for existing string values. Add `academicYearId UUID`
    column to `StudentEnrollment`, populate from the string-to-ID mapping,
    then drop the `academicYear String` column.

#### 41. `apps/school-service/src/controllers/createGlobalSubjects.ts` (Delete)

* **Proposed Changes**: Remove the global subjects feature. Subjects are
  now per-school. The `getGlobalSubjects.ts` controller is also deleted.

#### 42. `apps/school-service/src/controllers/getGlobalSubjects.ts` (Delete)

* **Proposed Changes**: Removed with the global subjects feature.

#### 43. `apps/school-service/src/controllers/createSubjects.ts` (Create)

* **Type / Scope**: New controller replacing global subjects
* **Proposed Changes**: Create subjects scoped to a school. Accept `nameEn`,
  `nameAr`, `code`. Enforce `unique(schoolId, code)`. Do not emit
  `SubjectUpserted` on day one. The event name is reserved in
  `packages/events/` for future use.

#### 44. `apps/school-service/src/controllers/academicYear.ts` (Create)

* **Type / Scope**: New CRUD controller
* **Proposed Changes**:
  * `POST /academic-years` — create an academic year with name, startDate,
    endDate. Validate no overlap with existing years for the school.
  * `GET /academic-years` — list years for the school.
  * `PATCH /academic-years/:id` — update. Emit `AcademicYearUpserted` event.
  * `POST /academic-years/:id/set-current` — mark as current year.

#### 45. `apps/school-service/src/controllers/term.ts` (Create)

* **Type / Scope**: New CRUD controller
* **Proposed Changes**:
  * `POST /academic-years/:yearId/terms` — create a term. Validate dates
    fall within the academic year.
  * `GET /academic-years/:yearId/terms` — list terms.
  * `PATCH /terms/:id` — update. Emit `TermUpserted` event.

#### 46. `apps/school-service/src/controllers/legalEntity.ts` (Create)

* **Type / Scope**: New CRUD controller
* **Proposed Changes**:
  * `POST /legal-entities` — create a legal entity (TRN, nameEn, nameAr,
    settlementAccount, address).
  * `PATCH /legal-entities/:id` — update. Emit `LegalEntityUpdated` event.
  * `GET /legal-entities/:id` — read.

#### 47. `apps/school-service/src/controllers/schoolSettings.ts` (Create)

* **Type / Scope**: New controller
* **Proposed Changes**:
  * `GET /schools/:schoolId/settings` — returns timezone, currency,
    weekendDays, academicYearStartMonth.
  * `PATCH /schools/:schoolId/settings` — update settings.

#### 48. `apps/school-service/src/controllers/updateSchoolPlan.ts` (Modify)

* **Proposed Changes**: Add permission check (`manage_school_plan`). This
  endpoint is currently open with no auth.

#### 49. `apps/school-service/src/controllers/getSectionStudents.ts` (Modify)

* **Proposed Changes**: Fix the broken internal call to profile-service
  `/schools/students`. Use a service-subject token for the internal call.
  This call currently works only because the missing `await` on
  `hasPermission` skips the permission check.

#### 50. `apps/school-service/src/relay/outboxRelay.ts` (Create)

* **Type / Scope**: pg-boss scheduled job
* **Proposed Changes**: Same pattern as profile-service relay. Pushes
  `AcademicYearUpserted`, `TermUpserted`, `ClassUpserted`,
  `LegalEntityUpdated` to payment-service's `/internal/events` endpoint.

#### 51. `apps/school-service/src/routes/schoolRoutes.ts` (Modify)

* **Proposed Changes**: Add routes for academic years, terms, legal
  entities, school settings, and per-school subjects. Remove global subject
  routes.

#### 52. 3 school-service controllers that call `hasPermission` without `await` (Modify)

* **Proposed Changes**: Same as item 39 — once `hasPermission` is
  synchronous, these work correctly. Files: `createClassSubjects.ts`,
  `createGlobalSubjects.ts`, `createSchool.ts`.

#### 53. `apps/school-service/src/services/database.ts` (Modify)

* **Proposed Changes**: Apply the tenant extension. Classify models: School
  as global (lookup by subdomain), Class, Section, Subject as scoped,
  LegalEntity as global (shared across branches of the same entity),
  AcademicYear, Term, SchoolSettings as scoped.

#### 54. `apps/school-service/src/app.ts` (Modify)

* **Proposed Changes**: Register context token middleware. Initialize pg-boss
  and the outbox relay on startup.

### attendance-service

#### 55. `apps/attendance-service/src/controllers/` — all 8 controllers (Modify)

* **Proposed Changes**: Add permission checks to the 7 endpoints that have
  none (`updateAttendanceRecord.ts`, `checkAttendanceExists.ts`,
  `exportAttendance.ts`, `getAttendanceStats.ts`, `getClassAttendance.ts`,
  `getClassAttendanceRange.ts`, `getStudentAttendance.ts`). The 1 controller
  that calls `hasPermission` without `await` (`markAttendance.ts`) is fixed
  by item 6. `attendanceController.ts` is dead code (not imported by the
  router) and should be deleted. Replace the `academicYear` string parameter
  with an `academicYearId` that references school-service's `AcademicYear`.

  **Note**: The hardcoded `'2025-26'` string does not appear in
  attendance-service. It is in profile-service: `acceptStudentApplication.ts`,
  `getAllStudents.ts`, `updateStudent.ts`. Those files are fixed as part of
  item 34 (profile-service hardened controllers).

#### 56. `apps/attendance-service/src/services/database.ts` (Modify)

* **Proposed Changes**: Apply the tenant extension. Classify
  `AttendanceRecord` as scoped.

#### 57. `apps/attendance-service/src/services/externalServiceClient.ts` (Modify)

* **Proposed Changes**: Fix the broken external call paths (the current
  code calls routes that do not exist). Use service-subject tokens for
  internal calls.

#### 58. `apps/attendance-service/src/app.ts` (Modify)

* **Proposed Changes**: Register context token middleware.

### payment-service

#### 59. `apps/payment-service/prisma/schema.prisma` (Rewrite)

* **Type / Scope**: Complete schema replacement
* **Proposed Changes**: Drop all existing models (`SchoolPayment`,
  `ReceiptLog`, `PaymentWebhook`). Create the full fee schema with complete
  Prisma model definitions (column types, `@map` annotations, indexes, and
  cascade rules) based on the Technical Plan pseudocode: `FeeItem`, `FeeStructure`, `FeeStructureLine`,
  `Charge`, `Discount`, `Payment`, `Allocation`, `ChequeDetail`,
  `BankTransferDetail`, `Invoice`, `InvoiceLine`, `CreditNote`,
  `CreditNoteLine`, `Receipt`, `InvoiceCounter`, `VatSetting`, `AuditLog`,
  `WebhookInbox`, `InboxEvent`. Plus local copy tables:
  `LocalStudent`, `LocalEnrolment`, `LocalGuardian`, `LocalClass`,
  `LocalAcademicYear`, `LocalTerm`, `LocalLegalEntity`.

#### 60. `apps/payment-service/src/services/payment.ts` (Rewrite)

* **Type / Scope**: Complete replacement
* **Proposed Changes**: Remove the subscription-billing payment logic.
  Replace with:
  * `recordCashPayment(studentId, charges[], idempotencyKey)` — records
    payment, allocates to charges, issues receipt, updates ledger.
  * `recordChequePayment(studentId, chequeDetail, charges[])` — records
    cheque as RECEIVED. No allocation yet.
  * `depositCheque(chequeId)` — sets status to DEPOSITED.
  * `clearCheque(chequeId)` — sets status to CLEARED, allocates, issues
    receipt.
  * `bounceCheque(chequeId, reason, bounceFee?)` — reverses, adds bounce
    fee charge.
  * `recordBankTransfer(studentId, charges[], idempotencyKey)` — records as
    PENDING.
  * `confirmBankTransfer(transferId, referenceNumber)` — confirms, allocates,
    issues receipt.
  * `createCheckoutSession(studentId, charges[])` — creates Stripe Checkout
    session.
  * `processWebhook(rawBody, signature)` — verifies, deduplicates, allocates,
    issues receipt.
  * All amount calculations are server-side. The browser never sends amounts.
  * Account locking: `SELECT ... FOR UPDATE` on the student's charges during
    allocation.
  * Overpayment kept as credit.

#### 61. `apps/payment-service/src/services/feeStructure.ts` (Create)

* **Type / Scope**: New service
* **Proposed Changes**:
  * `createFeeStructure(schoolId, academicYearId, classId, lines[])` —
    creates structure with lines. Each line has feeItemId, termId, amount,
    dueDate, taxCategory.
  * `generateCharges(feeStructureId, termId)` — creates a charge for every
    enrolled student in that class for each fee item in the term. Checks
    for existing charges (idempotent). Splits net/tax using VatSetting.
  * `copyFeeStructure(fromYearId, toYearId)` — copies structure to a new
    academic year (UAE template).
  * `selfCheckMissingCharges(termId)` — flags enrolled students with no
    charges for the term.

  **VAT amount calculation**: `amount` on `FeeStructureLine` is the
  VAT-inclusive price in fils (integer). Net = amount × 100 / (100 +
  vatRate). Tax = amount − net. Rounding: round half-up to the nearest fil.
  Example: amount = 10500 fils (105.00 AED), vatRate = 5 → net = 10000,
  tax = 500.

#### 62. `apps/payment-service/src/services/discount.ts` (Create)

* **Type / Scope**: New service
* **Proposed Changes**:
  * `applyDiscount(studentId, feeItemId?, termId?, type, mode, value,
    reason)` — creates discount record, recalculates affected charges
    (reduce gross, re-split net/tax). Audit-trailed.
  * `removeDiscount(discountId, reason)` — removes and recalculates.

#### 63. `apps/payment-service/src/services/invoice.ts` (Create)

* **Type / Scope**: New service
* **Proposed Changes**:
  * `issueInvoice(studentId, chargeIds[])` — locks the InvoiceCounter row
    with `FOR UPDATE`, increments, creates Invoice and InvoiceLines with
    snapshot data (TRN, legal names, tax rate, amounts). Commits. Then
    queues PDF generation.
  * `issueCreditNote(invoiceId, lineReductions[])` — same counter lock
    pattern. Creates CreditNote and CreditNoteLines.
  * `issueReceipt(paymentId)` — same counter lock for receipt numbers.

#### 64. `apps/payment-service/src/services/withdrawal.ts` (Create)

* **Type / Scope**: New service
* **Proposed Changes**:
  * `processWithdrawal(studentId, effectiveDate, overrideAmount?)` —
    calculates pro-rata refund based on withdrawal date vs. term dates.
    Excludes non-refundable fee items. Creates credit notes. Staff can
    override the calculated amount.

#### 65. `apps/payment-service/src/services/reports.ts` (Create)

* **Type / Scope**: New service
* **Proposed Changes**: Day-one reports:
  * Collections by day and payment method
  * Ageing report (0–30, 31–60, 61–90, 90+ days overdue)
  * Post-dated cheque register (all PDCs with status and dates)
  * VAT summary (total net, tax by category, by period)
  * Discount register (all discounts with type, student, amount, approver)
  * Student statement (per-student ledger view)

#### 66. `apps/payment-service/src/services/gateway/index.ts` (Create)

* **Type / Scope**: Gateway interface
* **Proposed Changes**: Define the `PaymentGateway` interface:
  `createCheckoutSession`, `verifyWebhook`, `refund`. Export a factory
  that returns the active implementation based on the legal entity's
  gateway config.

#### 67. `apps/payment-service/src/services/gateway/stripe.ts` (Create)

* **Type / Scope**: Stripe implementation
* **Proposed Changes**: Implement `PaymentGateway` using Stripe hosted
  Checkout. Create Checkout Sessions (not raw PaymentIntents). Handle
  `checkout.session.completed` and `charge.refunded` webhooks. Store
  the Stripe session ID and payment intent ID.

#### 68. `apps/payment-service/src/services/gateway/razorpay.ts` (Create)

* **Type / Scope**: Razorpay implementation (disabled)
* **Proposed Changes**: Rewrite the existing Razorpay code against the
  `PaymentGateway` interface. The implementation is complete but the
  webhook route returns 404 when the gateway is disabled. Config flag
  per legal entity.

#### 69. `apps/payment-service/src/services/webhook.ts` (Rewrite)

* **Type / Scope**: Complete replacement
* **Proposed Changes**:
  * Save every incoming webhook to `WebhookInbox` before verification
    (so bad deliveries are recorded).
  * Verify signature after save.
  * Deduplicate by `UNIQUE(provider, externalEventId)`.
  * Look up schoolId from the payment-service's own session or
    payment-intent row.
  * Run processing inside `runAsSchool(schoolId, ...)`.
  * On success: allocate payment, issue receipt, emit events.

#### 70. `apps/payment-service/src/services/razorpay.ts` (Delete)

* **Proposed Changes**: Replaced by `gateway/razorpay.ts`.

#### 71. `apps/payment-service/src/services/receipt.ts` (Delete)

* **Proposed Changes**: Replaced by `invoice.ts` which handles invoices,
  receipts, and credit notes with gap-free numbering.

#### 72. `apps/payment-service/src/services/pdfWorker.ts` (Create)

* **Type / Scope**: PDF generation worker
* **Proposed Changes**: A pg-boss job handler that generates bilingual PDFs
  from HTML templates. Uses a shared Puppeteer browser instance (one
  browser, reused across jobs). Arabic fonts (Noto Sans Arabic) bundled.
  Runs in a dedicated worker container (separate ECS task), not in the API
  pods. Job types: invoice PDF, receipt PDF, credit note PDF, student
  statement PDF.

  **Invoice PDF template required fields**: TRN, legal entity nameEn/nameAr,
  student firstNameEn/lastNameEn/firstNameAr/lastNameAr, line items with description (En/Ar), amount, VAT
  rate, VAT amount, total net, total tax, total gross. Layout: English left
  column, Arabic right column. Rendering: Puppeteer with Noto Sans Arabic
  font.

#### 73. `apps/payment-service/src/services/localCopy.ts` (Create)

* **Type / Scope**: Event consumer for local data copies
* **Proposed Changes**: Handles events from profile-service and
  school-service. Upserts into local copy tables. Keyed by
  `(schoolId, sourceId)` with `sourceVersion`. Deduplicates via `InboxEvent`
  table.

  **Local copy table schemas:**

  | Table | Columns |
  | :--- | :--- |
  | `LocalStudent` | `id`, `schoolId`, `sourceId` (from studentId), `sourceVersion Int`, `firstNameEn`, `lastNameEn`, `firstNameAr`, `lastNameAr`, `classId`, `enrollmentStatus`, `updatedAt`. Key: `@@unique([schoolId, sourceId])` |
  | `LocalEnrolment` | `id`, `schoolId`, `sourceId`, `sourceVersion`, `studentId`, `classId`, `academicYearId`, `status`, `updatedAt`. Key: `@@unique([schoolId, sourceId])` |
  | `LocalGuardian` | `id`, `schoolId`, `sourceId`, `sourceVersion`, `studentId`, `phone`, `firstNameEn`, `lastNameEn`, `firstNameAr`, `lastNameAr`, `email?`, `relation`, `updatedAt`. Key: `@@unique([schoolId, sourceId])` |
  | `LocalClass` | `id`, `schoolId`, `sourceId`, `sourceVersion`, `name`, `section?`, `academicYearId`, `updatedAt`. Key: `@@unique([schoolId, sourceId])` |
  | `LocalAcademicYear` | `id`, `schoolId`, `sourceId`, `sourceVersion`, `name`, `startDate`, `endDate`, `isCurrent`, `updatedAt`. Key: `@@unique([schoolId, sourceId])` |
  | `LocalTerm` | `id`, `schoolId`, `sourceId`, `sourceVersion`, `academicYearId`, `name`, `startDate`, `endDate`, `sortOrder`, `updatedAt`. Key: `@@unique([schoolId, sourceId])` |
  | `LocalLegalEntity` | `id`, `sourceId`, `sourceVersion`, `nameEn`, `nameAr`, `trn`, `settlementAccount`, `address`, `updatedAt`. Key: `@@unique([sourceId])` |

#### 74. `apps/payment-service/src/services/reconciliation.ts` (Create)

* **Type / Scope**: pg-boss scheduled job
* **Proposed Changes**: Runs daily. Queries Stripe for payment intents
  created more than 2 hours ago that are not yet confirmed. Marks abandoned
  sessions. Flags any discrepancy between Stripe's records and the local
  ledger.

#### 75. `apps/payment-service/src/services/vatSettings.ts` (Create)

* **Type / Scope**: New service
* **Proposed Changes**:
  * `getEffectiveRate(taxCategory, date)` — returns the VAT rate effective
    on the given date.
  * `setRate(taxCategory, rate, effectiveFrom)` — sets a new rate for future
    dates. Cannot change past rates.
  * Seed data: ZERO_RATED 0% from day one, STANDARD 5% from day one.

#### 76. `apps/payment-service/src/controllers/paymentController.ts` (Rewrite)

* **Type / Scope**: Complete replacement
* **Proposed Changes**: New endpoints:
  * `POST /fee-items` — CRUD for fee items
  * `POST /fee-structures` — create fee structure with lines
  * `POST /fee-structures/:id/generate-charges` — generate charges for a term
  * `GET /students/:id/account` — student's ledger view (charges, payments,
    balance)
  * `POST /payments/cash` — record cash payment
  * `POST /payments/cheque` — record cheque
  * `POST /payments/transfer` — record bank transfer
  * `POST /payments/checkout` — create Stripe checkout session
  * `PATCH /cheques/:id/deposit` — mark deposited
  * `PATCH /cheques/:id/clear` — mark cleared
  * `PATCH /cheques/:id/bounce` — mark bounced
  * `PATCH /transfers/:id/confirm` — confirm bank transfer
  * `POST /discounts` — apply discount
  * `POST /withdrawals` — process withdrawal
  * `GET /invoices/:id/pdf` — download invoice PDF
  * `GET /receipts/:id/pdf` — download receipt PDF
  * `GET /reports/:type` — generate report
  * `POST /webhooks/stripe` — Stripe webhook (public, raw body)
  * All endpoints require permission checks except the webhook.

  **Permission mapping** (dot notation, consistent with existing
  `PERMISSIONS` object):

  | Endpoint | Permission |
  | :--- | :--- |
  | `POST /fee-items` | `fee.create` |
  | `GET /fee-items` | `fee.view` |
  | `POST /fee-structures` | `fee.create` |
  | `POST /fee-structures/:id/generate-charges` | `fee.collect` |
  | `GET /students/:id/account` | `fee.view` (staff) or `fee.view_own` (parent) |
  | `POST /payments/cash` | `fee.collect` |
  | `POST /payments/cheque` | `fee.collect` |
  | `POST /payments/transfer` | `fee.collect` |
  | `POST /payments/checkout` | `fee.pay` |
  | `PATCH /cheques/:id/*` | `fee.collect` |
  | `PATCH /transfers/:id/confirm` | `fee.collect` |
  | `POST /discounts` | `fee.discount` |
  | `POST /withdrawals` | `fee.withdraw` |
  | `GET /invoices/:id/pdf` | `fee.view` or `fee.view_own` |
  | `GET /receipts/:id/pdf` | `fee.view` or `fee.view_own` |
  | `GET /reports/:type` | `fee.report` |

#### 76a. Parent-scope middleware (New)

* **Proposed Changes**: For requests where the context token role is PARENT,
  look up the guardian's linked studentIds from the `LocalGuardian` table
  and restrict all fee/payment/attendance queries to those students. This is
  per-controller logic applied before the main query. The middleware is
  shared across payment-service and attendance-service parent endpoints.

#### 77. `apps/payment-service/src/routes/paymentRoutes.ts` (Rewrite)

* **Proposed Changes**: Register all new endpoints from item 76. Group by
  resource (fee-items, fee-structures, payments, cheques, transfers,
  discounts, withdrawals, invoices, receipts, reports, webhooks).

#### 78. `apps/payment-service/src/routes/internalRoutes.ts` (Create)

* **Type / Scope**: Internal event consumer route
* **Proposed Changes**: `POST /internal/events` — receives events from
  profile-service and school-service relays. Verified by service-subject
  token. Dispatches to `localCopy.ts`.

#### 79. `apps/payment-service/src/services/database.ts` (Modify)

* **Proposed Changes**: Apply the tenant extension. Classify models:
  all fee/payment models as scoped, `InvoiceCounter` as entity-scoped
  (filtered by `legalEntityId`), `VatSetting` as scoped (filtered by
  `schoolId`), `WebhookInbox` as global (scoped during processing), local
  copy tables as scoped.

#### 80. `apps/payment-service/src/app.ts` (Modify)

* **Proposed Changes**: Register context token middleware. Initialize pg-boss
  for the PDF worker, reconciliation job, and event consumer. Register the
  webhook route with raw body parsing and no auth (Stripe signature only).
  Remove the substring-match auth skip.

#### 81. `apps/payment-service/Dockerfile` (Modify)

* **Proposed Changes**: Add a multi-stage build for the API and a separate
  target for the PDF worker (includes Puppeteer and Arabic fonts).

#### 82. `apps/payment-service/package.json` (Modify)

* **Proposed Changes**: Add dependencies: `stripe`, `pg-boss`, `puppeteer`,
  `@aws-sdk/client-s3`, `@vidyalayaone/events`, `@vidyalayaone/context-token`,
  `@vidyalayaone/tenant-extension`. Move `razorpay` to an optional
  dependency. The Razorpay gateway file imports the SDK but is loaded only
  when the config flag enables it.

### school-frontend

#### 83. `apps/school-frontend/package.json` (Modify)

* **Proposed Changes**: Add dependencies: `react-i18next`, `i18next`,
  `i18next-browser-languagedetector`, `i18next-http-backend`.

#### 84. `apps/school-frontend/src/i18n/` (Create)

* **Type / Scope**: i18n configuration and translation files
* **Proposed Changes**:
  * `src/i18n/config.ts` — initialize i18next with English and Arabic,
    browser language detection, fallback to English.
  * `src/i18n/locales/en/common.json` — English strings.
  * `src/i18n/locales/ar/common.json` — Arabic strings.
  * Additional namespace files as needed (fees, admissions, attendance).

#### 85. `apps/school-frontend/src/App.tsx` (Modify)

* **Proposed Changes**: Wrap the app in the i18n provider. Add RTL support
  (set `dir="rtl"` on `<html>` when Arabic is selected). Add a `/parent`
  route tree with its own layout.

#### 86. `apps/school-frontend/src/api/mockFeesAPI.ts` (Delete)

* **Proposed Changes**: Remove. Replaced by real API calls to
  payment-service.

#### 87. `apps/school-frontend/src/api/mockAdmissionAPI.ts` (Delete)

* **Proposed Changes**: Remove. The admission dashboard stats will call real
  endpoints.

#### 88. `apps/school-frontend/src/api/mockAdmissionApplicationAPI.ts` (Delete)

* **Proposed Changes**: Remove. Already partially replaced by real API calls.

#### 88a. `apps/school-frontend/src/api/mockAPI.ts` (Delete)

* **Proposed Changes**: Remove. General mock data file replaced by real API
  calls.

#### 88b. `apps/school-frontend/src/api/mockStudentsAPI.ts` (Delete)

* **Proposed Changes**: Remove. Student data now comes from real API calls
  to profile-service.

#### 89. `apps/school-frontend/src/api/exams.ts` (No change)

* **Proposed Changes**: Leave as mock. Exams are out of scope.

#### 90. `apps/school-frontend/src/api/feesAPI.ts` (Create)

* **Type / Scope**: Real API client for payment-service
* **Proposed Changes**: Functions for all fee endpoints: fee items,
  structures, charges, payments, cheques, transfers, discounts,
  withdrawals, invoices, receipts, reports.

#### 91. `apps/school-frontend/src/pages/fees/FeesPage.tsx` (Modify)

* **Proposed Changes**: Replace mock data with calls to `feesAPI.ts`.
  Restructure to show: fee structure management, charge generation,
  student account view, payment recording, cheque tracking, reports.
  All text through i18n keys.

#### 92. `apps/school-frontend/src/pages/fees/components/` — all 6 files (Modify)

* **Proposed Changes**: Update `FeeDetailsTable.tsx`, `FeeStructureForm.tsx`,
  `FeeStructureTable.tsx`, `FeeSubmissionForm.tsx`, `PDFExport.tsx`,
  `StudentFeesList.tsx` to use real API data, i18n keys, and the new data
  model (charges, allocations, ledger view instead of flat paidAmount /
  balanceDue).

#### 93. `apps/school-frontend/src/pages/parent/` (Create)

* **Type / Scope**: Parent portal pages
* **Proposed Changes**:
  * `ParentLoginPage.tsx` — phone + OTP login form.
  * `ParentDashboard.tsx` — list of children, outstanding dues per child.
  * `ParentStudentDuesPage.tsx` — detailed dues for one child, broken down
    by term and fee item. "Pay now" button.
  * `ParentPaymentHistoryPage.tsx` — receipts and payment history.
  * `ParentAttendancePage.tsx` — attendance summary for one child.
  * `ParentLayout.tsx` — layout with language toggle, RTL support.
    Notification bell is deferred until the notification service is built.

#### 94. `apps/school-frontend/src/pages/admission/AdmissionPage.tsx` (Modify)

* **Proposed Changes**: Replace mock dashboard stats with real API calls.
  Show application counts by status.

#### 95. `apps/school-frontend/src/pages/admission/ApplicationDetailPage.tsx` (Modify)

* **Proposed Changes**: Show the ACCEPTING / PROVISIONING_FAILED states in
  the UI. Add a retry button for failed provisioning. Poll for status
  changes (accept returns 202).

#### 96. `apps/school-frontend/src/pages/admission/PublicApplicationPage.tsx` (Modify)

* **Proposed Changes**: Update document type dropdown from Indian to UAE
  types. Add Arabic name fields. Add file upload (S3 pre-signed URL).

#### 97. `apps/school-frontend/src/pages/academic-calendar/AcademicCalendarPage.tsx` (Modify)

* **Proposed Changes**: Connect to school-service's new academic year and
  term endpoints. Replace hardcoded year display. Allow creating years
  and terms.

#### 98. `apps/school-frontend/src/store/authStore.ts` (Modify)

* **Proposed Changes**: Handle the PARENT role. Store schoolId from the JWT.
  Add parent-specific state (selected child).

#### 99. `apps/school-frontend/src/components/layout/Sidebar.tsx` (Modify)

* **Proposed Changes**: Show different navigation for PARENT role (dues,
  payments, attendance only). Add language toggle (EN/AR).

#### 100. `apps/school-frontend/src/config/navigation.ts` (Modify)

* **Proposed Changes**: Add parent navigation items. Add fee management
  items for staff.

#### 101. All existing page components that use hardcoded strings (Modify)

* **Proposed Changes**: Wrap all user-facing strings in `t()` calls from
  react-i18next. This covers approximately 40 page and component files.
  A lint rule (`eslint-plugin-i18next`) rejects raw strings
  in JSX going forward.

### platform-frontend

#### 102. `apps/platform-frontend/` (No change, leave dormant)

* **Proposed Changes**: No modifications. The platform-frontend sign-up
  flow and subscription billing are deferred. The app stays in the
  repository but is not deployed.

### Infrastructure and CI

#### 103. `k8s-manifests/` (Delete or archive)

* **Proposed Changes**: Remove or move to an `archive/` directory. These
  target GKE and are not used. Replaced by AWS deployment configuration.

#### 104. `infra/` (Create)

* **Type / Scope**: AWS infrastructure
* **Proposed Changes**: Create infrastructure-as-code (CDK, TypeScript):
  * RDS Multi-AZ Postgres instance with 5 databases
  * RDS Proxy configuration
  * S3 bucket for documents and PDFs
  * Secrets Manager entries (Ed25519 key pair, Stripe keys, DB credentials,
    Twilio keys)
  * ECS task definitions (one per service + PDF worker)
  * ALB with HTTPS termination
  * CloudFront distribution for the frontend
  * Route 53 DNS with subdomain-per-branch pattern
  * Security groups and VPC configuration

#### 105. `.github/workflows/payment-service-cicd.yml` (Create)

* **Type / Scope**: CI/CD pipeline
* **Proposed Changes**: Add CI workflow for payment-service (build, lint,
  test, Prisma generate, Docker build, push to ECR). The existing services
  all have CI workflows; payment-service does not.

#### 106. `.github/workflows/` — all 7 existing workflows (Modify)

* **Proposed Changes**: Update deployment targets from GKE to ECS.
  Update Docker registry from GCR to ECR. Add the `packages/events`,
  `packages/context-token`, and `packages/tenant-extension` packages to
  the build matrix.

#### 107. All 6 service Dockerfiles (Modify)

* **Proposed Changes**: Standardize multi-stage builds. Ensure pnpm workspace
  dependencies (`packages/*`) are copied correctly. Remove any GCS or
  `vidyalayaone.com` hardcoding. Add health check endpoints.

### Seed data and migrations

#### 108. `apps/auth-service/prisma/seed.ts` (Create or Modify)

* **Proposed Changes**: Seed the PARENT role with permissions:
  `view_own_fees`, `pay_fees`, `view_own_attendance`, `view_own_children`.
  Seed UAE-specific roles if needed.

#### 109. `apps/school-service/prisma/seed.ts` (Create)

* **Proposed Changes**: Seed a default subject template for common UAE
  curricula (optional, used during school onboarding). Seed default school
  settings (timezone: Asia/Dubai, currency: AED, weekendDays: [5, 6]).

#### 110. `apps/payment-service/prisma/seed.ts` (Create)

* **Proposed Changes**: Seed default VAT settings (ZERO_RATED 0%,
  STANDARD 5%, effectiveFrom: system start date). Seed sample fee items
  for a UAE school template (tuition, transport, books, uniform,
  registration, activity fees).

### Testing

#### 111. Test files for all new packages (Create)

* **Proposed Changes**:
  * `packages/events/__tests__/` — schema validation tests for each event
    type.
  * `packages/context-token/__tests__/` — mint, verify, expired token,
    wrong audience tests.
  * `packages/tenant-extension/__tests__/` — scoped query injection,
    fail-closed on missing context, `runAsSchool`, `runAsSystem` tests.

#### 112. Test files for payment-service (Create)

* **Proposed Changes**:
  * Unit tests for each service: `payment.test.ts`, `feeStructure.test.ts`,
    `discount.test.ts`, `invoice.test.ts`, `withdrawal.test.ts`,
    `vatSettings.test.ts`, `reports.test.ts`.
  * Integration tests: charge generation → payment → allocation → receipt
    end-to-end. Cheque lifecycle. Stripe webhook processing.
  * Gateway tests: Stripe implementation test, Razorpay implementation test
    (even though disabled; the tests verify the interface contract).

#### 113. Cross-tenant isolation tests (Create)

* **Proposed Changes**: Integration tests that verify a request scoped to
  school A cannot read or write data belonging to school B. Run against
  every service endpoint. These run in CI.

#### 114. Parent scope tests (Create)

* **Proposed Changes**: Integration tests that verify a parent can only see
  their own children's data. Test with two parents, two students, verify
  no cross-read.

### Verification Plan

* **Build**: `pnpm run build` across all packages and services.
* **Unit Tests**: `pnpm run test` in each package and service.
* **Static Analysis & Linting**:
  * ESLint with the i18n raw-string rule.
  * Lint rule restricting `systemPrisma` / `runAsSystem` imports.
  * CI test that every Prisma model is classified (scoped/global/entity).
* **Integration Tests**: End-to-end tests covering each CUJ:
  1. Fee structure creation → charge generation → student sees dues
  2. Cash payment → allocation → receipt → balance update
  3. Cheque lifecycle (received → deposited → cleared; received → bounced)
  4. Stripe checkout → webhook → allocation → receipt
  5. Admission accept → provisioning → parent login → dues visible
  6. Discount + withdrawal → credit note
* **Cross-Tenant**: School A/B isolation tests on every endpoint.
* **Parent Scope**: Parent A cannot see Parent B's children.
* **Security**: No identity headers pass through the gateway. Context tokens
  expire. Service tokens verify audience. Rate limiting works behind ALB.

---

*Drafted with EGM*
