# BOOKVERSE

BOOKVERSE is a reading and Cairo International Book Fair companion platform. This repository currently contains the React/Vite web prototype and the Express/MongoDB API. The native iOS/Android application is a separate planned client.

## Stack
- Frontend: React 18, Vite, TypeScript
- Backend: Node.js, Express 5, TypeScript
- Database: MongoDB + Mongoose
- Authentication: bcrypt password hashing, JWT access sessions, email verification
- Email delivery: Resend

## Local setup
1. Install Node.js 20+ and npm 10+.
2. Run `npm install` from the repository root.
3. Copy `apps/backend/.env.example` to `apps/backend/.env`.
4. Set `MONGODB_URI`, a unique `JWT_SECRET` (at least 32 characters), `RESEND_API_KEY`, and `EMAIL_FROM`.
5. Set `APP_URL` and `FRONTEND_ORIGIN` to the frontend origin.
6. Run `npm run dev`.

- Frontend: http://localhost:5173
- Backend health: http://localhost:4000/api/v1/health

## Account roles
- **Reader:** public registration; can browse books, maintain a wishlist, follow authors/publishers, and participate in the community.
- **Author:** public registration with an author profile; can publish posts and quotes linked to books assigned to the verified author account.
- **Publisher owner:** applies from an existing reader/author account. The account becomes a publisher owner only after the platform Owner approves the application.
- **Publisher employee:** cannot register publicly. The publisher owner invites the employee by email, selects permissions, and the employee accepts the single-use invitation before verifying their email.
- **Owner:** platform-level account provisioned outside public registration. Public registration never accepts the owner role.

## Publisher and community workflows
- Publisher applications, review decisions, publisher profile settings, employee invitations, permission updates, invitation revocation, and employee access revocation.
- Publisher book publishing with author-account association, price and stock.
- Posts, announcements, author-linked quotes, comments, and threaded replies.
- Persistent likes, saved posts, reader wishlists, and follows stored in MongoDB.
- Publisher orders support booth pickup or cash-on-delivery. Publishers update order status; readers confirm receipt.
- A book is added to **Owned books / كتبي المقتناة** only after the reader confirms receipt. Placing an order does not add it to owned books.
- Stock is reserved when an order is placed and restored if the publisher cancels the order.

## Main API routes
All workspace routes except employee invitation acceptance require a valid bearer access token.

- `POST /api/v1/publishers/apply`
- `GET/PATCH /api/v1/publishers/mine`
- `GET /api/v1/publishers/current`
- `GET /api/v1/owner/publishers/pending`
- `PATCH /api/v1/owner/publishers/:id/review`
- `POST /api/v1/publishers/employees/invite`
- `POST /api/v1/publishers/employees/accept` (public, single-use invitation token)
- `PATCH /api/v1/publishers/employees/:id/permissions`
- `DELETE /api/v1/publishers/employees/:id`
- `POST/GET /api/v1/books`
- `POST/GET /api/v1/posts`
- `POST /api/v1/posts/:id/like`
- `POST /api/v1/posts/:id/save`
- `POST /api/v1/posts/:id/comments`
- `POST/DELETE /api/v1/follows`
- `GET /api/v1/shelves`
- `POST /api/v1/shelves/:bookId/wishlist`
- `POST /api/v1/orders`
- `GET /api/v1/orders/mine`
- `GET /api/v1/orders/publisher`
- `PATCH /api/v1/orders/:id/status`
- `POST /api/v1/orders/:id/confirm-receipt`

## Security and production notes
- Access tokens expire after 30 minutes. Email verification links and password verification codes are single-use and time-limited.
- Employee invitation tokens are stored hashed and expire after 48 hours.
- Publisher document fields currently accept secure document URLs; this repository does **not** yet include a managed file-upload/storage provider. Do not use public, guessable links for identity or business documents.
- Owner provisioning is intentionally not exposed as a public API. Configure the platform Owner account through a secure operational process.
- The order flow records fulfillment and receipt confirmation; it does not integrate an online payment gateway or third-party delivery provider.
- Before production launch, configure managed document storage, review the dependency audit, add automated API/database integration tests, and validate deployment secrets and email deliverability.

## Quality checks
- `npm run typecheck`
- `npm run build`

GitHub Actions runs both checks for pushes to `main` and `feature/**` branches and pull requests targeting `main`.
