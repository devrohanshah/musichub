async function requestJson(url) {
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    throw new Error(data.message || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getHome(exProof = false) {
    return requestJson(`/api/home?exProof=${exProof ? "true" : "false"}`);
  },
  globalSearch(query) {
    return requestJson(`/api/search?query=${encodeURIComponent(query)}`);
  },
  searchSongs(query, { page = 0, limit = 24, exProof = false } = {}) {
    return requestJson(
      `/api/search/songs?query=${encodeURIComponent(query)}&page=${page}&limit=${limit}&exProof=${exProof}`
    );
  },
  searchAlbums(query, { page = 0, limit = 20, exProof = false } = {}) {
    return requestJson(
      `/api/search/albums?query=${encodeURIComponent(query)}&page=${page}&limit=${limit}&exProof=${exProof}`
    );
  },
  searchArtists(query, { page = 0, limit = 16 } = {}) {
    return requestJson(
      `/api/search/artists?query=${encodeURIComponent(query)}&page=${page}&limit=${limit}`
    );
  },
  searchPlaylists(query, { page = 0, limit = 16, exProof = false } = {}) {
    return requestJson(
      `/api/search/playlists?query=${encodeURIComponent(query)}&page=${page}&limit=${limit}&exProof=${exProof}`
    );
  },
  getSongById(id) {
    return requestJson(`/api/songs/${encodeURIComponent(id)}`);
  },
  getSongSuggestions(id, { limit = 15, exProof = false } = {}) {
    return requestJson(
      `/api/songs/${encodeURIComponent(id)}/suggestions?limit=${limit}&exProof=${exProof}`
    );
  },
  getSongLyrics(id) {
    return fetch(`/api/songs/${encodeURIComponent(id)}/lyrics`).then((r) => r.json());
  },
  getAlbumById(id) {
    return requestJson(`/api/albums/${encodeURIComponent(id)}`);
  },
  getPlaylistById(id) {
    return requestJson(`/api/playlists/${encodeURIComponent(id)}`);
  },
  getArtistById(id) {
    return requestJson(`/api/artists/${encodeURIComponent(id)}`);
  }
};

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatTime(seconds) {
  const num = Number(seconds);
  if (!Number.isFinite(num) || num < 0) return "00:00";
  const mins = Math.floor(num / 60);
  const secs = Math.floor(num % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function getImageUrl(item) {
  if (!item) return "/favi-icon.jpg";
  if (item.imageUrl) return item.imageUrl;
  if (Array.isArray(item.image) && item.image.length > 0) {
    return (
      item.image.find((i) => i.quality === "500x500")?.url ||
      item.image[item.image.length - 1]?.url ||
      item.image[0]?.url ||
      "/favi-icon.jpg"
    );
  }
  return "/favi-icon.jpg";
}

export function getArtistLabel(item) {
  if (!item) return "Unknown Artist";
  if (item.artistNames) return item.artistNames;
  const primary = item.artists?.primary;
  if (Array.isArray(primary) && primary.length > 0) {
    return primary.map((a) => a.name).filter(Boolean).join(", ");
  }
  return "Unknown Artist";
}

export function getAudioUrl(song, preferredQuality = "320kbps") {
  const list = Array.isArray(song?.downloadUrl) ? song.downloadUrl : [];
  if (list.length === 0) return "";
  const exact = list.find((d) => d.quality === preferredQuality);
  if (exact?.url) return exact.url;
  const order = ["320kbps", "160kbps", "96kbps", "48kbps", "12kbps"];
  for (const q of order) {
    const found = list.find((d) => d.quality === q);
    if (found?.url) return found.url;
  }
  return list[list.length - 1]?.url || "";
}
