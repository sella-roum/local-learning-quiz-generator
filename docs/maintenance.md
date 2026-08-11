# Maintenance

## Dependency Updates

### Dependabot Configuration

The repository uses Dependabot for automated dependency updates.

**Grouping:**

- Production patch updates are grouped into a single PR
- Development minor/patch updates are grouped into a single PR
- Security updates are grouped separately for production and development

**Auto-merge Policy:**

- Auto-merge is enabled for patch and minor updates only (detected via `dependabot/fetch-metadata` `update-type`)
- Major updates (`update-type === "version-update:semver-major"`) require manual review and are excluded from auto-merge
- CI must pass before auto-merge (wait-on-check-action)
- A `DEPENDABOT_MERGE_TOKEN` (set in Dependabot secrets, not repository secrets) and `GITHUB_TOKEN` are required for the auto-merge workflow

### Manual Update Process

1. Check Dependabot PRs daily
2. Review changelog/breaking changes for major updates
3. Run `npm ci && npm run check` locally before approving
4. For major updates, create a dedicated branch and test thoroughly

### Version Policy

- **Patch updates** (`1.0.x → 1.0.y`): Auto-merge if CI passes
- **Minor updates** (`1.x.0 → 1.y.0`): Auto-merge if CI passes
- **Major updates** (`x.0.0 → y.0.0`): Manual review required
- **Security updates**: Prioritize and apply within 7 days

## CI/CD

### GitHub Actions Workflow

The CI workflow runs on every push and pull request:

1. `npm ci` — Clean install
2. `npm run typecheck` — TypeScript type checking
3. `npm run lint` — ESLint
4. `npm run test:unit` — Vitest unit/integration tests
5. `npm run build` — Next.js production build

E2E tests with Playwright run as a separate job (not part of the main `check` command).

### E2E Test Coverage

The following E2E test files have been added for new features:

- `tests/e2e/review-mode-flow.spec.ts` — Weakness review mode display and interaction
- `tests/e2e/category-management-flow.spec.ts` — Category list, rename, merge, organize
- `tests/e2e/regenerate-missing-flow.spec.ts` — Quiz shortage warning and regenerate button

E2E tests use two strategies:
- **API-mocked tests**: `page.route()` mocks `/api/extract-keywords-summary` and `/api/generate-quiz` (e.g., `quiz-generation-flow.spec.ts`, `regenerate-missing-flow.spec.ts`)
- **DB-seeded tests**: IndexedDB is seeded directly via `page.evaluate()` without calling any AI APIs (e.g., `review-mode-flow.spec.ts`, `category-management-flow.spec.ts`, `quiz-play-flow.spec.ts`)

### Pre-merge Checklist

- [ ] `npm ci` passes
- [ ] `npm run typecheck` passes
- [ ] `npm run lint` passes
- [ ] `npm run test:unit` passes
- [ ] `npm run build` passes
- [ ] `npm run check` passes (includes all of the above)
- [ ] Manual testing completed for affected features
- [ ] Security/privacy impact reviewed

## Environment Variables

| Variable | Required | Notes |
|---|---|---|
| `GEMINI_API_KEY` | Yes | Google Gemini API key |
| `FRONTEND_URL` | No | CORS origin (default: `http://localhost:3000`) |
| `ACCESS_CONTROL_ALLOW_ORIGIN` | No | Backward-compatible CORS override |
| `GEMINI_PRIMARY_MODEL` | No | Primary Gemini model (default: `gemini-3.5-flash`) |
| `GEMINI_FALLBACK_MODEL` | No | Fallback model (default: `gemini-3.1-flash-lite`) |
| `GEMINI_ENABLE_THINKING` | No | Enable thinking config (default: `true`; Gemini 3 series uses default behavior) |
| `GEMINI_THINKING_BUDGET` | No | Thinking budget for models that support it (Gemini 2.5 series; default: `24576`) |
| `APP_ACCESS_TOKEN` | No | Optional access token for AI API route protection |

### Adding New Environment Variables

1. Add to `.env.example` with a placeholder
2. Add to the README table
3. Add to this file
4. Update validation logic if needed
5. Never commit real values

## Database

### Schema Changes

See `docs/data-model.md` for migration policy.

Key points:
- Prefer additive changes
- Document version history in `src/lib/db.ts`
- Test migrations with real data before deploying

### Backup

There is no automated backup for IndexedDB data. Users should use the export feature to create JSON backups of their quizzes.

## Testing

### Unit Tests

Run with: `npm run test:unit`

Located in `tests/unit/`. Test pure functions and business logic without external dependencies.

### API Tests

Run with: `npm run test:unit` (included in the same run)

Located in `tests/api/`. Test helper functions used in API routes without external API calls.

### E2E Tests

Run with: `npm run test:e2e`

Located in `tests/e2e/`. Requires Playwright browsers installed (`npx playwright install`).

E2E tests require a running development server (handled automatically by Playwright's webServer config).

**Mock strategy:**

E2E tests are split into two categories:

1. **UI-flow E2E** (`quiz-generation-flow.spec.ts`) — Uses `page.route()` to mock `/api/extract-keywords-summary` and `/api/generate-quiz`. Verifies the full UI flow from file upload to quiz saving without calling real AI APIs.

2. **DB-seeded E2E** (`quiz-play-flow.spec.ts`, `import-export-flow.spec.ts`) — Seeds test data into IndexedDB via `page.evaluate()`. Does not call any AI API routes. Used for testing play, results, and import/export flows.

**Token handling:**

- E2E tests do not require `APP_ACCESS_TOKEN`.
- Mocked API routes bypass server-side AI calls, so no token is needed even in development.
- If E2E is run against a production build with `APP_ACCESS_TOKEN` set, the same token must be seeded into localStorage before API requests.
- E2E is separate from the default `npm run check` workflow and runs automatically for pull requests targeting `main`. Use `workflow_dispatch` on the E2E GitHub Actions workflow for a manual run or run locally with `npm run test:e2e`.
