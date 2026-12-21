# Home refresh

## Original interface restored — 2026-11-06

The user preferred the original storefront. The home route again uses the existing `HeroSection`: the interactive circular village table, animated product choices, day/night theme and product slider, with the original green/cream visual language. The previous editorial photo hero is no longer rendered.

Restored the story strip, category choices, recommended/new/popular tabs, discounted products, breakfast selection, Gədəbəy collection, favorites, recently viewed products, trust strip and shopping guide. Added the basket builder banner within the same visual style.

- The intro renders independently of the streamed catalog, keeping the startup repairs below.
- The catalog preview loads 24 products with the existing live refresh and cart behavior. The full catalog remains at `/products`.
- Category controls now filter products, with search, availability filtering, reset and manual refresh.
- The old placeholder story modal is now a native dialog with image, product price/link, next/previous controls, keyboard navigation and Escape close.
- Hero product positions use centered Motion coordinates to prevent clipping. Both advertised price and discount use the same available variant. Slider favorites persist through the existing wishlist hook.
- Removed random dust placement that could cause hydration mismatch, simulated live customer counts and the hardcoded purity percentage from the restored hero. Replaced them with descriptive labels and actual stock.
- Preserved admin-configured hero copy and branding.

Validation: Chrome checks at widths 1440, 768, 390 and 320 confirmed no horizontal page overflow and no clipped table product controls. Theme toggle, table product selection, story navigation/Escape, tabs, search/reset, availability filter and add-to-cart passed with no browser runtime errors. Source syntax check: 663 files, zero syntax errors. No type errors were reported in the modified TypeScript components; the full project typecheck still has unrelated existing errors.

## Additional marketing UI — 2026-11-06

Preserved the restored circular table hero and existing product collections. Added:

- A photo-led table planner with breakfast, family and gift occasions. It uses current public catalog products and the shared `productOffer` helper for available variants, pricing and discounts. Customers can deselect products, see the recalculated total and add the chosen packs to the real cart. Store stock limits remain enforced and the status reports the actual quantity added.
- Live cart progress toward the shared free-delivery threshold, linking to the existing cart.
- An illustrated gift section with links to the existing basket builder and prepared baskets.
- A lightweight SVG village postcard and brand story link.
- Native FAQ disclosures whose visible text and JSON-LD use the same content module.

Local photography uses lazy-loaded Next images. Artwork and motion use SVG/CSS, with reduced-motion support; no extra services, trackers or dependencies were added to the project. Removed the duplicate home scroll-to-top button because the storefront footer already provides one. If the initial catalog request fails, the page now retains the marketing UI and exposes a retry action instead of dropping the entire catalog/marketing area.

Chrome verified the planner total after deselecting items, all three occasion choices, multiple-product cart addition, disabled empty selection, updated delivery progress, FAQ disclosure and absence of horizontal overflow at 1440, 768, 390 and 320 px. No browser runtime errors in the successful live-catalog run. An additional run encountered intermittent upstream database timeouts; the read-only DB check subsequently passed. Full typechecking still has unrelated existing errors; the edited components have no reported type errors.

## Startup repair — 2026-11-06

Observed separate failures:

1. macOS marked `.env` and `.env.local` `dataless`. Reads blocked until ETIMEDOUT; startup took 112 seconds. Requested iCloud downloads with `brctl download` and verified both files were readable without printing their contents.
2. Turbopack panicked with “task is missing in memory or persistent storage”. Routes failed before emitting their build manifests. `experimental.turbopackFileSystemCacheForDev: false` avoids this observed persistent-cache failure. Production caching is unchanged. Do not delete `.next` while the dev server is running.
3. `node_modules.before-verification` was inside broad source globs. Tailwind now scans `src` explicitly, TypeScript includes application sources and root configs explicitly, and dependency/cache backups are ignored.

`npm run dev` now runs `scripts/dev.cjs`. It checks macOS environment-file residency and bounds environment-file reads to five seconds, then launches the local Next executable. It does not print secrets, silently ignore env files, delete caches, or stop unrelated Node processes. `npm run dev:direct` remains available for direct Next diagnostics.

A formerly running server was stopped before preserving the old `.next` output as `.next-backup-20261106-195423`. No source or credential files were deleted.

Validation: dev server ready in 388–681 ms after repair; home, baskets, and admin login returned HTTP 200; protected admin baskets redirected to login; read-only DB/schema probe passed. The first full home response still takes several seconds because live application/database work is independent of server readiness. Source syntax check: 662 files, zero syntax errors. Full typecheck still reports pre-existing application errors; it is not passing.

Keep the project downloaded using Finder's Keep Downloaded, or develop from a non-iCloud directory to prevent future file eviction. The dev guard reports this condition immediately rather than waiting for Next's env reads to time out.

Repeat-start verification: ready in 438 ms without deleting `.next`; `/`, `/admin/login`, and `/baskets` returned 200 with no manifest/internal-error markers. Home first byte: 187 ms; full streamed response: 4.67 s. Final full typecheck: 623 errors in existing application code, none in edited TS files. Verification server stopped after checks.
