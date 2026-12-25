# BOOKVERSE

A companion site for visitors of the Cairo International Book Fair: fair dates and hall maps, a catalog filled by publishers, wishlists, orders and a small community.

It is an independent project, not the fair's official site.

## Layout

- `apps/frontend`: React 18, Vite, TypeScript. Plain CSS, hash routing.
- `apps/backend`: Express 5, Mongoose, TypeScript. Email through Resend.

## Run locally

Node.js 22 is what CI uses.

```sh
npm ci
cp apps/backend/.env.example apps/backend/.env   # fill in the values
npm run dev
```

The site runs on http://localhost:5173 and the API on http://localhost:4000. Order, receipt and account deletion use transactions, so MongoDB must be a replica set (Atlas is one).

`npm run typecheck`, `npm test` and `npm run build` are what CI runs. The tests cover routing and request handling without a database. Flows that write to MongoDB are not covered yet.

## Deploying

GitHub Pages hosts only the static site. To turn on accounts and the catalog:

1. Host the API somewhere that runs Node, with `NODE_ENV=production`, a random `JWT_SECRET` and `TRUST_PROXY=1`.
2. Set `APP_URL` to the site address, including `/Book-fair`, and `FRONTEND_ORIGIN` to `https://drtabdulsalam12-eng.github.io`.
3. Add a repository variable `VITE_API_BASE_URL` with the API address, then run the Pages workflow again.

## Roles

Readers and authors register themselves. A publisher owner is a reader or author whose application the platform owner approved. Employees join through an emailed invitation. The owner account is created directly in the database.

See [docs/excel-import.md](docs/excel-import.md) for the book import format.

## Known gaps

- No uploads for publisher documents. Applicants paste links.
- No online payment.
- No CAPTCHA. Sensitive routes are rate limited.
- `robots.txt` in a project subfolder is ignored by crawlers. It takes effect on a custom domain.
