# Security

| # | Item | State |
|---|---|---|
| 01 | Secret keys | None in the code or Git history. Server keys are read from the environment. |
| 02 | `.env`, `.git` | `.env` is ignored by Git. The published site contains only the built files. |
| 03 | Rotating keys | Manual, see below. |
| 04 | Two-step sign-in | Email code, always for administrators and publisher owners, optional for everyone else. |
| 05 | Rate limits | Per address on sign-in, invites and assistant; three wrong passwords lock for 15 minutes; eight codes an hour; five tries per code. |
| 06 | Roles | Checked in `core` for every request. |
| 07 | IDOR | Orders, books, files, tickets and staff are checked against the signed-in account. See `test/security.test.ts`. |
| 08 | HTTPS, HSTS | GitHub Pages serves HTTPS. The API refuses plain HTTP in production and sends HSTS. |
| 09 | CSP | Set in the page; the API sends its own. |
| 10 | Framing | The API sends `X-Frame-Options: DENY`. Pages cannot send headers, so the app does not start inside a frame. |
| 11 | Headers | API: HSTS, `nosniff`, frame and referrer policy. Pages: CSP and referrer meta tags only. |
| 12 | Cookies | None are used. The session token is kept by the app and expires after 90 days or on sign-out. |
| 13 | Updates | Dependabot weekly, `npm audit` in CI. |
| 14 | Unused parts | The outside AI service and its key were removed. |
| 15 | Pirated code | All packages come from the npm registry. |
| 16 | Queries | Input is validated, query values are plain strings, filters are never taken from the client as objects. |
| 17 | Uploads | Type and first bytes checked, 3 MB (photos are reduced on the device first), 40 files per account, readable by the owner and the administrator. |
| 18 | Errors | Visitors get a short message; details stay in the server log. |
| 19 | Backups | `npm run backup --workspace @bookverse/backend`, see below. |
| 20 | SPF, DMARC | Needs your own mail domain, see below. |

The public demo has no server: its data lives in the visitor's browser, so server-side items apply once the API is hosted.

## To do when hosting

- **Keys:** replace `RESEND_API_KEY` and the database password every few months and at once after any leak.
- **Backups:** run the backup daily, keep copies somewhere else, and try a restore before you need one. A managed database
  (for example MongoDB Atlas) also offers its own backups.
- **SPF and DMARC:** add your domain in the mail service, publish the SPF and DKIM records it gives you, then add a TXT record
  `_dmarc.yourdomain` with `v=DMARC1; p=quarantine; rua=mailto:you@yourdomain`.
- **GitHub:** turn on two-factor authentication and secret scanning for the repository account.
