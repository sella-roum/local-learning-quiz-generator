# Security and Privacy

## Data Storage

### Local (IndexedDB)

The following data is stored exclusively in the browser's IndexedDB:

- Uploaded file contents (as Blobs)
- Generated quizzes
- Quiz play results and session history
- Application preferences

**External transmission during AI processing:**
When analyzing files or generating quizzes, the file content is sent from the browser through the application's API route to the Google Gemini API. The application server does not permanently store the transmitted content.

| File Type | How it is Sent |
|---|---|
| Text (.txt) | Text content is sent to Gemini for keyword extraction and quiz generation |
| PDF (.pdf) | The entire PDF is base64-encoded and sent as `inlineData` to Gemini |
| Image (.jpg, .jpeg, .png) | The image is base64-encoded and sent as `inlineData` to Gemini |
| URL content | Fetched page text is sent to Gemini via the same process as text files |

### Environment (Server-side)

The following data exists only in environment variables on the server:

- `GEMINI_API_KEY` — API key for Google Gemini
- `FRONTEND_URL` — CORS origin configuration
- `APP_ACCESS_TOKEN` — Optional access token for API route protection
- Model configuration options

## External Data Transmission

### Google Gemini API

File contents are sent to Google Gemini API for:

1. **Keyword and summary extraction** (`/api/extract-keywords-summary`)
2. **Quiz generation** (`/api/generate-quiz`)

Data sent includes:

- File content (text, base64-encoded PDF/image data)
- File type and metadata
- Extracted keywords and summary (for quiz generation)

**What is NOT sent:**

- Quiz play results
- Session history
- User preferences

### Jina Reader

When a user inputs a URL for content fetching:

- The URL is sent to `/api/fetch-url` (server-side)
- The server validates the URL (protocol check, private IP block, etc.) via `validateTargetUrl()`
- The server fetches content via Jina Reader (`r.jina.ai`) — the server never directly fetches the target URL
- The fetched page content is returned to the client and stored locally in IndexedDB
- The application server does not permanently store the fetched content

**SSRF Mitigation:**

Initial SSRF mitigation is hostname / IP literal / URL正規化ベース:
- `localhost`, `localhost.`, `*.localhost`, `*.localhost.` を拒否 (正規化後hostname判定)
- Private IPv4 ranges are blocked:
  - `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10` (CGNAT), `127.0.0.0/8`
  - `169.254.0.0/16`, `172.16.0.0/12`, `192.168.0.0/16`
- Private/special IPv6 addresses are blocked:
  - `::` (unspecified), `::1` (loopback)
  - `fc00::/7` (unique-local), `fe80::/10` (link-local)
  - IPv4-mapped IPv6 (`::ffff:x.x.x.x`) で埋め込まれたIPv4がprivate/loopback/CGNATに該当するもの
- Jina Reader URL拒否はparsed hostnameベース (userinfo付きや末尾ドット、大文字小文字を含む表現も拒否)
- IPv4 shorthand / 数値表現 (例: `http://127.1`, `http://2130706433`) を拒否
- 数字・ドットのみで構成されるhostnameは不正として拒否
- Only `http:` and `https:` protocols are allowed

**Known Limitations:**
- DNS rebindingや、通常ドメインがprivate IPへ解決されるケースの厳密な検出は、この実装では実施していません
- 必要になった場合は、DNS解決・timeout・キャッシュ・再検証を含む追加対策を別TASKで実装します
- These limitations are acceptable for personal/small-team use but should be addressed for public deployments

### PDF Processing

PDF files are sent directly to the Gemini API as `application/pdf` inlineData. No local PDF text extraction is performed. This means:

- PDF contents are always sent to an external API
- Users should not upload confidential PDFs

## API Key Handling

- `GEMINI_API_KEY` is set in `.env.local` (or server environment)
- It is never exposed to the client-side code
- It is never logged
- It is never committed to the repository

## APP_ACCESS_TOKEN (API Route Protection)

The application supports optional shared-secret protection for AI API routes:

- `APP_ACCESS_TOKEN` environment variable controls access to `/api/generate-quiz`, `/api/extract-keywords-summary`, and `/api/fetch-url`
- In production: if `APP_ACCESS_TOKEN` is not set, routes return 503 `CONFIGURATION_REQUIRED`
- If set, requests must include a matching `X-App-Access-Token` header, otherwise 401 `UNAUTHORIZED` is returned
- In development, no token is required if `APP_ACCESS_TOKEN` is not set
- The client stores the token in `localStorage` and prompts the user if a 401 is received
- This is a shared-secret mechanism suitable for personal use or limited sharing, not for public-facing multi-user deployments

## Quiz Generation Metadata

Generated quizzes include optional metadata for quality tracking:

- `sourceFileName` — Source file name used for quiz generation
- `generationModel` — Gemini model used for generation
- `fallbackUsed` — Whether a fallback model was used
- `generationPromptVersion` — Prompt version identifier (not the full prompt text)
- `generationOptions` — Options used (difficulty, requested count)
- `generatedAt` — Generation timestamp

**What is NOT saved as metadata:**
- Prompt text (full or partial)
- Gemini API payload (full or partial)
- File content (text, base64-encoded PDF/image data)
- AI response (full or partial)

## File Analysis Error Handling

When AI analysis fails:
- `analysisError` stores a user-facing error message (not the full AI response or file content)
- The original file content is **not** stored in `analysisError`
- The full AI response is **not** stored in `analysisError`
- Users can reanalyze files; on reanalysis, `analysisError` is cleared

## Production Logging Policy

In production (`NODE_ENV === "production"`):

- **DO NOT log**: Full AI responses, file contents, generated quiz content, URL fetch target URLs, Jina Reader URLs, fetched URL content
- **OK to log**: Error types, HTTP status codes, model names, input types, hostname (not full URL), content length
- Error messages should be descriptive enough for debugging but should not contain sensitive data

See `AGENTS.md` for the full logging policy.

## CORS Configuration

- Allowed origins are controlled by the `FRONTEND_URL` environment variable
- `ACCESS_CONTROL_ALLOW_ORIGIN` is kept for backward compatibility
- `FRONTEND_URL` takes precedence when both are set
- No wildcard CORS is used in production

## Security Checklist

- [x] No secrets committed to repository
- [x] `.env.local` is in `.gitignore`
- [x] `.env.example` contains only placeholder values
- [x] API keys are server-side only
- [x] File upload size limits enforced
- [x] Path traversal protection on document routes
- [x] CORS restricted to configured origins
- [x] Production logging avoids sensitive content
- [x] External API usage is documented in UI
- [x] PDF direct-send policy is documented
- [x] APP_ACCESS_TOKEN protection available for production deployments
- [x] URL fetch API validates target URL (protocol, private IP, localhost, Jina Reader hostname blocked)
- [x] URL fetch API uses Jina Reader proxy, never directly fetches target URL
- [x] URL content size limit enforced server-side (stream-based early abort)
- [x] URL fetch API does not log full content or target URL in production (hostname only)
- [x] Client never directly accesses Jina Reader
- [x] Fetch timeout implemented (10s) with guaranteed timer cleanup
- [x] IPv4 shorthand / numeric expressions rejected
- [x] IPv4-mapped IPv6 private addresses rejected
- [x] Jina Reader URL detection uses parsed hostname (not raw string prefix)
