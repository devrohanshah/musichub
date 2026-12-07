import { api, formatTime, getArtistLabel, getAudioUrl, getImageUrl } from "./api.js";
import { store } from "./store.js";
import { showToast } from "./ui.js";

const audio = document.getElementById("audio-element");

const els = {
  bar: document.getElementById("player-bar"),
  art: document.getElementById("player-art"),
  artGlow: document.getElementById("player-art-glow"),
  title: document.getElementById("player-title"),
  artist: document.getElementById("player-artist"),
  likeBtn: document.getElementById("player-like-btn"),
  playPauseBtn: document.getElementById("btn-play-pause"),
  iconPlay: document.getElementById("icon-play"),
  iconPause: document.getElementById("icon-pause"),
  prevBtn: document.getElementById("btn-prev"),
  nextBtn: document.getElementById("btn-next"),
  shuffleBtn: document.getElementById("btn-shuffle"),
  repeatBtn: document.getElementById("btn-repeat"),
  repeatOneBadge: document.getElementById("repeat-one-badge"),
  seekSlider: document.getElementById("seek-slider"),
  timeCurrent: document.getElementById("time-current"),
  timeDuration: document.getElementById("time-duration"),
  qualitySelect: document.getElementById("quality-select"),
  volumeSlider: document.getElementById("volume-slider"),
  muteBtn: document.getElementById("btn-mute"),
  iconVol: document.getElementById("icon-vol"),
  iconMuted: document.getElementById("icon-muted"),
  downloadBtn: document.getElementById("btn-download"),
  shareBtn: document.getElementById("btn-share"),
  closeBtn: document.getElementById("btn-close-player"),
  queueCountBadge: document.getElementById("queue-count-badge")
};

let isSeeking = false;
let lastVolume = store.state.volume || 0.85;

function syncPlayPauseIcons() {
  const playing = !audio.paused && !audio.ended;
  store.state.isPlaying = playing;
  els.iconPlay.classList.toggle("hidden", playing);
  els.iconPause.classList.toggle("hidden", !playing);
}

function syncPlayerMetadataUI(song) {
  if (!song) {
    els.bar.classList.add("hidden");
    return;
  }
  els.bar.classList.remove("hidden");
  const img = getImageUrl(song);
  els.art.src = img;
  els.artGlow.src = img;
  els.title.textContent = song.name || "Untitled";
  els.artist.textContent = getArtistLabel(song);
  els.likeBtn.classList.toggle("liked", store.isLiked(song.id));
  document.title = `${song.name} — MoveOn`;

  if ("mediaSession" in navigator) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: song.name || "Untitled",
        artist: getArtistLabel(song),
        album: song.album?.name || "MoveOn",
        artwork: [{ src: img, sizes: "500x500", type: "image/jpeg" }]
      });
    } catch {
      // Ignore MediaMetadata errors on older browsers
    }
  }
}

async function fillQueueSuggestions(songId) {
  try {
    const res = await api.getSongSuggestions(songId, {
      limit: 12,
      exProof: store.state.exProof
    });
    const list = res.data || [];
    if (!list.length) return;
    const existingIds = new Set(store.state.queue.map((s) => s.id));
    const additions = list.filter((s) => s.id && !existingIds.has(s.id));
    if (additions.length) {
      store.cacheSongs(additions);
      store.state.queue.push(...additions);
      store.emit("queue");
    }
  } catch {
    // Suggestions are best-effort
  }
}

export async function playSong(songOrId, { queueList = null, queueIndex = -1, autoPlay = true } = {}) {
  let song = typeof songOrId === "string" ? store.getCachedSong(songOrId) : songOrId;

  if (!song || !Array.isArray(song.downloadUrl) || song.downloadUrl.length === 0) {
    const id = typeof songOrId === "string" ? songOrId : songOrId?.id;
    if (!id) return;
    try {
      const res = await api.getSongById(id);
      song = res.data?.[0];
    } catch (err) {
      showToast(err.message || "Unable to load song");
      return;
    }
  }

  if (!song) {
    showToast("Song not found");
    return;
  }

  if (Array.isArray(queueList) && queueList.length > 0) {
    const idx = queueIndex >= 0 ? queueIndex : queueList.findIndex((s) => s.id === song.id);
    store.setQueue(queueList, idx >= 0 ? idx : 0);
  } else {
    const existingIdx = store.state.queue.findIndex((s) => s.id === song.id);
    if (existingIdx >= 0) {
      store.state.queueIndex = existingIdx;
      store.emit("queue");
    } else {
      store.setQueue([song], 0);
      fillQueueSuggestions(song.id);
    }
  }

  store.setCurrentSong(song);
  syncPlayerMetadataUI(song);

  const streamUrl = getAudioUrl(song, store.state.quality);
  if (!streamUrl) {
    showToast("No playable audio stream available");
    return;
  }

  if (audio.src !== streamUrl) {
    audio.src = streamUrl;
  }

  if (autoPlay) {
    try {
      await audio.play();
    } catch {
      showToast("Click play to start audio");
    }
  }
  syncPlayPauseIcons();

  // Keep queue topped up when near end
  if (store.state.queue.length - store.state.queueIndex <= 2) {
    fillQueueSuggestions(song.id);
  }
}

