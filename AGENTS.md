# Local Learning Quiz Generator — AI Agent Instructions

## Repository Purpose

A web application that automatically creates 4-choice quizzes from local text, image, and PDF files using Google Gemini AI. Quizzes are stored in IndexedDB in the browser.

## Current Execution Plan

For the parallel improvement phase started on 2026-08-11, the current execution plan is:

- `docs/plans/2026-08-11_parallel-improvement-worktree-plan.md`

For task status, implementation scope, lane ownership, worktree usage, merge dependencies, and validation responsibilities in this phase, this plan takes precedence over historical task-priority documents.

The security, secrets handling, prohibited actions, scope restrictions, PDF/external AI API policy, CORS policy, and production logging rules in this file remain mandatory.

### Execution plan expiration

The 2026-08-11 plan is active only until all success conditions in Section 21 of that plan are satisfied.

After those success conditions are met:

- treat the plan as historical documentation rather than an active implementation queue;
- do not re-run Lane A-D merely because they remain documented there;
- follow a newer active plan if one exists;
- if no newer plan exists, inspect the current repository state before choosing the next task instead of falling back mechanically to old task ordering.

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

Outside the active 2026-08-11 parallel improvement phase, when historical plans are intentionally consulted and `docs/plans/2026-06-25_review-feedback-adjustments.md` contradicts earlier historical plans, the adjustments file takes precedence among those historical plans.

## Task Priority

General priority definitions remain:

- P0: Build failure, data corruption, security risk — fix first
- P1: Essential for practical use and continued development
- P2: Maintainability, quality, operability improvements
- P3: UX, learning experience, extensibility

Do not use the old initial TASK-001 / TASK-002 / TASK-016 ordering as the active implementation queue during the active 2026-08-11 parallel improvement phase.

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
- Do not modify another lane's owned production file merely to perform opportunistic cleanup.
- If the active plan limits work to environment/tooling setup, do not mix in unrelated application-level fixes.
- Record deferred follow-ups in the PR body or active plan instead of silently expanding scope.

## Parallel Improvement Lane Rules

During the active 2026-08-11 phase:

- Lane A owns repository/CI/config/export-plan work.
- Lane B owns IndexedDB storage-management UI and related tests.
- Lane C owns API request validation, API route cleanup, `package.json`, and `package-lock.json`.
- Lane D owns targeted accessibility/mobile changes and their E2E coverage.
- API route cleanup, including unused imports in those routes, belongs to Lane C rather than Lane A.
- Lane B and Lane C may be integrated in either order after Lane A; Lane D is integrated after both B and C.

Use the active plan for the exact ownership table and completion conditions.

## Git / Worktree Rules for AI Agents

When an AI agent is assigned to one worktree in the parallel improvement phase:

- Modify only the assigned worktree.
- Do not modify the main integration checkout or another lane's worktree.
- Do not run branch creation, commit, push, merge, rebase, PR creation, or other Git publication operations unless the user explicitly assigns that responsibility.
- If a scope-external issue is found, report it instead of silently expanding the implementation scope.
- Do not resolve cross-lane conflicts by editing another lane's owned files without an explicit ownership decision.

## Verification Commands After Implementation

Standard verification:

```bash
npm ci
npm run check
```

For the active parallel improvement phase, also run the targeted tests specified by the assigned lane.

Full E2E is normally proven by PR CI and again after final integration on `main`; do not duplicate full E2E locally after every unrelated lane change without a specific reason.

The final `0 failed / 0 flaky` proof for this phase must come from the GitHub Actions E2E workflow running with CI semantics on `main`, as described by the active plan.

If `npm run check` fails, run individually as needed:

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
- Behavior tightening or compatibility notes, if applicable
```

## Secrets Handling

- Never commit `.env.local`, API keys, or any secrets.
- `.env.example` is safe to commit and should not contain real keys.
- The `.env` file (without suffix) contains a real API key and must NOT be committed.
- Worktrees do not automatically inherit ignored local env files. Do not solve this by tracking secret-bearing env files.
- Mock-based checks/E2E should not require copying real secrets into every worktree.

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
