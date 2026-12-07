import { api, escapeHtml, getArtistLabel, getImageUrl } from "./api.js";
import { initPlayer, playSong } from "./player.js";
import { store } from "./store.js";
import {
  renderAlbumCard,
  renderArtistCard,
  renderCardSkeletons,
  renderPlaylistCard,
  renderSongCard,
  renderTrackRow,
  renderTrackRowSkeletons,
  showToast
} from "./ui.js";

const viewport = document.getElementById("app-content");
const searchInput = document.getElementById("search-input");
const searchForm = document.getElementById("search-form");
const searchDropdown = document.getElementById("search-dropdown");
const exProofBtn = document.getElementById("ex-proof-btn");
const exProofLabel = document.getElementById("ex-proof-label");
const themeToggleBtn = document.getElementById("theme-toggle-btn");
const sunIcon = document.getElementById("theme-icon-sun");
const moonIcon = document.getElementById("theme-icon-moon");
const sidebar = document.getElementById("sidebar");
const backdrop = document.getElementById("backdrop");
const sideDrawer = document.getElementById("side-drawer");
const drawerBody = document.getElementById("drawer-body");

const queueRegistry = new Map();
let activeSearchTab = "all";
let searchDebounce = null;
let lastSearchPayload = null;

function registerQueue(key, songs) {
  store.cacheSongs(songs);
  queueRegistry.set(key, songs);
}

function applyTheme(theme) {
  const isDark = theme === "dark";
  document.documentElement.classList.toggle("dark", isDark);
  sunIcon.classList.toggle("hidden", !isDark);
  moonIcon.classList.toggle("hidden", isDark);
}

function syncExProofUI() {
  const on = store.state.exProof;
  exProofBtn.classList.toggle("active", on);
  exProofLabel.textContent = on ? "On" : "Off";
}

function setActiveNav(path) {
  document.querySelectorAll("[data-nav]").forEach((el) => {
    const key = el.dataset.nav;
    const active =
      (key === "home" && path === "/") ||
      (key === "explore" && path.startsWith("/search")) ||
      (key === "library" && path === "/library");
    el.classList.toggle("active", active);
  });
}

function closeOverlays() {
  sidebar.classList.remove("open");
  sideDrawer.classList.add("hidden");
  backdrop.classList.add("hidden");
  store.state.drawerOpen = false;
}

function openDrawer(tab = "queue") {
  store.state.drawerTab = tab;
  store.state.drawerOpen = true;
  document.querySelectorAll(".drawer-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.drawerTab === tab);
  });
  sideDrawer.classList.remove("hidden");
  backdrop.classList.remove("hidden");
  renderDrawerContent();
}

