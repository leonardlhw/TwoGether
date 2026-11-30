# TwoGether

A small, private app for two people: one shared space to plan, spend, check in and decide together.
Only two accounts can ever join, and each of us decides what to share.

**Built so far (step 1 of the build plan):** set up our space, invite the partner with a code, sign in,
the **Us** home screen (days together, mood check-ins, quick replies, coming-up dates), settings, export
and leave. Money, Food and Plan come in steps 2 and 3.

## How it is built

| Part | What it uses |
| --- | --- |
| Server (`server/`) | Java 21, Spring Boot 4 (Web MVC, Security, WebSocket, JDBC), Flyway migrations |
| Database | PostgreSQL when hosted; a small H2 file database on your Mac (no install needed) |
| Live updates | A WebSocket at `/ws`: when one of us changes something, the other phone updates in a second or two |
| App (`web/`) | React 19 + TypeScript + Vite, installable on the iPhone home screen as a web app (PWA) |
| Hosting | One Docker image: the Java server also serves the app's files |

```
mini-project/
├── server/                     Java + Spring Boot
│   ├── src/main/java/app/twogether/
│   │   ├── auth/               sign-up, sign-in, tokens, guessing limits
│   │   ├── space/              our space, the two members, invite codes, leaving
│   │   ├── items/              every record: moods, quick replies, countdowns (later: expenses, food...)
│   │   ├── live/               WebSocket live updates
│   │   ├── config/             security rules
│   │   └── common/             errors and time helpers
│   ├── src/main/resources/db/migration/V1__init.sql   database tables
│   └── src/test/java/...       end-to-end test of the whole two-person flow
├── web/                        React app
│   └── src/
│       ├── lib/                API client, live connection, hooks, date logic (with tests)
│       └── features/           screens: sign-in, Us, More, coming-soon tabs
└── Dockerfile                  builds the app and server into one image
```

### Database

| Table | Holds |
| --- | --- |
| `our_space` | One row: our space's name, the day we got together, and the invite code (cleared once both of us have joined) |
| `members` | The two of us: username, password hash (BCrypt), name, birthday |
| `auth_tokens` | Sign-ins. Only a SHA-256 hash of each token is stored |
| `items` | Every record. `kind` says what it is (`mood`, `nudge`, `countdown`); `data` is its fields as JSON; `visibility` is `shared` or `private` |

New features add new item kinds, not new tables.

### Privacy rules (enforced by the server)

- Shared items are visible to both of us; private items only to their owner. Someone else's private item answers "not found".
- Both of us can edit a shared item, but only its owner can make it private.
- Live updates carry no data, only "something in `mood` changed". Private changes are announced only to their owner.
- After the second person joins, nobody else can sign up. Leaving deletes your account and everything you added.
- Wrong passwords and wrong invite codes are limited to 5 tries per 5 minutes per address, and 20 wrong
  passwords an hour per account from anywhere. Passwords need 8+ characters and can't be a common one.
- Sign-ins unused for 90 days expire. Changing the password, or "Sign out on other devices", ends every other sign-in.
- Invite codes expire after 7 days; the waiting partner can make a new one.
- Abuse limits (the free database is small): 20 new spaces a day on the server (`NEW_SPACES_PER_DAY`), 3 per
  address, 150 MB of photos per couple (`PHOTO_STORAGE_MB_PER_SPACE`), and caps on how much one person can add.
- The server sends a strict Content-Security-Policy and never sends internal error details.

### API

All endpoints are under `/api` and return JSON. Errors look like `{"error": "message"}`.
After signing in, send `Authorization: Bearer <token>`.

