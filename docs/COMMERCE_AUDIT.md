# Commerce audit — 2026-11-06

## Applied changes

| Area | Failure | Resolution |
| --- | --- | --- |
| Product pricing | Expired and future discounts could still affect cart totals, filters and home cards. Percentage discounts could produce negative prices. | Shared discount window checks; bounded discounts; money calculations in cents. |
| Delivery | Checkout API charged 3 AZN below 30 AZN, while cart/modal used percentage bands. | Preserve the checkout rule: 3 AZN below 30 AZN, free from 30 AZN; pickup is free. |
| Variant identity | A variant could belong to a different product; unavailable explicit variants silently fell back. | Resolve the exact product/variant pair; reject archived products and missing variants. |
| Basket pricing | Catalogue basket prices were accepted from request snapshots. | Price, name and identity come from the selected active catalogue basket variant. |
| Custom builder | Packaging, gifts and speed fees disappeared when adding to cart; product IDs were lost. | Shared option prices; transmit structured product choices; server reconstructs the price and stores stock-tracked constituent lines plus a packaging/extras line. |
| Quantity | Fractional quantities, NaN and repeated additions could exceed stock. | Integer quantities, line limit 100 and aggregate stock validation across duplicate lines. Both Zustand and server carts enforce limits. |
| Checkout state | Clients could set owner, payment/fulfilment state and administrative metadata. | Authenticated identity and server-controlled initial state; ignore privileged request fields. |
| Checkout completion | Success handling referenced a response variable outside its scope, so a created order could leave the cart uncleared. | Complete the success flow using the created order; use server totals and order number in the confirmation message. |
| Checkout retries | Repeating a request could create another order. | Stable checkout UUID, transaction advisory lock and reuse of the matching existing order. Ambiguous POSTs are not automatically retried. |
| Order lifecycle | Basket stock was never deducted; cancellation after dispatch did not restore product stock. | Conditional stock deduction at confirmation; transactional product/basket restoration on cancellation. |
| Finance | Unpaid confirmations were treated as cash received; later cancellations did not reliably reverse recorded income. | COD income is recorded at completion. Refund/cancellation reverses the recorded balance on its original account; repeat status updates do not duplicate entries. |
| Pickup | Static UI slots did not reflect capacity; selected dates could differ from the slot; a failed reservation update could still create an order. | Fetch actual slots, validate Baku calendar/time, check the affected reservation row and release capacity once at completion/cancellation. |
| Admin orders | Missing endpoint URLs, unsupported PROCESSING/SHIPPED statuses, ignored search/payment filters and inconsistent query keys. | Use existing orders endpoints, shared transitions, valid status options, filtering and consistent cache invalidation. Bulk operations report partial failures. |
| Admin products | Missing pagination variables, stock filtering after pagination and partial updates overwriting omitted fields. | Validate pagination; filter stock before count/page queries; preserve omitted fields; validate prices, stock and defaults. Preserve explicit null/empty collection edits in hooks. |
| Hooks | Escaped basket query interpolation; wrong slug URL; cart mutations used nonexistent routes and product IDs instead of line IDs. | Correct query URLs and endpoint contracts; identify server cart lines by UUID/variant. |
| Public visibility | Archived/inactive baskets and archived product detail responses remained accessible in some routes. | Apply visibility conditions to public detail queries. Archive/unarchive writes require staff authentication. |
| Home/components | Flash card passed a product object to an ID-based action, invented sales/countdown values and displayed the wrong variant price. | Pass the actual available variant ID; display its price/stock and only a real discount deadline. Product add buttons respect availability. |
| Order access | Customers could view unowned guest orders; unrestricted user relations included internal fields. | Require matching ownership; select explicit user contact fields. |

## Business rules retained or clarified

- Stock is deducted when an order is **confirmed**, not when a customer adds an item to cart or submits a pending order. Competing pending orders can therefore require rejection at confirmation.
- Catalogue basket variants have their own prepared-basket stock. Custom builder products use product variant stock. This does not introduce automatic consumption of catalogue basket component ingredients.
- Refunding a delivered food order reverses money; it does not automatically return food to sellable stock.
- CARD/BANK_TRANSFER checkout stays unpaid until a separate trusted payment workflow marks it paid. No payment provider integration was added.
- Custom packaging, gifts and speed charges are stored as a separate order line so product variant IDs remain available to the inventory lifecycle. Old custom cart entries without product choices cannot be securely priced; rebuild those entries.
- This change does not migrate or automatically reconcile historical orders, stock or ledger records.

## Verification

- `npm run test:commerce`: 24 regression tests for real business functions, real Zustand state and actual route handlers using an in-memory repository. Uses Node 24 and installed TypeScript/Zod/Zustand/React dependencies; no live database or production credentials.
- `node scripts/check-commerce-syntax.cjs`: parses/transpiles 649 TypeScript and TSX source files (0 syntax errors). This is a syntax check, not a complete type check.
- The pure commerce modules pass a strict TypeScript check.
- For the checks in this workspace, dependencies were installed in `/tmp/yaylaq-commerce-check` because existing dependency files timed out on reads. The same checks were run with `COMMERCE_TEST_MODULES=/tmp/yaylaq-commerce-check/node_modules`.

## Verification limits

A complete project type check/build and browser/end-to-end tests were not completed in this workspace. Existing dependency reads timed out. Git status/diff also failed because tree object `9b4c59c3a2c09ee1d93ae1d7b512c841b24d5fef` could not be read. The in-memory route tests do not prove PostgreSQL locking, SQL enum conversion or concurrent transactions; those need integration tests against a disposable database before release.
