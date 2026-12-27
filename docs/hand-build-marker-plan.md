# /hand — which version am I running? (Dec 27)

Built on `claude/peaceful-rubin-fa4cto` (#702), landed from `claude/confident-carson-ci0r4h` after `main` moved under it.

## The brief (Eva)

`ad86f72` was merged two days earlier and the live page looked unchanged. No way to tell caching, a Home Screen app holding
an old copy, or no deploy apart. Asked: a build marker (diagnostics, home, the copied report); a proper update path; no
pinned copy in the Home Screen app; and a definite answer to whether a merge to `main` deploys.

## What was found

- **`/hand` registers the site's service worker** (`/sw.js` through `/pwa.js`, production domain only). Its HTML was
  network-first but its JS and CSS were **stale-while-revalidate**: the first open after a deploy ran the previous code and
  only the next one ran the new. A Home Screen app that iOS resumes without reloading could go longer still. A new module
  (as `hand-context.js` was) is also not cached until that second open.
- `hand.webmanifest` pins nothing but `start_url` / `scope` `/hand`. No version, no cache list.
- `ad86f72`: Cloudflare Pages built it (check run "Cloudflare Pages: success"). The `hand` check failed on `main` on one
  P34 check, a race in the gate (below). No check gates the deploy.

## What was built

| file | what |
|---|---|
| `hand-build.js` | generated: `code` (fingerprint of /hand's files) and `codeAt` (when it last changed), both committed; `commit` / `builtAt` / `host` (null here) |
| `hand-version.js` | pure: the marker's line, when an open counts as an update, reading the server's marker |
| `tools/hand-build-file.mjs` | the one owner of the file's text and of the fingerprint |
| `tools/pwa/build-offline-manifest.mjs` | writes `hand-build.js`; `--check` fails when it is stale or stamped (already in CI) |
| `tools/stamp-build.mjs` | deploy step: commit + time into `hand-build.js` and the offline manifest's entry; never fails a deploy |
| `netlify.toml` | `[build] command` runs it. **Cloudflare's Build command is a dashboard field, Eva's to set** |
| `sw.js` | /hand's JS and CSS (and `tokens.css`, `pwa.js`) are network-first; offline uses the saved copy |
| `hand.html` / `hand.js` | marker at the foot of home and the top of diagnostics, a line in the report; a note when the code changed; a look at the server on resume (applied on home: at once, or when she next goes back) |
| `tools/verify-hand.mjs` | S40, P36, three mutants; the P34 race fixed |
| `tools/pwa/verify-pwa.mjs` | the `shell` rows and D21 (not in CI) |

## Decisions made without a ruling

- **`code` as well as the commit.** A commit cannot be written into its own tree, and Cloudflare stamps nothing until its
  build command is set; `code` is there from the merge on, on every host.
- The update note follows `code`, not the commit: a merge that leaves /hand alone says nothing.
- A newer build reloads by itself, on home only, once per build; if that reload did not bring it, home says so with a button.
- `CACHE_VERSION` not bumped: it would drop saved pages for no gain.
- No new cache headers: the hosts' defaults revalidate, and the worker now revalidates /hand's code past the HTTP cache.

## The first open after this merges

The old worker is still in charge of that open: new HTML, old JS. The marker's place says "build not shown: the app is still
running older code. Swipe Hand away and open it again." The open after that runs the new code and shows the marker.

## The P34 race

"opened bare, it resumes at e" read the letter while the previous view's cards (the same document) were still on screen. It
now waits for the letter, and still fails if it never comes.
