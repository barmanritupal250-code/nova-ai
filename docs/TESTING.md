# Testing Report — NOVA AI

## Automated Backend Tests

Command: `npm --prefix server test` (Node built-in test runner + `tsx`)

| # | Test | Status |
| --- | --- | --- |
| 1 | `GET /api/health` returns healthy status without exposing secrets | Pass |
| 2 | `GET /api/config` returns honest model availability across providers | Pass |
| 3 | Protected routes (`/api/chat/stream`, `/api/images/generate`, `/api/admin/overview`, `/api/account`) enforce `401` without Bearer token | Pass |
| 4 | Upload validation sanitizes filenames and verifies magic bytes (PDF/PNG/JPEG) | Pass |
| 5 | System prompt builder respects Hinglish, Hindi, coding mode, memories, and web search flags | Pass |
| 6 | Supabase SQL migration defines all 11 required tables with RLS enabled | Pass |

## Build Checks

- Backend TypeScript compile (`npm --prefix server run build` with `strictNullChecks: true`): **Pass**
- Frontend TypeScript + Vite production build (`npm --prefix client run build`): **Pass**

## Manual / Browser Verification Checklist

- Auth/Welcome screen renders with Login, Signup, Google sign-in, Forgot password, and Guest mode.
- Home Chat screen greeting: `"Hello! I am NOVA AI. How can I help you today?"`
- Coding Studio safe sandboxed `<iframe sandbox="allow-scripts">` live preview.
- Mobile viewport (`390×844`) responsive drawer, bottom composer, and safe-area spacing.
- Zero exposed API keys in repository or frontend bundle.
- Android APK built cleanly in GitHub Actions with `WindowInsetsCompat` edge-to-edge safe-area padding.
