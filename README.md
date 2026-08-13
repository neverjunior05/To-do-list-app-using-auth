# Cadence

A responsive to-do list web app with real user authentication — bcrypt-hashed passwords, JWT sessions, and tasks persisted per user in PostgreSQL.

---

## Tech stack

| Layer | Technology | Notes |
| --- | --- | --- |
| Frontend | HTML · CSS (Tailwind v4) · TypeScript · **React 19** | Server + client components, Framer Motion animations |
| Backend | **Node.js** via Next.js App Router route handlers | The REST API lives in `src/app/api/*` — the App-Router equivalent of Express routes (router + JSON handlers, Cookie/Header control) |
| Database | **PostgreSQL** via **Drizzle ORM** | SQL instead of MongoDB/Mongoose; schema in `src/db/schema.ts` |
| Password hashing | **bcryptjs** | Pure-JS implementation of the bcrypt algorithm (drop-in compatible); cost factor 12 |
| Sessions / tokens | **jsonwebtoken (JWT)** | HS256-signed, 7-day expiry; delivered as an **httpOnly cookie** *and* returned in the response body for `Authorization: Bearer` clients |
| API communication | `fetch` (REST) | All dashboard mutations go through the JSON API |

> **Express → Next.js mapping:** the assignment's Express backend is implemented as App Router route handlers with the exact same route surface (`POST /api/signup`, `POST /api/login`, `GET/POST /api/tasks`, `PATCH/DELETE /api/tasks/:id`). Each file exports `GET`/`POST`/`PATCH`/`DELETE` functions — same verbs, same URLs, same JSON I/O.

## Folder structure

```
.
├── .env.example                 # Copy to .env (DATABASE_URL, JWT_SECRET)
├── drizzle.config.json          # Drizzle kit config (PostgreSQL dialect)
├── src
│   ├── lib
│   │   └── auth.ts              # bcrypt hashing, JWT sign/verify, cookie helpers,
│   │                            #   protected-route guards (heavily commented)
│   ├── db
│   │   ├── schema.ts            # users + tasks tables (Drizzle ORM)
│   │   └── index.ts             # Postgres pool + Drizzle client
│   ├── components
│   │   ├── auth-form.tsx        # Shared login/signup form (client)
│   │   ├── task-app.tsx         # Dashboard: add / toggle / delete / filter (client)
│   │   ├── landing-mock.tsx     # Animated hero product mock
│   │   ├── logo.tsx / ambience.tsx
│   └── app
│       ├── page.tsx             # Landing (redirects to /dashboard when signed in)
│       ├── (auth)
│       │   ├── login/page.tsx   # Login page (redirects if already signed in)
│       │   └── signup/page.tsx  # Signup page
│       ├── dashboard/page.tsx   # PROTECTED — verifies JWT server-side, else → /login
│       └── api
│           ├── signup/route.ts           # POST   create user (bcrypt hash)
│           ├── login/route.ts            # POST   verify credentials → JWT + cookie
│           ├── logout/route.ts           # POST   clear the session cookie
│           ├── tasks/route.ts            # GET list · POST create (JWT protected)
│           └── tasks/[id]/route.ts       # PATCH toggle/rename · DELETE remove
```

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment — copy the template, then edit values
cp .env.example .env
#    DATABASE_URL = your PostgreSQL connection string
#    JWT_SECRET   = long random string, e.g.
#    node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

# 3. Create the tables (users, tasks) in Postgres
npx drizzle-kit push

# 4. Run the app (frontend + API are served together)
npm run dev        # development
# or: npm run build && npm run start   # production
```

Open <http://localhost:3000> → create an account → land on your protected dashboard.

## API routes

| Method | Endpoint | Auth | Body | Returns |
| --- | --- | --- | --- | --- |
| `POST` | `/api/signup` | — | `{ name, email, password }` | `201 { user, token }` + session cookie; `409` if email exists |
| `POST` | `/api/login` | — | `{ email, password }` | `200 { user, token }` + session cookie; `401` on bad credentials (generic message) |
| `POST` | `/api/logout` | — | — | expires the session cookie |
| `GET` | `/api/tasks` | JWT | — | `200 { tasks }` — only the caller's tasks, newest first |
| `POST` | `/api/tasks` | JWT | `{ title }` (1–280 chars) | `201 { task }` |
| `PATCH` | `/api/tasks/:id` | JWT | `{ completed? }` and/or `{ title? }` | `200 { task }`; used to toggle complete; `404` if not found/yours |
| `DELETE` | `/api/tasks/:id` | JWT | — | `200 { ok: true }`; `404` if not found/yours |

**Auth header option (cURL/API clients):** every protected route accepts either the httpOnly cookie or `Authorization: Bearer <token>`.

```bash
# Sign up, keep the cookie
curl -c jar.txt -X POST localhost:3000/api/signup \
  -H 'Content-Type: application/json' \
  -d '{"name":"Ada","email":"ada@lovelace.dev","password":"correct-horse"}'

# Add a task with the cookie
curl -b jar.txt -X POST localhost:3000/api/tasks \
  -H 'Content-Type: application/json' -d '{"title":"Write the README"}'

# …or with the returned JWT as a bearer token
curl localhost:3000/api/tasks -H "Authorization: Bearer $TOKEN"
```

## How the auth flow works

1. **Signup** validates the input, hashes the password with **bcrypt** (salted, cost 12) and stores only the hash. Plain-text passwords never reach the database.
2. **Login** re-hashes the submitted password with the stored salt (`bcrypt.compare`, constant-time) and returns one generic "Invalid email or password" message whether the email or the password was wrong, so accounts can't be enumerated.
3. On success the server signs a **JWT** (`{ sub, name, email }`, HS256, 7-day expiry) using `JWT_SECRET`, then sets it as an **httpOnly, SameSite=Lax cookie** — unreadable by JavaScript (XSS can't steal it) — and also returns it in the body for clients preferring the bearer-header style.
4. **Protected routes** (`/dashboard` and every `/api/tasks/*`) re-verify the token's signature and expiry *before* touching data. The dashboard redirects to `/login`; the API answers `401`. Task queries are always scoped by `userId`, so users can only ever read/write their own rows.
5. **Logout** expires the cookie.

## Security notes

- `JWT_SECRET` and `DATABASE_URL` come from `.env` (see `.env.example`) — never hardcoded or committed.
- Ownership checks live in the SQL `WHERE` clause (`id AND userId`), not in application memory.
- The DB enforces unique emails; `onDelete: cascade` cleans up a user's tasks with the account.

## Future improvements

- Refresh-token rotation + a token blocklist for instant revocation
- Email verification and password-reset flows
- Inline task editing UI and drag-to-reorder (the `PATCH` endpoint already supports renames)
- Rate limiting / brute-force protection on `/api/login`
- Deploy the app (Vercel/Fly) with a managed Postgres (Neon/Supabase/RDS)
