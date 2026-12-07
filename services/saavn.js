const SAAVN_API_BASE = (process.env.SAAVN_API_BASE || "https://saavn.sumit.co/api").replace(/\/+$/, "");
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;

const cache = new Map();

const EX_PROOF_BLOCKLIST = [
  "breakup",
  "break up",
  "sad",
  "heartbreak",
  "heart break",
  "bewafa",
  "judai",
  "alvida",
  "dard",
  "tanha",
  "tanhai",
  "alone",
  "lonely",
  "crying",
  "cry",
  "tears",
  "aansu",
  "aansoo",
  "yaad",
  "dhoka",
  "cheat",
  "miss you",
  "missing you",
  "broken",
  "rona",
  "gham",
  "zakhm",
  "chhod",
  "tu jaane na",
  "channa mereya",
  "agar tum saath ho",
  "kabira",
  "hamari adhuri kahani",
  "thukra ke mera pyaar"
];

/**
 * Decode common HTML entities returned by JioSaavn metadata.
 */
function decodeHtmlEntities(str) {
  if (typeof str !== "string" || !str.includes("&")) return str;
  const entities = {
    "&amp;": "&",
    "&lt;": "<",
    "&gt;": ">",
    "&quot;": '"',
    "&#039;": "'",
    "&#39;": "'",
    "&#x27;": "'",
    "&apos;": "'",
    "&nbsp;": " "
  };
  return str
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#039|#39|#x27);/g, (m) => entities[m] || m)
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)));
}

function cleanTextFields(obj) {
  if (Array.isArray(obj)) {
    return obj.map(cleanTextFields);
  }
  if (!obj || typeof obj !== "object") {
    return typeof obj === "string" ? decodeHtmlEntities(obj) : obj;
  }
  const out = {};
  for (const [key, val] of Object.entries(obj)) {
    if (key === "url" || key === "link" || key === "downloadUrl" || key === "image") {
      out[key] = val;
    } else if (typeof val === "string") {
      out[key] = decodeHtmlEntities(val);
    } else if (val && typeof val === "object") {
      out[key] = cleanTextFields(val);
    } else {
      out[key] = val;
    }
  }
  return out;
}

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached(key, data) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

/**
 * Perform a GET request to the Saavn API with caching and timeout.
 */
async function saavnGet(path, params = {}, { skipCache = false } = {}) {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      searchParams.set(key, String(value));
    }
  }
  const qs = searchParams.toString();
  const url = `${SAAVN_API_BASE}${path}${qs ? `?${qs}` : ""}`;

  if (!skipCache) {
    const cached = getCached(url);
    if (cached) return cached;
  }

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "MoveOn-Music-App/1.0"
    },
    signal: AbortSignal.timeout(12000)
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    const err = new Error(`Saavn API error ${response.status}: ${errText || response.statusText}`);
    err.status = response.status;
    throw err;
  }

  const json = await response.json();
  const cleaned = cleanTextFields(json);
  if (!skipCache && cleaned?.success !== false) {
    setCached(url, cleaned);
  }
  return cleaned;
}

