# BOOKVERSE

An independent, unofficial guide to the Cairo International Book Fair: search participating publishers' books,
find the booth, reserve and pay at the booth, and keep a wishlist and reading shelves. Arabic and English.

Live demo: https://drtabdulsalam12-eng.github.io/Book-fair/ (sample data, stored in your browser only).

## System design

```
React app (apps/frontend) ──► API ──► core rules (apps/backend/src/core) ──► Store
                                                                              ├─ MongoDB    (server)
                                                                              ├─ IndexedDB  (browser demo)
                                                                              └─ memory     (tests)
```

All permissions and rules live in `core`, once. The server adds HTTP, rate limits and email.
When the site is built without `VITE_API_BASE_URL`, the same rules run in the browser with made-up data.

| Role | Can |
|---|---|
| Guest | search, books, map, publishers, community (read) |
| Reader | wishlist, shelves, cart and reservations, tickets, community, assistant |
| Author | a reader who sends an application; active at once, the administrator can suspend |
| Publisher owner | catalogue, Excel import, reservations, offers, events, staff and their permissions |
| Publisher staff | only the permissions the owner chose |
| Administrator | approvals, hall maps, moderation, PDF review, anonymous statistics |

## Run locally

Node 22.

```bash
npm ci
cp apps/backend/.env.example apps/backend/.env   # set MONGODB_URI and ADMIN_EMAIL / ADMIN_PASSWORD
npm run dev
```

Demo without a database: `VITE_DEMO=1 npm run dev:frontend`. Demo accounts: `reader@`, `author@`, `publisher@`, `staff@`, `owner@demo.bookverse`, password `bookverse-demo`.

Checks: `npm run typecheck`, `npm test`, `npm run build`.

## Publish the real service

1. Create a MongoDB database (for example MongoDB Atlas).
2. Host `apps/backend` (`npm run build --workspace @bookverse/backend`, then `npm start`) with the variables in
   `.env.example`. Set `FRONTEND_ORIGIN=https://drtabdulsalam12-eng.github.io` and `TRUST_PROXY=1`.
3. Set `RESEND_API_KEY` and `EMAIL_FROM` for email codes. Administrators and publisher owners need them to sign in.
4. In the GitHub repository variables set `VITE_API_BASE_URL` to the server address and re-run the deploy workflow.

## Assistant

A chat that runs on the app's own rules, with no outside AI service and no key. It understands Egyptian Arabic and English
requests (category, language, length, price, translated or not), follow-up questions about the books it showed, and it only
mentions books in the catalogue. It is not a language model, so free conversation is limited.

Cover photos are read on the visitor's device with Tesseract. Clear printed titles work best.

Security notes: `docs/security.md`.

## Limits

- Hall layouts and distances are approximate until the administrator enters the real plan. Ramps and lifts are unknown.
- The app has no indoor positioning: the visitor marks the booth they are standing at.
- Alerts show while the app is open. There is no background push.
- Not built: Google sign-in, SMS codes, augmented reality, in-app payment, reading circles with their own feed.
- See `docs/excel-import.md` for the spreadsheet format.

Sample books are not added to a real database. Set `SEED_SAMPLES=1` only on a test server.
