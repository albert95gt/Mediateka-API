# Sort by rating

## Goal

A user can see their list ordered by rating: the best-rated items first, or the worst-rated first. The default order of the list does not change.

Terms used below:

- **Rated item:** a completed item with a rating.
- **Unrated item:** any item without a rating. This includes every `planned` and `in_progress` item, and every completed item without a rating.

## Behavior: done when

### Default order

- `GET /media` without the `sort` parameter returns items newest first, by the date the item was added, as today.

### Sort by rating

- `GET /media` has one optional query parameter, `sort`, with three values:
  - `rating_desc`: highest rating first.
  - `rating_asc`: lowest rating first.
  - `rating`: the same as `rating_desc`.
- Rated items come first, ordered by rating in the requested direction.
- Unrated items stay in the list and come after all rated items, in both directions.
- Items with the same rating are ordered newest first, by the date they were added. The same order applies inside the group of unrated items. The direction of the rating sort does not change this order.
- Items with the same rating and the same date added are ordered by `id`, higher `id` first, as in the default list. So every request gives one stable order.

### Filter and pages

- The status filter selects the items first. The sort orders the selected items. Pagination then splits the sorted result into pages.
- `totalItems` and `totalPages` count the items that the filter selected.
- Consecutive pages of one sorted list contain no item twice and miss no item, as long as the data does not change between the requests.

### Invalid sort value

- A `sort` parameter with any other value gets 400. The message names the parameter and says what is wrong with it, as `PRD.md` requires for every query parameter.

### Description

- `docs/openapi.yaml` describes the `sort` parameter of `GET /media`: its values, the order without it, the place of unrated items, the order of equal ratings, and the 400 response for an invalid value.

### Project docs

- `PRD.md` lists the sort by rating under the Browsing feature.
- Open question 5 in `PRD.md` no longer mentions the sort by rating. Search by title and other sort orders stay open there.
- The List section of the business rules in `PRD.md` states the order rules: unrated items last, equal ratings newest first, equal dates by the higher `id` first.
- The "Reuse before you write" section of `CLAUDE.md` lists `sort` among the parameters of `listMediaQuerySchema` and says that new sort orders go into `mediaSortSchema`.

### Checks

- `npm test`, `npm run lint`, `npm run typecheck` and `npm run format:check` pass.

## Edge cases

- **Only unrated items:** for example with `status=planned` or `status=in_progress`. The sorted list has the same order as the default list: newest first.
- **`status=completed`:** completed items without a rating are unrated. They come after all rated items.
- **All rated items have the same rating:** they come newest first, and all of them still come before every unrated item.
- **Page after the last one:** an empty `items` array, as without the sort.
- **Empty list:** an empty `items` array, `totalItems` is 0.
- **Misspelled `sort` parameter:** it is an unknown parameter, so the API ignores it and returns the default order. The 400 for unknown parameters is out of scope.
- **Another user's items:** never in the list, as without the sort.

## Out of scope

- Sort by other fields, such as title, completion date or type. This is open question 5 in `PRD.md`.
- Sort by more than one field in one request.
- 400 for unknown query parameters.
- Changes to the rating rules: which items have a rating, and whether a user can remove it. These are open questions 3 and 4 in `PRD.md`.
- The filter by type. It is a separate task in `ROADMAP.md`.
- A clearer 400 message for a repeated `sort` parameter, such as `?sort=rating&sort=rating`. Today it gets the usual "Invalid option" message, the same as a repeated `status`.
- Reading the items and their count in one transaction. The list already reads them separately, so the totals can differ from the items if the data changes between the two reads.
- A database index for the sort by rating. There is no confirmed performance problem.

## Open questions

None.
