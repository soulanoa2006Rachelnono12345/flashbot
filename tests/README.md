`mock-fetch.mjs` is a test harness only. It intercepts `fetch` to serve synthetic RSS feeds
and simulated Claude responses (all marked `[TEST]`), so the full pipeline and UI can run
offline: `npm run build && npm run start:mock`. Never load it in production.
