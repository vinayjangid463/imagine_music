// A generic, public Last.fm API Key (this is widely used for public demos)
const LASTFM_API_KEY = '57ee3318536b23ee81d6b27e36997cde';
const BASE_URL = 'https://ws.audioscrobbler.com/2.0/';

/**
 * Searches for a track and returns details.
 */
export const searchTrack = async (query) => {
  try {
    const url = `${BASE_URL}?method=track.search&track=${encodeURIComponent(query)}&api_key=${LASTFM_API_KEY}&format=json&limit=5`;
    const response = await fetch(url);
    const data = await response.json();
    
    if (data.results && data.results.trackmatches && data.results.trackmatches.track) {
      return data.results.trackmatches.track;
    }
    return [];
  } catch (error) {
    console.error('Error searching track on Last.fm', error);
    return [];
  }
};

/**
 * Gets similar tracks based on an artist and track name.
 * This acts as our "recommendation engine".
 */
export const getSimilarTracks = async (artist, track) => {
  try {
    const url = `${BASE_URL}?method=track.getsimilar&artist=${encodeURIComponent(artist)}&track=${encodeURIComponent(track)}&api_key=${LASTFM_API_KEY}&format=json&limit=12`;
    const response = await fetch(url);
    const data = await response.json();
    
    if (data.similartracks && data.similartracks.track) {
      // Filter out tracks that don't have images
      return data.similartracks.track.filter(t => t.image && t.image.length > 0);
    }
    return [];
  } catch (error) {
    console.error('Error fetching similar tracks', error);
    return [];
  }
};

/**
 * Search generically for tags/genres
 */
export const getTopTracksByTag = async (tag) => {
   try {
     const url = `${BASE_URL}?method=tag.gettoptracks&tag=${encodeURIComponent(tag)}&api_key=${LASTFM_API_KEY}&format=json&limit=12`;
     const response = await fetch(url);
     const data = await response.json();
     
     if (data.tracks && data.tracks.track) {
        return data.tracks.track;
     }
     return [];
   } catch (error) {
     console.error('Error fetching tag tracks', error);
     return [];
   }
}
