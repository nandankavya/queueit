# QueueIt — Frontend (Week 4 / final)

React + Vite. This pass fixes the login/register mismatch, switches to
email-based auth throughout, adds location-based venue matching, staff-scoped
dashboard access, and a round of interactive UI work (custom SVG
illustrations, a live "queue visualizer", split-panel auth screens).

## What changed in this pass

- **Login now uses email** (`src/pages/Login.jsx`) — matches what registration
  actually requires now, instead of asking for a field register never collected.
- **Email is mandatory at registration** (`src/pages/Register.jsx`) — it's your
  login identifier and where queue notifications land.
- **Location matching** (`src/geo.js`) — `useBrowserLocation()` requests the
  user's position; `Home.jsx` sorts venues by haversine distance and shows an
  approximate travel time. Vendors capture their own location with a "use my
  current location" button in venue setup / Settings.
- **Staff dashboard** — `VendorDashboard.jsx` now branches on `user.role`:
  vendors get the full tabbed dashboard (Overview/Records/Staff/Settings),
  staff get a stripped-down view showing only the queues they've been assigned
  (`api.getMyStaffScope()`).
- **Queue visualizer** (`src/components/QueueVisualizer.jsx`) — waiting
  customers render as a row of ticket stubs instead of a bare number, with the
  "up next" stub pulsing and your own position highlighted. Used on venue
  pages, live tracking, and the vendor queue panel.
- **Illustrations** (`src/components/Illustrations.jsx`) — small original SVGs
  (ticket stack, empty queue, success check) instead of relying on external
  images, so the app never depends on a network fetch to render correctly.
- **Split auth layout** — Login/Register now use a two-panel desktop layout
  instead of a narrow centered box.

## Setup

```bash
npm install
cp .env.example .env
# make sure VITE_API_URL points at your running backend, e.g. http://localhost:5000/api
npm run dev
```

Opens at `http://localhost:5173`. The backend must be running for both the
REST API and the Socket.IO connection. Location matching needs the browser to
grant geolocation permission — it degrades gracefully (unsorted list, a small
notice) if declined.

## What's new

- **Socket.IO client** (`src/socket.js`) — `useSocketRoom(room, event, handler)`
  hook joins a room for a component's lifetime. Live tracking, vendor queue
  panels, and the cancellation popup all get pushed updates instead of relying
  purely on polling (polling is kept as a safety-net fallback).
- **Cancellation popup** (`src/components/CancellationPopup.jsx`) — shows as a
  banner with all 4 options (add someone / shift someone / shift everyone /
  leave open), minimizes to a persistent floating badge rather than blocking
  the merchant mid-task.
- **Admin dashboard** (`src/pages/AdminDashboard.jsx`) — approvals, live
  oversight with suspend/reactivate, two-part records (approval history +
  vendor activity), analytics with CSV export.
- **Vendor dashboard rewrite** — boarding-pass tab rail (Overview / Records /
  Settings), manual walk-in add, ad-hoc break toggle, weekly hours + recurring
  breaks editor.
- **Records tables** (`src/components/DataTable.jsx`) — reusable filter bar +
  table used by both the vendor and admin records tabs.
- **Design system rewrite** (`src/index.css`) — same ticket/departure-board
  identity as before, taken further: layered background, sticky glass top nav,
  wide desktop layouts (`page-wide`, `dash-shell`), departure-board stat tiles
  for analytics, and a proper table/filter-bar system.

## Test flow

1. `/register` → "I run a business" → enter an email (mandatory) → lands on
   `/vendor` → fill in the venue setup form → click "Use my current location"
2. Add a queue, e.g. "Haircut", 600s average service time
3. Second browser tab: `/register` → "I'm a customer" → allow location access
   → Home sorts venues by distance → open your venue → "Join now" or "Book a
   slot" → lands on live tracking with the ticket-stub queue visualizer,
   updating in real time as the merchant serves/skips
4. Back on the vendor tab: Dashboard → Staff → add a staff member (name/email/
   phone), assign them to your queue. Log in as that staff member in a third
   tab — they'll see only that queue, nothing else
5. Try "Add walk-in" (now needs email too), pause/resume, and cancel a
   *booked* slot from the customer tab to see the cancellation popup
6. Promote a test account to `role: "admin"` in Mongo (see backend README),
   log in with that email — visit `/admin` — approve/reject vendors, suspend a
   venue, browse records, check the Notifications tab to see the mock/real
   emails that were sent, export analytics as CSV
