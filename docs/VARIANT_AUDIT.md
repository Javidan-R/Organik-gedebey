# Product and basket variant audit

## Causes and corrections

- Basket writes deleted and recreated variants, breaking the UUID referenced by order lines. Transactional updates now retain UUIDs by package kind, validate ownership and reject deletion of order-used variants. The legacy basket write URL uses the same handlers.
- Product selection followed array positions, while grids and checkout resolved prices independently. A shared offer resolver and UUID selection now align the displayed package, price, stock, sort/filter values and checkout default. Basket checkout uses the same default-package resolver and rejects fabricated custom variant IDs for catalogue baskets. An explicitly missing selection cannot silently buy another variant.
- Admin product saves forced the first variant to be default and could overwrite returned server UUIDs. Editors now preserve the chosen default and canonical response IDs, expose SKU and batch metadata, preserve zero thresholds and reject fractional stock. Variant cloning starts with zero stock.
- Existing variant updates preserve omitted metadata. Submitted modification timestamps detect concurrent stock or catalogue edits and return 409. Order, basket composition, cart and inventory references prevent unsafe product variant removal. Legacy clients without timestamps retain compatibility and do not have optimistic concurrency protection.
- Basket content schemas disagreed with form payloads. Shared validation accepts string or object content rows, decimal commas, nullable gifts and optional original prices; duplicate package kinds/IDs and invalid stock are rejected.
- Basket composition validates product/variant ownership and package scope. Draft package IDs map to retained database IDs. Customization includes common rows and the selected package's rows.
- Basket prices displayed unrelated discount flags and unbounded quantities. Discounts now derive from the selected variant's actual old/new price; quantity controls follow selected stock and the checkout line limit.
- Admin basket margins guessed missing costs and charged every package for every scoped row. Calculations now use each package's composition, include recorded arrival cost, mark incomplete costs and stop automatic quoting when costs are unknown. Automatic prices target 15/30/40% gross margin for econom/standard/premium; packaging and operating expenses are excluded and labelled.

## Verification

`node --no-experimental-strip-types --test scripts/test-commerce-api.cjs scripts/test-commerce.mjs`

Includes real route/service code against an in-memory transactional repository: UUID retention, stale stock rejection, referenced deletion, foreign selections, draft-ID scope mapping, explicit content clearing, and cancellation stock restoration after package editing. These tests do not substitute for a live PostgreSQL transaction/concurrency test or browser interaction test.

Final regression command: `node --no-experimental-strip-types --test scripts/test-auth.cjs scripts/test-commerce-api.cjs scripts/test-refactor.mjs scripts/test-commerce.mjs` — 57 passed. A syntax scan covers 700 TypeScript/TSX files. Full TypeScript verification remained incomplete while reading local dependency files; no successful full typecheck or browser/live-database verification is claimed.
