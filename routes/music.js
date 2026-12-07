const express = require("express");
const { Readable } = require("stream");
const saavn = require("../services/saavn");

const router = express.Router();

function parseExProof(req) {
  return req.query.exProof === "true" || req.query.exProof === "1";
}

function handleError(res, err, fallbackMsg = "Failed to fetch music data") {
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 502;
  const causeCode = err.cause?.code || err.code || "";
  const causeMsg = err.cause?.message || "";
  const detail = causeCode ? `${err.message} (${causeCode}${causeMsg ? `: ${causeMsg}` : ""})` : err.message;
  console.error("[API Error]", detail);
  res.status(status).json({
    success: false,
    code: causeCode || undefined,
    message: detail || fallbackMsg
  });
}

router.get("/health", (_req, res) => {
  res.json({
    success: true,
    status: "ok",
    apiBase: saavn.SAAVN_API_BASE,
    timestamp: new Date().toISOString()
  });
});

router.get("/home", async (req, res) => {
  try {
    const data = await saavn.getHomeFeed({ exProof: parseExProof(req) });
    res.json(data);
  } catch (err) {
    handleError(res, err, "Failed to load home feed");
  }
});

router.get("/search", async (req, res) => {
  const query = String(req.query.query || req.query.q || "").trim();
  if (!query) {
    return res.status(400).json({ success: false, message: "Query parameter is required" });
  }
  try {
    const data = await saavn.globalSearch(query);
    res.json(data);
  } catch (err) {
    handleError(res, err, "Global search failed");
  }
});

router.get("/search/songs", async (req, res) => {
  const query = String(req.query.query || req.query.q || "").trim();
  if (!query) {
    return res.status(400).json({ success: false, message: "Query parameter is required" });
  }
  try {
    const page = Number(req.query.page || 0);
    const limit = Math.min(Number(req.query.limit || 20), 50);
    const data = await saavn.searchSongs(query, { page, limit, exProof: parseExProof(req) });
    res.json(data);
  } catch (err) {
    handleError(res, err, "Song search failed");
  }
});

router.get("/search/albums", async (req, res) => {
  const query = String(req.query.query || req.query.q || "").trim();
  if (!query) {
    return res.status(400).json({ success: false, message: "Query parameter is required" });
  }
  try {
    const page = Number(req.query.page || 0);
    const limit = Math.min(Number(req.query.limit || 20), 50);
    const data = await saavn.searchAlbums(query, { page, limit, exProof: parseExProof(req) });
    res.json(data);
  } catch (err) {
    handleError(res, err, "Album search failed");
  }
});

router.get("/search/artists", async (req, res) => {
  const query = String(req.query.query || req.query.q || "").trim();
  if (!query) {
    return res.status(400).json({ success: false, message: "Query parameter is required" });
  }
  try {
    const page = Number(req.query.page || 0);
    const limit = Math.min(Number(req.query.limit || 20), 50);
    const data = await saavn.searchArtists(query, { page, limit });
    res.json(data);
  } catch (err) {
    handleError(res, err, "Artist search failed");
  }
});

router.get("/search/playlists", async (req, res) => {
  const query = String(req.query.query || req.query.q || "").trim();
  if (!query) {
    return res.status(400).json({ success: false, message: "Query parameter is required" });
  }
  try {
    const page = Number(req.query.page || 0);
    const limit = Math.min(Number(req.query.limit || 20), 50);
    const data = await saavn.searchPlaylists(query, { page, limit, exProof: parseExProof(req) });
    res.json(data);
  } catch (err) {
    handleError(res, err, "Playlist search failed");
  }
});

router.get("/songs/:id", async (req, res) => {
  try {
    const data = await saavn.getSongById(req.params.id);
    if (!data.data || data.data.length === 0) {
      return res.status(404).json({ success: false, message: "Song not found" });
    }
    res.json(data);
  } catch (err) {
    handleError(res, err, "Failed to fetch song details");
  }
});

router.get("/songs/:id/suggestions", async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit || 15), 30);
    const data = await saavn.getSongSuggestions(req.params.id, { limit, exProof: parseExProof(req) });
    res.json(data);
  } catch (err) {
    handleError(res, err, "Failed to fetch song suggestions");
  }
});

router.get("/songs/:id/lyrics", async (req, res) => {
  try {
    const data = await saavn.getSongLyrics(req.params.id);
    res.json(data);
  } catch (err) {
    handleError(res, err, "Failed to fetch lyrics");
  }
});

router.get("/albums/:id", async (req, res) => {
  try {
    const data = await saavn.getAlbumById(req.params.id);
    res.json(data);
  } catch (err) {
    handleError(res, err, "Failed to fetch album details");
  }
});

router.get("/playlists/:id", async (req, res) => {
  try {
    const page = Number(req.query.page || 0);
    const limit = Math.min(Number(req.query.limit || 50), 100);
    const data = await saavn.getPlaylistById(req.params.id, { page, limit });
    res.json(data);
  } catch (err) {
    handleError(res, err, "Failed to fetch playlist details");
  }
});

router.get("/artists/:id", async (req, res) => {
  try {
    const page = Number(req.query.page || 0);
    const songCount = Math.min(Number(req.query.songCount || 20), 50);
    const albumCount = Math.min(Number(req.query.albumCount || 20), 50);
    const data = await saavn.getArtistById(req.params.id, { page, songCount, albumCount });
    res.json(data);
  } catch (err) {
    handleError(res, err, "Failed to fetch artist details");
  }
});

/**
 * Proxy audio download from JioSaavn CDN with strict allowlist to avoid CORS issues in browser.
 */
router.get("/download", async (req, res) => {
  const rawUrl = String(req.query.url || "").trim();
  const rawName = String(req.query.name || "track").trim();

  if (!rawUrl) {
    return res.status(400).json({ success: false, message: "Download url is required" });
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).json({ success: false, message: "Invalid download url" });
  }

  const allowedHost =
    parsed.protocol === "https:" &&
    (parsed.hostname.endsWith(".saavncdn.com") ||
      parsed.hostname === "saavncdn.com" ||
      parsed.hostname.endsWith(".jiosaavn.com"));

  if (!allowedHost) {
    return res.status(403).json({ success: false, message: "Disallowed media host" });
  }

  try {
    const upstream = await fetch(parsed.toString(), {
      signal: AbortSignal.timeout(30000)
    });
    if (!upstream.ok || !upstream.body) {
      return res.status(502).json({ success: false, message: "Failed to download media stream" });
    }

    const safeFileName = rawName.replace(/[<>:"/\\|?*\x00-\x1F]/g, "_").slice(0, 100) || "track";
    const ext = parsed.pathname.endsWith(".mp4") ? "m4a" : "mp3";
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "audio/mp4");
    res.setHeader("Content-Disposition", `attachment; filename="${safeFileName}.${ext}"`);
    const contentLength = upstream.headers.get("content-length");
    if (contentLength) {
      res.setHeader("Content-Length", contentLength);
    }

    Readable.fromWeb(upstream.body).pipe(res);
  } catch (err) {
    handleError(res, err, "Download failed");
  }
});

module.exports = router;
