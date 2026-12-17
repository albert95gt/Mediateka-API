# API documentation

## Goal

Anyone can read what the Mediateka API does and try it from a browser page. The description matches the current behavior of the API and stays in step with the code.

## Behavior: done when

### Page

- `/docs` shows a Swagger UI page with all 9 existing endpoints.
- The page opens without a session, in every environment, including production.
- "Try it out" sends real requests to the server that serves the page, for every endpoint, including changes and deletion.
- **Required:** a person logs in as the demo user on the page with `POST /auth/login`, then runs `GET /media` there and gets 200 with that user's items. Both steps happen on the page alone. Verify this in a browser, including that the items belong to the demo user. This applies where the seed data is loaded.
- The page does not show the demo user's email or password. The reader takes them from `README.md`.

### Description

- `docs/openapi.yaml` describes the fields, limits, responses and errors of all 9 endpoints as they work today.
- Its text is in English.
- It is available as a file in the repository. The server has no separate address for it; the page is the only way to see it over HTTP. The page gets the description inside its own script.

### Keeping it current

- `npm test` fails when the set of endpoints in the code differs from the set in the description: an endpoint was added, removed or renamed on one side only.
- The Docs section of `CLAUDE.md` says that a change to an endpoint includes an update of `docs/openapi.yaml`. The rule covers fields, limits and response codes, which the automatic check does not compare.

### Project docs

- `PRD.md` describes the page and lists it as an exception to the rule that everything except registration, login and logout requires a session.
- `README.md` has a short section with the address of the page.

### Installation

- The Swagger UI package sends no telemetry during `npm install`: `package.json` turns off the analytics script that comes with it.

### Checks

- `npm test`, `npm run lint`, `npm run typecheck` and `npm run format:check` pass.

## Edge cases

- **Protected endpoint without a session:** the request from the page gets 401, the same as from any other client. Opening the page gives no access to data.
- **Deletion from the page:** it is permanent, as `PRD.md` says.
- **Unknown query parameter:** the description says that `GET /media` ignores it, because that is the current behavior. `PRD.md` requires 400, which is not implemented yet. The description changes together with the code that implements it.
- **Invalid query parameter value:** the description says 400.
- **Database without the seed data, for example in production:** the demo user does not exist there, and nothing creates it automatically. The page still opens.
- **`docs/openapi.yaml` is missing or damaged:** `/docs` returns 503. The server still starts, and all API endpoints keep working.
- **No internet access:** the page does not have to work.
- **The page itself:** `/docs` is not part of the API. The description leaves it out, and the endpoint check accepts that.
- **Other addresses under `/docs`:** an unknown address, or a method other than `GET`, gets the usual 404 of the API, not the page.
- **The package's own page:** the Swagger UI package contains a page with a demo of another API. `/docs/index.html` redirects to `/docs/`, and the settings of that demo give 404.
- **Change in `docs/openapi.yaml`:** the server reads the file once, at startup. The page shows the change after a restart.

## Out of scope

- Changes to the behavior of existing endpoints, including 400 for unknown query parameters.
- Sorting by rating and the filter by type. Their own tasks add them to the description.
- An automatic check of fields, limits and response codes.
- CORS, API versions in addresses and client generation.
- A custom page design and translations.

## Open questions

None.
