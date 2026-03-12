/**
 * iTunes Search API — Highly reliable, no auth, supports CORS.
 */

const itunesFetch = async (endpoint) => {
  const url = `https://itunes.apple.com${endpoint}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`iTunes fetch failed: ${res.status}`);
  return res.json();
};

/**
 * Search for tracks by query string.
 */
export const searchTracks = async (query, limit = 20) => {
  const data = await itunesFetch(`/search?term=${encodeURIComponent(query)}&limit=${limit}&media=music`);
  return data.results || [];
};

/**
 * Get tracks by genre/tag name.
 */
export const getTracksByGenre = async (genre, limit = 20) => {
  const data = await itunesFetch(`/search?term=${encodeURIComponent(genre)}&limit=${limit}&media=music`);
  return data.results || [];
};

/**
 * Get similar/related tracks (artist search as proxy).
 */
export const getSimilarTracks = async (artistId, limit = 20) => {
  // iTunes uses artistId for lookups
  const data = await itunesFetch(`/lookup?id=${artistId}&entity=song&limit=${limit}`);
  return data.results?.filter(t => t.wrapperType === 'track') || [];
};

/**
 * Normalize an iTunes track to our app format.
 */
export const normalizeTrack = (t) => ({
  id: t.trackId,
  name: t.trackName,
  artist: t.artistName,
  artistId: t.artistId,
  // iTunes artwork urls can be scaled by changing the dimensions in the URL
  albumArt: t.artworkUrl100 ? t.artworkUrl100.replace('100x100bb', '600x600bb') : '',
  albumArtSmall: t.artworkUrl100 || '',
  preview: t.previewUrl || '',
  duration: t.trackTimeMillis ? Math.floor(t.trackTimeMillis / 1000) : 0,
  url: t.trackViewUrl || '',
});
