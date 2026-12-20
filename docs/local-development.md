# Local startup and PostCSS timeouts

On 2026-11-26, filesystem metadata showed more than 81,000 project/dependency files marked `dataless` on macOS, including Next's runtime modules, application code and Tailwind/PostCSS dependencies. These files have directory entries but no local contents. Reading them requires iCloud downloads. This explains the observed environment read timeouts, 19-minute server readiness and PostCSS worker message timeout; increasing a loader timeout does not restore the files.

`npm run dev` now checks the full source and dependency trees, root configuration and environment files using metadata only before starting Next. Failed or timed-out scans stop startup. After that, a separate child process must load Next and Tailwind/PostCSS within 10 seconds. Neither check prints environment values. `npm run doctor` uses the same availability scan, including deep dependency files.

## Durable local workspace

In Finder, select **Keep Downloaded** for the project and wait until downloads finish. Then, from the original checkout:

```sh
node scripts/prepare-local-workspace.cjs --copy "$HOME/Developer/Yaylaq"
cd "$HOME/Developer/Yaylaq"
npm ci
npm run doctor
npm run dev
```

The copy command requires a new destination outside Desktop, Documents, known cloud storage paths and the original checkout. It resolves existing parent symlinks, refuses an existing destination, and stops if source files remain unavailable. It copies code, configuration, environment files and Git metadata without printing their contents. It excludes `node_modules*`, `.next*`, transient Git locks, logs and TypeScript's incremental cache. The original directory is retained. Dependencies are installed from the copied lockfile by `npm ci` in the new location.

Keep using the new path for editing and running the app. Changes in the two directories are independent; the script does not silently synchronize or redirect either checkout. A separate copy also does not repair any pre-existing Git corruption.

Do not delete `.next` while another development server is running, run parallel installs in the same `node_modules`, or kill unrelated Node processes. Switching bundlers does not make offloaded files local.

## Verification

```sh
node --test scripts/test-local-development.cjs
node --check scripts/dev.cjs
node --check scripts/doctor.cjs
node --check scripts/prepare-local-workspace.cjs
```

The tests cover deep dependency placeholders, symlink resolution, failed/partial/timed-out scans, non-macOS behavior and destination overwrite/nesting protection. An unavailable checkout should exit promptly with a diagnostic, not launch Next and wait for a PostCSS timeout. A successful server/page compile must be verified separately after hydration and local installation.
