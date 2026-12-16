# VidyalayaOne for UAE Schools: Fees, Admissions and Parent Portal on the Existing Microservices

* **Author:** asifhameedn1
* **Date:** 2026-12-16

## Overview

VidyalayaOne is an existing school management system. It is a pnpm monorepo
with five Node.js/Express/Prisma services (auth, profile, school, attendance,
payment), an API gateway and React frontends. It is archived and was built for
Indian schools. This brief turns it into the system a new school in the UAE
will run on from its first day.

The school is in Abu Dhabi, regulated by ADEK. It has no existing data. Day
one must cover fee collection, admissions, attendance and a parent login.
Exams and timetable come later. A second branch may open later. Each branch is
a separate school record (`schoolId`) with its own students, fee structures,
staff, reports and parent logins. The platform operator and the school are the
same legal entity, so online fee payments settle into the platform's own
account.

The microservice architecture stays: each service keeps its own PostgreSQL
database. The system is deployed on AWS in the UAE region (me-central-1).

**Success measure:** the school runs entirely on this system with no paper or
spreadsheet workaround.

What is added:

* **Fees, built from scratch inside `payment-service`:**
  * fee structures per class and term, and a charge per student;
  * partial payments, discounts and overdue tracking;
  * cash, cheques (including post-dated cheques), bank transfer, and card
    payments through Stripe;
  * VAT-inclusive pricing (tuition zero-rated at 0% under ADEK, non-tuition
    items such as uniforms, books, transport, trips and registration at 5%),
    with tax rules and invoice settings configured in the database.

  Stripe is the only gateway switched on. The Razorpay code stays as a second
  implementation of the same gateway interface, built but disabled.
* **Admissions finished,** and parents get their own login to see and pay fees.
* **English and Arabic** in the interface.
* **Platform subscription billing** (a school paying itself for a plan) **is
  deferred.** New branches are added by an admin script or admin screen. The
  `platform-frontend` sign-up flow and subscription tables are removed or
  left dormant. Selling the platform to other schools is a later phase.

## Analysis

### What the current code actually provides

Seven reviewers, none of whom saw the earlier discussion, read the repository
twice: once on 2026-12-15 against an earlier single-application concept, and
once on 2026-12-16 against this microservice version. The security items were
checked against the code by hand.

* **Working today:** login and OTP, roles, students, teachers, guardians,
  classes, sections, subjects and attendance.
* **Fees are new work.** `payment-service` records a school paying the platform
  for a subscription plan. Its webhook upgrades the school's plan
  (`webhook.ts`). The code is tied to Razorpay and Indian rupees, no frontend
  calls it, Kubernetes never deployed it, and there is no production Dockerfile
  or CI workflow for it. The fees pages read from `mockFeesAPI.ts`.
* **Admissions is mostly wired up.** Public application, staff entry, the
  application list and accept/reject call real endpoints. What remains:
  * The dashboard stats and form dropdowns are still mocks.
  * Accepting an application creates the login over HTTP and sends the email
    before the student record is saved, so a failure leaves an orphan login.
    The code only logs "manual cleanup".
  * The temporary password comes from `Math.random`.
  * The academic year is hardcoded to `'2025-26'` in about 15 files, including
    the attendance pages.
  * Both frontends send no file data for documents. Documents are saved with
    `url: ''`, so files are silently lost. A separate multipart upload exists
    (`documents/uploadDocument.ts`) and uses Google Cloud Storage
    (`services/storage.ts`), not Cloudinary.
* **Indian assumptions run through the data model:** Aadhaar, PAN and caste
  certificate document types, `category` and `religion` fields, INR, paise and
  "UPI". The UAE needs Emirates ID, passport, residence visa and an attested
  transfer certificate. Use bank transfer, or Aani if an instant-payment rail
  is wanted.
* **There is no academic calendar.** The academic year is a text label such as
  `"2025-26"`, with no dates and no terms.
* **There is no parent identity.** The code has no parent role, no link from a
  guardian to a login, and no OTP purpose for login.
* **There is no i18n.** No translation library and no right-to-left layout
  support.

### Security problems that block a parent login

These must be fixed before any parent can log in.

**The gateway is open by default.** This is the root cause of most other holes.
Auth, school and profile services all have `isProtected: false` in
`serviceRegistry.ts`, and the catch-all in `app.ts` proxies every unlisted
route without a login check. One change — deny by default and list public
routes explicitly — closes most of the following:

