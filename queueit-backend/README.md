# QueueIt — Backend (Week 4 / final)

MERN backend for QueueIt. This pass closes out everything left from the
original spec plus a round of fixes: staff-scoped permissions (the one item
that was still a TODO after Week 3), a switch from SMS to real/mock email,
mandatory email + login-by-email (fixes the earlier register/login mismatch),
and location-based venue matching.

## What changed in this pass

- **Staff-scoped permissions, finally enforced.** A vendor can add staff
  (`POST /api/vendor/staff`) and assign them to specific queues. Staff accounts
  log in like anyone else, but every queue-operational route now checks
  `resolveQueueAccess()` — staff can only touch queues they're explicitly
  assigned to, and never see venue settings, records, or other queues.
- **Email replaces SMS.** `services/notificationService.js` now sends real
  email via Nodemailer when `SMTP_HOST/SMTP_USER/SMTP_PASS` are set in `.env`;
  otherwise it logs a mock email to the console + `GET /api/admin/notifications`
  so the whole flow still works with zero setup.
- **Email is mandatory, and login now uses it.** Registration always required
  a password but never required email — while the login screen asked for one
  anyway, which was a real bug. Fixed: `User.email` is now required + unique,
  and `POST /api/auth/login` authenticates by `{ email, password }`.
- **Location-based matching.** `Venue.location.{lat,lng}` is captured at
  registration (or later in Settings) and returned on `GET /api/venues` /
  `GET /api/venues/:id`, so the frontend can sort by distance and estimate
  travel time.

## Setup

```bash
npm install
cp .env.example .env
# edit .env with your own MONGO_URI, a real JWT_SECRET, and (optionally) SMTP creds
npm run dev
```

You'll need MongoDB running (local `mongodb://localhost:27017/queueit` or a free
Atlas cluster). The server now runs on a raw `http.Server` (not `app.listen`
directly) so Socket.IO can attach to it — `npm run dev` / `npm start` work the
same as before.

## Folder structure

```
queueit-backend/
  server.js                    # entry point — now HTTP server + Socket.IO
  config/db.js
  models/
    User.js Venue.js Queue.js Slot.js QueueToken.js VendorApplication.js
  middleware/auth.js
  controllers/
    authController.js
    vendorController.js        # venue/queue mgmt, serve/skip, walk-ins, cancellation resolution, records
    queueController.js         # user-facing join/book/cancel — now recompute + hours aware
    adminController.js         # approvals, live oversight, records, analytics, CSV export
    publicController.js        # browse venues — now break-state aware
  routes/
  services/
    slotService.js             # weekly-hours-aware slot generation
    recomputeService.js        # the live recompute engine
    socket.js                  # Socket.IO singleton
    notificationService.js     # mock email/SMS transport
```

## What's new in Week 3

- **Live recompute engine** (`services/recomputeService.js`) — recalculates every
  waiting token's position + ETA on every trigger (join, cancel, serve, skip,
  pause/resume, slot resolution) and pushes the result over Socket.IO instead of
  making clients guess between polls.
- **Rolling average service time** — `vendorController.serveNext` now measures the
  actual time a customer took and folds it into `Queue.rollingAvgServiceTime` via
  an exponential moving average (clamped to sane bounds so one outlier can't wreck
  everyone else's ETA).
- **Weekly-hours-aware slots** (`services/slotService.js`) — slot generation now
  reads the venue's real `weeklyHours`, `exceptionDates`, and new recurring
  `breaks` instead of a hardcoded 9am–9pm window.
- **Cancellation popup, all 4 options** — `Slot.pendingAction` tracks a booked-slot
  cancellation; `POST /api/vendor/slots/:slotId/resolve` handles `add_someone`,
  `shift_someone`, `shift_everyone`, and `leave_open`.
- **Manual walk-in add** — `POST /api/vendor/queues/:queueId/walkin`.
- **Ad-hoc + scheduled breaks** — `PATCH /api/vendor/venues/me/pause` for ad-hoc;
  recurring breaks live inside `weeklyHours[].breaks`.
- **Mock notifications** (`services/notificationService.js`) — every trigger point
  (approve/reject, heads-up thresholds, "you're up", slot shifted) has a real call
  site. It logs to console + an in-memory feed (`GET /api/admin/notifications`) so
  you can demo it without real Twilio/Nodemailer credentials. Swapping in a real
  provider later only touches this one file.
- **Records tabs** — `GET /api/vendor/records` (merchant's own),
  `GET /api/admin/records/approvals` (admin's approval decisions),
  `GET /api/admin/records/venue/:venueId` (admin inspecting one venue's activity).
- **Analytics + CSV** — `GET /api/admin/analytics`, `GET /api/admin/analytics/csv`.
- **Live oversight** — `GET /api/admin/venues`, `PATCH /api/admin/venues/:id/suspend`.

## Full endpoint list

**Auth** — `POST /api/auth/register`, `POST /api/auth/login`

**Public** — `GET /api/venues`, `GET /api/venues/:id`

**Queue (user)** — `GET /api/queues/:id/slots`, `POST /api/queues/:id/join`,
`POST /api/slots/:slotId/book`, `GET /api/tokens/:tokenId`,
`PATCH /api/tokens/:tokenId/checkin`, `PATCH /api/tokens/:tokenId/cancel`

**Vendor** (all under `/api/vendor`, JWT required) —
owner-only: `POST /venues`, `GET /venues/me`, `PATCH /venues/me`,
`PATCH /venues/me/pause`, `GET /venues/me/pending-actions`, `POST /queues`,
`GET /records`, `GET /staff`, `POST /staff`, `DELETE /staff/:userId` —
staff-accessible (scoped to their assigned queues): `GET /staff/me`,
`GET /queues/:id/tokens`, `PATCH /queues/:id/serve`, `PATCH /queues/:id/skip`,
`PATCH /queues/:id/pause`, `POST /queues/:id/walkin`,
`GET /queues/:id/pending-actions`, `GET /queues/:id/shift-candidates`,
`POST /slots/:slotId/resolve`

**Admin** (all under `/api/admin`, JWT + role `admin`) —
`GET /vendors/pending`, `PATCH /vendors/:id/approve`, `PATCH /vendors/:id/reject`,
`GET /venues`, `PATCH /venues/:id/suspend`, `GET /records/approvals`,
`GET /records/venue/:venueId`, `GET /analytics`, `GET /analytics/csv`,
`GET /notifications`

## Creating an admin or staff account for testing

There's no public admin signup by design (Admin is platform-level, matching
the original spec). Register a normal user, then promote them directly in
Mongo:

```js
// mongosh
use queueit
db.users.updateOne({ email: "you@example.com" }, { $set: { role: "admin" } })
```

Staff accounts don't need this — a vendor adds them directly from
Dashboard → Staff, which creates the account and assigns queues in one step.
The staff member then logs in with the email/password you gave them.

## Still not built

- Google sign-in
- Real distance/travel-time routing (currently haversine straight-line distance
  + a flat average-speed estimate, clearly labeled as approximate — no Google
  Maps Distance Matrix or similar wired in)