| Method and path | Does |
| --- | --- |
| `GET /api/status` | `NEW`, `WAITING_FOR_PARTNER` or `FULL` (public) |
| `POST /api/auth/setup` | First person creates our space, returns a token |
| `POST /api/auth/join` | Second person joins with the invite code, returns a token |
| `POST /api/auth/login` · `POST /api/auth/logout` | Sign in / out |
| `POST /api/auth/logout-all` · `PUT /api/me/password` | Sign out everywhere else · change password (also signs out everywhere else) |
| `POST /api/space/invite` | A new invite code while waiting for the partner |
| `GET /api/space` · `PUT /api/space` | Our space, both members, and my id · change name and start date |
| `PUT /api/me` · `DELETE /api/me` | Change my name and birthday · leave our space |
| `GET /api/items?kind=mood[&latest=20]` | Items I can see, oldest first (or newest N first) |
| `POST /api/items/query` | Many lists at once: `{"queries":[{"kind":"chat","latest":100,"since":"…"}]}`. With `since`, only what changed plus the list's ids |
| `POST /api/items` · `PUT /api/items/{id}` · `DELETE /api/items/{id}` | Add, change, remove an item |
| `GET /api/export` | Everything I can see, as one JSON file |

WebSocket `/ws`: send `AUTH <token>`, receive `{"type":"ready"}`, then `{"type":"changed","topic":"mood"}`
whenever something changes. Send `PING` every 25 s to keep the connection open; the server answers `PONG`.

## Run it on your Mac

You need Java 21 and Node.js 20 or newer. Maven comes with the project (`./mvnw`).

Terminal 1, the server (first run downloads its libraries):

```bash
cd server && ./mvnw spring-boot:run
```

Terminal 2, the app:

```bash
cd web && npm install && npm run dev
```

Open http://localhost:5173. The first person sets up the space and gets an invite code; open
http://127.0.0.1:5173 in another browser window to try joining as the partner.

To open it from an iPhone on the same Wi-Fi, use `http://<your Mac's IP>:5173`. Adding it to the home
screen properly needs https, which hosting gives you.

Data is saved in `server/data/`. Delete that folder to start over.

### Use a Neon database instead (free, safer than keeping data only on your Mac)

1. Sign up at [neon.com](https://neon.com) and create a project (pick the region closest to you).
2. On the project dashboard, click **Connect** and copy the connection string. It looks like
   `postgresql://neondb_owner:...@ep-....neon.tech/neondb?sslmode=require`.
3. Open `server/.env` (copy `server/.env.example` if it is missing) and paste it after `DATABASE_URL=`.
   This file is ignored by git, so the password never goes to GitHub.
4. Restart the server (`cd server && ./mvnw spring-boot:run`). It creates its tables in Neon on first start.

Empty `DATABASE_URL` = back to the local database.

### Move your data to Neon

After pasting the link in `server/.env`, stop the server and run:

```bash
cd server && ./copy-to-neon.sh
```

It copies the space, both accounts, sign-ins and every record from `server/data/` into Neon, then you start
the server again. It refuses to copy into a database that already has a space, and never changes the local data.

## Tests

```bash
cd server && ./mvnw test
```

```bash
cd web && npm test
```

The server test runs the full journey against a real server: setup, join, sign-in, privacy rules,
live updates over the WebSocket, leaving and signing out.

## Host it

Hosting needs accounts that only you can create. One free setup:

1. **Database:** create a free PostgreSQL database on [Neon](https://neon.tech). Note its host, database name, user and password.
2. **Server:** on [Render](https://render.com), create a **Web Service** from this GitHub repository. Render finds the `Dockerfile`.
3. Add one environment variable to the web service: `DATABASE_URL` = Neon's connection string, pasted as it is
   (`postgresql://...`). A `jdbc:postgresql://...` URL with separate `DATABASE_USER` and `DATABASE_PASSWORD` works too.
4. Deploy, then open the `https://...onrender.com` address on both iPhones.

Render's free plan sleeps after a period without visits, so the first open after a quiet spell can take
up to a minute. Once awake, the server visits its own address every 10 minutes (`RENDER_EXTERNAL_URL`, set by
Render), which keeps it awake; set `KEEP_AWAKE=false` to turn that off. Keep Render and Neon in the same region.

To build and run the same image locally:

```bash
docker build -t twogether . && docker run -p 8080:8080 twogether
```

## Add it to your iPhone

1. Open the hosted address in **Safari**.
2. Tap **Share**, then **Add to Home Screen**.
3. Open TwoGether from the home screen. It runs full screen, like an app.

## Next steps

- **Step 2:** Money (log expenses, who owes whom, budgets) and Food (favourite places, lucky spin).
- **Step 3:** Plan (shared goals, to-dos, timetable).