1. **Anyone can reassign themselves to any branch.** The route
   `/update-admin-with-schoolId` in auth-service has no auth. The gateway
   lists a different name (`/update-admin-with-subdomain`) as protected, so
   the real route falls to the unprotected catch-all. Once `schoolId` is in
   the token, an attacker can move their account to any branch and get a
   valid token for it.
2. **Anyone can change a school's plan.** `PATCH /:schoolId/plan` in
   school-service has no auth and the catch-all for school routes is public.
3. **Permission checks do nothing.** `hasPermission` is `async`, but 18
   controllers (not 15, as the first review stated: 14 in profile, 3 in
   school, 1 in attendance) call it without `await`. A Promise always counts
   as true. Seven of eight attendance endpoints have no permission check at
   all.
4. **Services trust headers the client can set.** The gateway does not remove
   `x-user-*`, `x-school-id`, `x-context` or `x-subdomain` headers the
   client sends. On the platform host and on webhook paths, a client-sent
   `x-school-id` passes through. Outside production (`NODE_ENV !==
   'production'`), `x-context` and `x-subdomain` are also accepted from the
   client, and a missing or misspelt `NODE_ENV` on AWS would open every
   tenant.
5. **Services never see the token.** Only the gateway, auth and school have
   `jsonwebtoken`. Services check identity from headers the gateway set, so
   "each service checks `schoolId` again" would compare one gateway header
   with another. Tokens use a shared HS256 secret, so giving it to every
   service would let every service mint tokens.
6. **The token has no `schoolId`.** A token for branch A works on branch B.
   The login token carries `{id, roleId, roleName, permissions}` with no
   `schoolId`.
7. **Internal calls have no real authentication.** Auth and profile internal
   routes are mounted at `/api/v1/internal`, which the gateway cannot reach
   directly. However they are reachable from any pod in the cluster, as
   services are ClusterIP with no NetworkPolicy. The receivers check
   `X-Internal-Request: true` (not `X-Internal-Call` as the first brief
   stated). School-service internal handlers check nothing.
8. **The gateway logs the token-signing secret on every authenticated
   request** (`authMiddleware.ts`, line 6). A second log in
   `fetchUserBasedOnContext.ts:26` prints the full user row including
   `passwordHash` on every school-context login.
9. **`resolveSchool` skips school resolution for any path containing
   `/webhook`.** `payment-service/app.ts` also uses substring matches for auth
   skipping and raw-body parsing.
10. **The refresh token reloads nothing.** `refreshToken.ts:120-125` copies
    claims from the old refresh token, not the database, so stale permissions
    and a missing `schoolId` survive a refresh. The password-reset token is
    signed with the access secret, and the gateway does not check token type,
    so a reset token passes gateway authentication.
11. **The gateway rate limiter throttles the whole school.**
    `app.ts:45-54` allows 100 requests per 15 minutes per IP with an
    in-memory store. `trust proxy` is never set, so behind an ALB everyone
    shares one bucket.
12. **OTP is not secure.** OTPs come from `Math.random`, are stored in
    plaintext, and have no attempt counter. SMS goes through Fast2SMS, an
    Indian provider.
13. **Fixing the await breaks an internal call.** school-service
    `getSectionStudents.ts:69-84` calls profile `/schools/students` without
    `x-user-*` headers. It works today only because the missing `await` skips
    the permission check. Other internal calls are already broken: a GET route
    that does not exist, an internal section route that does not exist, and
    attendance's external service client calls a path that does not exist.
    Fix these in the same change as the permission fix.

**Resolution: one verified context.** The gateway verifies the user's token,
strips all identity headers, and mints a short-lived (about 60 seconds)
context token carrying user, role, permissions, `schoolId`, `requestId` and a
target-service audience, signed asymmetrically (EdDSA or RS256). One shared
middleware in every service verifies it with a cached public key and writes it
into AsyncLocalStorage. Permissions, the tenant extension and the logger all
read from there. Internal calls between services use a service-subject token
signed with the same key. This one mechanism covers header trust, per-service
verification, internal authentication and request tracing.

### Consistency across services

Each service has its own database, so a change that spans services cannot be
one transaction. Two flows need this handled.

**Accepting an admission** writes to auth (the parent and student logins),
profile (the student, enrolment and guardian) and, once fees exist,
`payment-service` (the first charges). The current code has additional
problems:

* `Student.userId` defaults to a random UUID, so every pending application
  already has a fake login ID.
* The username is globally unique with a 3-digit random suffix, so a collision
  silently creates a new user.
* The email is sent before the profile transaction, and a failure leaves an
  orphan login.

Use a **transactional outbox** in profile-service:

