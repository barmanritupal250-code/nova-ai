# Deployment Guide — NOVA AI

## 1. Frontend on Vercel

`vercel.json` is pre-configured at the repository root to build `client/` into `client/dist` and rewrite SPA routes to `index.html`.

1. Import the `nova-ai` GitHub repository in Vercel.
2. Set Environment Variables:
   - `VITE_API_BASE_URL=https://your-nova-api.onrender.com`
   - `VITE_SUPABASE_URL=https://your-project.supabase.co`
   - `VITE_SUPABASE_ANON_KEY=your-anon-key`
3. Deploy.

## 2. Backend on Render / Railway / Google Cloud Run

- **Build command:** `npm --prefix server install && npm --prefix server run build`
- **Start command:** `node server/dist/index.js`
- **Health check path:** `/api/health`
- **Required env vars:** `NODE_ENV=production`, `PORT=4000` (or platform `$PORT`), `CORS_ORIGINS=https://your-app.vercel.app`, `TRUST_PROXY=true`, plus your Supabase and AI provider keys from `.env.example`.

## 3. Android APK Release via GitHub Actions

`.github/workflows/build-apk.yml` automatically builds `NOVA-AI-v1.0.0.apk` on GitHub-hosted Ubuntu runners:
- Runs `npm --prefix client install && npm --prefix client run build`
- Syncs Capacitor Android (`npx cap sync android`)
- Builds debug APK (`./gradlew assembleDebug --no-daemon`)
- Uploads the APK workflow artifact and attaches it to the GitHub Release via `softprops/action-gh-release@v2`.

For Play Store production release signing, configure a keystore in GitHub Secrets (`ANDROID_KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`) and run `./gradlew assembleRelease`.