export function togglePlayPause() {
  if (!store.state.currentSong) return;
  if (audio.paused) {
    audio.play().catch(() => {});
  } else {
    audio.pause();
  }
}

export function playNext({ fromEnded = false } = {}) {
  const { queue, queueIndex, shuffle, repeat } = store.state;
  if (!queue.length) return;

  if (fromEnded && repeat === "one") {
    audio.currentTime = 0;
    audio.play().catch(() => {});
    return;
  }

  let nextIndex = queueIndex + 1;
  if (shuffle && queue.length > 1) {
    do {
      nextIndex = Math.floor(Math.random() * queue.length);
    } while (nextIndex === queueIndex);
  } else if (nextIndex >= queue.length) {
    if (repeat === "all" || !fromEnded) {
      nextIndex = 0;
    } else {
      syncPlayPauseIcons();
      return;
    }
  }

  const nextSong = queue[nextIndex];
  if (nextSong) {
    store.state.queueIndex = nextIndex;
    playSong(nextSong, { queueList: queue, queueIndex: nextIndex, autoPlay: true });
  }
}

export function playPrevious() {
  if (audio.currentTime > 4) {
    audio.currentTime = 0;
    return;
  }
  const { queue, queueIndex } = store.state;
  if (!queue.length) return;
  const prevIndex = queueIndex > 0 ? queueIndex - 1 : queue.length - 1;
  const prevSong = queue[prevIndex];
  if (prevSong) {
    store.state.queueIndex = prevIndex;
    playSong(prevSong, { queueList: queue, queueIndex: prevIndex, autoPlay: true });
  }
}