async function renderDrawerContent() {
  if (!store.state.drawerOpen) return;

  if (store.state.drawerTab === "queue") {
    const queue = store.state.queue;
    registerQueue("active-queue", queue);
    if (!queue.length) {
      drawerBody.innerHTML = `<p style="color: var(--text-muted); font-size: 0.9rem;">Your queue is empty. Play any song to build an Up Next queue.</p>`;
      return;
    }
    drawerBody.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
        <span style="font-size:0.84rem; color:var(--text-muted);">${queue.length} tracks in queue</span>
      </div>
      <div class="track-list">
        ${queue
          .map((song, idx) =>
            renderTrackRow(song, idx, { queueKey: "active-queue", showRemoveQueue: true })
          )
          .join("")}
      </div>
    `;
    return;
  }

  // Now Playing & Lyrics tab
  const song = store.state.currentSong;
  if (!song) {
    drawerBody.innerHTML = `<p style="color: var(--text-muted); font-size: 0.9rem;">No song is currently playing.</p>`;
    return;
  }

  drawerBody.innerHTML = `
    <div class="now-playing-card">
      <img src="${escapeHtml(getImageUrl(song))}" alt="${escapeHtml(song.name)}" />
      <h2 style="margin:0 0 4px; font-size:1.15rem;">${escapeHtml(song.name)}</h2>
      <p style="margin:0; color:var(--text-muted); font-size:0.86rem;">${escapeHtml(getArtistLabel(song))}</p>
      ${song.album?.name ? `<p style="margin:4px 0 0; color:var(--text-muted); font-size:0.78rem;">Album: ${escapeHtml(song.album.name)}</p>` : ""}
    </div>
    <h3 style="margin:0 0 10px; font-size:0.95rem;">Lyrics</h3>
    <div class="lyrics-box" id="drawer-lyrics-box">Loading lyrics...</div>
  `;

  try {
    const lyricsRes = await api.getSongLyrics(song.id);
    const box = document.getElementById("drawer-lyrics-box");
    if (!box) return;
    if (lyricsRes?.success && lyricsRes?.data?.lyrics) {
      box.innerHTML = lyricsRes.data.lyrics.replace(/\n/g, "<br>");
    } else {
      box.textContent = "Lyrics are not available for this track.";
    }
  } catch {
    const box = document.getElementById("drawer-lyrics-box");
    if (box) box.textContent = "Lyrics are not available for this track.";
  }
}

/* ==================== VIEWS ==================== */

async function renderHomeView() {
  viewport.innerHTML = `
    <section class="hero-banner">
      <div>
        <h1>Stream Your Vibe on MoveOn</h1>
        <p>${
          store.state.exProof
            ? "Ex Proofing is ON — showing upbeat, feel-good, and energetic tracks."
            : "Discover new releases, trending hits, albums, artists, and curated playlists."
        }</p>
      </div>
      <div class="hero-actions">
        <button type="button" class="btn-primary" id="hero-play-mix">Play Mix</button>
        <a href="/library" class="btn-outline" data-link>Your Library</a>
      </div>
    </section>

    <section class="section">
      <div class="section-header">
        <div><h2>New Releases</h2><p>Freshly dropped tracks</p></div>
      </div>
      <div class="cards-row" id="home-latest">${renderCardSkeletons(8)}</div>
    </section>

    <section class="section">
      <div class="section-header">
        <div><h2>Latest Albums</h2><p>Top albums to explore</p></div>
      </div>
      <div class="cards-row" id="home-albums">${renderCardSkeletons(8)}</div>
    </section>

    <section class="section">
      <div class="section-header">
        <div><h2>Top Artists</h2><p>Popular creators right now</p></div>
      </div>
      <div class="cards-row" id="home-artists"></div>
    </section>

    <section class="section">
      <div class="section-header">
        <div><h2>Featured Playlists</h2><p>Curated collections for every mood</p></div>
      </div>
      <div class="cards-row" id="home-playlists">${renderCardSkeletons(6)}</div>
    </section>

    <section class="section">
      <div class="section-header">
        <div><h2>Trending Songs</h2><p>Most played tracks this week</p></div>
      </div>
      <div class="cards-row" id="home-trending">${renderCardSkeletons(8)}</div>
    </section>
  `;

  try {
    const res = await api.getHome(store.state.exProof);
    const { latest = [], albums = [], artists = [], playlists = [], trending = [] } = res.data || {};

    registerQueue("home-latest", latest);
    registerQueue("home-trending", trending);

    const latestEl = document.getElementById("home-latest");
    const albumsEl = document.getElementById("home-albums");
    const artistsEl = document.getElementById("home-artists");
    const playlistsEl = document.getElementById("home-playlists");
    const trendingEl = document.getElementById("home-trending");

    if (latestEl) {
      latestEl.innerHTML = latest.length
        ? latest.map((s) => renderSongCard(s, { queueKey: "home-latest" })).join("")
        : `<p style="color:var(--text-muted)">No releases found.</p>`;
    }
    if (albumsEl) {
      albumsEl.innerHTML = albums.length
        ? albums.map(renderAlbumCard).join("")
        : `<p style="color:var(--text-muted)">No albums found.</p>`;
    }
    if (artistsEl) {
      artistsEl.innerHTML = artists.length
        ? artists.map(renderArtistCard).join("")
        : `<p style="color:var(--text-muted)">No artists found.</p>`;
    }
    if (playlistsEl) {
      playlistsEl.innerHTML = playlists.length
        ? playlists.map(renderPlaylistCard).join("")
        : `<p style="color:var(--text-muted)">No playlists found.</p>`;
    }
    if (trendingEl) {
      trendingEl.innerHTML = trending.length
        ? trending.map((s) => renderSongCard(s, { queueKey: "home-trending" })).join("")
        : `<p style="color:var(--text-muted)">No trending tracks found.</p>`;
    }

    const mixBtn = document.getElementById("hero-play-mix");
    if (mixBtn && latest.length) {
      mixBtn.addEventListener("click", () => {
        playSong(latest[0], { queueList: latest, queueIndex: 0 });
      });
    }
  } catch (err) {
    showToast(err.message || "Failed to load home feed");
  }
}

function renderSearchResultsBody() {
  const container = document.getElementById("search-results-body");
  if (!container || !lastSearchPayload) return;

  const { songs, albums, artists, playlists } = lastSearchPayload;
  registerQueue("search-songs", songs);

  if (activeSearchTab === "songs") {
    container.innerHTML = songs.length
      ? `<div class="track-list">${songs.map((s, i) => renderTrackRow(s, i, { queueKey: "search-songs" })).join("")}</div>`
      : `<p style="color:var(--text-muted)">No songs found.</p>`;
    return;
  }

  if (activeSearchTab === "albums") {
    container.innerHTML = albums.length
      ? `<div class="cards-grid">${albums.map(renderAlbumCard).join("")}</div>`
      : `<p style="color:var(--text-muted)">No albums found.</p>`;
    return;
  }

  if (activeSearchTab === "artists") {
    container.innerHTML = artists.length
      ? `<div class="cards-grid">${artists.map(renderArtistCard).join("")}</div>`
      : `<p style="color:var(--text-muted)">No artists found.</p>`;
    return;
  }

  if (activeSearchTab === "playlists") {
    container.innerHTML = playlists.length
      ? `<div class="cards-grid">${playlists.map(renderPlaylistCard).join("")}</div>`
      : `<p style="color:var(--text-muted)">No playlists found.</p>`;
    return;
  }

  // "all" tab
  container.innerHTML = `
    <section class="section">
      <div class="section-header"><h2>Songs</h2></div>
      ${
        songs.length
          ? `<div class="track-list">${songs.slice(0, 8).map((s, i) => renderTrackRow(s, i, { queueKey: "search-songs" })).join("")}</div>`
          : `<p style="color:var(--text-muted)">No songs matched.</p>`
      }
    </section>
    <section class="section">
      <div class="section-header"><h2>Albums</h2></div>
      ${
        albums.length
          ? `<div class="cards-row">${albums.map(renderAlbumCard).join("")}</div>`
          : `<p style="color:var(--text-muted)">No albums matched.</p>`
      }
    </section>
    <section class="section">
      <div class="section-header"><h2>Artists</h2></div>
      ${
        artists.length
          ? `<div class="cards-row">${artists.map(renderArtistCard).join("")}</div>`
          : `<p style="color:var(--text-muted)">No artists matched.</p>`
      }
    </section>
    <section class="section">
      <div class="section-header"><h2>Playlists</h2></div>
      ${
        playlists.length
          ? `<div class="cards-row">${playlists.map(renderPlaylistCard).join("")}</div>`
          : `<p style="color:var(--text-muted)">No playlists matched.</p>`
      }
    </section>
  `;
}

async function renderSearchView(rawQuery) {
  const query = decodeURIComponent(rawQuery || "").replace(/\+/g, " ").trim();
  activeSearchTab = "all";
  lastSearchPayload = null;

  viewport.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Search Results</h2>
        <p>Showing results for "${escapeHtml(query)}"</p>
      </div>
    </div>
    <div class="filter-tabs" id="search-tabs">
      <button type="button" class="chip active" data-search-tab="all">All</button>
      <button type="button" class="chip" data-search-tab="songs">Songs</button>
      <button type="button" class="chip" data-search-tab="albums">Albums</button>
      <button type="button" class="chip" data-search-tab="artists">Artists</button>
      <button type="button" class="chip" data-search-tab="playlists">Playlists</button>
    </div>
    <div id="search-results-body">
      <div class="track-list">${renderTrackRowSkeletons(6)}</div>
    </div>
  `;

  document.getElementById("search-tabs").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-search-tab]");
    if (!btn) return;
    activeSearchTab = btn.dataset.searchTab;
    document.querySelectorAll("[data-search-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.searchTab === activeSearchTab);
    });
    renderSearchResultsBody();
  });

  try {
    const [songsRes, albumsRes, artistsRes, playlistsRes] = await Promise.allSettled([
      api.searchSongs(query, { limit: 24, exProof: store.state.exProof }),
      api.searchAlbums(query, { limit: 16, exProof: store.state.exProof }),
      api.searchArtists(query, { limit: 14 }),
      api.searchPlaylists(query, { limit: 14, exProof: store.state.exProof })
    ]);

    lastSearchPayload = {
      songs: songsRes.status === "fulfilled" ? songsRes.value.data.results : [],
      albums: albumsRes.status === "fulfilled" ? albumsRes.value.data.results : [],
      artists: artistsRes.status === "fulfilled" ? artistsRes.value.data.results : [],
      playlists: playlistsRes.status === "fulfilled" ? playlistsRes.value.data.results : []
    };

    const allFailed = [songsRes, albumsRes, artistsRes, playlistsRes].every((r) => r.status === "rejected");
    if (allFailed) {
      const reason = songsRes.reason?.message || "Failed to reach music API";
      const body = document.getElementById("search-results-body");
      if (body) {
        body.innerHTML = `<p style="color:var(--danger); font-size:0.92rem;">${escapeHtml(reason)}</p>`;
      }
      showToast(reason);
      return;
    }

    renderSearchResultsBody();
  } catch (err) {
    showToast(err.message || "Search failed");
  }
}

