# NOVA AI — Advanced Personal AI Assistant

NOVA AI is an original, production-ready AI assistant built with **React + TypeScript + Tailwind CSS**, **Node.js + Express + TypeScript**, **Supabase (PostgreSQL + Auth + RLS + Storage)**, **pluggable LLM providers (Gemini, OpenAI, Anthropic, Custom)**, and **Capacitor Android**.

> **Zero fake AI responses & honest model availability:** Providers only appear as **Connected** when their server-side API key is configured (or when a user enters an optional on-device Gemini BYOK key in Settings). No API keys are ever committed to source control or bundled into the public APK.

## Key Features

- **Authentication & Security:** Email/password signup & login, Google OAuth (via Supabase), forgot/reset password, email verification, local PBKDF2-SHA256 guest/offline mode, session management, account deletion, protected routes, strict RLS across 11 PostgreSQL tables, Helmet, CORS allowlist, Zod validation, rate limiting, and magic-byte file upload verification.
- **Advanced AI Chat:** Multi-turn streaming SSE chat, stop generation, regenerate, edit message, copy/retry, Markdown + GFM tables + KaTeX math + syntax highlighting (`rehype-sanitize`), 20+ languages including **English, Hindi, Hinglish, and Assamese**.
- **Pluggable Model System:** Gemini (`gemini-helium`, `gemini-4-neon`, `gemini-4-carbon`, `gemini-3.5-flash-lite`), OpenAI, Anthropic, and custom OpenAI-compatible endpoints with automatic fallback provider support.
- **Voice Assistant:** Browser Speech-to-Text + Text-to-Speech, voice selection, speed control, auto-play, mute/unmute, and explicit mic-permission UX.
- **Image Understanding & Generation:** Photo upload / device camera capture for vision models, plus real text-to-image generation (`gemini-nano-banana-2.1` / `gemini-3.1-flash-lite-image` / OpenAI image generation) with preview, download, and history.
- **Document & File Analysis:** Validated **PDF, TXT, DOCX, CSV** parsing (`pdf-parse`, `mammoth`) with upload limits, summarize/ask/extract workflows.
- **AI Coding Assistant Workspace:** HTML/CSS/JS/React/Python editor, generate/explain/debug/format actions, copy/download, and safe sandboxed `<iframe sandbox="allow-scripts">` live preview.
- **Web Search:** Real search grounding (Gemini built-in search or Tavily/Brave API) with clickable source citations separated from model explanations.
- **Memory, History, Profile, Settings & Admin Dashboard:** User-controlled memory CRUD, search/rename/archive/export/delete conversations, dark/light/system themes, font size, voice/privacy/notification settings, and server-side role-gated Admin Dashboard (`admin_roles` / `ADMIN_EMAILS`).
- **Android APK Ready:** Capacitor Android project with Android 15/16 edge-to-edge safe-area padding (`WindowInsetsCompat`) and automated GitHub Actions APK Release builds.

## Project Structure

```text
nova-ai/
├── .github/workflows/build-apk.yml   # Automated Android APK build & GitHub Release
├── .env.example                      # Server & client environment template
├── package.json                      # Root scripts
├── vercel.json                       # Vercel frontend deployment config
├── docs/
│   ├── SETUP.md
│   ├── API_INTEGRATION.md
│   ├── DEPLOYMENT.md
│   └── TESTING.md
├── supabase/
│   ├── migrations/
│   │   ├── 001_initial_schema.sql    # 11 tables, indexes, triggers, RLS
│   │   └── 002_storage_policies.sql  # Private storage bucket + user policies
│   └── backup.sh                     # pg_dump backup script
├── server/                           # Node.js + Express + TypeScript API
│   ├── src/
│   │   ├── config/                   # env, supabase, models registry
│   │   ├── middleware/               # auth, rate limiting, magic-byte upload
│   │   ├── routes/api.ts             # REST & SSE endpoints
│   │   ├── services/                 # AI providers, image gen, doc parsing, web search
│   │   └── index.ts
│   └── tests/api.test.ts             # Automated backend contract & security tests
└── client/                           # React 18 + TypeScript + Tailwind + Vite + Capacitor
    ├── android/                      # Capacitor Android project
    ├── capacitor.config.json
    ├── public/nova-logo.svg
    └── src/
        ├── components/               # MarkdownMessage, VoiceOverlay
        ├── lib/                      # api, storage, supabase, voice
        ├── pages/                    # AuthPage, CodeWorkspace, WorkspacePages
        ├── types/
        └── App.tsx
```

## Quick Start

```bash
# 1. Copy environment variables
cp .env.example server/.env

# 2. Install dependencies
npm --prefix server install
npm --prefix client install

# 3. Build & test backend
npm --prefix server run build && npm --prefix server test

# 4. Run dev servers (two terminals)
npm --prefix server run dev   # http://localhost:4000
npm --prefix client run dev   # http://localhost:5173
```

See [docs/SETUP.md](docs/SETUP.md), [docs/API_INTEGRATION.md](docs/API_INTEGRATION.md), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), and [docs/TESTING.md](docs/TESTING.md) for full details.