* States: `PENDING` (application) → `ACCEPTING` → `ACTIVE`, plus
  `PROVISIONING_FAILED` with a staff retry screen, plus `REJECTED`. (The
  current `PENDING` means "application not yet decided"; `ACCEPTING` is new.)
* Profile saves the student as `ACCEPTING` and an outbox row in one
  transaction. Accept returns 202 and the UI polls for the status.
* A relay in profile calls auth's internal endpoint. Auth creates the user
  keyed on (`schoolId`, `studentId`), issues credentials itself (preferably an
  invite or OTP activation link, not a plaintext password), and is retry-safe
  by that key.
* Profile writes the `userId`, sets `ACTIVE`, and emits events that
  payment-service and other consumers pick up.
* If auth rejects (validation failure, duplicate), the student stays in
  `PROVISIONING_FAILED` and staff can retry or cancel.
* No secrets sit in outbox rows. Auth handles its own credentials and email.

**Event transport: outbox with push relay.** pg-boss runs inside each service
for its own scheduled jobs but cannot cross databases. For integration events,
each producer service runs a **relay** (a pg-boss recurring job) that reads its
own outbox table and pushes events to each consumer's authenticated
`/internal/events` endpoint. The relay uses `SELECT ... FOR UPDATE SKIP
LOCKED` to avoid contention when multiple replicas run. It retries with
exponential backoff. After a configurable number of failures, the event moves
to a dead-letter state and an alert fires. Relays run inside the API process
using pg-boss `schedule()`, which guarantees exactly one execution across
replicas. A saga is not needed: no current flow requires undoing a committed
change in another service. If a consumer is down, events queue in the outbox
and deliver when it recovers.

Events use a shared contract in a `packages/events`
package with zod schemas. Envelope fields: `eventId`, `type`, `version`,
`schoolId`, `aggregateType`, `aggregateId`, `aggregateSeq`, `occurredAt`,
`requestId`, `payload`. Consumers deduplicate by `UNIQUE(consumer, eventId)` in
the same transaction as the state change. Ordering is per-aggregate using
sequence numbers. Events that refer to a parent record not yet seen are parked,
not dropped.

Day-one events: `StudentAdmissionAccepted`, `UserProvisioned`,
`UserProvisioningFailed`, `StudentEnrolled`, `EnrolmentChanged`,
`StudentWithdrawn`, `GuardianUpserted`, `ClassUpserted`,
`AcademicYearUpserted`, `TermUpserted`, `LegalEntityUpdated`.

**Creating charges** needs enrolment, class, academic year and term data, which
live in profile and school. `payment-service` keeps a local copy of only what
it needs, updated from those services' events:

* students and their enrolment and class;
* fee-structure lines already carry the term and due date;
* guardians, for parent statements.

The copy is keyed by (`schoolId`, `sourceId`) with a `sourceVersion`.
Bulk term invoicing checks the copy's lag and refuses to run if it is too far
behind. A late withdrawal produces an automatic credit note. Backfill replays
events from cursor 0 or uses a paginated snapshot endpoint, using the same code
path as live sync.

A self-check flags enrolled students who have no current-term charges. This
catches events that arrived before a fee structure existed; those events are
parked, not dropped.

### Fees and payments in one service

Fees live inside `payment-service`, so fees and payments share one database:

* Recording a payment and matching it to unpaid charges happen in one
  transaction.
* So do taking the receipt number and reversing a bounced cheque.

A crash cannot leave a parent who has paid but still shows as overdue.

`payment-service` holds:

* fee items, fee structures and discounts;
* charges, payments and allocations;
* cheque and bank-transfer states;
* receipts, tax invoices, credit notes, invoice numbering and VAT settings;
* the gateway interface with its Stripe and Razorpay implementations;
* the webhook inbox.

Its current tables (`SchoolPayment`, `ReceiptLog`, `PaymentWebhook`) were built
for subscription billing and hold no real data. The fee schema starts from a
fresh first migration.

What carries over from the existing code is a set of patterns:

* timing-safe signature checks;
* capturing the raw request body for webhook verification;
* saving each webhook before processing it (`PaymentWebhook` columns are a
  usable inbox pattern).

These defects must not carry over:

* Refunds do not check whether the payment is PAID, partial refunds are not
  added up, and the refund receipt is discarded.
* The verify endpoint sets FAILED by order ID regardless of current status, so
  any logged-in user can flip a PAID order to FAILED with a bogus signature.
* The webhook duplicate check finds the duplicate but processes it again anyway.
  Signature checking runs before the save, so bad deliveries are never recorded.
