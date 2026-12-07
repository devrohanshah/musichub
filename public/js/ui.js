import { escapeHtml, formatTime, getArtistLabel, getImageUrl } from "./api.js";
import { store } from "./store.js";

const PLAY_ICON = `<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg>`;

export function showToast(message) {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 2600);
}

export function renderCardSkeletons(count = 8) {
  return Array.from({ length: count })
    .map(
      () => `
      <div class="media-card">
        <div class="skeleton" style="aspect-ratio: 1/1; width: 100%;"></div>
        <div class="skeleton" style="height: 14px; width: 78%; margin-top: 10px;"></div>
        <div class="skeleton" style="height: 11px; width: 52%; margin-top: 6px;"></div>
      </div>`
    )
    .join("");
}

export function renderTrackRowSkeletons(count = 6) {
  return Array.from({ length: count })
    .map(
      () => `
      <div class="track-row">
        <div class="skeleton" style="height: 14px; width: 20px;"></div>
        <div class="skeleton" style="height: 44px; width: 44px; border-radius: 8px;"></div>
        <div>
          <div class="skeleton" style="height: 14px; width: 45%;"></div>
          <div class="skeleton" style="height: 11px; width: 28%; margin-top: 6px;"></div>
        </div>
        <div class="skeleton" style="height: 12px; width: 38px;"></div>
      </div>`
    )
    .join("");
}

export function renderSongCard(song, { queueKey = "" } = {}) {
  const img = getImageUrl(song);
  const title = escapeHtml(song.name || "Untitled");
  const artist = escapeHtml(getArtistLabel(song));
  const year = song.year ? `<span class="media-badge">${escapeHtml(song.year)}</span>` : "";

  return `
    <article class="media-card" data-action="play-song" data-song-id="${escapeHtml(song.id)}" data-queue-key="${escapeHtml(queueKey)}">
      <div class="media-thumb-wrap">
        <img src="${escapeHtml(img)}" alt="${title}" loading="lazy" />
        <button type="button" class="card-play-overlay" aria-label="Play ${title}">
          ${PLAY_ICON}
        </button>
      </div>
      <h3 class="media-title" title="${title}">${title}</h3>
      <p class="media-sub" title="${artist}">${artist}</p>
      ${year}
    </article>
  `;
}

export function renderAlbumCard(album) {
  const img = getImageUrl(album);
  const title = escapeHtml(album.name || "Album");
  const artist = escapeHtml(getArtistLabel(album));
  const lang = album.language ? `<span class="media-badge">${escapeHtml(album.language)}</span>` : "";

  return `
    <article class="media-card" data-nav-href="/album/${encodeURIComponent(album.id)}">
      <div class="media-thumb-wrap">
        <img src="${escapeHtml(img)}" alt="${title}" loading="lazy" />
        <button type="button" class="card-play-overlay" aria-label="Open ${title}">
          ${PLAY_ICON}
        </button>
      </div>
      <h3 class="media-title" title="${title}">${title}</h3>
      <p class="media-sub" title="${artist}">${artist}</p>
      ${lang}
    </article>
  `;
}

export function renderPlaylistCard(playlist) {
  const img = getImageUrl(playlist);
  const title = escapeHtml(playlist.name || "Playlist");
  const sub = playlist.songCount
    ? `${playlist.songCount} songs`
    : escapeHtml(playlist.subtitle || "Curated Playlist");

  return `
    <article class="media-card" data-nav-href="/playlist/${encodeURIComponent(playlist.id)}">
      <div class="media-thumb-wrap">
        <img src="${escapeHtml(img)}" alt="${title}" loading="lazy" />
        <button type="button" class="card-play-overlay" aria-label="Open ${title}">
          ${PLAY_ICON}
        </button>
      </div>
      <h3 class="media-title" title="${title}">${title}</h3>
      <p class="media-sub">${sub}</p>
    </article>
  `;
}

export function renderArtistCard(artist) {
  const img = getImageUrl(artist);
  const name = escapeHtml(artist.name || "Artist");
  const href = artist.id
    ? `/artist/${encodeURIComponent(artist.id)}`
    : `/search/${encodeURIComponent(artist.name || "")}`;

  return `
    <article class="artist-card" data-nav-href="${href}">
      <img class="artist-avatar" src="${escapeHtml(img)}" alt="${name}" loading="lazy" />
      <p class="artist-name" title="${name}">${name}</p>
    </article>
  `;
}

export function renderTrackRow(song, index, { queueKey = "", showRemoveQueue = false } = {}) {
  const isActive = store.state.currentSong?.id === song.id;
  const liked = store.isLiked(song.id);
  const img = getImageUrl(song);
  const title = escapeHtml(song.name || "Untitled");
  const artist = escapeHtml(getArtistLabel(song));
  const duration = formatTime(song.duration);

  return `
    <div class="track-row ${isActive ? "active" : ""}" data-action="play-song" data-song-id="${escapeHtml(song.id)}" data-queue-key="${escapeHtml(queueKey)}" data-queue-index="${index}">
      <span class="track-idx">${isActive ? "▶" : index + 1}</span>
      <img class="track-thumb" src="${escapeHtml(img)}" alt="${title}" loading="lazy" />
      <div class="track-main">
        <div class="track-name">${title}</div>
        <div class="track-artist">${artist}</div>
      </div>
      <span class="track-duration">${duration}</span>
      <div class="track-actions">
        <button type="button" class="icon-btn like-btn ${liked ? "liked" : ""}" data-action="toggle-like" data-song-id="${escapeHtml(song.id)}" title="Like">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
        </button>
        ${
          showRemoveQueue
            ? `<button type="button" class="icon-btn" data-action="remove-queue" data-queue-index="${index}" title="Remove from queue">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>`
            : `<button type="button" class="icon-btn" data-action="add-queue" data-song-id="${escapeHtml(song.id)}" title="Add to queue">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              </button>`
        }
      </div>
    </div>
  `;
}
