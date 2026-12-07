const STORAGE_KEYS = {
  LIKED: "moveon_liked_songs",
  HISTORY: "moveon_history",
  LAST_SONG: "moveon_last_song",
  EX_PROOF: "moveon_ex_proof",
  THEME: "moveon_theme",
  QUALITY: "moveon_quality",
  VOLUME: "moveon_volume"
};

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

const listeners = new Set();

export const store = {
  state: {
    currentSong: readStorage(STORAGE_KEYS.LAST_SONG, null),
    queue: [],
    queueIndex: -1,
    isPlaying: false,
    shuffle: false,
    repeat: "off", // "off" | "all" | "one"
    likedSongs: readStorage(STORAGE_KEYS.LIKED, []),
    history: readStorage(STORAGE_KEYS.HISTORY, []),
    exProof: readStorage(STORAGE_KEYS.EX_PROOF, false),
    theme: readStorage(STORAGE_KEYS.THEME, "dark"),
    quality: readStorage(STORAGE_KEYS.QUALITY, "320kbps"),
    volume: readStorage(STORAGE_KEYS.VOLUME, 0.85),
    drawerOpen: false,
    drawerTab: "queue", // "queue" | "lyrics"
    songCache: new Map()
  },

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  emit(event = "change") {
    for (const fn of listeners) {
      fn(this.state, event);
    }
  },

  cacheSongs(songs = []) {
    for (const song of songs) {
      if (song?.id) {
        this.state.songCache.set(song.id, song);
      }
    }
  },

  getCachedSong(id) {
    return (
      this.state.songCache.get(id) ||
      this.state.queue.find((s) => s.id === id) ||
      this.state.likedSongs.find((s) => s.id === id) ||
      this.state.history.find((s) => s.id === id) ||
      (this.state.currentSong?.id === id ? this.state.currentSong : null)
    );
  },

  setTheme(theme) {
    this.state.theme = theme;
    writeStorage(STORAGE_KEYS.THEME, theme);
    this.emit("theme");
  },

  toggleExProof() {
    this.state.exProof = !this.state.exProof;
    writeStorage(STORAGE_KEYS.EX_PROOF, this.state.exProof);
    this.emit("exProof");
  },

  setQuality(quality) {
    this.state.quality = quality;
    writeStorage(STORAGE_KEYS.QUALITY, quality);
    this.emit("quality");
  },

  setVolume(volume) {
    this.state.volume = volume;
    writeStorage(STORAGE_KEYS.VOLUME, volume);
  },

  setCurrentSong(song) {
    this.state.currentSong = song;
    writeStorage(STORAGE_KEYS.LAST_SONG, song);
    if (song?.id) {
      this.state.songCache.set(song.id, song);
      const filtered = this.state.history.filter((s) => s.id !== song.id);
      this.state.history = [song, ...filtered].slice(0, 30);
      writeStorage(STORAGE_KEYS.HISTORY, this.state.history);
    }
    this.emit("song");
  },

  setQueue(songs, startIndex = 0) {
    this.cacheSongs(songs);
    this.state.queue = [...songs];
    this.state.queueIndex = startIndex;
    this.emit("queue");
  },

  addToQueue(song) {
    if (!song?.id) return;
    this.cacheSongs([song]);
    if (!this.state.queue.some((s) => s.id === song.id)) {
      this.state.queue.push(song);
      this.emit("queue");
    }
  },

  removeFromQueue(index) {
    if (index < 0 || index >= this.state.queue.length) return;
    this.state.queue.splice(index, 1);
    if (index < this.state.queueIndex) {
      this.state.queueIndex -= 1;
    } else if (this.state.queueIndex >= this.state.queue.length) {
      this.state.queueIndex = this.state.queue.length - 1;
    }
    this.emit("queue");
  },

  isLiked(songId) {
    return this.state.likedSongs.some((s) => s.id === songId);
  },

  toggleLike(song) {
    if (!song?.id) return false;
    const exists = this.isLiked(song.id);
    if (exists) {
      this.state.likedSongs = this.state.likedSongs.filter((s) => s.id !== song.id);
    } else {
      this.state.likedSongs = [song, ...this.state.likedSongs];
    }
    writeStorage(STORAGE_KEYS.LIKED, this.state.likedSongs);
    this.emit("liked");
    return !exists;
  },

  clearHistory() {
    this.state.history = [];
    writeStorage(STORAGE_KEYS.HISTORY, []);
    this.emit("history");
  }
};
