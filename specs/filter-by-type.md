# Filter by type

## Goal

A user can see only the items of one type in their list: only books, only movies, only series or only games. The list without the filter does not change.

Terms used below:

- **Type filter:** the optional `type` query parameter of `GET /media`.
- **Selected items:** the items of the current user that match every filter in the request.

## Behavior: done when

### Type filter

- `GET /media` has one optional query parameter, `type`, with four values: `book`, `movie`, `series`, `game`.
- With `type`, the list contains only items of that type.
- Without `type`, the list contains items of every type, as today.
- One request filters by one type only.

### Other parameters

- `type` and `status` work together: the selected items have both the requested type and the requested status.
- The filters select the items first. The sort orders the selected items. Pagination then splits the sorted result into pages.
- `totalItems` and `totalPages` count the selected items.
- Without `sort`, the selected items come newest first, as today. With `sort`, the rules of `specs/sort-by-rating.md` apply to the selected items.

### Invalid type value

- A `type` parameter with any value other than the four types gets 400. The message names the parameter and says what is wrong with it, as `PRD.md` requires for every query parameter.
- Letter case matters: `type=Book` gets 400.
- An empty value, `type=`, gets 400. It does not mean "every type".
- A repeated parameter, such as `type=book&type=movie`, gets 400.

### Description

- `docs/openapi.yaml` describes the `type` parameter of `GET /media`: its values, the list without it, how it works together with `status` and `sort`, and the 400 response for an invalid value.

### Project docs

- `PRD.md` lists the filter by type under the Browsing feature.
- Open question 5 in `PRD.md` no longer mentions the filter by type. Search by title and other sort orders stay open there.
- The "Reuse before you write" section of `CLAUDE.md` lists `type` among the query parameters of the media list.

### Checks

- `npm test`, `npm run lint`, `npm run typecheck` and `npm run format:check` pass.

## Edge cases

- **No items of the requested type:** an empty `items` array, `totalItems` is 0. The response is a success, not an error.
- **Page after the last one:** an empty `items` array. `totalItems` and `totalPages` describe the selected items, the same as on the other pages.
- **`type` and `status` that match no item together:** the same as no items of the requested type.
- **Misspelled `type` parameter, such as `typ=book`:** it is an unknown parameter, so the API ignores it and returns the list without the type filter. The 400 for unknown parameters is out of scope.
- **Another user's items:** never in the list, whatever the type.

## Out of scope

- More than one type in one request.
- 400 for unknown query parameters.
- A clearer 400 message for a repeated `type` parameter. It gets the usual "Invalid option" message, the same as a repeated `status`.
- The number of items of each type, such as "12 books, 5 games".
- Search by title and sort orders other than by rating. These are open question 5 in `PRD.md`.
- Filters by other fields, such as rating or date.

## Open questions

None.