* `createOrder` takes `amount` and `schoolId` from the client.
* Receipt numbers are `RCP_<timestamp>`, which can collide and are not
  sequential.
* Payment endpoints have no permission checks.

### Design choices for the fees module

**Balances come from a ledger, not stored numbers.** The mock data stores
`paidAmount` and `balanceDue` as editable numbers, which drift once there are
partial payments, discounts, bounced cheques and refunds. Instead:

* Every money event is a new row that is never changed: charges, payments,
  allocations (which charge a payment paid off), reversals and credit notes.
* Balances and overdue status are calculated from those rows.

Any balance can be recalculated for any past date.

**Each payment method has its own lifecycle, and all post to the same ledger.**

* **Post-dated cheque:** received, then deposited, then cleared or bounced. It
  can also be replaced or cancelled.
  * Only clearing posts to the ledger.
  * Handing over a cheque produces an acknowledgement.
  * A bounce reverses the payment and can add a bounce fee set by the school.
* **Bank transfer:** stays pending until staff confirm it with a reference
  number and proof.
* **Card (Stripe):** final once Stripe confirms the charge.

**VAT is configurable, but issued invoices never change.**

* The entity is assumed to be VAT-registered (confirm with a tax adviser).
* Prices are VAT-inclusive. Tuition is zero-rated (0%) under ADEK.
  Non-tuition items (uniforms, books, transport, trips, registration) are at
  5%.
* Tax rates have start dates and can be changed only for future dates.
* Each invoice line saves the rate, tax category, net amount, tax amount, TRN
  and rule version used.
* Invoice numbers have no gaps. They come from a counter row locked inside the
  issuing transaction.
* Corrections are made only through credit notes.
* The invoice is stored as data, and the PDF is drawn from it. This leaves room
  for UAE e-invoicing later.
* Charge and allocation lines carry net and tax amounts from the start, before
  the tax adviser confirms the rates. The rates can be adjusted for future
  dates once confirmed.

**Invoice numbering lives in `payment-service`.** School-service owns
`LegalEntity` reference data (TRN, legal names in English and Arabic,
settlement account). Payment-service owns
`InvoiceCounter(legalEntityId, documentType, series, fiscalYear)` and
snapshots the legal-entity values on each invoice. The counter is locked with
an explicitly scoped `FOR UPDATE` inside a minimal transaction, with PDFs
rendered after commit.

**Fee setup is data run through a fixed process, not a rules engine.**

* A fee structure is keyed by school, academic year and class. Each line has a
  term, a due date and a tax category.
* Charges are generated from enrolment and the fee structure.
* Discounts are a fixed set of types: a percentage or a fixed amount per fee
  item. A manual adjustment handles anything else.
* A UAE starting template lets a new year be set up by copying the last one.

**Amounts use the smallest currency unit.** Store fils for AED, together with
the currency code and its number of decimal places. The Kuwaiti dinar,
Bahraini dinar and Omani rial use 3 decimal places.

**Money moves happen exactly once.**

* The server works out the amount to pay; the browser does not send it.
* Allocating a payment locks that student's account.
* Overpayment is kept as credit.
* Every request that moves money carries an idempotency key.
* Webhooks are saved once per provider and event ID.
* A scheduled job checks Stripe for payments that were started but never
  confirmed.
* Idempotency keys, account locking and credit handling apply to offline
  payments (stage 5) as well as online payments (stage 6).

**One gateway interface, two implementations.**

* The interface creates a payment intent and turns each provider webhook into
  a standard event. It includes a refund operation. Provider payloads are
  stored as JSON.
* Stripe is switched on (hosted Checkout to reduce PCI scope).
* Razorpay is rewritten against the same interface and switched off. Its
  existing code handles subscription billing in rupees, not fees, so this
  rewrite is real work.
* A config flag per legal entity enables a gateway. Stripe credentials and
  settlement terms belong to the legal entity.
* Both implementations need their own tests. Keeping the dormant Razorpay
  tests in sync has an ongoing cost.
* Only the active webhook route is registered; the disabled gateway's route
  returns 404.

**Webhooks are unscoped on arrival and scoped when processed.** A webhook
arrives on one exact public route with all identity headers stripped; the
Stripe signature is the authentication. An inbox write through the system
client deduplicates by (provider, eventId). Processing looks up the school
from payment-service's own session or payment-intent row and runs inside the
tenant scope.

### Branch isolation and per-school uniqueness

