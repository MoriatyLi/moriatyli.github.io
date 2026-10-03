# Article reader polish

The user approved the reader improvements proposed in the website review: chapter navigation, publication/revision dates, link copying, related articles, removal of a repeated leading title, and opaque reading surfaces while retaining NIGHT/PAPER.

## Design

- Keep the existing static/offline architecture and `#book-<id>` links.
- Show explicit, validated publication/revision metadata only. Read a leading metadata block after the optional H1. Do not infer dates from citations, filesystem timestamps, or upload times. Missing dates remain empty; the reader explains when publication is unrecorded. Index years use confirmed publication years.
- Add an inline chapter directory, expanded on desktop and collapsed on narrow screens, with a persistent toolbar shortcut. Entries scroll and focus the actual headings without replacing the article hash. Hide the directory for articles without headings.
- Add a copy-link toolbar action, an accessible success message, and a selectable manual link if clipboard access is unavailable.
- Recommend up to three other articles using shared tags and collection, with deterministic ordering and no unrelated fill or self-recommendation.
- Remove only a leading rendered heading matching the canonical/display title. Preserve all other headings and the Markdown source.
- Make both reading surfaces and the sticky toolbar opaque. Match new controls to each theme and support keyboard focus/reduced motion.

## Implementation and verification

1. Add regression tests against the current catalog and browser behavior; record the expected failures.
2. Add validated header-date parsing to the catalog generator, regenerate the catalog, and test date formats, invalid dates, chronology, and citation exclusion.
3. Add focused reader helpers/controller in `reader.js`; integrate with `app.js` and reader markup. Keep existing theme/deep-link/navigation behavior.
4. Add matching responsive reader styles in both the external stylesheet and the existing inline fallback.
5. Verify real desktop/mobile readers, short/heading-free content, date-bearing content, duplicate titles, directory scrolling, clipboard success/fallback, related navigation, focus, themes, and reopening deep links. Update the maintenance guide with supported metadata syntax and test commands.

No article body edits or invented dates are required. Existing unrelated backups and browser artifacts are preserved.
