# CLAUDE.md

## Docs

- `PRD.md`: product scope, business rules and open product questions. Read it before you add or change a feature, an endpoint, a validation rule or the data model. If the task depends on an open question there, ask the user.
- `ROADMAP.md`: read it when you choose or plan the next task.
- `docs/openapi.yaml`: the API description that `/docs` shows. A change to an endpoint includes an update of this file: paths, fields, limits and response codes. `npm test` compares only the set of endpoints (method and path), so check the rest yourself.
- `specs/`: feature specifications. Read the feature's spec before you plan, implement or change that feature.

## Reuse before you write

Schemas:

- Media fields: `mediaTypeSchema`, `mediaStatusSchema`, `ratingSchema` in `src/media/media.schema.ts`. `titleSchema` is private there; export it when another file needs it.
- Media requests: `createMediaSchema`, `updateMediaSchema`, `listMediaQuerySchema` (`type` and `status` filters, `sort`, `page`, `perPage`), `mediaIdParamsSchema` in the same file. Add new list parameters to `listMediaQuerySchema`, and new sort orders to `mediaSortSchema`.
- Auth requests: `registerSchema`, `loginSchema` in `src/auth/auth.schema.ts`. Its private `emailSchema` lowercases the email; use it for every email input.
- Input types: use the `z.infer` types exported next to the schemas.

Helpers:

- `validate({ body, query, params })` in `src/middleware/validate.ts`: all request validation goes through it in the router.
- `authenticate` and `getAuthUser(res)` in `src/middleware/authenticate.ts`: protect a route, then read the current user in the controller.
- `readSessionToken`, `setSessionCookie`, `clearSessionCookie` in the same file: all session cookie access.
- `hashToken` in `src/helpers/hash-token.ts`: the database stores only token hashes.
- `applyCompletionRule` in `src/media/completion-rule.ts`: the only place that computes `status`, `rating` and `completedAt`. Every write to these fields goes through it.
- `mediaSelect` in `src/media/media.service.ts`: the response shape of a media item. It leaves out `userId`.
- `prisma` in `src/db/prisma.ts`, `logger` in `src/logger.ts`, `env` in `src/config/env.ts`: import these instances. New environment variables go into `envSchema`.

Errors: throw `createError(status, message)` from `http-errors`, or a `ZodError` for a field error (example: `completion-rule.ts`). `errorHandler` in `src/middleware/error-handler.ts` builds the response.

## Checks

Run all four before you report a code change as done:

- `npm test` (one file: `npm test -- src/media/completion-rule.test.ts`)
- `npm run lint`
- `npm run typecheck`
- `npm run format:check` (also checks Markdown files)

## Pitfalls

- `npm run db:reset` deletes all data in `dev.db`. Run it only when the user asks.
- `npm test` deletes and recreates `test.db`; it leaves `dev.db` alone. Vitest finds tests only in `src/`.
- Node runs the `.ts` files directly, with no build. Relative imports need the `.ts` extension, type-only imports need `import type`, and only erasable syntax works: use union types or Zod enums in place of TypeScript `enum`.
- `generated/prisma` is gitignored generated code. After a change in `prisma/schema.prisma`, run `npx prisma generate`.
- Parsed values: the body is in `req.body`, but the query is in `res.locals.query` and the params are in `res.locals.params`. `req.query` and `req.params` hold the raw strings.
- Body schemas reject unknown keys with 400. `listMediaQuerySchema` drops unknown parameters silently, so a misspelled filter returns the unfiltered list.
- SQLite has no CHECK constraints for enums, title length or rating. Only the application enforces them, so direct Prisma writes (seed, tests) can store invalid data.
- Every media query filters by `userId`. An item of another user gives 404, the same as a missing item.
- `src/middleware/authenticate.ts` imports `src/auth/auth.service.ts`. Keep the service free of middleware imports, or you create an import cycle.
