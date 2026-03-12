// Import from a public Invidious instance for free, keyless YouTube search

const INVIDIOUS_URLS = [
  'https://vid.puffyan.us',
  'https://invidious.jing.rocks',
  'https://invidious.slipfox.xyz',
];

export const searchYouTubeVideoId = async (songName, artistName) => {
  const query = encodeURIComponent(`${songName} ${artistName} official audio`);
  
  // Try proxy first (local development)
  try {
    const url = `/api/yt/results?search_query=${query}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    
    if (res.ok) {
        const html = await res.text();
        const match = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
        if (match && match[1]) {
            return match[1];
        }
    }
  } catch (err) {
    console.warn(`Failed fetching from local youtube proxy:`, err);
  }

  // Fallback to direct fetch in production (might fail due to CORS, but worth a try)
  try {
    const backupUrl = `https://corsproxy.io/?https://www.youtube.com/results?search_query=${query}`;
    const res = await fetch(backupUrl);
    if (res.ok) {
        const html = await res.text();
        const match = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
        if (match && match[1]) {
            return match[1];
        }
    }
  } catch (err) {
      console.warn("Direct CORS proxy fallback failed", err);
  }

  return null;
};