async function renderAlbumView(albumId) {
  viewport.innerHTML = `<div class="track-list">${renderTrackRowSkeletons(8)}</div>`;
  try {
    const res = await api.getAlbumById(albumId);
    const album = res.data || {};
    const songs = album.songs || [];
    registerQueue(`album-${albumId}`, songs);

    viewport.innerHTML = `
      <div class="detail-hero">
        <img class="detail-cover" src="${escapeHtml(getImageUrl(album))}" alt="${escapeHtml(album.name)}" />
        <div class="detail-info">
          <span class="detail-type">Album</span>
          <h1>${escapeHtml(album.name || "Album")}</h1>
          <p class="detail-meta">${escapeHtml(getArtistLabel(album))} • ${album.songCount || songs.length} tracks ${album.year ? `• ${escapeHtml(album.year)}` : ""}</p>
          <div class="hero-actions">
            <button type="button" class="btn-primary" id="detail-play-all">Play All</button>
            <button type="button" class="btn-outline" id="detail-shuffle-all">Shuffle</button>
          </div>
        </div>
      </div>
      <div class="track-list">
        ${songs.map((s, idx) => renderTrackRow(s, idx, { queueKey: `album-${albumId}` })).join("")}
      </div>
    `;

    if (songs.length) {
      document.getElementById("detail-play-all").addEventListener("click", () => {
        playSong(songs[0], { queueList: songs, queueIndex: 0 });
      });
      document.getElementById("detail-shuffle-all").addEventListener("click", () => {
        const rand = Math.floor(Math.random() * songs.length);
        store.state.shuffle = true;
        playSong(songs[rand], { queueList: songs, queueIndex: rand });
      });
    }
  } catch (err) {
    viewport.innerHTML = `<p style="color:var(--text-muted)">${escapeHtml(err.message)}</p>`;
  }
}

