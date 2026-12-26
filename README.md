# Life-Saver
A mobile-first PWA platform connecting organ donors, patients, and verified hospitals across participating countries.

## Tech Stack
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, `vite-plugin-pwa`
- **Backend / Auth / Database**: Supabase (PostgreSQL + Row-Level Security + Auth)
- **Hosting**: GitHub Pages (`.github/workflows/deploy.yml`)

## Setup

1. **Create a Supabase Project**
   - Run [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) in the Supabase SQL Editor.
   - Run [`supabase/seed.sql`](supabase/seed.sql) to populate the initial supported countries.

2. **Configure Environment Variables**
   - Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

3. **Run Locally**
   ```bash
   npm install
   npm run dev
   ```

4. **Deploy to GitHub Pages**
   - In your GitHub repo **Settings → Pages**, set Source to **GitHub Actions**.
   - In **Settings → Secrets and variables → Actions → Variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
   - Push to `main` to trigger the workflow.
