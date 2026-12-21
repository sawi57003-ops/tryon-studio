// TryOn Studio — HackTheFashion Global'26 entry
// Virtual try-on + wardrobe + styling, powered by Clothsy AI.
// The API key stays on the server: read from CLOTHSY_API_KEY env,
// Local dev: CLOTHSY_API_KEY=$(cat clothsy-api-key.txt) npm start
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { Clothsy, friendlyMessage } from "clothsy-ai";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const PORT = process.env.PORT || 4173;

const apiKey = process.env.CLOTHSY_API_KEY;
if (!apiKey) { console.error("CLOTHSY_API_KEY not set"); process.exit(1); }
const clothsy = new Clothsy({ apiKey });

// Wardrobe presets resolved server-side; the browser only sends an id.
const WARDROBE = {
  "dress-emerald": { title: "Emerald satin midi dress", file: "assets/dress-emerald.jpg", occasion: "pesta", palette: ["emerald", "gold", "nude"] },
  "kebaya-navy": { title: "Kebaya modern navy bordir emas", file: "assets/kebaya-navy.jpg", occasion: "kondangan", palette: ["navy", "gold", "cream"] },
  "batik-navy":  { title: "Kemeja batik mega mendung navy", file: "assets/batik-navy.jpg", occasion: "kondangan", palette: ["navy", "gold", "krem"] },
};

const MIME = { ".html": "text/html; charset=utf-8", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".js": "text/javascript", ".css": "text/css" };

function send(res, status, body, type = "application/json") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readJson(req, limit = 8 * 1024 * 1024) {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > limit) throw new Error("Payload too large"); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function dataUrlToBuffer(dataUrl) {
  const m = /^data:image\/(jpeg|png);base64,(.+)$/.exec(dataUrl || "");
  if (!m) throw new Error("Foto harus JPEG atau PNG.");
  return { buf: Buffer.from(m[2], "base64"), contentType: `image/${m[1]}`, filename: `photo.${m[1] === "jpeg" ? "jpg" : "png"}` };
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    if (req.method === "GET" && url.pathname === "/api/health") return send(res, 200, { ok: true });
    if (req.method === "GET" && url.pathname === "/api/wardrobe") {
      return send(res, 200, Object.entries(WARDROBE).map(([id, w]) => ({ id, title: w.title, occasion: w.occasion, palette: w.palette, image: "/" + w.file })));
    }
    if (req.method === "GET" && url.pathname === "/api/credits") {
      return send(res, 200, await clothsy.account.credits());
    }
    if (req.method === "POST" && url.pathname === "/api/tryon") {
      const body = await readJson(req);
      if (body.consent !== true) return send(res, 400, { error: "Centang persetujuan dulu ya." });
      const person = dataUrlToBuffer(body.personImage);
      const personUp = await clothsy.images.upload(person.buf, { filename: person.filename, contentType: person.contentType });

      let garmentRef, title;
      if (body.garmentId && WARDROBE[body.garmentId]) {
        const w = WARDROBE[body.garmentId];
        const up = await clothsy.images.upload(await readFile(join(ROOT, w.file)), { filename: "garment.jpg", contentType: "image/jpeg" });
        garmentRef = { imageId: up.id }; title = w.title;
      } else if (body.garmentImage) {
        const g = dataUrlToBuffer(body.garmentImage);
        const up = await clothsy.images.upload(g.buf, { filename: g.filename, contentType: g.contentType });
        garmentRef = { imageId: up.id }; title = body.title || "Custom garment";
      } else {
        return send(res, 400, { error: "Pilih outfit dari wardrobe atau upload foto pakaian." });
      }

      const result = await clothsy.tryons.run(
        { person: { imageId: personUp.id }, garment: garmentRef, title, consent: true },
        { timeoutMs: 180_000 }
      );
      return send(res, 200, { resultUrl: result.resultUrl, title });
    }
    // static files (index + wardrobe assets only)
    const path = url.pathname === "/" ? "/public/index.html" : url.pathname;
    if (!path.startsWith("/public/") && !path.startsWith("/assets/")) return send(res, 404, { error: "Not found" });
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT)) return send(res, 403, { error: "Forbidden" });
    return send(res, 200, await readFile(file), MIME[extname(file)] || "application/octet-stream");
  } catch (e) {
    const msg = typeof friendlyMessage === "function" ? friendlyMessage(e) : e.message;
    console.error(e.code || "", e.message);
    return send(res, e.status || 500, { error: msg || "Ada yang error, coba lagi ya." });
  }
});

server.listen(PORT, () => console.log(`TryOn Studio at http://localhost:${PORT}`));
