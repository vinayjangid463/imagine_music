/**
 * Shazam Service — Uses Shazam API via RapidAPI for real song identification.
 * Falls back to Gemini AI audio analysis if API is unavailable.
 */

const SHAZAM_API_HOST = 'shazam.p.rapidapi.com';
const SHAZAM_API_KEY = import.meta.env.VITE_SHAZAM_API_KEY || '';

/**
 * Convert an ArrayBuffer to base64 without stack overflow.
 * The naive `btoa(String.fromCharCode(...new Uint8Array(buf)))` crashes
 * on buffers > ~100KB because the spread operator exceeds the call stack.
 */
const arrayBufferToBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  const CHUNK_SIZE = 8192;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const chunk = bytes.subarray(i, i + CHUNK_SIZE);
    binary += String.fromCharCode.apply(null, chunk);
  }
  return btoa(binary);
};

/**
 * Identify a song using Shazam's actual recognition endpoint.
 * Sends raw audio bytes for fingerprint matching.
 * @param {Blob} audioBlob - Raw audio data
 * @returns {Object|null} - { song, artist, album, confidence, cover }
 */
export const identifyWithShazam = async (audioBlob) => {
  if (!SHAZAM_API_KEY) {
    console.warn('[Shazam API] No API key configured');
    return null;
  }

  try {
    const arrayBuffer = await audioBlob.arrayBuffer();
    const base64 = arrayBufferToBase64(arrayBuffer);
    
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    const response = await fetch(`https://${SHAZAM_API_HOST}/songs/v2/detect`, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain',
        'x-rapidapi-host': SHAZAM_API_HOST,
        'x-rapidapi-key': SHAZAM_API_KEY,
      },
      body: base64,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.warn('[Shazam API] Response not OK:', response.status);
      return null;
    }

    const data = await response.json();
    
    if (data.matches && data.matches.length > 0 && data.track) {
      const track = data.track;
      return {
        song: track.title || '',
        artist: track.subtitle || '',
        album: track.sections?.find(s => s.type === 'SONG')?.metadata?.find(m => m.title === 'Album')?.text || '',
        confidence: 'high',
        cover: track.images?.coverarthq || track.images?.coverart || '',
        genre: track.genres?.primary || '',
        shazamUrl: track.url || '',
      };
    }

    console.log('[Shazam API] No matches found');
    return null;
  } catch (err) {
    if (err.name === 'AbortError') {
      console.warn('[Shazam API] Request timed out after 15s');
    } else {
      console.error('[Shazam API] Error:', err);
    }
    return null;
  }
};

/**
 * Search songs via Shazam API
 * @param {string} query - Song name or lyrics to search
 * @returns {Array} - Array of search results
 */
export const searchWithShazam = async (query) => {
  try {
    const response = await fetch(`https://${SHAZAM_API_HOST}/search?term=${encodeURIComponent(query)}&locale=en-US&offset=0&limit=5`, {
      method: 'GET',
      headers: {
        'x-rapidapi-host': SHAZAM_API_HOST,
        'x-rapidapi-key': SHAZAM_API_KEY,
      },
    });

    if (!response.ok) return [];

    const data = await response.json();
    
    if (data.tracks && data.tracks.hits) {
      return data.tracks.hits.map(hit => ({
        song: hit.track?.title || '',
        artist: hit.track?.subtitle || '',
        cover: hit.track?.images?.coverart || '',
        shazamUrl: hit.track?.url || '',
      }));
    }
    return [];
  } catch (err) {
    console.error('[Shazam Search] Error:', err);
    return [];
  }
};
