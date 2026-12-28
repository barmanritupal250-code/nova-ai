# Setup Guide — NOVA AI

## Prerequisites

- **Node.js** 20+ (tested on Node 22)
- **npm** 10+
- Optional for full cloud sync & auth: **Supabase** project
- Optional for Android APK builds locally: **Java 21** + **Android SDK** (`ANDROID_HOME`)

## 1. Environment Variables

Copy `.env.example` into `server/.env` and fill in the keys you use:

- **Core server:** `PORT=4000`, `NODE_ENV=development`, `CORS_ORIGINS=http://localhost:5173`
- **Supabase (recommended for cloud auth + DB):**
  - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
  - Client build vars (`client/.env.local`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_BASE_URL`
- **AI providers (add at least one):**
  - `GEMINI_API_KEY`
  - `OPENAI_API_KEY`
  - `ANTHROPIC_API_KEY`
  - `CUSTOM_AI_BASE_URL`, `CUSTOM_AI_API_KEY`, `CUSTOM_AI_DEFAULT_MODEL`
- **Optional web search:** `TAVILY_API_KEY` or `BRAVE_SEARCH_API_KEY`
- **Admin access:** `ADMIN_EMAILS=you@example.com` (and/or add user IDs to the `admin_roles` table)

> **Security:** Never commit `.env`, `.env.local`, or API keys to GitHub. Never put private LLM keys into `VITE_*` variables.

## 2. Supabase Database Setup

1. Create a new Supabase project.
2. Open **SQL Editor** and run:
   - `supabase/migrations/001_initial_schema.sql` (creates 11 tables, indexes, triggers, and RLS policies)
   - `supabase/migrations/002_storage_policies.sql` (creates private `nova-uploads` bucket + per-user access policies)
3. Enable **Email** and (optionally) **Google** under **Authentication → Providers**.
4. Add your frontend URL (`https://your-app.vercel.app`) to **Redirect URLs**.
5. For backups, configure `DATABASE_URL` and run `bash supabase/backup.sh`.

## 3. Running Locally

```bash
npm --prefix server install
npm --prefix client install

npm --prefix server run build
npm --prefix server test

# Start API on :4000
npm --prefix server run dev

# Start frontend on :5173 (proxies /api -> :4000)
npm --prefix client run dev
```

## 4. Building the Android APK

GitHub Actions automatically builds and attaches `NOVA-AI-v1.0.0.apk` to GitHub Releases whenever you push a `v*` tag or run the **Build Android APK** workflow manually.

To build locally:

```bash
npm --prefix client run build
cd client && npx cap sync android
cd android && ./gradlew assembleDebug --no-daemon
```

The debug APK is written to `client/android/app/build/outputs/apk/debug/app-debug.apk`.
