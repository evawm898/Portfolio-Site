# Moving production to Cloudflare Pages

**The plan.** `eva-maskalenko.com` is served by Cloudflare Pages (free plan), built from `main` only. Netlify keeps building the
pull-request Deploy Previews. Both hosts read the same `main`, and the same page code runs on both.

> **Dec 22 update: the saved-designs gallery is gone.** The Flower generator and its `/flower-saved` page were deleted, and the
> gallery went with them: `functions/`, `netlify/functions/`, `api-lib/`, `_routes.json`, `package.json` (its only dependency,
> `@netlify/blobs`, was the gallery's), the `/api/designs` rewrite, the seed and the 21 Dec export. Nothing on the site is served by a
> Function now. `/flower`, `/flower.html`, `/flower-saved` and `/flower-saved.html` redirect to `/bloom`. **Steps 3 and 4 below (the
> KV namespace and the seed import) are void and kept only as the record**; where the rest of this page still says "gallery",
> "KV" or `FLOWER_DESIGNS`, read it as history. **If you already created them in Cloudflare**, they can go: Pages project →
> **Settings** → **Bindings** → delete `FLOWER_DESIGNS`, then **Storage & databases** → **KV** → delete the `flower-designs`
> namespace. The build command `exit 0` and the output directory `/` stay. `SKIP_DEPENDENCY_INSTALL=1` is no longer needed (there is
> no `package.json`) and is harmless. The designs themselves are in the git history (`tools/cloudflare/flower-designs-2026-12-21.json`).

> **Dec 27: the Build command changes.** Set it to **`node tools/stamp-build.mjs`** instead of `exit 0` (Pages project →
> **Settings** → **Build** → **Build command**). It writes the commit and time into `hand-build.js`, so `/hand` can say which
> version it is; it never fails a deploy. Netlify runs the same command from `netlify.toml`.

**Status: the code is ready; nothing has been switched.** Until you finish step 9 the domain is still on Netlify. Nothing in this
document needs an API token, and none should ever be pasted into a chat: every sign-in below happens in your own browser.

Read it top to bottom once. Steps 1–8 can all be done before the domain moves, and none of them touches the live site. **Step 9
(the nameserver change at Namecheap) is the only step visitors can notice, and it is last.**

---

## What changed in the repo, and what did not

| | Cloudflare Pages (production) | Netlify (previews) |
|---|---|---|
| Static files | the repo root, as it is | the repo root, as it is |
| Redirects | `_redirects` (`/lab` → `/workshop`; `/notebook` → `/more-links`; `/flower`, `/flower-saved` → `/bloom`) | `_redirects` and `netlify.toml` (same rules) |
| Headers | `_headers` | `_headers` and `netlify.toml` |
| Functions | none (the gallery was the only one, and is retired) | none |
| Unknown address | `404.html` (new) | `404.html` (Netlify's own page before) |

- **No Function is deployed.** `verify-parity.mjs` fails if a `functions/` folder, `_routes.json`, `netlify/functions/`, a `[functions]` block, a rewrite or a `package.json` comes back.
- **The service worker still never caches `/api/`** (kept on purpose; nothing is served there now). Its cache version moved `v4 → v5 → v6 → v7`.
- **`404.html` is new and needed.** Without one, Cloudflare Pages answers *every* unknown address with the home page and status 200.
- **A gate in CI** (`cloudflare-gate.yml`, runs on every PR): `_headers`/`_redirects` equal `netlify.toml`, no file is near
  Cloudflare's 25 MiB limit, no Function is left behind.

### Two things that are deliberately not identical

1. **`Content-Type` on the two manifests and `sw.js`.** `netlify.toml` sets it; `_headers` does not. Netlify reads `_headers` *as well
   as* `netlify.toml`, and its documentation does not say what happens when both set the same header. A doubled `Content-Type` on
   `sw.js` would break the service worker, so the safe choice was to leave it out of `_headers`. Cloudflare serves these files with
   the right type anyway (`application/manifest+json`, `application/javascript`); the only thing lost is `; charset=utf-8`. The
   `Cache-Control` rules are in both files with identical values, which any way of merging reads the same.
2. (There used to be a second: the gallery rewrite to a Netlify function, in `netlify.toml` only. It is gone, so the two files now hold exactly the same rules.)

### The one number to watch

Cloudflare Pages refuses a deploy if any file is over **25 MiB**. The largest file in the repo is `tools/bloom-harness.mjs` at
**23.38 MiB**, and it grows every bloom session. The CI gate warns from 22 MiB and fails from 24 MiB, so a session gets warning
before a deploy would break. When it warns, the harness needs splitting (the matrix data out of the code) before the next feature.

---

## Before you start

- A Cloudflare account (free). Sign up at cloudflare.com if you do not have one.
- Your GitHub login (Cloudflare asks to read the repository).
- Your Namecheap login.
- Your Netlify login (only to *read* the DNS records, step 8).
- **Merge the pull request first.** Cloudflare builds `main`, and `main` has to contain `_headers`, `_redirects` and
  `404.html`.

---

## 1. Create the Pages project

1. Open **dash.cloudflare.com** and sign in.
2. Left menu → **Workers & Pages**.
3. Click **Create application**. At the bottom of the page click the link **Get started** (or **Continue to Pages**) next to
   *Looking to deploy Pages?*, then **Import an existing Git repository** → **Get started**.
4. Choose **GitHub**. If asked, sign in to GitHub and, on the GitHub page, choose **Only select repositories** → **Portfolio-Site** →
   **Install & Authorize**.
5. Select `Portfolio-Site` → **Begin setup**.
6. Fill in **Set up builds and deployments**:

   | Field | Value |
   |---|---|
   | Project name | `portfolio-site` (this becomes `portfolio-site.pages.dev`; if it is taken, add your initials and write it down) |
   | Production branch | `main` |
   | Framework preset | `None` |
   | Build command | `exit 0` |
   | Build output directory | `/` |

   `exit 0` is not a typo: Cloudflare says to give a no-build site a build command that does nothing (the gallery, which needed Functions, is retired, so a blank command would also work now; keep `exit 0`).
7. Open **Environment variables (advanced)** → **Add variable**:
   - Variable name `SKIP_DEPENDENCY_INSTALL`, value `1`.

   (Retired: the repo has no `package.json` now, so there is nothing to skip. Harmless if set.)
8. Click **Save and Deploy**. The first build takes a minute or two. When it says **Success**, click **Continue to project**.

You now have `https://<project name>.pages.dev`. 

## 2. Turn previews off

You want Cloudflare to build `main` only; Netlify keeps the previews.

1. Your project → **Settings** → **Build** (the section is called *Build configuration* or *Builds & deployments*).
2. Find **Branch control**.
3. **Production branch**: `main`, with **Enable automatic production branch deployments** *on*.
4. **Preview branch**: choose **None (Disable automatic branch deployments)**.
5. Save.

Check it worked: open a branch on GitHub; no Cloudflare check should appear on the pull request, only Netlify's.

## 3. and 4. (void) The KV namespace and the gallery import

These two steps created `flower-designs` KV storage, bound it as `FLOWER_DESIGNS`, and imported the seven saved designs. The gallery is
retired (see the note at the top), so **skip both**. Step numbers are kept so the rest of the page still matches.

## 5. Check the pages.dev address

Open each of these on `https://<project name>.pages.dev`. The expected result is in the right column.

| Address | Expect |
|---|---|
| `/` | the front page |
| `/about` | About. `/about.html` jumps to `/about` |
| `/lab` and `/lab.html` | both land on `/workshop` |
| `/zh/textile-101`, `/zh/dyeing`, `/zh/glossary` | the Chinese pages |
| `/textile-gauge-reader` | the gauge reader page |
| `/flower` and `/flower-saved` | both land on `/bloom` |
| `/notebook` | lands on `/more-links` |
| `/api/designs` | a 404 (the gallery is gone) |
| `/no-such-page` | the "nothing here" page, and the browser tab shows a 404 (DevTools → Network → status 404) |
| `/manifest.webmanifest`, `/sw.js` | text, not a download or an error |

**Not testable here:** the service worker only registers on `eva-maskalenko.com` (it is switched off everywhere else by design), so
offline use and the install prompt can only be checked after step 9.

**The gauge-reader server (Render).** The page calls its own backend on Render. If, in Render's dashboard, the service's
`ALLOWED_ORIGINS` is anything other than `*`, add `https://<project name>.pages.dev` to the list while you are testing (the real
domain does not change, so nothing else is needed). `render.yaml` in the repo says `*`; the dashboard may differ.

## 6. Decide: should `www` redirect to the bare address?

Both `eva-maskalenko.com` and `www.eva-maskalenko.com` will serve the whole site. If you would rather `www` *redirect* to the bare
address (so each page has one address), do it after step 9 under Cloudflare → your domain → **Rules** → **Redirect Rules** →
**Create rule**: *Hostname equals* `www.eva-maskalenko.com` → **Dynamic** URL redirect → expression
`concat("https://eva-maskalenko.com", http.request.uri.path)`, status **301**, **preserve query string** on. This is optional; skip it
and nothing breaks.

## 7. Add the domain to Cloudflare (this does not move anything yet)

1. Cloudflare dashboard home → **Add a domain** (or **Onboard a domain**) → enter `eva-maskalenko.com` → **Continue**.
2. Choose **Free** → **Continue**.
3. Cloudflare scans for DNS records. When it shows the list, **do not trust it**; it only guesses. Go to step 8 and compare.
   You will land on a page that says "Update your nameservers" with **two nameservers** (like `xxx.ns.cloudflare.com` and
   `yyy.ns.cloudflare.com`). **Write both down. Do not change anything at Namecheap yet.** You can close the page; the domain waits
   in a *Pending* state and nothing changes for visitors.

## 8. Match the DNS records

The DNS records live at Netlify today (Netlify DNS), so when the nameservers move, Cloudflare's copy becomes the only one. They
must contain everything that matters.

1. Netlify → **Domains** → `eva-maskalenko.com` → **DNS records**. Write down every row (type, name, value).
2. Cloudflare → `eva-maskalenko.com` → **DNS** → **Records**. Compare.
   - **Delete** the records that point to Netlify (`A` records to Netlify IPs, a `CNAME` to `*.netlify.app`, anything named
     `NETLIFY`). They would send visitors back to Netlify. Attaching the custom domains (4 below) creates the correct records itself: a
     `CNAME` for `eva-maskalenko.com` and one for `www`, both to `<project name>.pages.dev` and **Proxied** (orange cloud).
   - **Add** any other row that exists at Netlify and that you still want (a subdomain, a verification record). You said the apex
     has no MX, TXT or DNSSEC, so there should be nothing else to copy for the bare domain; look at subdomains too.
3. DNSSEC: Cloudflare → **DNS** → **Settings**: leave DNSSEC off (the domain has none, so nothing has to be handed to Namecheap).
4. **Attach both names to the Pages project.** (After the records above are right: a leftover record for the same name at Cloudflare
   would block the new one.) **Workers & Pages** → your project → **Custom domains** → **Set up a custom domain**.
   - Enter `eva-maskalenko.com` → **Continue** → **Activate domain**.
   - Again with `www.eva-maskalenko.com` → **Continue** → **Activate domain**.

   Cloudflare adds a proxied `CNAME` record for each. Both will say *Pending* / *Verifying* until step 9 is done. That is expected.
   Back in **DNS** → **Records** you should now see exactly those two `CNAME`s pointing to `<project name>.pages.dev`.


## 9. Switch the domain (the last step, at Namecheap)

Before you start: steps 1–8 are done, `https://<project name>.pages.dev` looks right, and the DNS records match.

1. Go to **namecheap.com** → sign in → **Domain List** → `eva-maskalenko.com` → **Manage**.
2. On the **Domain** tab find **NAMESERVERS**. It says *Custom DNS* (pointing at the four `nsone.net` servers).
3. Click **Add Nameserver** or edit the existing rows until there are exactly the **two Cloudflare nameservers** from step 7, and
   nothing else. Remove the four `dns1…dns4.p09.nsone.net` rows (they are saved in "How to undo" below).
4. Click the **green tick** to save. Namecheap says it can take up to 48 hours; usually under an hour.
5. In Cloudflare, `eva-maskalenko.com` → **Overview** → **Check nameservers now** (or wait; it emails you when active). When the
   domain says **Active**, the custom domains in your Pages project turn **Active** and a certificate is issued (up to about 15
   minutes, rarely a few hours).

While the change spreads, some visitors still reach Netlify and some reach Cloudflare. Both work. **Do not delete anything at
Netlify** for at least a week.

### After the switch, check again on the real domain

- `https://eva-maskalenko.com` **and** `https://www.eva-maskalenko.com` both load, with a padlock.
- The table in step 5, on the real domain.
- Offline: open the site, DevTools → **Application** → **Service Workers** shows `sw.js` activated; the footer's **Save site for
  offline** works.
- `/flower` and `/flower-saved` land on `/bloom`.
- Netlify keeps doing what it did: open a pull request and its Deploy Preview appears. 

---

## How to undo it

**Before step 9:** nothing to undo. The live site never moved. To tidy, delete the Cloudflare project and the pending domain; or
leave them.

**After step 9** (the domain is at Cloudflare and you want it back on Netlify):

1. Namecheap → **Domain List** → `eva-maskalenko.com` → **Manage** → **Domain** tab → **NAMESERVERS**.
2. Set it to **Custom DNS** with exactly these four, in this order, and click the green tick:

   ```
   dns1.p09.nsone.net
   dns2.p09.nsone.net
   dns3.p09.nsone.net
   dns4.p09.nsone.net
   ```
3. Wait for it to spread (usually under an hour, up to 48). Both hosts keep serving in the meantime.

This works only if you **did not delete the Netlify site, its domain setting, or its DNS zone**. Leave all three in place for at least a
week after the switch. Netlify's DNS records stay as they were, so the site comes straight back.

## If something looks wrong on the new site

| Symptom | Cause | Fix |
|---|---|---|
| Every unknown address shows the home page | `404.html` missing from the deploy | check the deploy list; it should be in `main` |
| Build fails, "file too large" | a file passed 25 MiB | the CI gate warns first; split the largest file |
| Padlock error on the domain for a while | certificate still being issued | wait 15 minutes; Cloudflare → **SSL/TLS** → **Edge Certificates** shows its state |

## Notes for later

- Cloudflare now recommends **Workers with static assets** over Pages for new projects, and says so on every Pages page. Pages is
  still supported, and this setup is plain files only now, so moving it later is a small change. It is not needed
  now.
- Everything in `tools/cloudflare/`: `verify-parity.mjs` runs in CI; `verify-local.mjs` serves the site with
  `wrangler pages dev` (the same runtime as production) and checks clean URLs, redirects, headers, the two hidden pages and the
  service worker. Run it with `npm i --no-save wrangler playwright-core` first.
