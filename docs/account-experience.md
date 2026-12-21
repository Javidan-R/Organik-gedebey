# Account and administration experience

The customer login, signup, recovery, profile, security and order history flows use the existing Yaylaq green and cream design system. Admin settings include a change review dialog, live field validation, permission indicators and links to actual reports rather than inactive switches.

## Data behavior

- Profile preferences return a microsecond-precision version. The settings screen sends `If-Match` on save; a stale update returns 412 and retains the unsaved draft for explicit reconciliation.
- Profile export requires a current customer session and projects only profile/contact/address fields. Credentials, roles and internal notes are excluded.
- Order history requires a validated customer identity, filters current order statuses, paginates on the server and returns explicit customer-safe fields. Failed requests render retry states rather than an empty successful history.
- Secure password suggestions use Web Crypto. Remember-email checkboxes store only the chosen email after successful login. Admin password resets enforce the admin policy on the server regardless of the reset screen's context.
- Activity badges count distinct anonymous browser sessions seen in the last 90 seconds. They do not claim to identify unique people. The purchase metric counts actual confirmed orders created in the last 24 hours; cancelled/refunded orders are excluded. Page and scope caches remain separate. Tracking failures do not manufacture counts.
- Revenue statistics use delivered orders; calendar boundaries use Baku time. Missing dates and baselines do not produce invented trends.
- Development-only loopback origin aliases retain the protocol and port. Production origin checks and cross-site rejection remain enforced centrally.

## Verification

Run `npm run test:account`, `node --test scripts/test-security.cjs`, `npm run check:syntax` and `npm run typecheck`. The behavioral tests isolate database writes and do not create accounts or send mail.

On 2026-11-25, account tests passed 36/36, security tests passed 12/12, and syntax verification passed for 732 source files. Live activity requests verified same-session deduplication and distinct-session increments against the configured database without creating orders. The completed TypeScript check reported 58 errors outside the account/auth/settings/statistics files changed in this task; it is not a clean project-wide build. A later repeat stalled and was stopped; it did not produce a clean result.

An isolated Playwright browser run passed signup/password generation, login/remembered email/return navigation, profile save and conflict preservation, profile download, order filtering/details/pagination, security password generation, and admin validation/review/save. Account settings were checked at 320, 390, 768 and 1440 pixels; admin settings at 320, 390 and 1440 pixels, with no horizontal document overflow or runtime page errors. Private APIs used fixtures for these UI checks; no real customer or admin settings were modified.

## Local development

macOS/iCloud may evict this Desktop checkout, including `.env` files. `scripts/dev.cjs` deliberately fails promptly when environment files are dataless instead of waiting for filesystem timeouts. Keep the project downloaded in Finder or use a local, unsynchronized development directory. Never clear `.next` while a server is using it or terminate unrelated Node processes.

`allowedDevOrigins` explicitly permits loopback hosts for Next development assets/HMR. Local server readiness was measured at 546 ms after environment hydration; this does not represent a production page-speed benchmark.

The configured development admin was absent during database verification. Admin UI fixtures do not prove a real administrator can authenticate; that check needs an existing authorized admin account. No admin account was created as part of this work.
