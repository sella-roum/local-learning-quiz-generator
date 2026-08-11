# Local Learning Quiz Generator — AI Agent Instructions

## Repository Purpose

A web application that automatically creates 4-choice quizzes from local text, image, and PDF files using Google Gemini AI. Quizzes are stored in IndexedDB in the browser.

## Current Execution Plan

For the parallel improvement phase started on 2026-08-11, the current execution plan is:

- `docs/plans/2026-08-11_parallel-improvement-worktree-plan.md`

For task status, implementation scope, lane ownership, worktree usage, merge order, and validation responsibilities in this phase, this plan takes precedence over historical task-priority documents.

The security, secrets handling, prohibited actions, scope restrictions, PDF/external AI API policy, CORS policy, and production logging rules in this file remain mandatory.

## Historical Plans / Background

The following files remain useful as historical context, but their old task order must not be executed mechanically when it conflicts with the current execution plan.

- `docs/plans/2026-06-27_opencode-environment-setup-plan.md`
- `docs/plans/2026-06-25_improvement-tasks.md`
- `docs/plans/2026-06-25_priority-implementation-steps.md`
- `docs/plans/2026-06-25_review-feedback-adjustments.md`
- `docs/plans/2026-07-03_repository-improvement-backlog.md`
- `README.md`
- `package.json`
- `tsconfig.json`

Outside the 2026-08-11 parallel improvement phase, when historical plans are intentionally consulted and `docs/plans/2026-06-25_review-feedback-adjustments.md` contradicts earlier historical plans, the adjustments file takes precedence among those historical plans.

## Task Priority

General priority definitions remain:

- P0: Build failure, data corruption, security risk — fix first
- P1: Essential for practical use and continued development
- P2: Maintainability, quality, operability improvements
- P3: UX, learning experience, extensibility

Do not use the old initial TASK-001 / TASK-002 / TASK-016 ordering as the active implementation queue during the 2026-08-11 parallel improvement phase. Use the active plan instead.

## Prohibited Actions

- Do not perform UI overhauls unrelated to the active task.
- Do not significantly change the quiz generation prompt unless the active task explicitly requires it.
- Do not revive PDF.js-based local PDF extraction.
- Do not increase `any` or type assertions as a workaround for type errors.
- Do not lower type safety by modifying `skipLibCheck`, `strict`, or similar settings.
- Even if `skipLibCheck: true` exists in `tsconfig.json`, do not change it to work around type errors.
- Do not commit `.env.local`, API keys, or secrets.
- Do not add new `ACCESS_CONTROL_ALLOW_ORIGIN` references.
- CORS allowed origins should use `FRONTEND_URL`.
- Do not output full AI responses, file contents, or generated quiz content in production logs.

## Scope Restrictions

- Keep changes within the scope of the active task/PR.
- For the parallel improvement phase, stay within the assigned lane and file-ownership rules unless the active plan explicitly permits a shared documentation update.
- If the active plan limits work to environment/tooling setup, do not mix in unrelated application-level fixes.
- Record deferred follow-ups in the PR body or the active plan instead of expanding scope.

## Git / Worktree Rules for AI Agents

When an AI agent is assigned to one worktree in the parallel improvement phase:

- Modify only the assigned worktree.
- Do not modify the main integration checkout or another lane's worktree.
- Do not run branch creation, commit, push, merge, rebase, PR creation, or other Git publication operations unless the user explicitly assigns that responsibility.
- If a scope-external issue is found, report it instead of silently expanding the implementation scope.

## Verification Commands After Implementation

Standard verification:

```bash
npm ci
npm run check
```

For the parallel improvement phase, also run the targeted tests specified by the active lane. Full E2E is normally proven by PR CI and again after final integration on `main`; do not duplicate full E2E locally after every unrelated lane change unless there is a specific reason.

If `npm run check` fails, run individually:

```bash
npm run typecheck
npm run lint
npm run test:unit
npm run build
```

Use `npm ci` for standard verification. Use `npm install` only when the active task changes dependencies and a lockfile update is required.

## PR Body Template

```markdown
## Summary

- List of changes made

## Scope

What this PR covers and what it explicitly does not cover.

## Verification

- [ ] npm ci
- [ ] npm run check
- [ ] lane-specific targeted tests
- [ ] PR CI / E2E

## Notes

- Any skipped verifications with reasons
- Unresolved issues
- Deferred scope
```

## Secrets Handling

- Never commit `.env.local`, API keys, or any secrets.
- `.env.example` is safe to commit and should not contain real keys.
- The `.env` file (without suffix) contains a real API key and must NOT be committed.
- Worktrees do not automatically inherit ignored local env files. Do not solve this by tracking secret-bearing env files.

## PDF / External AI API Sending

- PDF files are sent directly to the Gemini API as `inlineData` (base64-encoded `application/pdf`).
- PDF.js-based local text extraction must not be revived.
- The UI and README must clearly state that files are sent to external AI APIs.
- Maximum PDF file size: 20MB pre-base64 (app-enforced upload limit; post-base64 payload may exceed 20MB).

## CORS Policy

- Allowed origins use `FRONTEND_URL` environment variable.
- Do not add `ACCESS_CONTROL_ALLOW_ORIGIN`.
- Do not add new CORS-related environment variables.

## Production Log Suppression

- Do not output full AI responses, file contents, or generated quiz text in production logs.
- In production (`NODE_ENV === "production"`), limit logs to error types, HTTP status codes, model names, and input types.
- Do not suppress error messages to the point where debugging becomes impossible.
