# BOOKVERSE

## Stack
- Frontend: React + Vite + TypeScript
- Backend: Node.js + Express + TypeScript
- Database: MongoDB Atlas + Mongoose

## Requirements
Node.js 20+ and npm 10+.

## Setup
1. Install dependencies: `npm install`
2. Copy `apps/backend/.env.example` to `apps/backend/.env`.
3. Set `MONGODB_URI` to your own MongoDB Atlas connection string. Replace `JWT_SECRET` with a random secret of at least 32 characters.
4. Start both apps: `npm run dev`

Frontend: http://localhost:5173
Backend health: http://localhost:4000/api/v1/health

## Implemented in this milestone
- Reader registration and login
- Password hashing with bcrypt
- JWT access token (15 minutes by default)
- Authenticated `/api/v1/auth/me` endpoint
- Basic request rate limiting for authentication routes
- MongoDB user model with server-controlled roles

## Important security notes
- New public registrations always receive the `reader` role. Author, publisher, admin, and owner roles must be granted through verified administrative workflows, never from the registration form.
- Email verification, password reset, refresh-token rotation, and production email delivery are the next authentication tasks; this milestone is not yet production-ready.
- Keep `.env` out of version control. Never put database credentials or JWT secrets in frontend code.
