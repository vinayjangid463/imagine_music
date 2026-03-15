/**
 * Analytics service — tracks user interactions in localStorage.
 * This data helps understand how users interact with the app.
 */

const STORAGE_KEY = 'aura_analytics';

const getStore = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : createFreshStore();
  } catch {
    return createFreshStore();
  }
};

const createFreshStore = () => ({
  sessionCount: 0,
  totalSearches: 0,
  totalPlays: 0,
  totalImageUploads: 0,
  genreClicks: {},
  searchHistory: [],
  playHistory: [],
  imageVibes: [],
  lastVisit: null,
  firstVisit: new Date().toISOString(),
});

const save = (store) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch { /* localStorage full, silently fail */ }
};

export const analytics = {
  /** Called once per app load */
  trackSession() {
    const store = getStore();
    store.sessionCount += 1;
    store.lastVisit = new Date().toISOString();
    save(store);
  },

  /** Track a search query */
  trackSearch(query, mode) {
    const store = getStore();
    store.totalSearches += 1;
    store.searchHistory = [
      { query, mode, time: new Date().toISOString() },
      ...store.searchHistory.slice(0, 49), // keep last 50
    ];
    save(store);
  },

  /** Track a genre click */
  trackGenreClick(genre) {
    const store = getStore();
    store.genreClicks[genre] = (store.genreClicks[genre] || 0) + 1;
    save(store);
  },

  /** Track a song play */
  trackPlay(track) {
    const store = getStore();
    store.totalPlays += 1;
    store.playHistory = [
      { name: track.name, artist: track.artist, id: track.id, time: new Date().toISOString() },
      ...store.playHistory.slice(0, 99), // keep last 100
    ];
    save(store);
  },

  /** Track an image upload */
  trackImageUpload(detectedVibe) {
    const store = getStore();
    store.totalImageUploads += 1;
    store.imageVibes = [
      { vibe: detectedVibe, time: new Date().toISOString() },
      ...store.imageVibes.slice(0, 19),
    ];
    save(store);
  },

  /** Track repeat toggle */
  trackRepeatToggle(mode) {
    const store = getStore();
    // For now just ensure it doesn't crash, could track in a history later
    save(store);
  },

  /** Get all analytics data */
  getData() {
    return getStore();
  },

  /** Get top played songs */
  getTopPlayed(limit = 5) {
    const store = getStore();
    const counts = {};
    store.playHistory.forEach((p) => {
      const key = `${p.name}|||${p.artist}`;
      counts[key] = (counts[key] || { ...p, count: 0 });
      counts[key].count += 1;
    });
    return Object.values(counts)
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  },

  /** Get favorite genres */
  getFavoriteGenres(limit = 5) {
    const store = getStore();
    return Object.entries(store.genreClicks)
      .sort(([, a], [, b]) => b - a)
      .slice(0, limit)
      .map(([genre, count]) => ({ genre, count }));
  },
};
