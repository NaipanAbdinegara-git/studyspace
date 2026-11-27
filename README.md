# StudySpace

StudySpace is a web-based focus application: set a timer for up to 12 hours, choose a WebM ambiance, turn on rain effects, and play background music. The interface is built with Vue 3 and Vite, supporting both Indonesian and English.

## Features

- Focus timer with 15, 25, 45, and 60-minute presets, duration input, stepper controls, and a circular dial. Maximum limit of 720 minutes.
- Optimized WebM background presets for Shaded Terrace, Night Cafe, and Autumn Forest, plus custom image/GIF/video uploads or media URLs. Canvas rain remains a separate overlay effect.
- Canvas rain effect with drizzle, moderate, and heavy intensity options.
- Looping background music with play/pause controls. Hover for about 1.2 seconds or press and hold on mobile to open the two-slot built-in music selector, plus local file or URL import.
- Language, theme, and rain preferences are stored in browser cookies for 30 days. Session summaries are saved in browser `localStorage`, keeping data separate per browser/device. Uploaded files use temporary object URLs and must be reselected after a page reload.
- Responsive layout for desktop and mobile devices.

## Running Locally

Required Node.js version: `^22.18.0 || >=24.12.0`.

```sh
npm install
npm run dev
```

Development mode runs Vite and the local Node server concurrently. The server reads legacy SQLite history solely for a one-time migration to `localStorage` in the same browser. For production usage after building, run `npm run build` followed by `npm start`; the local server serves the app on port 3000 (or the value of `PORT`).

Other commands:

```sh
npm run build
npm run preview
npm run lint
npm run format
```

Note: `npm run lint` runs Oxlint and ESLint with the `--fix` flag, which may modify files directly. There is currently no test script configured in `package.json`.

## Vercel and Supabase deployment

The Vercel deployment serves the Vite build from `dist/` and exposes the `api/rooms` functions. Room data is stored in Supabase Postgres and room updates use private Supabase Realtime channels. The local development server continues to use the existing in-memory room API unless the browser is built with the Supabase client settings.

Before deploying the room API:

1. Apply the SQL migrations in `supabase/migrations/` to a Supabase project, in filename order.
2. Add the variables from `.env.example` to the Vercel project. Keep `SUPABASE_SECRET_KEY` and `SUPABASE_JWT_SECRET` server-only; only the `VITE_` publishable settings are sent to the browser.
3. Disable public Realtime channel access in Supabase so the room-scoped authorization policy is applied.
4. Deploy the connected Git branch with `npm run build` and `dist` as the output directory.

The existing room UI and controls keep their current API behavior. Realtime presence is used for the connected indicator; durable room state is read from Postgres after reconnecting.

## Key Project Structure

- `src/App.vue`: connects the timer, theme preferences, rain effect, music player, and UI components.
- `src/components/`: timer card, settings dock, music player, and session summary.
- `src/composables/`: timer logic, pointer dial, preferences/cookies, and rain animation.
- `server/index.js`: application server and read-only local endpoint for migrating legacy SQLite summaries.
- `src/constants/themes.js`: theme presets and rain intensity levels.
- `src/i18n/`: Indonesian and English localization dictionaries.
- `src/assets/styles/timer.css`: main stylesheet.
- `public/backgrounds/` and `public/music.*`: background and audio assets.

See [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md) for a more complete architecture map, module behavior, storage limitations, and contribution guidelines.  
