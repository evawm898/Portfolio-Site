# Moving production to Cloudflare Pages

**The plan.** `eva-maskalenko.com` is served by Cloudflare Pages (free plan), built from `main` only. Netlify keeps building the
pull-request Deploy Previews. Both hosts read the same `main`, and the same page code runs on both.

**Status: the code is ready; nothing has been switched.** Until you finish step 9 the domain is still on Netlify. Nothing in this
document needs an API token, and none should ever be pasted into a chat: every sign-in below happens in your own browser.

Read it top to bottom once. Steps 1–8 can all be done before the domain moves, and none of them touches the live site. **Step 9
(the nameserver change at Namecheap) is the only step visitors can notice, and it is last.**

---

## What changed in the repo, and what did not

| | Cloudflare Pages (production) | Netlify (previews) |
|---|---|---|
| Static files | the repo root, as it is | the repo root, as it is |
| Redirects | `_redirects` (`/lab`, `/lab.html` → `/workshop`) | `_redirects` and `netlify.toml` (same rules) |
| Headers | `_headers` | `_headers` and `netlify.toml` |
| Gallery endpoint `/api/designs` | `functions/api/designs.js` on Workers KV | `netlify.toml` rewrites it to `netlify/functions/designs.mjs` on Netlify Blobs |
| Unknown address | `404.html` (new) | `404.html` (Netlify's own page before) |

- **One set of rules for the gallery.** Validation, the 8 KB record limit, the 500-design cap, the 10-saves-an-hour limit and the
  owner-token delete rule are in `api-lib/designs-core.mjs`, used by both adapters. `node tools/cloudflare/verify-designs.mjs` runs
  one script of requests through both and fails if they ever answer differently.
- **The page calls `/api/designs` everywhere** (`flower.js`, `flower-saved.js`). The old path `/.netlify/functions/designs` still
  answers on Netlify, so a cached old page keeps working.
- **The service worker never caches `/api/`** and its cache version moved `v4 → v5`, which retires anything an older worker stored.
- **`404.html` is new and needed.** Without one, Cloudflare Pages answers *every* unknown address with the home page and status 200.
- **A gate in CI** (`cloudflare-gate.yml`, runs on every PR): `_headers`/`_redirects` equal `netlify.toml`, no file is near
  Cloudflare's 25 MiB limit, the endpoint behaves the same on both hosts.

### Two things that are deliberately not identical

1. **`Content-Type` on the two manifests and `sw.js`.** `netlify.toml` sets it; `_headers` does not. Netlify reads `_headers` *as well
   as* `netlify.toml`, and its documentation does not say what happens when both set the same header. A doubled `Content-Type` on
   `sw.js` would break the service worker, so the safe choice was to leave it out of `_headers`. Cloudflare serves these files with
   the right type anyway (`application/manifest+json`, `application/javascript`); the only thing lost is `; charset=utf-8`. The
   `Cache-Control` rules are in both files with identical values, which any way of merging reads the same.
2. **The rewrite to the Netlify function** is in `netlify.toml` only. `_redirects` cannot express it and Cloudflare must not see it.

### The one number to watch

Cloudflare Pages refuses a deploy if any file is over **25 MiB**. The largest file in the repo is `tools/bloom-harness.mjs` at
**23.38 MiB**, and it grows every bloom session. The CI gate warns from 22 MiB and fails from 24 MiB, so a session gets warning
before a deploy would break. When it warns, the harness needs splitting (the matrix data out of the code) before the next feature.

### What a design saved on Cloudflare can and cannot do

Workers KV is *eventually consistent*: a save is visible straight away where it was made and can take up to a minute to appear
elsewhere in the world. Two saves in the same instant can overwrite one another's gallery entry (KV has no compare-and-set). For a
small gallery both are acceptable; they are the price of the free plan. Free-plan limits: 100,000 reads and **1,000 writes a day**; a
save is three writes, so about 330 saves a day before saving fails for the rest of that day (viewing keeps working).

---

## Before you start

- A Cloudflare account (free). Sign up at cloudflare.com if you do not have one.
- Your GitHub login (Cloudflare asks to read the repository).
- Your Namecheap login.
- Your Netlify login (only to *read* the DNS records, step 8).
- **Merge the pull request first.** Cloudflare builds `main`, and `main` has to contain `functions/`, `_headers`, `_redirects` and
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

   `exit 0` is not a typo: Cloudflare says to give a no-build site a build command that does nothing, because a *blank* build
   command can skip Pages Functions, and the gallery is a Function.
7. Open **Environment variables (advanced)** → **Add variable**:
   - Variable name `SKIP_DEPENDENCY_INSTALL`, value `1`.

   (The repo's `package.json` lists a Netlify-only dependency. This stops Cloudflare installing it for nothing.)
8. Click **Save and Deploy**. The first build takes a minute or two. When it says **Success**, click **Continue to project**.

You now have `https://<project name>.pages.dev`. The gallery will say its storage is not connected until step 3.

## 2. Turn previews off

You want Cloudflare to build `main` only; Netlify keeps the previews.

1. Your project → **Settings** → **Build** (the section is called *Build configuration* or *Builds & deployments*).
2. Find **Branch control**.
3. **Production branch**: `main`, with **Enable automatic production branch deployments** *on*.
4. **Preview branch**: choose **None (Disable automatic branch deployments)**.
5. Save.

Check it worked: open a branch on GitHub; no Cloudflare check should appear on the pull request, only Netlify's.

## 3. Create the KV namespace and bind it

1. Left menu → **Storage & databases** → **KV** (Workers KV).
2. **Create** (or **Create a namespace**) → name it `flower-designs` → **Add**.
3. Go back to **Workers & Pages** → your project → **Settings** → **Bindings** → **Add** → **KV namespace**.
4. **Variable name**: `FLOWER_DESIGNS` — exactly this, capital letters and underscore. The Function reads that name.
5. **KV namespace**: `flower-designs`. Choose **Production** (previews are off, so you do not need Preview). **Save**.
6. A binding only takes effect on the next deploy. **Deployments** → the top one → **⋯** → **Retry deployment**. Wait for **Success**.

Check: open `https://<project name>.pages.dev/api/designs`. You should see `{"designs":[]}`. If you see "The gallery storage is not
connected yet", the variable name or the redeploy is the problem.

## 4. Import the gallery (all 7 designs)

The seed is committed: `tools/cloudflare/seed/`. It was made from the `flower-designs.json` you exported on 21 Dec 2026 and holds
all 7 designs, with every parameter, id and date unchanged. **Do this before anyone saves anything on the new site**: the import
*replaces* the gallery's index. (If something has been saved already, see "If the gallery is not empty" below.)

### Option A: in the browser, no command line

1. On GitHub open `tools/cloudflare/seed/index.value.json` and click **Raw**. Select all (Ctrl/⌘ A) and copy.
2. Cloudflare → **Storage & databases** → **KV** → `flower-designs` → the **KV Pairs** tab → **Add entry**.
3. **Key**: `index`  **Value**: paste. → **Add**.

### Option B: the command line (also signs in through the browser)

```bash
git clone https://github.com/evawm898/Portfolio-Site.git && cd Portfolio-Site
npx wrangler login                       # opens a browser tab; click Allow. No token is typed anywhere.
npx wrangler kv namespace list           # find the "id" of flower-designs
npx wrangler kv bulk put tools/cloudflare/seed/kv-bulk.json --namespace-id <that id> --remote
```

### Check

Reload `https://<project name>.pages.dev/api/designs`: seven designs. Open `/flower-saved`: seven cards. Click one: it opens in the
viewer.

### Owner tokens: what the old designs can and cannot do

The export has each design's *public* record only. The secret that lets a browser delete a design (the **owner token**) is stored
beside it in Netlify and was never in the export. So **the 7 imported designs have no owner on file, and nobody — you included — can
delete them with the page's delete button.** Everything else about them is normal: they list, load and open in the viewer. New
designs saved after the move work as before: the browser that saves one can delete it.

If you want to delete or tidy the old ones, either:

- **Edit the list** (simplest): KV → `flower-designs` → **KV Pairs** → `index` → edit the JSON value and remove the design's `{…}`
  object, then save. (Check the JSON is still valid; the gallery shows nothing if it is not.)
- **Claim them for your browser** (so the delete button appears on them). Your browser's token is in `localStorage`. On the *old*
  site, in the browser you saved from: open DevTools (F12) → **Console** → type `localStorage.getItem('flowerOwnerToken')` and copy the
  value. Then, in a terminal on your own computer:

  ```bash
  export CLAIM_TOKEN='<paste the value here>'        # stays in your terminal; never put it in chat or in git
  node tools/cloudflare/make-seed.mjs tools/cloudflare/flower-designs-2026-12-21.json --claim-token-env CLAIM_TOKEN
  npx wrangler kv bulk put tools/cloudflare/out/kv-bulk.json --namespace-id <id> --remote
  ```

  This only helps in the browser (and profile) that created them, and only for designs created from that browser; designs saved from
  another device have that device's token.

### If the gallery is not empty

If anything was saved on the new site before the import, do not overwrite it. Get the current list and merge:

```bash
npx wrangler kv key get index --namespace-id <id> --remote > current-index.json
node tools/cloudflare/make-seed.mjs tools/cloudflare/flower-designs-2026-12-21.json --merge current-index.json
npx wrangler kv bulk put tools/cloudflare/out/kv-bulk.json --namespace-id <id> --remote
```

### Optional: re-export just before the switch (step 9)

Visitors may save designs on the old (Netlify) site between today and the day you switch. To carry those over: open
`https://eva-maskalenko.com/.netlify/functions/designs` in a browser, **Save as** `latest.json`, then run
`node tools/cloudflare/make-seed.mjs latest.json --merge current-index.json` as above (the merge keeps what is on Cloudflare and
adds what is new).

## 5. Check the pages.dev address

Open each of these on `https://<project name>.pages.dev`. The expected result is in the right column.

| Address | Expect |
|---|---|
| `/` | the front page |
| `/about` | About. `/about.html` jumps to `/about` |
| `/lab` and `/lab.html` | both land on `/workshop` |
| `/zh/textile-101`, `/zh/dyeing`, `/zh/glossary` | the Chinese pages |
| `/textile-gauge-reader` | the gauge reader page |
| `/flower-saved` | seven design cards |
| `/flower` → save a design named `test` → open `/flower-saved` | it appears; the **delete** button is on it; delete it |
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
- `/flower-saved` still shows the designs; save one, delete one.
- Netlify keeps doing what it did: open a pull request and its Deploy Preview appears. The preview's gallery is Netlify's own
  separate preview store, as before, and does not touch the real gallery.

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

**What undo does not bring back:** designs saved on Cloudflare after the switch live in Cloudflare's KV, not in Netlify's store. If
you want them, copy `https://eva-maskalenko.com/api/designs` to a file *before* you undo, and tell me; they can be added to the
Netlify gallery then.

## If something looks wrong on the new site

| Symptom | Cause | Fix |
|---|---|---|
| Every unknown address shows the home page | `404.html` missing from the deploy | check the deploy list; it should be in `main` |
| `/api/designs` says "storage is not connected yet" | binding name or no redeploy | step 3: name `FLOWER_DESIGNS`, then **Retry deployment** |
| `/api/designs` gives a 404 or HTML | Functions were not built | the build command must be `exit 0`, not blank; **Retry deployment** |
| Build fails, "file too large" | a file passed 25 MiB | the CI gate warns first; split the largest file |
| Saves fail late in the day | KV free plan: 1,000 writes a day | wait for the next day, or upgrade Workers (paid) |
| A saved design is missing for a minute | KV is eventually consistent | reload; it is there |
| Netlify previews: gallery empty or an error | the rewrite in `netlify.toml` | check `/api/designs` on the preview; `/.netlify/functions/designs` should answer too |
| Padlock error on the domain for a while | certificate still being issued | wait 15 minutes; Cloudflare → **SSL/TLS** → **Edge Certificates** shows its state |

## Notes for later

- Cloudflare now recommends **Workers with static assets** over Pages for new projects, and says so on every Pages page. Pages is
  still supported, and this setup uses plain files plus one standard Function, so moving it later is a small change. It is not needed
  now.
- Everything in `tools/cloudflare/`: `verify-parity.mjs` and `verify-designs.mjs` run in CI; `verify-local.mjs` serves the site with
  `wrangler pages dev` (the same runtime as production) and checks clean URLs, redirects, headers, the gallery against a local KV,
  the seed, and the service worker. Run it with `npm i --no-save wrangler playwright-core` first.
