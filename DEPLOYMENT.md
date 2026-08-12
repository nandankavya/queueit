# Deploying QueueIt — Step by Step

Three services, three free-tier hosts: **MongoDB Atlas** (database), **Render**
(backend — needs a persistent process for Socket.IO), **Vercel** (frontend).

Do them in this order — each step needs the URL/credentials from the one before it.

---

## 1. Database — MongoDB Atlas

1. Go to mongodb.com/cloud/atlas → sign up (free) → **Create a free (M0) cluster**.
2. Under **Database Access**, add a database user (username + password — save these).
3. Under **Network Access**, add IP address `0.0.0.0/0` (allow from anywhere — needed since Render's IP isn't static on the free tier).
4. Click **Connect** on your cluster → **Drivers** → copy the connection string. It looks like:
   ```
   mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/queueit?retryWrites=true&w=majority
   ```
   Replace `<username>`/`<password>` with what you set in step 2, and make sure `/queueit` is in there as the database name (add it if missing, right before the `?`).

Keep this connection string — you'll paste it into Render next.

---

## 2. Backend — Render

1. Push your code to a GitHub repo if it isn't already (Render deploys from GitHub).
2. Go to render.com → sign up → **New** → **Web Service** → connect your GitHub repo → select the repo.
3. Configure:
   - **Root Directory**: `queueit-backend`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: Free
4. Under **Environment Variables**, add:
   | Key | Value |
   |---|---|
   | `MONGO_URI` | your Atlas connection string from Step 1 |
   | `JWT_SECRET` | any long random string (e.g. generate one at randomkeygen.com) |
   | `JWT_EXPIRES_IN` | `7d` |
   | `AUTO_APPROVE_VENDORS` | `false` |
   | `FRONTEND_URL` | *(leave blank for now — you'll add this after Step 3)* |
   | `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_PORT`, `EMAIL_FROM` | *(optional — leave blank to use mock email logging)* |
5. Click **Create Web Service**. Wait for the build to finish, then copy your live backend URL (looks like `https://queueit-backend.onrender.com`).

**Note:** Render's free tier spins the server down after 15 minutes of inactivity and takes ~30–60 seconds to wake back up on the next request — completely normal for a free tier, not a bug.

---

## 3. Frontend — Vercel

1. Go to vercel.com → sign up → **Add New** → **Project** → import the same GitHub repo.
2. Configure:
   - **Root Directory**: `queueit-frontend`
   - **Framework Preset**: Vite (should auto-detect)
   - **Build Command**: `npm run build` (default)
   - **Output Directory**: `dist` (default)
3. Under **Environment Variables**, add:
   | Key | Value |
   |---|---|
   | `VITE_API_URL` | your Render backend URL + `/api`, e.g. `https://queueit-backend.onrender.com/api` |
4. Click **Deploy**. Once it finishes, copy your live frontend URL (looks like `https://queueit.vercel.app`).

---

## 4. Close the loop — connect the two

1. Back on **Render** → your backend service → **Environment** → set `FRONTEND_URL` to your actual Vercel URL from Step 3 (e.g. `https://queueit.vercel.app`, no trailing slash).
2. Save — Render will automatically redeploy with the new setting.

This step matters: without it, the backend's CORS check will reject requests from your live frontend once you lock it down (it defaults to allowing everything, but you want it scoped once you have a real domain).

---

## 5. Test it live

Visit your Vercel URL, register an account, register a business, and go through the same test flow as local: join a queue, watch live tracking update, check the vendor dashboard. If real-time updates don't show up, open your browser's dev tools → Network → WS tab and confirm a socket connection to your Render URL succeeds (not blocked by CORS).

## 6. Admin access on the live site

Same as local — you can't self-register as admin. Open MongoDB Atlas → Browse Collections → `queueit.users` → find your account → edit the `role` field to `"admin"` directly in the Atlas UI. Log out and back in on the live site.

---

## Known free-tier limitations worth knowing (and worth mentioning in your report)

- **Render free tier cold starts**: ~30–60s wake-up after inactivity.
- **MongoDB Atlas M0**: 512MB storage cap — plenty for a demo/college project, not for real production scale.
- **Email**: unless you set real SMTP credentials, notifications are mock-logged only (visible in the admin Notifications tab), not actually delivered.
