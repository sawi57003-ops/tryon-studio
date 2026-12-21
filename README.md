# TryOn Studio — AI Fashion Try-On and Styling

HackTheFashion Global'26 entry (Devpost, deadline 31 Dec 2026).

Live demo: https://sonic-gold-rghdgvj-sawi57003-ops.vercel.app

Virtual try-on web app powered by the Clothsy AI API: upload your photo,
pick an outfit from the wardrobe (emerald dress, modern maroon kebaya,
navy mega-mendung batik shirt) or upload your own garment photo, and get
the outfit rendered on you plus occasion-based styling advice.

## Run

```sh
npm install
CLOTHSY_API_KEY=<your key> npm start   # http://localhost:4173
```

The API key stays on the server (`server.mjs`); the browser only sends a
wardrobe id or its own photos, never a garment URL or the key.
Consent checkbox is required before any photo is processed.

## How it works

1. Browser resizes the photo (max 1280px JPEG, strips EXIF) and posts it
   to `POST /api/tryon`.
2. Server uploads person + garment via `clothsy-ai` SDK
   (`images.upload`), then `tryons.run` creates and polls the try-on.
3. Result image URL (valid 24h) is shown with styling tips per occasion
   and a download link.

Endpoints: `GET /api/health`, `GET /api/wardrobe`, `GET /api/credits`,
`POST /api/tryon`.
