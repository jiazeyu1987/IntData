YingTai Medical Group · Knowledge Search

Quick start
- Requires Node.js 16+.
- Run: `node server.js`
- Open: `http://localhost:8080`

Features
- Light/Dark theme toggle (persists per-browser).
- Main area renders a persisted iframe embed (server-side JSON).
- Debug button to edit and save embed HTML (only <iframe> allowed).

API
- GET `/api/embed` → `{ html }`
- POST `/api/embed` with `{ html }` → `200 { ok: true }`

Defaults
- Initial embed points to the provided next-search share URL and is saved in `config/embed.json`.
