# Local startup recovery — 2026-11-26

The Desktop checkout was blocked on iCloud-backed filesystem reads, including application source, `.env`, Next.js and Tailwind/PostCSS modules. Metadata initially identified more than 81,000 dataless files. A fresh installation from the same package and lockfile compiled a Tailwind/PostCSS fixture in 1,042 ms with Next 16.4.6. This is a dependency control check, not a full application benchmark.

The user confirmed Keep Downloaded was enabled in Finder. File Provider nevertheless reported `isKeepDownloaded = 0` and `isRecursivelyDownloaded = 0` for the project; inherited policy values were also present. These internal fields alone do not establish what Finder displayed or prove that low disk space caused the failure. We did not change global iCloud settings, restart its services or delete original data.

Apple NSFileCoordinator was used to recover readable current versions into `/Users/abdullah/Developer/Yaylaq`, outside Desktop/Documents. The new files contain actual local data; copying directory placeholders alone is insufficient. Fresh dependencies match the recovered package.json and package-lock.json by SHA-256. Original dependencies, build caches and temporary Git locks were not reused.

`globals.css` had one unresolved iCloud version conflict, confirmed with NSFileVersion. Both versions are saved in this directory's `recovery` folder. The current version remains the application's stylesheet. No cloud version was resolved, replaced or deleted.

After a complete recovery, open this local folder in the editor and run `npm run dev` here. The Desktop checkout and this copy are independent; edits are not silently synchronized between them. Recovery and application validation status should be checked before treating a partially copied folder as ready.