export function initPlayer({ onNavigateArtist, onOpenNowPlaying }) {
  audio.volume = store.state.volume;
  els.volumeSlider.value = String(store.state.volume);
  els.qualitySelect.value = store.state.quality;

  if (store.state.currentSong) {
    syncPlayerMetadataUI(store.state.currentSong);
    const streamUrl = getAudioUrl(store.state.currentSong, store.state.quality);
    if (streamUrl) audio.src = streamUrl;
    if (!store.state.queue.length) {
      store.setQueue([store.state.currentSong], 0);
    }
  }

  audio.addEventListener("play", syncPlayPauseIcons);
  audio.addEventListener("pause", syncPlayPauseIcons);
  audio.addEventListener("ended", () => playNext({ fromEnded: true }));

  audio.addEventListener("loadedmetadata", () => {
    const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
    els.seekSlider.max = String(dur || 100);
    els.timeDuration.textContent = formatTime(dur);
  });

  audio.addEventListener("timeupdate", () => {
    if (isSeeking) return;
    const cur = audio.currentTime || 0;
    const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
    els.seekSlider.max = String(dur || 100);
    els.seekSlider.value = String(cur);
    els.timeCurrent.textContent = formatTime(cur);
    els.timeDuration.textContent = formatTime(dur);
  });

  audio.addEventListener("error", () => {
    showToast("Audio stream failed to load. Try another quality or track.");
    syncPlayPauseIcons();
  });

  els.playPauseBtn.addEventListener("click", togglePlayPause);
  els.nextBtn.addEventListener("click", () => playNext({ fromEnded: false }));
  els.prevBtn.addEventListener("click", playPrevious);

  els.seekSlider.addEventListener("input", () => {
    isSeeking = true;
    els.timeCurrent.textContent = formatTime(els.seekSlider.value);
  });

  els.seekSlider.addEventListener("change", () => {
    audio.currentTime = Number(els.seekSlider.value);
    isSeeking = false;
  });

  els.shuffleBtn.addEventListener("click", () => {
    store.state.shuffle = !store.state.shuffle;
    els.shuffleBtn.classList.toggle("active", store.state.shuffle);
    showToast(store.state.shuffle ? "Shuffle enabled" : "Shuffle disabled");
  });

  els.repeatBtn.addEventListener("click", () => {
    const modes = ["off", "all", "one"];
    const nextMode = modes[(modes.indexOf(store.state.repeat) + 1) % modes.length];
    store.state.repeat = nextMode;
    els.repeatBtn.classList.toggle("active", nextMode !== "off");
    els.repeatOneBadge.classList.toggle("hidden", nextMode !== "one");
    els.repeatBtn.title = `Repeat: ${nextMode}`;
    showToast(`Repeat: ${nextMode}`);
  });

  els.volumeSlider.addEventListener("input", (e) => {
    const val = Number(e.target.value);
    audio.volume = val;
    audio.muted = val === 0;
    if (val > 0) lastVolume = val;
    store.setVolume(val);
    els.iconVol.classList.toggle("hidden", audio.muted);
    els.iconMuted.classList.toggle("hidden", !audio.muted);
  });

  els.muteBtn.addEventListener("click", () => {
    if (audio.muted || audio.volume === 0) {
      audio.muted = false;
      audio.volume = lastVolume || 0.85;
      els.volumeSlider.value = String(audio.volume);
    } else {
      lastVolume = audio.volume;
      audio.muted = true;
      els.volumeSlider.value = "0";
    }
    els.iconVol.classList.toggle("hidden", audio.muted);
    els.iconMuted.classList.toggle("hidden", !audio.muted);
  });

  els.qualitySelect.addEventListener("change", async (e) => {
    const q = e.target.value;
    store.setQuality(q);
    const song = store.state.currentSong;
    if (!song) return;
    const wasPlaying = !audio.paused;
    const prevTime = audio.currentTime;
    const nextUrl = getAudioUrl(song, q);
    if (nextUrl) {
      audio.src = nextUrl;
      audio.currentTime = prevTime;
      if (wasPlaying) audio.play().catch(() => {});
      showToast(`Audio quality set to ${q}`);
    }
  });

  els.likeBtn.addEventListener("click", () => {
    const song = store.state.currentSong;
    if (!song) return;
    const liked = store.toggleLike(song);
    els.likeBtn.classList.toggle("liked", liked);
    showToast(liked ? "Added to Liked Songs" : "Removed from Liked Songs");
  });

  els.downloadBtn.addEventListener("click", () => {
    const song = store.state.currentSong;
    if (!song) return;
    const url = getAudioUrl(song, store.state.quality);
    if (!url) return showToast("No download link available");
    const a = document.createElement("a");
    a.href = `/api/download?url=${encodeURIComponent(url)}&name=${encodeURIComponent(song.name || "track")}`;
    a.download = `${song.name || "track"}.m4a`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast("Downloading track...");
  });

  els.shareBtn.addEventListener("click", async () => {
    const song = store.state.currentSong;
    if (!song) return;
    const shareUrl = `${window.location.origin}/song/${encodeURIComponent(song.id)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: song.name, text: `Listen to ${song.name} on MoveOn`, url: shareUrl });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast("Song link copied to clipboard");
    } catch {
      showToast(shareUrl);
    }
  });

  els.closeBtn.addEventListener("click", () => {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    store.state.currentSong = null;
    localStorage.removeItem("moveon_last_song");
    els.bar.classList.add("hidden");
    document.title = "MoveOn — Music Web App";
    store.emit("song");
  });

  els.artist.addEventListener("click", () => {
    const song = store.state.currentSong;
    if (!song) return;
    const primary = song.artists?.primary?.[0];
    if (primary?.id) {
      onNavigateArtist(`/artist/${encodeURIComponent(primary.id)}`);
    } else {
      onNavigateArtist(`/search/${encodeURIComponent(getArtistLabel(song))}`);
    }
  });

  els.title.addEventListener("click", onOpenNowPlaying);
  document.getElementById("player-expand-trigger").addEventListener("click", onOpenNowPlaying);

  if ("mediaSession" in navigator) {
    navigator.mediaSession.setActionHandler("play", () => audio.play().catch(() => {}));
    navigator.mediaSession.setActionHandler("pause", () => audio.pause());
    navigator.mediaSession.setActionHandler("previoustrack", playPrevious);
    navigator.mediaSession.setActionHandler("nexttrack", () => playNext({ fromEnded: false }));
  }

  document.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.code === "Space") {
      e.preventDefault();
      togglePlayPause();
    } else if (e.code === "ArrowRight") {
      audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5);
    } else if (e.code === "ArrowLeft") {
      audio.currentTime = Math.max(0, audio.currentTime - 5);
    } else if (e.key.toLowerCase() === "m") {
      els.muteBtn.click();
    }
  });

  store.subscribe((state) => {
    els.queueCountBadge.textContent = String(state.queue.length);
    if (state.currentSong) {
      els.likeBtn.classList.toggle("liked", store.isLiked(state.currentSong.id));
    }
  });
}
