# BHW Intelligence

Upload the daily BlackHatWorld export and see every thread and reply in one place, sorted into topics, matched to the BHW accounts that could reply, ranked by AI, with a suggested reply you can edit and copy. Nothing is ever posted to BHW.

## What it does (all 4 build steps are done)

### Step 4: dashboard and unmatched services

- **Dashboard**: totals and activity for today, the last 7 or 30 days, or dates you pick: threads and replies saved, new threads and replies, High and Medium threads, potential clients, and what needs your attention. Charts of new threads and replies per day, threads by category and topic, the priority mix, your replies by account and potential clients per day. Click a bar to see its threads; every chart can be shown as a table.
- **Unmatched services**: the services that found no High or Medium thread in the period, with the reason (no keywords, no thread mentioned them, not ranked yet, text not in the export yet, or the AI ranked them low) and the closest discussions.

### Step 3: priority, suggested replies and reply tracking

- **Priority threads**: press "Rank them now" and OpenAI reads every thread that fits a service or asks to hire someone. Each gets High, Medium or Low, the account to use, a short reason, the budget and timeline when they're written in the thread, quotes from the thread, and a next step. Quotes, budgets and timelines that can't be found in the thread are thrown away, so nothing made up is shown.
- One click to **Save for later**, **Mark replied** or **Dismiss**. Replied and dismissed threads are hidden unless you choose to show them.
- **Thread page**: the AI ranking (with Rank again), a **suggested reply** for the account you pick (New version, Shorter, More detail, More professional, More casual, edit by hand, Save my edits, Copy), **Your progress** (status, account used, link to your reply, follow-up date, notes, "they became a client"), and a History of changes.
- **Reply manager**: everything you've worked on, by status, with follow-ups that are due.
- **Account strategy**: each account can have reply style notes the AI follows.
- **Limits**: the key stays on the server. AI_DAILY_LIMIT caps calls per day (default 200); Settings shows today's use.

### Step 2: topics and accounts

- **Category & topics**: every thread sorted into a topic (for example SEO, then Parasite SEO), with search, category and date filters.
- **Account strategy**: your 5 BHW accounts and their services. Add, edit, rename, switch off or remove accounts and services, and see the threads that fit each one.
- **Settings**: edit topics and their keywords. Every change sorts all threads again straight away.
- **Threads** shows each thread's topic and the best-fitting account, and filters by topic and account. The thread page shows every account that fits and which keywords were found.
- **How matching works**: a keyword in the title counts 3 points, in the BHW sub-forum name 2 (topics only), only in the first post 1. A topic or service needs 2 points. On a tie, the account higher on the Account strategy page is suggested first.
- The starting accounts, services and topics are added by the database update, once. After that, change them in the app.

### Step 1: uploads and threads

- **Login** with one fixed email and password, set on the server. 5 wrong attempts lock the login for 15 minutes.
- **Upload JSON**: drop the daily file, check what's inside, then import it. New threads and replies are added; threads you already have only get their new replies. The same file twice changes nothing, and an older file never overwrites newer data.
- **Marketplace threads are left out**: any thread whose `main_category` is `The Marketplace`.
- **All Threads**: search titles, posts and authors; filter by topic, account, sub-forum and status.
- **Thread page**: the first post and every saved reply, with search, author filter, oldest/newest order, copy buttons, and the thread's daily history.
- **Upload History**: every upload, what it added, and which records were left out and why.

## One-time setup

### 1. Database on DigitalOcean

In your DigitalOcean Postgres cluster:

1. **Users & Databases** → add a database named `bhw_intelligence`.
2. **Connection Pools** → create a pool: name `bhw_intelligence_pool`, database `bhw_intelligence`, mode **Transaction**, size 10.
3. **Network Access** (trusted sources) stays as it is. Vercel connects from changing IP addresses, which the list can't hold, so on Vercel the app reaches the database through a small relay on your **telegram-channel-db** droplet (already a trusted source):

   - Copy the script to the droplet and run it once as root: `scp scripts/setup-db-relay.sh root@168.144.217.180:` then, on the droplet, `bash setup-db-relay.sh`.
   - It installs PgBouncer on port 6432, creates a database user `bhw_app` that can only use `bhw_intelligence`, hands it the app's tables (so database updates still work), and prints the values for Vercel: `DATABASE_URL`, `DIRECT_URL` and `DATABASE_CA_CERT`.
   - The relay knows only this one database and this one user; other databases in the cluster can't be reached through it. Connections are encrypted, and the app checks the droplet's certificate.
   - Running it again is safe: it gives `bhw_app` a new password and prints new values.

### 2. Vercel

1. Import this GitHub repository in Vercel. `vercel.json` runs the app in Mumbai (`bom1`), near the Bangalore database.
2. Add these environment variables (Settings → Environment Variables):

| Name | Value |
| --- | --- |
| `DATABASE_URL` | From `setup-db-relay.sh` (the relay, port 6432) |
| `DIRECT_URL` | From `setup-db-relay.sh` (the relay's `bhw_intelligence_direct`) |
| `ADMIN_EMAIL` | The email you log in with |
| `ADMIN_PASSWORD` | A long password |
| `SESSION_SECRET` | Any random text, 32+ characters |
| `OPENAI_API_KEY` | Your OpenAI API key |
| `OPENAI_MODEL` | Optional, default `gpt-6-luna` |
| `AI_DAILY_LIMIT` | Optional, default `200` |
| `DATABASE_CA_CERT` | From `setup-db-relay.sh`: the droplet's certificate, all lines from BEGIN to END |

3. Deploy. On Vercel the `vercel-build` script runs, which applies database changes (`prisma migrate deploy`) before building.

Elsewhere (for example DigitalOcean App Platform, which can't reach the database while building): build with `npm run build`, run with `npm run start:server`, which applies database changes when the app starts.

### 3. Running it on your computer (optional)

```bash
npm install
cp .env.example .env      # then fill in the values
npx prisma migrate deploy
npm run dev               # open http://localhost:3000
```

Import a file without the browser: `npm run import-file -- path/to/export.json`
Sort every thread again without the browser: `npm run sort-threads`

### After pulling new code

Run `npx prisma migrate deploy` once, so your database gets any new tables. On Vercel this happens by itself on every deploy.

## How imports avoid duplicates

- A thread is matched on BHW's own thread number (the number at the end of its URL); a post on BHW's own post number.
- Nothing is deleted because it is missing from a file.
- A thread's details are only updated from a file that is the same age or newer.
- Threads whose text wasn't in the export are saved and filled in when a later file has the text.

## Built with

Next.js 16, Tailwind CSS, Prisma 7 with PostgreSQL, deployed on Vercel.