All branches share each service's database, so every query must filter by
`schoolId`. In each service, resolve the school once per request from the
verified context token and write it into AsyncLocalStorage. A Prisma extension
(`Prisma.defineExtension` with generic `$allModels` hooks, `@prisma/client`
^6.10 as a peer dependency) adds the `schoolId` filter, injects it on create,
createMany and upsert, and fails closed when there is no context.

Each service classifies its models into scoped (filtered by `schoolId`), global
(no filter), or entity-scoped (filtered by `legalEntityId`). A CI test fails
on any model not classified. Raw SQL is banned or routed through a reviewed
helper.

For code without a request context (outbox relays, event consumers, pg-boss
jobs, webhooks, backfill, Stripe reconciliation): provide `runAsSchool(id, fn)`
that sets the context, and an audited `runAsSystem(reason, fn)` or a separate
`systemPrisma` client with imports restricted by a lint rule. Jobs take
`schoolId` from the payload and loop one school at a time for batches.

Tables that currently lack `schoolId` and need it:

* `Section` (school-service);
* `StudentGuardian` and `Document` (profile-service);
* `Otp` and `RefreshToken` (auth-service);
* `User.schoolId` is nullable.

Unique rules that must become per-school:

* `School.name` is unique across all schools.
* `Subject.name` and `Subject.code` are unique, and `Subject` has no
  `schoolId`.
* `User.username` is unique across all schools. With per-school uniqueness,
  login must know the school first. For parents, login is by phone OTP with
  `UNIQUE(schoolId, phone)`.
* `@@unique([schoolId, username])` with a nullable `schoolId` needs
  `NULLS NOT DISTINCT` (Postgres 15+) or a separate platform-user table.
* The "global subjects" feature (`createGlobalSubjects`) conflicts with
  `Subject` becoming per-school.

**A legal entity above the school.** `LegalEntity` in school-service holds
TRN, legal names in English and Arabic, and settlement account. Each `School`
points to it. Payment-service keeps a versioned copy updated through events
and refuses to issue invoices while the copy is behind.

### Bilingual by default

Add the translation library and right-to-left layout support before building
any new page. A lint rule rejects hard-coded interface text. Only data that
parents see or that has legal weight is stored in both languages: school name,
fee item names and invoice lines.

Render PDFs from HTML with Arabic fonts bundled, because many PDF libraries
draw Arabic incorrectly. The current receipt code starts a new headless browser
for every receipt. Invoicing every student at term start would run the server
out of memory. Use one shared browser instance and a job queue, run in a
dedicated worker container rather than inside API pods.

### Costs that are easy to miss

* **Card fees will cost far more than hosting.** As an illustration, AED 60M a
  year collected by card at 2.5–3% is about AED 1.5–1.8M in fees. Large
  term payments can also cause Stripe to hold back part of the payout. The
  school must decide whether to absorb card fees, pass them on, or steer large
  payments to bank transfer.
* **Outside dependencies take time.** Start these in week one:
  * Stripe UAE onboarding: KYC, AED settlement and reserve terms.
  * SMS sender-ID registration with the TDRA (replace Fast2SMS with a UAE
    provider).
  * A tax adviser to confirm VAT registration and treatment per fee item.
  * Translators.
  * Confirming that each third-party service can store data in the UAE.
* **Infrastructure is a rebuild, not a move.** The Kubernetes manifests target
  Google Kubernetes Engine. `vidyalayaone.com` is hardcoded, receipts are
  written to local disk, and documents use Google Cloud Storage. Keeping six
  deployments points to EKS or several ECS services. The services can share
  one RDS instance with a separate database each, to limit cost. Budget the
  connection pool: five services, two replicas each, plus pg-boss and relay
  pools. Add RDS Proxy or PgBouncer and Multi-AZ. Files go to S3 and secrets
  to Secrets Manager. Each scheduled job must run once, not once per copy of
  the service: use pg-boss `schedule()`.
* **Gateway dependency on school-service.** `resolveSchool` calls school-service
  on every request, making it a single point of failure. Cache the
  subdomain-to-school mapping with a TTL and invalidate it on a school event.
* **The shared error handler drops production errors.** `errorHandler.ts`
  logs only in development. Every production 500 is silent. Fix with a
  structured logger using `requestId`, `schoolId` and `userId` from
  AsyncLocalStorage.

## Goals vs. Non-Goals