async function renderPlaylistView(playlistId) {
  viewport.innerHTML = `<div class="track-list">${renderTrackRowSkeletons(8)}</div>`;
  try {
    const res = await api.getPlaylistById(playlistId);
    const playlist = res.data || {};
    const songs = playlist.songs || [];
    registerQueue(`playlist-${playlistId}`, songs);

    viewport.innerHTML = `
      <div class="detail-hero">
        <img class="detail-cover" src="${escapeHtml(getImageUrl(playlist))}" alt="${escapeHtml(playlist.name)}" />
        <div class="detail-info">
          <span class="detail-type">Playlist</span>
          <h1>${escapeHtml(playlist.name || "Playlist")}</h1>
          <p class="detail-meta">${escapeHtml(playlist.description || playlist.subtitle || "Curated Playlist")} • ${playlist.songCount || songs.length} tracks</p>
          <div class="hero-actions">
            <button type="button" class="btn-primary" id="detail-play-all">Play All</button>
            <button type="button" class="btn-outline" id="detail-shuffle-all">Shuffle</button>
          </div>
        </div>
      </div>
      <div class="track-list">
        ${songs.map((s, idx) => renderTrackRow(s, idx, { queueKey: `playlist-${playlistId}` })).join("")}
      </div>
    `;

    if (songs.length) {
      document.getElementById("detail-play-all").addEventListener("click", () => {
        playSong(songs[0], { queueList: songs, queueIndex: 0 });
      });
      document.getElementById("detail-shuffle-all").addEventListener("click", () => {
        const rand = Math.floor(Math.random() * songs.length);
        store.state.shuffle = true;
        playSong(songs[rand], { queueList: songs, queueIndex: rand });
      });
    }
  } catch (err) {
    viewport.innerHTML = `<p style="color:var(--text-muted)">${escapeHtml(err.message)}</p>`;
  }
}

