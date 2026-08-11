# Local Learning Quiz Generator

[![Powered by Next.js](https://img.shields.io/badge/Powered%20by-Next.js-black?style=flat&logo=next.js)](https://nextjs.org/)
[![Using TypeScript](https://img.shields.io/badge/Using-TypeScript-blue?style=flat&logo=typescript)](https://www.typescriptlang.org/)
[![Styled with Tailwind CSS](https://img.shields.io/badge/Styled%20with-Tailwind%20CSS-38B2AC?style=flat&logo=tailwind-css)](https://tailwindcss.com/)
[![Components by shadcn/ui](https://img.shields.io/badge/Components-shadcn/ui-black?style=flat)](https://ui.shadcn.com/)
[![AI by Google Gemini](https://img.shields.io/badge/AI%20by-Google%20Gemini-4285F4?style=flat&logo=google)](https://ai.google.dev/)

A web application that automatically creates 4-choice quizzes from local text, image, and PDF files using Google Gemini AI. Quizzes are stored in IndexedDB in the browser.

## Features

- **File upload**: Upload text (.txt), image (.jpg, .jpeg, .png), and PDF (.pdf) files
- **URL content fetching**: Fetch content from URLs via the application's `/api/fetch-url` endpoint (which uses Jina Reader server-side)
- **AI content analysis**: Extract keywords, summaries, and structure via Google Gemini
- **AI quiz generation**: Generate 4-choice quizzes with configurable count, difficulty, and category
- **Single/multi file quiz creation**: Create quizzes from one file or multiple files at once
- **Quiz management**: View, search, filter, edit, and delete quizzes
- **Quiz play**: Timed quiz sessions with category selection
- **Learning history**: Session history with stats and per-question results
- **Weakness review**: Review only incorrectly answered questions from recent completed sessions
- **Category management**: Rename, merge, and organize uncategorized quizzes
- **Regenerate missing quizzes**: Regenerate only the shortfall when AI returns fewer valid items than requested
- **Import/Export**: Quiz data in JSON format
- **PWA / Offline**: Disabled (see [PWA / Offline support](#pwa--offline-support))
- **Theme switching**: Light and dark mode

## Input Support

| Input Type | Supported | Notes |
|---|---|---|
| Text (.txt) | ✅ | Direct text content |
| PDF (.pdf) | ✅ | Sent directly to Gemini as `inlineData` — no local PDF.js extraction |
| Image (.jpg, .jpeg, .png) | ✅ | Sent as base64 to Gemini |
| URL | ✅ | Content fetched via `/api/fetch-url` (Jina Reader server-side), then processed as text |

## How It Works

1. **Upload files** or **fetch URL content** → file content saved to IndexedDB immediately
2. **AI extracts** keywords, summary, and structure (Gemini API) — status tracked as `pending` → `success` or `failed`
3. **You configure** quiz options (count, difficulty, category, prompt)
4. **AI generates** 4-choice quizzes (Gemini API)
5. **You review and edit** quizzes before saving
6. **Quiz data is saved** to IndexedDB with generation metadata
7. **You play quizzes** in timed sessions
8. **Results are tracked** with per-question feedback

If AI analysis fails, the file remains saved and can be reanalyzed later. Quiz generation from files with failed/interrupted analysis shows a warning but is not prohibited.

## External Services

| Service | Purpose | Data Sent |
|---|---|---|
| Google Gemini API | Keyword extraction, summary, quiz generation | File contents, extracted metadata |
| Jina Reader (`r.jina.ai`) | URL content fetching (via `/api/fetch-url`) | URL, page content |

### AI Analysis Status

When files are uploaded or URL content is fetched, the file content is first saved to IndexedDB, then AI analysis begins. The analysis status is tracked in the database:

| Status | Description |
|---|---|
| `pending` | Analysis in progress (or interrupted) |
| `success` | Analysis completed successfully |
| `failed` | Analysis failed |
| (unset) | Legacy data (pre-v3) — keywords/summary/structure may still be present |

- If AI analysis fails, the file itself is still saved. Users can reanalyze later.
- Interrupted analysis is detected when `analysisStatus === "pending"` and `analysisStartedAt` is more than 10 minutes in the past.
- `analysisModel` and `analysisPromptVersion` are saved for traceability.
- Full prompt text, Gemini request/response payloads, and AI response text are **not** saved.

### Quiz Generation Metadata

Generated quizzes include optional metadata fields:
- `sourceFileName` — Source file name
- `generationModel` — Gemini model used for generation
- `generationPromptVersion` — Prompt version (not the full prompt text)
- `generationOptions` — Options used (difficulty, requested count)
- `generatedAt` — Generation timestamp (stored as Date, exported as ISO string)
- `generationSource` — How the quiz was generated (`single-file`, `multi-file`, `import`, or `manual`)
- `fallbackUsed` — Whether a fallback model was used

Prompt text, Gemini payloads, and file base64 content are **not** saved as metadata.

### PDF Processing Policy

PDF files are **not** parsed locally. They are sent directly to the Gemini API as `application/pdf` inlineData. This means:
- PDF content always leaves your browser
- Do not upload confidential or sensitive PDFs
- Maximum PDF file size (upload limit): 20MB pre-base64
- 20MB is the app-enforced upload limit. When a 20MB PDF is base64-encoded and sent as inlineData, the actual request payload may exceed 20MB. This is **not** a guarantee that Gemini's inline data limit will always be satisfied.
- If you consistently encounter payload size errors with large PDFs, consider using smaller files or wait for Gemini Files API support.

### File Deletion Policy

When a file is deleted from IndexedDB, quizzes that were generated from that file are **not** deleted. They remain available for study and are marked as "元ファイル削除済み" (original file deleted) in the quiz list.

## Data Storage

**Local storage (IndexedDB):**
- Uploaded file contents (as Blobs)
- Generated quizzes
- Quiz play results and session history

All of the above are stored in your browser's IndexedDB and are not retained on the application server.

**External transmission during AI processing:**
- When analyzing files or generating quizzes, the file content is sent from your browser through the application's API route to the **Google Gemini API**.
- The application server does not permanently store the transmitted content.
- For **text files**: the text content is sent to Gemini for keyword extraction and quiz generation.
- For **PDF files**: the entire PDF is base64-encoded and sent as `inlineData` to Gemini.
- For **image files**: the image is base64-encoded and sent as `inlineData` to Gemini.
- For **URL content**: the fetched page text is sent to Gemini via the same process as text files.
- **URL fetching flow**: The client sends a URL to `/api/fetch-url`, which validates the URL and fetches content via Jina Reader (`r.jina.ai`). The application server does not permanently store the fetched content.
- **Jina Reader** (`r.jina.ai`): When fetching URL content, the URL and page content are sent to this external service from the server side. The client does not directly contact Jina Reader.

## Local Development

### Prerequisites

- Node.js 22 (recommended)
- A Google Gemini API key ([Google AI Studio](https://aistudio.google.com/app/apikey))

### Setup

```bash
# Clone the repository
git clone https://github.com/sella-roum/local-learning-quiz-generator.git
cd local-learning-quiz-generator

# Install dependencies
npm ci

# Set up environment variables
cp .env.example .env.local
# Then edit .env.local and set your GEMINI_API_KEY
```

### Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|---|
| `GEMINI_API_KEY` | Yes | — | Gemini API key (set in `.env.local`) |
| `FRONTEND_URL` | No | `http://localhost:3000` | CORS allowed origin |
| `ACCESS_CONTROL_ALLOW_ORIGIN` | No | `http://localhost:3000` | Legacy CORS override (FRONTEND_URL takes precedence) |
| `GEMINI_PRIMARY_MODEL` | No | `gemini-3.5-flash` | Primary Gemini model |
| `GEMINI_FALLBACK_MODEL` | No | `gemini-3.1-flash-lite` | Fallback model (used when primary fails) |
| `GEMINI_ENABLE_THINKING` | No | `true` | Enable thinking config (Gemini 2.5 series; Gemini 3 series uses default behavior) |
| `GEMINI_THINKING_BUDGET` | No | `24576` | Thinking budget for models that support it (Gemini 2.5 series; not applied to Gemini 3 series) |
| `APP_ACCESS_TOKEN` | No | — | Optional access token for AI API route protection |

#### APP_ACCESS_TOKEN (API Route Protection)

`APP_ACCESS_TOKEN` provides a simple shared-secret mechanism to protect AI API routes and URL fetch API route from unauthorized use in production. Key points:

- **Local development**: If `APP_ACCESS_TOKEN` is not set, AI APIs work without a token.
- **Production**: If `APP_ACCESS_TOKEN` is not set in production, the AI API routes return HTTP 503.
- **Client-side**: Users are prompted to enter the token via a modal when the server returns 401. The token is stored in `localStorage` (`local-learning-quiz-generator:app-access-token`).
- **Limitations**: This is a **shared-secret** approach, not a per-user authentication system. It is suitable for personal use or limited sharing but not for public-facing multi-user deployments. For public deployments, consider adding proper authentication, server-side rate limiting, or user-owned API keys.

#### Thinking Configuration

Gemini 2.5 series and Gemini 3 series models support a "thinking" (reasoning) process that can improve response quality but may increase token usage and API costs.

Key points:

- **Gemini 3 series** (e.g. `gemini-3.5-flash`): Uses the model's default thinking behavior. No explicit `thinkingBudget` is configured.
- **Gemini 2.5 series**: Supports `thinkingBudget` when `GEMINI_ENABLE_THINKING=true`. Set `GEMINI_THINKING_BUDGET` to control the maximum thinking token budget.
- `GEMINI_ENABLE_THINKING=true` (default): Enables thinking for supported models.
- `GEMINI_THINKING_BUDGET` (default: `24576`): Applied only to models that support `thinkingBudget`, such as Gemini 2.5 series. Values below the model minimum may be ignored or normalized by the server.
- **Cost impact**: Enabling thinking may increase API costs due to additional reasoning tokens. Monitor your Gemini API usage if costs are a concern.

### Commands

```bash
# Development server
npm run dev

# Type check
npm run typecheck

# Lint
npm run lint

# Unit tests
npm run test:unit

# E2E tests (requires Playwright browsers: npx playwright install)
npm run test:e2e

# Full check (typecheck + lint + tests + build)
npm run check

# Production build
npm run build

# Production start
npm start
```

### E2E Testing

E2E tests are designed to run without a real Gemini API key.

- `/api/extract-keywords-summary` and `/api/generate-quiz` are mocked with Playwright `page.route()` in UI-flow tests.
- DB-seeded E2E tests use IndexedDB test data and do not call AI API routes.
- `APP_ACCESS_TOKEN` is not required for local/test E2E because mocked API routes bypass real server-side AI calls.
- If E2E is run against a production-like build with `APP_ACCESS_TOKEN`, seed the same token into localStorage before API requests.
- E2E is separate from the default `npm run check` workflow and runs automatically for pull requests targeting `main`. Use `npm run test:e2e` locally or manually dispatch the GitHub Actions workflow when needed.

### PWA / Offline support

PWA support is currently disabled.

The app remains local-first because files, quizzes, sessions, and results are stored in IndexedDB. However, offline app shell caching and Service Worker-based offline support are not enabled in the current implementation.

AI-powered analysis and quiz generation require network access to Gemini and Jina Reader.

A one-time Service Worker retirement helper is included to unregister previously installed Service Workers and clear Cache Storage after removing `next-pwa`. This cleanup does not delete IndexedDB data.

## Project Architecture

See the following docs for detailed information:

- [Architecture](docs/architecture.md) — Directory structure, data flow, API routes
- [Data Model](docs/data-model.md) — IndexedDB schema, date handling, migration policy
- [Security and Privacy](docs/security-and-privacy.md) — Data storage, external transmission, logging
- [Maintenance](docs/maintenance.md) — Dependencies, CI/CD, testing

## Input Limits

| Input Type | Limit |
|---|---|---|
| Text content | 100,000 characters |
| URL content | 100,000 characters |
| PDF file | 20MB (pre-base64; app-enforced upload limit) |
| Image file | 10MB (pre-base64; app-enforced upload limit) |

These limits apply before data is sent to the Gemini API. They are separate from IndexedDB storage limits.

## Tech Stack

- **Framework**: [Next.js](https://nextjs.org/) (App Router)
- **Language**: [TypeScript](https://www.typescriptlang.org/) (strict mode)
- **UI**: [Tailwind CSS](https://tailwindcss.com/) + [shadcn/ui](https://ui.shadcn.com/)
- **Icons**: [Lucide React](https://lucide.dev/)
- **Animation**: [Framer Motion](https://www.framer.com/motion/)
- **Charts**: [Recharts](https://recharts.org/)
- **Database**: [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API) via [Dexie.js](https://dexie.org/)
- **AI**: [Google Gemini API](https://ai.google.dev/) (`@google/genai`)
- **PWA**: Disabled (planned for future re-implementation)

## License

MIT