function isExProofSafe(item) {
  if (!item) return true;
  const hay = [
    item.name,
    item.title,
    item.subtitle,
    item.description,
    item.album?.name
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return !EX_PROOF_BLOCKLIST.some((word) => hay.includes(word));
}

function filterExProofList(list = []) {
  return Array.isArray(list) ? list.filter(isExProofSafe) : [];
}

/**
 * Normalize a song object so frontend gets consistent fields.
 */
function normalizeSong(song) {
  if (!song || typeof song !== "object") return song;
  const images = Array.isArray(song.image) ? song.image : [];
  const bestImage =
    images.find((i) => i.quality === "500x500")?.url ||
    images[images.length - 1]?.url ||
    images[0]?.url ||
    "";

  const downloads = Array.isArray(song.downloadUrl) ? song.downloadUrl : [];
  const primaryArtists = Array.isArray(song.artists?.primary) ? song.artists.primary : [];
  const allArtists = Array.isArray(song.artists?.all) ? song.artists.all : [];
  const artistNames =
    primaryArtists.map((a) => a.name).filter(Boolean).join(", ") ||
    allArtists.slice(0, 2).map((a) => a.name).filter(Boolean).join(", ") ||
    "Unknown Artist";

  return {
    ...song,
    imageUrl: bestImage,
    artistNames,
    primaryArtist: primaryArtists[0] || allArtists[0] || null,
    downloadUrl: downloads
  };
}

function normalizeAlbum(album) {
  if (!album || typeof album !== "object") return album;
  const images = Array.isArray(album.image) ? album.image : [];
  const bestImage =
    images.find((i) => i.quality === "500x500")?.url ||
    images[images.length - 1]?.url ||
    images[0]?.url ||
    "";
  const primaryArtists = Array.isArray(album.artists?.primary) ? album.artists.primary : [];
  const artistNames = primaryArtists.map((a) => a.name).filter(Boolean).join(", ") || "Various Artists";

  return {
    ...album,
    imageUrl: bestImage,
    artistNames,
    songs: Array.isArray(album.songs) ? album.songs.map(normalizeSong) : album.songs
  };
}

function normalizeArtist(artist) {
  if (!artist || typeof artist !== "object") return artist;
  const images = Array.isArray(artist.image) ? artist.image : [];
  const bestImage =
    images.find((i) => i.quality === "500x500")?.url ||
    images[images.length - 1]?.url ||
    images[0]?.url ||
    "";
  return {
    ...artist,
    imageUrl: bestImage,
    topSongs: Array.isArray(artist.topSongs) ? artist.topSongs.map(normalizeSong) : artist.topSongs,
    topAlbums: Array.isArray(artist.topAlbums) ? artist.topAlbums.map(normalizeAlbum) : artist.topAlbums
  };
}

function normalizePlaylist(playlist) {
  if (!playlist || typeof playlist !== "object") return playlist;
  const images = Array.isArray(playlist.image) ? playlist.image : [];
  const bestImage =
    images.find((i) => i.quality === "500x500")?.url ||
    images[images.length - 1]?.url ||
    images[0]?.url ||
    "";
  return {
    ...playlist,
    imageUrl: bestImage,
    songs: Array.isArray(playlist.songs) ? playlist.songs.map(normalizeSong) : playlist.songs
  };
}

async function globalSearch(query) {
  const res = await saavnGet("/search", { query });
  const data = res?.data || {};
  return {
    success: true,
    data: {
      topQuery: data.topQuery || { results: [] },
      songs: {
        ...(data.songs || {}),
        results: (data.songs?.results || []).map(normalizeSong)
      },
      albums: {
        ...(data.albums || {}),
        results: (data.albums?.results || []).map(normalizeAlbum)
      },
      artists: {
        ...(data.artists || {}),
        results: (data.artists?.results || []).map(normalizeArtist)
      },
      playlists: {
        ...(data.playlists || {}),
        results: (data.playlists?.results || []).map(normalizePlaylist)
      }
    }
  };
}

async function searchSongs(query, { page = 0, limit = 20, exProof = false } = {}) {
  const res = await saavnGet("/search/songs", { query, page, limit });
  let results = (res?.data?.results || []).map(normalizeSong);
  if (exProof) results = filterExProofList(results);
  return {
    success: true,
    data: {
      total: res?.data?.total || results.length,
      start: res?.data?.start || 0,
      results
    }
  };
}

async function searchAlbums(query, { page = 0, limit = 20, exProof = false } = {}) {
  const res = await saavnGet("/search/albums", { query, page, limit });
  let results = (res?.data?.results || []).map(normalizeAlbum);
  if (exProof) results = filterExProofList(results);
  return {
    success: true,
    data: {
      total: res?.data?.total || results.length,
      start: res?.data?.start || 0,
      results
    }
  };
}

async function searchArtists(query, { page = 0, limit = 20 } = {}) {
  const res = await saavnGet("/search/artists", { query, page, limit });
  const results = (res?.data?.results || []).map(normalizeArtist);
  return {
    success: true,
    data: {
      total: res?.data?.total || results.length,
      start: res?.data?.start || 0,
      results
    }
  };
}

async function searchPlaylists(query, { page = 0, limit = 20, exProof = false } = {}) {
  const res = await saavnGet("/search/playlists", { query, page, limit });
  let results = (res?.data?.results || []).map(normalizePlaylist);
  if (exProof) results = filterExProofList(results);
  return {
    success: true,
    data: {
      total: res?.data?.total || results.length,
      start: res?.data?.start || 0,
      results
    }
  };
}

async function getSongById(id) {
  const isMultiple = String(id).includes(",");
  let res;
  if (isMultiple) {
    res = await saavnGet("/songs", { ids: id });
  } else {
    try {
      res = await saavnGet(`/songs/${encodeURIComponent(id)}`);
    } catch (err) {
      if (err.status === 404) {
        res = await saavnGet("/songs", { ids: id });
      } else {
        throw err;
      }
    }
  }
  const songs = Array.isArray(res?.data) ? res.data.map(normalizeSong) : [];
  return { success: true, data: songs };
}

async function getSongSuggestions(id, { limit = 15, exProof = false } = {}) {
  const res = await saavnGet(`/songs/${encodeURIComponent(id)}/suggestions`, { limit });
  let list = Array.isArray(res?.data) ? res.data.map(normalizeSong) : [];
  if (exProof) list = filterExProofList(list);
  return { success: true, data: list };
}

async function getSongLyrics(id) {
  try {
    const res = await saavnGet(`/songs/${encodeURIComponent(id)}/lyrics`);
    return { success: true, data: res?.data || null };
  } catch (err) {
    if (err.status === 404) {
      return { success: false, data: null, message: "Lyrics not available for this track." };
    }
    throw err;
  }
}

async function getAlbumById(id) {
  const res = await saavnGet("/albums", { id });
  return { success: true, data: normalizeAlbum(res?.data || {}) };
}

async function getPlaylistById(id, { page = 0, limit = 50 } = {}) {
  const res = await saavnGet("/playlists", { id, page, limit });
  return { success: true, data: normalizePlaylist(res?.data || {}) };
}

async function getArtistById(id, { page = 0, songCount = 20, albumCount = 20, sortBy = "popularity", sortOrder = "desc" } = {}) {
  let res;
  try {
    res = await saavnGet(`/artists/${encodeURIComponent(id)}`, {
      page,
      songCount,
      albumCount,
      sortBy,
      sortOrder
    });
  } catch (err) {
    if (err.status === 404) {
      res = await saavnGet("/artists", { id, page, songCount, albumCount, sortBy, sortOrder });
    } else {
      throw err;
    }
  }
  return { success: true, data: normalizeArtist(res?.data || {}) };
}

async function getHomeFeed({ exProof = false } = {}) {
  const latestQuery = exProof ? "happy upbeat hindi" : "latest hindi";
  const trendingQuery = exProof ? "party workout hits" : "trending";
  const albumQuery = exProof ? "feel good" : "latest";
  const playlistQuery = exProof ? "good vibes party" : "top hits";

  const [latestRes, trendingRes, albumsRes, playlistsRes] = await Promise.allSettled([
    searchSongs(latestQuery, { limit: 18, exProof }),
    searchSongs(trendingQuery, { limit: 18, exProof }),
    searchAlbums(albumQuery, { limit: 16, exProof }),
    searchPlaylists(playlistQuery, { limit: 14, exProof })
  ]);

  const latest = latestRes.status === "fulfilled" ? latestRes.value.data.results : [];
  const trending = trendingRes.status === "fulfilled" ? trendingRes.value.data.results : [];
  const albums = albumsRes.status === "fulfilled" ? albumsRes.value.data.results : [];
  const playlists = playlistsRes.status === "fulfilled" ? playlistsRes.value.data.results : [];

  // Derive unique top artists from latest & trending songs
  const artistMap = new Map();
  for (const song of [...latest, ...trending]) {
    const primary = song.artists?.primary || [];
    for (const artist of primary) {
      if (artist?.id && artist?.name && !artistMap.has(artist.id)) {
        const imgs = Array.isArray(artist.image) ? artist.image : [];
        const imgUrl =
          imgs.find((i) => i.quality === "500x500")?.url ||
          imgs[imgs.length - 1]?.url ||
          imgs[0]?.url ||
          "";
        artistMap.set(artist.id, {
          id: artist.id,
          name: artist.name,
          role: artist.role || "artist",
          imageUrl: imgUrl,
          image: imgs
        });
      }
    }
  }

  return {
    success: true,
    data: {
      exProof,
      latest,
      trending,
      albums,
      playlists,
      artists: Array.from(artistMap.values()).slice(0, 16)
    }
  };
}

module.exports = {
  SAAVN_API_BASE,
  globalSearch,
  searchSongs,
  searchAlbums,
  searchArtists,
  searchPlaylists,
  getSongById,
  getSongSuggestions,
  getSongLyrics,
  getAlbumById,
  getPlaylistById,
  getArtistById,
  getHomeFeed
};