async function renderArtistView(artistId) {
  viewport.innerHTML = `<div class="track-list">${renderTrackRowSkeletons(8)}</div>`;
  try {
    const res = await api.getArtistById(artistId);
    const artist = res.data || {};
    const topSongs = artist.topSongs || [];
    const topAlbums = artist.topAlbums || [];
    registerQueue(`artist-${artistId}`, topSongs);

    viewport.innerHTML = `
      <div class="detail-hero">
        <img class="detail-cover round" src="${escapeHtml(getImageUrl(artist))}" alt="${escapeHtml(artist.name)}" />
        <div class="detail-info">
          <span class="detail-type">Artist</span>
          <h1>${escapeHtml(artist.name || "Artist")}</h1>
          <p class="detail-meta">${artist.followerCount ? `${Number(artist.followerCount).toLocaleString()} followers` : "Featured Artist"}</p>
          <div class="hero-actions">
            <button type="button" class="btn-primary" id="detail-play-all">Play Top Songs</button>
          </div>
        </div>
      </div>
      <section class="section">
        <div class="section-header"><h2>Popular Tracks</h2></div>
        <div class="track-list">
          ${
            topSongs.length
              ? topSongs.map((s, idx) => renderTrackRow(s, idx, { queueKey: `artist-${artistId}` })).join("")
              : `<p style="color:var(--text-muted)">No tracks available.</p>`
          }
        </div>
      </section>
      ${
        topAlbums.length
          ? `<section class="section">
              <div class="section-header"><h2>Albums</h2></div>
              <div class="cards-row">${topAlbums.map(renderAlbumCard).join("")}</div>
            </section>`
          : ""
      }
    `;

    if (topSongs.length) {
      document.getElementById("detail-play-all").addEventListener("click", () => {
        playSong(topSongs[0], { queueList: topSongs, queueIndex: 0 });
      });
    }
  } catch (err) {
    viewport.innerHTML = `<p style="color:var(--text-muted)">${escapeHtml(err.message)}</p>`;
  }
}

