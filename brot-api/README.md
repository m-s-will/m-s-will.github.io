# brot-api

Small Cloudflare Worker with a D1 (SQLite) database that stores which breads on
the unlisted `/brot/` page have been ticked, so both phones see the same list.
Every request needs the shared passphrase.

Live at https://brot-api.brot-api.workers.dev (D1 database `brot`, region WEUR).

## Deploy (once)

```sh
cd brot-api
npm install
npx wrangler login                      # opens the browser, links your Cloudflare account
npx wrangler d1 create brot             # copy the printed database_id into wrangler.toml
npm run deploy                          # creates the table, deploys the Worker, prints its URL
npx wrangler secret put PASSPHRASE      # the passphrase you both type once per phone
```

Then put the Worker URL into `brot_api:` in the front matter of `_pages/brot.html`
and push the site. Until `PASSPHRASE` is set, the API rejects every request.

## Day to day

- Change the passphrase: `npx wrangler secret put PASSPHRASE`. Each phone asks
  for the new one on its next sync. Case and extra spaces don't matter.
- Look at the data: `npx wrangler d1 execute brot --remote --command "SELECT * FROM ticks"`.
- Local test: put `PASSPHRASE="..."` in `.dev.vars`, then `npm run dev`
  (serves on http://localhost:8787 with a local database).

The page polls every 30 seconds, but only while it is open and visible, so two
phones stay well inside the free tier (100,000 Worker requests and 5 million D1
row reads per day).
