# The Bloom design library

Save a bloom on the phone, open it on the desktop. Eva's ruling, Dec 31 2026: a library synced between her devices, no file uploads, on
Netlify Functions and Netlify Blobs, with no other service.

## Setting it up (once)

1. Netlify → the site → **Site configuration** → **Environment variables** → **Add a variable**.
2. Key `BLOOM_LIBRARY_PASSPHRASE`. Value: a phrase of four or more words you do not use anywhere else.
3. Scope: **Functions** is enough. Deploy contexts: **All** (previews need it too).
4. **Deploys** → **Trigger deploy** → **Deploy site**. A running function does not see a new variable until the next deploy.

Until then the library says it is not set up, and everything else on `/bloom` works as before.
Changing the phrase later signs every device out; the designs stay.

## Using it on the phone

1. Open `/bloom`. The first block of the panel shows the design's name and **Save**, **Save as…**, **Library**.
2. **Save** asks for a name, and the first time on a device for the passphrase.
3. **Save** again writes over the same design. **Save as…** makes a second one.
4. **Library** lists the designs, newest first. Tap a picture to open it. Rename, Duplicate and Delete are under it.
   While it is empty it offers **Add the starter designs**: a bone lily, a ribbed bell, a lace lotus and a lily of the valley (`docs/bloom-seed-designs.md`).
5. A deleted design is in the trash, at the bottom of the same list, for 30 days.

A dot and "unsaved changes" stand beside the name when the page differs from the library.

## Limits

| | |
|---|---|
| One design | 256 KB (a usual one is about 10 KB) |
| Designs in all, trash included | 200 |
| Trash | 30 days |
| A device stays signed in | 180 days |
| Wrong passphrases | 8 in 15 minutes from one address, 100 an hour in all |
| Unsaved designs kept on a device | the last 20 |

## What happens when something goes wrong

| | |
|---|---|
| The connection drops during a save | The design stays on the page and on the device, the note says it was not saved, and **Try again** is there. If the save had in fact arrived, trying again finds it and makes no second copy. |
| The page is closed with unsaved work | The next visit offers to bring it back. |
| Opening, loading a file or Reset would replace unsaved work | The work is put on "Kept on this device" first. |
| The same design was saved on another device since | Nothing is written. The page asks: save this one as a copy, or replace the other. A replaced version is kept on this device. |
| No passphrase in Netlify | The library says so. |
| Safari clears the site's storage | The library is not affected. Unsaved drafts on that device are lost. |

## How it is built

| | |
|---|---|
| `netlify/functions/bloom-library/core.mjs` | every rule, no host |
| `netlify/functions/bloom-library/index.mjs` | fits it to Netlify: the store, the variable, the caller's address |
| `bloom-library.js` | the page's half: saving, the panel, drafts |
| `bloom.js` | `openDesign` (defaults, then the existing load) and `viewThumb` |
| `tools/verify-bloom-library.mjs` | the gate, with 20 planted faults |
| `tools/bloom-library-dev.mjs` | the site with its library on one machine |

- **One blob per design**, `design/<id>`: name, times, revision, schema version, thumbnail, and the design file as text. The text is never
  rewritten, so what opens is what was saved, byte for byte. One write is the whole entry.
- **Opening** puts every control back to its default and then runs `applyDesign`, the same function the Load button runs, with the same
  reader and migrations. A file written before a control existed opens with that control's default, as it does on a page just loaded.
- **The passphrase** is compared through an HMAC with `timingSafeEqual`. A try is counted, with a compare-and-set, before the
  passphrase is looked at, so parallel guesses cannot share a count. The token is signed with a key derived from the passphrase by scrypt.
- **Every change is a compare-and-set** on the revision that was read.
- **A preview deploy has its own store** (`bloom-library-preview`). Only the production deploy opens `bloom-library`.

### Two hosts

`main` is built by Cloudflare Pages and by Netlify (`docs/cloudflare-move.md`), and the function runs on Netlify only. The page asks its own
address first. If that has no library and the page is on `eva-maskalenko.com`, it uses `https://eva-maskalenko.netlify.app`, which allows
exactly the site's two addresses. So the library survives the domain's move to Cloudflare, as long as the Netlify site stays up **and
publishes `main`**. If Netlify's "auto publishing" is stopped, its production function is the last one published.

## What the checks do not cover

- That Netlify's hosted store applies a condition atomically. Its documentation says so; its local server does not do it, so the races are
  checked on a store that does (see the gate's header).
- Safari itself: the page checks run in Chromium at 390 px.