async function renderSongView(songId) {
  viewport.innerHTML = `<div class="track-list">${renderTrackRowSkeletons(5)}</div>`;
  try {
    const [songRes, sugRes] = await Promise.all([
      api.getSongById(songId),
      api.getSongSuggestions(songId, { limit: 15, exProof: store.state.exProof })
    ]);
    const song = songRes.data?.[0];
    const suggestions = sugRes.data || [];
    if (!song) {
      viewport.innerHTML = `<p style="color:var(--text-muted)">Song not found.</p>`;
      return;
    }

    const combinedQueue = [song, ...suggestions.filter((s) => s.id !== song.id)];
    registerQueue(`song-${songId}`, combinedQueue);

    viewport.innerHTML = `
      <div class="detail-hero">
        <img class="detail-cover" src="${escapeHtml(getImageUrl(song))}" alt="${escapeHtml(song.name)}" />
        <div class="detail-info">
          <span class="detail-type">Track</span>
          <h1>${escapeHtml(song.name)}</h1>
          <p class="detail-meta">${escapeHtml(getArtistLabel(song))} ${song.album?.name ? `• ${escapeHtml(song.album.name)}` : ""}</p>
          <div class="hero-actions">
            <button type="button" class="btn-primary" id="song-play-now">Play Now</button>
            <button type="button" class="btn-outline" id="song-open-lyrics">View Lyrics</button>
          </div>
        </div>
      </div>
      <section class="section">
        <div class="section-header"><h2>Recommended Next</h2><p>Related tracks based on this song</p></div>
        <div class="track-list">
          ${suggestions.map((s, i) => renderTrackRow(s, i, { queueKey: `song-${songId}` })).join("")}
        </div>
      </section>
    `;

    document.getElementById("song-play-now").addEventListener("click", () => {
      playSong(song, { queueList: combinedQueue, queueIndex: 0 });
    });
    document.getElementById("song-open-lyrics").addEventListener("click", () => {
      if (store.state.currentSong?.id !== song.id) {
        playSong(song, { queueList: combinedQueue, queueIndex: 0 });
      }
      openDrawer("lyrics");
    });
  } catch (err) {
    viewport.innerHTML = `<p style="color:var(--text-muted)">${escapeHtml(err.message)}</p>`;
  }
}

function renderLibraryView() {
  const { likedSongs, history } = store.state;
  registerQueue("liked-songs", likedSongs);
  registerQueue("history-songs", history);

  viewport.innerHTML = `
    <div class="section-header">
      <div><h2>Your Library</h2><p>Saved songs and recent listening history</p></div>
    </div>

    <section class="section">
      <div class="section-header">
        <div><h2>Liked Songs (${likedSongs.length})</h2></div>
        ${
          likedSongs.length
            ? `<button type="button" class="btn-primary" id="play-liked-btn">Play All Liked</button>`
            : ""
        }
      </div>
      ${
        likedSongs.length
          ? `<div class="track-list">${likedSongs.map((s, i) => renderTrackRow(s, i, { queueKey: "liked-songs" })).join("")}</div>`
          : `<p style="color:var(--text-muted)">No liked songs yet. Tap the heart icon on any song to save it here.</p>`
      }
    </section>

    <section class="section">
      <div class="section-header">
        <div><h2>Recently Played (${history.length})</h2></div>
        ${
          history.length
            ? `<button type="button" class="btn-outline" id="clear-history-btn">Clear History</button>`
            : ""
        }
      </div>
      ${
        history.length
          ? `<div class="track-list">${history.map((s, i) => renderTrackRow(s, i, { queueKey: "history-songs" })).join("")}</div>`
          : `<p style="color:var(--text-muted)">No playback history yet.</p>`
      }
    </section>
  `;

  document.getElementById("play-liked-btn")?.addEventListener("click", () => {
    playSong(likedSongs[0], { queueList: likedSongs, queueIndex: 0 });
  });
  document.getElementById("clear-history-btn")?.addEventListener("click", () => {
    store.clearHistory();
    renderLibraryView();
    showToast("Listening history cleared");
  });
}