* **In-Scope Goals:**
  * Keep the five services and the API gateway, each service with its own
    database.
  * Security: deny-by-default gateway; verified context token carrying
    `schoolId`; header stripping; internal routes on a private network path
    with signed service tokens; `hasPermission` made synchronous plus the 18
    un-awaited call sites and the 7 missing attendance checks fixed; broken
    internal calls fixed; the signing secret and password hash no longer
    logged; refresh reloaded from the database; reset tokens on a separate
    secret; rate limiting keyed by user; OTP hardened.
  * A transactional outbox and event delivery between services, with a shared
    event contract (`packages/events`). Used by admission accept, and to keep
    `payment-service`'s local copy up to date.
  * Branch isolation enforced in each service through a shared Prisma
    extension, with `schoolId` added to tables that lack it, unique rules
    scoped per school, and fail-closed system-scope APIs.
  * Academic year and term records with real dates, set per school, in
    school-service.
  * A `LegalEntity` record in school-service (TRN, legal names, settlement
    account), with invoice numbering owned by payment-service.
  * Fees inside `payment-service`, starting from a fresh schema:
    * fee items, fee structures per class and term, and charge generation;
    * discounts, overdue tracking, withdrawal and offline refunds;
    * a ledger with allocations;
    * cash, cheque and post-dated cheque, and bank-transfer payments;
    * idempotency keys, account locking and credit handling;
    * receipts, tax invoices and credit notes, with VAT-inclusive pricing and
      DB-configurable rates;
    * an audit log;
    * day-one reports: collections by day and payment method, ageing, the
      post-dated cheque register, a VAT summary and a discount register;
    * a PDF job queue in a dedicated worker container.
  * A gateway interface:
    * Stripe (hosted Checkout) switched on, with refunds;
    * Razorpay rewritten against the interface and switched off;
    * a webhook inbox, idempotency and a reconciliation job.
  * Admissions finished:
    * outbox-driven accept with `ACCEPTING` / `ACTIVE` /
      `PROVISIONING_FAILED` states;
    * auth creates credentials itself;
    * documents stored in S3;
    * UAE document types;
    * real stats.
  * Parent identity: a PARENT role, guardian-to-user link, `Guardian.schoolId`,
    `UNIQUE(schoolId, phone)`, and an OTP `login` purpose.
  * A parent login (phone OTP) inside the school frontend, showing dues and
    receipts and allowing online payment. "Only my children" checks enforced
    centrally.
  * The existing attendance service, with the security fixes, the
    academic-year sweep (string to ID), i18n and 7 missing permission checks.
  * English and Arabic with right-to-left layout. Parent-facing screens,
    invoices, receipts and notifications are fully translated.
  * Deployment on AWS me-central-1. Remove GKE manifests, hardcoded domain and
    GCS references. Add production Dockerfile and CI for payment-service.
  * Structured logging with `requestId`, `schoolId` and `userId` across all
    services. The error handler always logs in production.
  * Notifications: bilingual email and SMS templates (provider and owning
    service to be decided).
* **Out-of-Scope Non-Goals:**
  * Exams and grading, and the timetable (later).
  * Platform subscription billing and the `platform-frontend` sign-up flow
    (deferred; branches are added by script or admin screen).
  * Selling the platform to other schools (later phase).
  * Combined reports across branches, and one parent account across branches.
    A parent with children in two branches has two accounts, two statements
    and two receipts. Sibling discounts across branches are not possible.
  * Importing bank statements; transfers are matched by hand for now.
  * Connecting to UAE e-invoicing. The data model leaves room for it.
  * Exports to accounting software beyond CSV.
  * Automated post-dated cheque reminders. Version 1 is a manual "maturing
    this week" list.
  * Razorpay payments in production.
  * Postgres row-level security (optional second layer, not day one).

## Alternatives Weighed

* **Merge everything into one backend application and one database.**
  Considered and then rejected by the author. The author first chose it as
  simpler to maintain, then reversed the decision to keep the microservice
  approach and the existing service boundaries. As a result, admission accept
  and charge creation need an outbox and local data copies instead of database
  transactions. The security fixes also need explicit header and
  internal-call handling.
* **One database per school (per branch).** Rejected by the author in favour of
  separating branches by `schoolId` within each service's database.
* **A separate fee service apart from `payment-service`.** Rejected by the
  author. Fees and payments share one database so a payment and the charges it
  pays off are saved in one transaction.
* **Reuse `payment-service`'s existing tables for fees.** Rejected. They record
  subscription billing, have the defects listed above, and hold no data. The
  fee schema starts fresh.
* **Online payments through Razorpay.** Rejected for the UAE. Stripe is the
  active gateway, and Razorpay stays as a disabled second implementation.
* **Stripe only, with no Razorpay implementation.** Recommended by six of the
  seven reviewers. Rejected by the author, who wants Razorpay kept as a
  second gateway.
