# Aanya — English Speaking Practice

A daily English speaking practice app: a fullscreen "video call" with an animated
AI avatar friend (Aanya), mic input, live subtitles, and a daily streak tracker.

## What changed from the original component

The original file was built for a sandboxed artifact runtime, so two things were
adapted for a real deployment:

1. **Storage** — `window.storage` (artifact-only) was replaced with `localStorage`.
   The streak/practice data now persists in the visitor's own browser.
2. **AI replies** — the browser can't call `api.anthropic.com` directly (no CORS,
   and it would expose your API key). Requests now go to a small Netlify
   serverless function at `netlify/functions/chat.js`, which holds the API key
   server-side and forwards the request to Anthropic.

Everything else — layout, animations, mic/speech logic, subtitles, streaks,
topics — is unchanged.

## Local development

```bash
npm install
npm run dev
```

To test AI replies locally, create a `.env` file (not committed) with:

```
ANTHROPIC_API_KEY=sk-ant-...
```

and run with the Netlify CLI so the function is served locally:

```bash
npm install -g netlify-cli
netlify dev
```

(Plain `vite dev` will run the UI, but `/.netlify/functions/chat` won't exist,
so Aanya's replies will fall back to the "lost my train of thought" message.)

## Deploying to Netlify

1. Push this project to a GitHub/GitLab repo, or drag-and-drop the folder into
   Netlify's dashboard.
2. Build command: `npm run build` — Publish directory: `dist` (already set in
   `netlify.toml`).
3. In **Site settings → Environment variables**, add:
   - `ANTHROPIC_API_KEY` — your Anthropic API key.
4. Deploy. Netlify will build the site and deploy `netlify/functions/chat.js`
   as a serverless function automatically.

## Notes

- Speech recognition uses the browser's Web Speech API (best support in
  Chrome/Edge). It requires HTTPS and mic permission — Netlify serves over
  HTTPS by default, so this works once deployed. A keyboard fallback is built
  in for browsers/devices without support.
- Voice output uses `speechSynthesis`, built into the browser — no API or key
  needed for that part.
