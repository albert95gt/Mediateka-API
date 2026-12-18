# Mediateka API: product requirements

## Product

Mediateka is a REST API for a personal list of books, movies, series and games. It has no frontend.

Each user is one person who keeps their own list. Users do not see each other's items.

## Features

- **Account:** register, log in, log out, get the current user. Registration also logs the user in.
- **Media list:** add, view, change and delete items.
- **Browsing:** the list is paginated, newest items first, with an optional filter by status and an optional sort by rating.
- **API documentation:** the page `/docs` describes all endpoints and sends real requests to the server that serves it. It opens without a session, in every environment. It gives no access to data: a protected endpoint still needs a session.

Each item has a title, a type (`book`, `movie`, `series`, `game`), a status (`planned`, `in_progress`, `completed`), an optional rating and a completion date.

## Business rules

### Access

- Everything except registration, login, logout and the documentation page `/docs` requires a session.
- An item of another user looks the same as an item that does not exist: 404.
- An email belongs to one account. Letter case does not matter.
- A password has at least 8 characters.
- A session ends 7 days after login. Activity does not extend it. Logout ends only the current session.

### Items

- A title has 1 to 100 characters, without the spaces around it.
- A new item is `planned` unless the request gives another status.
- An item can move from any status to any other status.
- Duplicates are allowed, including the same title with the same type.
- Deletion is permanent.

### Completion and rating

- A rating is an integer from 1 to 5. Only completed items have one, and it is optional.
- The server sets the completion date when an item becomes `completed`. The user cannot set or change it.
- Changes to an item that stays `completed` keep its completion date.

### List

- A page has 20 items by default and 100 at most.
- In the sort by rating, items without a rating always come last. Items with the same rating are ordered by the date they were added, newest first, and items with the same date by `id`, descending.

### Query parameters

- A request with an unknown query parameter or an invalid parameter value gets 400. The message names the parameter and says what is wrong with it.
- Not implemented yet for unknown parameters: today the API ignores them. Invalid values already give 400.

## Out of scope

There are no other features or rules. In particular, there are no roles, shared lists, password reset or account deletion, and no more statuses or item fields are needed. A trash or undo for deleted items is not needed for now.

## Open questions

The user has not decided these points. "Today" describes the current code, not a decision.

1. Is this a learning project only, or will it go to production? Today: the README calls it a learning project.
2. Which client will call the API: a browser, a mobile app, only `curl`? Today: CORS is not configured.
3. When an item leaves `completed`, must its rating and completion date be lost? How should a second reading or viewing work? Today: both are erased, and completing the item again sets a new date.
4. Can a user remove a rating and keep the item `completed`? Today: no, only replace it.
5. Does the list need a search by title, or sort orders other than by rating? Today: neither. The filter by type is decided and planned in `ROADMAP.md`.