* **Calling profile and school services on every charge calculation.**
  Rejected. Bulk term invoicing would make hundreds of calls and would fail
  when profile is down. `payment-service` keeps an event-fed local copy.
* **Parent portal as a third frontend app.** Rejected. It goes inside
  `school-frontend` under a parent route.
* **LegalEntity only in payment-service.** Raised by the reviewers as a
  simpler alternative (every field is used only for invoicing and group
  reporting is a non-goal). Not adopted; the split keeps school-service as
  the reference-data owner.
* **Shared secret plus network isolation instead of a context token.** Raised
  by the reviewers as a cheaper alternative. Not adopted; it does not meet the
  "each service checks again" requirement.

## Key Decisions & Staging for Next Steps

**Decisions settled during ideation**

* Target is Abu Dhabi, regulated by ADEK. Starting with one new school that
  has no data. Later branches are separate schools by `schoolId`.
* Keep the microservices and the API gateway, each service with its own
  PostgreSQL database, on AWS in the UAE region.
* Fees live inside `payment-service` (name kept), with fees and payments in one
  database.
* Stripe is the only active gateway. Razorpay is kept as a disabled second
  implementation.
* The platform and the school are the same legal entity. Online fees settle
  into the platform account.
* Platform subscription billing is deferred. New branches are added by script
  or admin screen.
* Day one covers fees, admissions, attendance and a parent login.
* The academic year is set per school, with terms.
* Payment methods are cash, cheque (including post-dated cheques), bank
  transfer and Stripe.
* VAT-inclusive pricing. Tuition zero-rated (0%). Non-tuition items at 5%.
  Entity assumed VAT-registered; confirm with a tax adviser.
* The interface is in English and Arabic.
* Cross-service communication uses a transactional outbox with a push relay.
  No saga is needed: no current flow requires undoing a committed change in
  another service.
* Success: the school runs entirely on this system with no paper or
  spreadsheet workaround.
* Invoice numbering: one series per legal entity per fiscal year. Invoices,
  receipts and credit notes each have their own series. Gap-free counter row
  locked with `FOR UPDATE` inside the issuing transaction.
* VAT defaults: discounts applied before VAT, rounding per line, bilingual
  invoices (English and Arabic on the same document), tax point is the invoice
  date, e-invoicing designed for but not built on day one. Exact treatment per
  fee item and registration status to be confirmed by a tax adviser.
* Parent login: phone number as the identifier with SMS OTP. Both guardians
  linked to a student get their own account and can log in and pay. The primary
  guardian (listed on the admission form) receives the invite on acceptance.
  Young students do not get a login.
* Classes: persistent. A class (Grade 1, Section A) is a structural entity that
  exists once. Students are linked via an enrollment record that carries the
  academic year. Fee structures attach to the class, versioned by year.
* Billing dates: per-term due dates set by staff (e.g., Term 1 due 1 Sep).
  Notifications sent a configurable number of days before due date (default 15).
  Grace period after due date before overdue status (default 7 days). All dates
  are per school.
* Post-dated cheques: status flow is RECEIVED → DEPOSITED (staff triggers on or
  after cheque date) → CLEARED (charge paid) or BOUNCED (charge returns to
  unpaid). System flags cheques approaching their date. No auto-deposit; staff
  triggers each step manually.
* Discounts: staff applies discounts at the student level (sibling, scholarship,
  staff child). Percentage or fixed amount per fee item. Applied before VAT.
  Can cover one term or all terms in a year. No automatic sibling detection.
  Late fees: flat amount (e.g., AED 100) after the grace period, as a separate
  charge line. Staff can waive with a reason logged. Full audit trail on both.
* Refunds and withdrawal: staff initiates withdrawal, system calculates
  pro-rata refund based on withdrawal date vs. term dates. Staff can override
  the amount. Refund issued as a credit note against the original invoice; bank
  refund processed offline by staff and marked as settled. Some fee types
  (registration, admission) can be flagged as non-refundable.
* Card fees: the school absorbs gateway fees. The parent pays the invoice
  amount. The system records gross, gateway fee and net for finance reporting.
* Arabic scope: parent portal fully bilingual (English/Arabic toggle with RTL).
  Admin/staff portal English-only on day one. PDFs (invoices, receipts) always
  bilingual side by side. Student and guardian names stored in both English and
  Arabic fields. Arabic admin deferred as a translation pass.
* Notifications: SMS for OTP and payment confirmations. Email with PDF attached
  for invoices, receipts and overdue reminders. In-app notifications (bell icon)
  in the parent portal. Staff dashboard for pending actions with email alerts
  for critical items (bounced cheque). WhatsApp and push notifications deferred.