/* ==================== ROUTER ==================== */

function route() {
  const path = window.location.pathname || "/";
  setActiveNav(path);
  window.scrollTo({ top: 0, behavior: "smooth" });

  if (path === "/" || path === "/index.html") {
    renderHomeView();
  } else if (path === "/library") {
    renderLibraryView();
  } else if (path.startsWith("/search/")) {
    renderSearchView(path.slice("/search/".length));
  } else if (path.startsWith("/album/")) {
    renderAlbumView(decodeURIComponent(path.slice("/album/".length)));
  } else if (path.startsWith("/playlist/")) {
    renderPlaylistView(decodeURIComponent(path.slice("/playlist/".length)));
  } else if (path.startsWith("/artist/")) {
    renderArtistView(decodeURIComponent(path.slice("/artist/".length)));
  } else if (path.startsWith("/song/")) {
    renderSongView(decodeURIComponent(path.slice("/song/".length)));
  } else {
    renderHomeView();
  }
}

export function navigate(path) {
  closeOverlays();
  if (window.location.pathname !== path) {
    history.pushState({}, "", path);
  }
  route();
}

/* ==================== GLOBAL EVENTS ==================== */

function setupEvents() {
  window.addEventListener("popstate", route);
  document.getElementById("btn-back").addEventListener("click", () => history.back());
  document.getElementById("btn-forward").addEventListener("click", () => history.forward());

  document.addEventListener("click", (e) => {
    // Action buttons inside cards / track rows
    const actionEl = e.target.closest("[data-action]");
    if (actionEl) {
      const action = actionEl.dataset.action;
      const songId = actionEl.dataset.songId;
      const queueKey = actionEl.dataset.queueKey;
      const queueIdx = Number(actionEl.dataset.queueIndex ?? -1);

      if (action === "toggle-like") {
        e.stopPropagation();
        const song = store.getCachedSong(songId);
        if (song) {
          const liked = store.toggleLike(song);
          actionEl.classList.toggle("liked", liked);
          showToast(liked ? "Added to Liked Songs" : "Removed from Liked Songs");
          if (window.location.pathname === "/library") renderLibraryView();
        }
        return;
      }

      if (action === "add-queue") {
        e.stopPropagation();
        const song = store.getCachedSong(songId);
        if (song) {
          store.addToQueue(song);
          showToast(`Added "${song.name}" to queue`);
        }
        return;
      }

      if (action === "remove-queue") {
        e.stopPropagation();
        store.removeFromQueue(queueIdx);
        renderDrawerContent();
        return;
      }

      if (action === "play-song") {
        const list = queueKey ? queueRegistry.get(queueKey) : null;
        playSong(songId, { queueList: list, queueIndex: queueIdx });
        return;
      }
    }

    // Card navigation
    const navCard = e.target.closest("[data-nav-href]");
    if (navCard) {
      navigate(navCard.dataset.navHref);
      return;
    }

    // <a data-link>
    const link = e.target.closest("a[data-link]");
    if (link) {
      e.preventDefault();
      navigate(link.getAttribute("href"));
      return;
    }

    // Close search dropdown when clicking outside
    if (!e.target.closest("#search-wrapper")) {
      searchDropdown.classList.add("hidden");
    }
  });

  // Search form submit
  searchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = searchInput.value.trim();
    if (!q) return;
    searchDropdown.classList.add("hidden");
    navigate(`/search/${encodeURIComponent(q)}`);
  });

  // Live instant search dropdown
  searchInput.addEventListener("input", () => {
    clearTimeout(searchDebounce);
    const q = searchInput.value.trim();
    if (!q) {
      searchDropdown.classList.add("hidden");
      searchDropdown.innerHTML = "";
      return;
    }
    searchDebounce = setTimeout(async () => {
      try {
        const res = await api.searchSongs(q, { limit: 6, exProof: store.state.exProof });
        const songs = res.data?.results || [];
        store.cacheSongs(songs);
        if (!songs.length) {
          searchDropdown.innerHTML = `<div class="dropdown-item"><span class="dropdown-item-sub">No matching songs found</span></div>`;
          searchDropdown.classList.remove("hidden");
          return;
        }
        searchDropdown.innerHTML = songs
          .map(
            (s) => `
            <div class="dropdown-item" data-dropdown-song="${escapeHtml(s.id)}">
              <img src="${escapeHtml(getImageUrl(s))}" alt="${escapeHtml(s.name)}" />
              <div class="dropdown-item-info">
                <div class="dropdown-item-title">${escapeHtml(s.name)}</div>
                <div class="dropdown-item-sub">${escapeHtml(getArtistLabel(s))}</div>
              </div>
            </div>`
          )
          .join("");
        searchDropdown.classList.remove("hidden");
      } catch {
        searchDropdown.classList.add("hidden");
      }
    }, 350);
  });

  searchDropdown.addEventListener("click", (e) => {
    const item = e.target.closest("[data-dropdown-song]");
    if (!item) return;
    const id = item.dataset.dropdownSong;
    searchDropdown.classList.add("hidden");
    playSong(id);
  });

  // Mood chips
  document.getElementById("sidebar-mood-chips").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-mood]");
    if (!chip) return;
    navigate(`/search/${encodeURIComponent(chip.dataset.mood)}`);
  });

  // Ex Proofing toggle
  exProofBtn.addEventListener("click", () => {
    store.toggleExProof();
    syncExProofUI();
    showToast(
      store.state.exProof
        ? "Ex Proofing ON — heartbreak tracks filtered!"
        : "Ex Proofing OFF — all tracks enabled"
    );
    route();
  });

  // Theme toggle
  themeToggleBtn.addEventListener("click", () => {
    const next = store.state.theme === "dark" ? "light" : "dark";
    store.setTheme(next);
    applyTheme(next);
  });

  // Mobile menu & drawers
  document.getElementById("mobile-menu-btn").addEventListener("click", () => {
    sidebar.classList.toggle("open");
    backdrop.classList.toggle("hidden", !sidebar.classList.contains("open"));
  });

  document.getElementById("nav-queue-btn").addEventListener("click", () => openDrawer("queue"));
  document.getElementById("mobile-queue-btn").addEventListener("click", () => openDrawer("queue"));
  document.getElementById("btn-lyrics").addEventListener("click", () => openDrawer("lyrics"));
  document.getElementById("drawer-close-btn").addEventListener("click", closeOverlays);
  backdrop.addEventListener("click", closeOverlays);

  document.querySelectorAll(".drawer-tab").forEach((tabBtn) => {
    tabBtn.addEventListener("click", () => openDrawer(tabBtn.dataset.drawerTab));
  });

  store.subscribe((_state, event) => {
    if (event === "song" || event === "queue" || event === "liked") {
      renderDrawerContent();
      document.querySelectorAll(".track-row").forEach((row) => {
        const sid = row.dataset.songId;
        row.classList.toggle("active", store.state.currentSong?.id === sid);
      });
    }
  });
}

/* ==================== BOOTSTRAP ==================== */

applyTheme(store.state.theme);
syncExProofUI();
initPlayer({
  onNavigateArtist: navigate,
  onOpenNowPlaying: () => openDrawer("lyrics")
});
setupEvents();
route();
