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

- The URL is sent to `r.jina.ai`
- The fetched page content is returned and stored locally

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

- `APP_ACCESS_TOKEN` environment variable controls access to `/api/generate-quiz` and `/api/extract-keywords-summary`
- In production: if `APP_ACCESS_TOKEN` is not set, routes return 503 `CONFIGURATION_REQUIRED`
- If set, requests must include a matching `X-App-Access-Token` header, otherwise 401 `UNAUTHORIZED` is returned
- In development, no token is required if `APP_ACCESS_TOKEN` is not set
- The client stores the token in `localStorage` and prompts the user if a 401 is received
- This is a shared-secret mechanism suitable for personal use or limited sharing, not for public-facing multi-user deployments

## Production Logging Policy

In production (`NODE_ENV === "production"`):

- **DO NOT log**: Full AI responses, file contents, generated quiz content
- **OK to log**: Error types, HTTP status codes, model names, input types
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