* Global subjects removed. Subject name and code unique within a school only
  (`unique(schoolId, code)`). No shared catalog. Optional seed template on
  onboarding for common curricula.
* Sizing targets: up to 2,000 students, 200 staff, ~3,000 guardians per school.
  System designed for up to 10 branches. Up to 5,000 payment transactions per
  month. Up to 200 concurrent parent portal users at peak. Design for 2–3×
  these numbers before infrastructure scaling.

**All open questions have been resolved.** The answers above are carried into
the staging plan and the detailed design.

**Proposed order of work**

| Stage | Work | Depends on |
| :--- | :--- | :--- |
| 0 | Decisions and outside lead times: tax adviser, Stripe onboarding, SMS provider and sender ID, translators, ADEK fee rules | none; start in week 1 |
| 1 | Security: deny-by-default gateway; header stripping; context token and verifier; `hasPermission` fix plus missing checks plus broken internal calls; internal routes on private ports; refresh and reset token fixes; secret removal and rotation; log redaction; rate limiting; OTP hardening. Tenant extension with system-scope API. Per-school `schoolId` and unique rules. Structured logging. Migration baselines for all services. Payment-service production image and CI. AWS skeleton (RDS, S3, Secrets Manager, container platform). | none |
| 2a | Outbox, relay, event contracts (`packages/events`), consumer inbox, lag check, dead-letter alerts. | stage 1 |
| 2b | Academic year and terms (string to ID, sweep all 15 hardcoded references). `LegalEntity` reference data. School settings (timezone, AED, TRN, weekend days). UAE document types. Remove Indian document types and fields. Parent identity data model (PARENT role, guardian-to-user link, `Guardian.schoolId`, `UNIQUE(schoolId, phone)`, OTP `login` purpose). Resolve the global-subjects conflict. | stage 1 |
| 3 | i18n and right-to-left support, piloted on attendance pages. Lint rule banning raw strings. | can run alongside stages 1–2; must finish before stages 4–7 |
| 4 | Admissions: outbox-driven accept with `ACCEPTING`/`ACTIVE`/`PROVISIONING_FAILED`; auth creates credentials; documents in S3; UAE documents; real stats. Emit `StudentEnrolled`, `GuardianUpserted` etc. Staff entry, delete and enrolment changes must also emit events. | stages 2a, 2b, 3 |
| 5 | Fees in `payment-service` with offline payments: fresh schema, local copy of students and calendar, structures, charges, discounts, ledger, idempotency, account locking, credit handling, cash/cheque/transfer, withdrawal and offline refunds, receipts, audit log, PDF queue in a worker container, overdue tracking, UAE template, day-one reports, mock replacement. | stages 2a, 2b, 3, 4 |
| 5b | Tax invoices and credit notes, finalized after the tax adviser signs off. Needed before the first invoice, not before development starts. | stage 5 |
| 6 | Gateway interface with refunds, Stripe switched on, Razorpay rewritten and switched off, webhook inbox, idempotency, reconciliation job. | stage 5 ledger design frozen |
| 7 | Parent portal: OTP login, dues and receipts, then online payment. Bilingual throughout. | stages 1, 3, 4, 5, 6 |
| 8 | Go-live: backups, monitoring and alerts (unprocessed webhooks, dead-letter queue, failed PDFs), security review including cross-tenant and parent-scope tests on every endpoint, subdomain-to-school cache, setup data and first intake. | all |

Hard dependencies: stage 3 before 4, 5 and 7. Stage 2a before 4 and 5.
Stage 2b (parent identity) before 4 and 7. Stage 5 ledger before 6.
Stage 4 (students and events) before 5 (charges).

The smallest closed set the school can open with: stages 0, 1, 2a, 2b, 3, 4,
5, 5b and 8, with staff running fees using offline payments. Online payment
and the parent portal (stages 6 and 7) follow. The author has decided that
day one includes a parent login, so the target opening set is all stages.

## Glossary

* **TRN:** Tax Registration Number, issued by the UAE Federal Tax Authority.
* **PDC:** post-dated cheque.
* **Fils:** the smallest unit of the UAE dirham (1 AED = 100 fils).
* **KHDA:** Knowledge and Human Development Authority (Dubai's education
  regulator).
* **ADEK:** Abu Dhabi Department of Education and Knowledge.
* **Aani:** the UAE's instant-payment platform.
* **TDRA:** Telecommunications and Digital Government Regulatory Authority
  (UAE); regulates SMS sender IDs.
