# Mend & Stitch

[One-sentence summary of what Mend & Stitch does and who it is for.]

## Features

- [Core workflow, e.g., submitting repair/alteration requests and receiving quotes]
- [Session and user management]
- [Database schema managed via `supabase/schema.sql` with Row Level Security (RLS)]

## Tech Stack

- **Framework:** [Next.js / React / Node.js]
- **Database & Auth:** Supabase (PostgreSQL + RLS)
- **Hosting:** Vercel
- **Language:** [TypeScript / JavaScript]

## Project Structure

```text
mend-stitch/
├── supabase/
│   └── schema.sql

Getting Started
1. Prerequisites
Node.js [version, e.g., 18+ or 20+]
A Supabase project
2. Installation
git clone [https://github.com/muhammadburhan2020/mend-stitch.git](https://github.com/muhammadburhan2020/mend-stitch.git)
cd mend-stitch
npm install
3. Environment Variables

Create a .env.local file (and configure the same variables in Vercel → Settings → Environment Variables):

NEXT_PUBLIC_SUPABASE_URL=your-supabase-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-publishable-or-anon-key
# Required only for server-side writes if RLS blocks anon mutations:
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

Keep SUPABASE_SERVICE_ROLE_KEY strictly on the server—never expose it in client components or NEXT_PUBLIC_* variables.

4. Database Setup
Open the Supabase SQL Editor.
Run supabase/schema.sql to create tables (users, sessions, requests, quotes) and RLS policies.
Configure either server-side service-role writes or authenticated RLS write policies as needed.
5. Run Locally
npm run dev
Scripts
Command	Description
npm run dev	Start local development server
npm run build	Build for production
npm run start	Run production build
Deployment

Deploy to Vercel and set the environment variables above before triggering a production build.
├── src/                # or app/ — routes, components, server helpers
├── .env.example
└── package.json
