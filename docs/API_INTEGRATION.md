# API Integration Guide — NOVA AI

All AI requests run through the Node.js backend so API keys stay off the client and public APK.

## REST & SSE Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server uptime and boolean provider status (no secrets). |
| `GET` | `/api/config` | Public | Honest model registry, supported languages, limits, and public Supabase config. |
| `POST` | `/api/chat/stream` | Bearer | SSE streaming chat (`delta`, `search`, `done`, `error` events). Supports `mode: "chat" \| "code"`, `webSearch`, `language`, `memories`, and multimodal `attachments`. |
| `POST` | `/api/images/generate` | Bearer | Real text-to-image generation (`1:1`, `16:9`, `9:16`, `4:3`, `3:4`). |
| `POST` | `/api/documents/parse` | Bearer | Multipart document upload (`PDF`, `TXT`, `DOCX`, `CSV`) with magic-byte validation. |
| `POST` | `/api/images/validate` | Bearer | Multipart image validation (`PNG`, `JPEG`, `WEBP`, `GIF`) for vision chat. |
| `POST` | `/api/search` | Bearer | External web search via Tavily or Brave Search API. |
| `DELETE` | `/api/account` | Bearer | Deletes authenticated user data and account (Supabase Admin). |
| `GET` | `/api/admin/overview` | Admin | Server-role-gated analytics, provider health, users, and error logs. |

## Supported AI Providers

1. **Google Gemini (`@google/genai` Interactions API)**
   - Env: `GEMINI_API_KEY`
   - Chat models: `gemini-helium`, `gemini-4-neon`, `gemini-4-carbon`, `gemini-3.5-flash-lite`
   - Image models: `gemini-nano-banana-2.1`, `gemini-3.1-flash-lite-image`
   - Supports built-in web search grounding, multimodal images/PDFs, and streaming.
2. **OpenAI (`OPENAI_API_KEY`)**
   - Optional override: `OPENAI_BASE_URL`
   - Chat models & real image generation.
3. **Anthropic (`ANTHROPIC_API_KEY`)**
   - Streaming messages API.
4. **Custom OpenAI-Compatible Provider**
   - Env: `CUSTOM_AI_BASE_URL`, `CUSTOM_AI_API_KEY`, `CUSTOM_AI_DEFAULT_MODEL`

## Fallback Provider

Set `FALLBACK_PROVIDER=openai` (or `gemini` / `anthropic` / `custom`). If the primary provider throws an error and the fallback provider has a configured API key, the backend automatically fails over transparently.

## Mobile APK Usage (Optional On-Device BYOK)

In the standalone Android APK (or offline web mode without a hosted backend), users can open **Settings**:
- Set **Backend API Base URL** to their deployed Express server (recommended for production).
- Or optionally enter their own **Gemini API Key** directly on-device (stored only in local app storage, never uploaded to GitHub or shared).
