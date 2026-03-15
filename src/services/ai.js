const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY || '';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`;

// ─── AI Response Cache (LRU, 100 entries, 5min TTL) ───
const aiCache = new Map();
const AI_CACHE_MAX = 100;
const AI_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

const getCached = (key) => {
  if (aiCache.has(key)) {
    const entry = aiCache.get(key);
    if (Date.now() - entry.ts < AI_CACHE_TTL) {
      aiCache.delete(key);
      aiCache.set(key, entry); // Move to end (most recent)
      return entry.value;
    }
    aiCache.delete(key); // Expired
  }
  return null;
};

const setCache = (key, value) => {
  if (aiCache.size >= AI_CACHE_MAX) {
    const oldest = aiCache.keys().next().value;
    aiCache.delete(oldest);
  }
  aiCache.set(key, { value, ts: Date.now() });
};

/**
 * Analyzes an image for Instagram/Facebook story song recommendations.
 * Deeply understands the content, objects, people, and vibe to suggest PERFECT songs.
 */
export const analyzeImageForMusic = async (base64Image, mimeType) => {
  const body = {
    contents: [
      {
        parts: [
          {
            text: `You are the world's most intuitive and relatable Instagram/Facebook Story music curator AI. Your job is to analyze images and recommend a list of songs that perfectly capture the **RELATABLE VIBE**.
DO NOT use generic mood queries like "chill vibes". INSTEAD, give EXACT song names with their artists.

ANALYZE THE DEEP VIBE & CONTEXT:
1. **Objects & Actions**: What is happening? (e.g., if a dog and owner are playing, think "joyful, loyal, friendship, home").
2. **Lighting & Setting**: (e.g., golden hour, rainy window, neon party, cozy bedroom).
3. **People & Emotions**: (e.g., laughter, solitude, romantic, energetic).
4. **Relatability**: What track would make someone viewing the story feel "That song is PERFECT for this moment"?

RULES FOR RECOMMENDATIONS:
- Return EXACTLY 12 specific song search queries formatted as "Song Name artist".
- Provide a HUGE VARIETY: Mix Bollywood (new & classic), International Pop, Indie, Viral Reels tracks, and Timeless Classics.
- Ensure the songs reflect the **RELATABLE** energy of the image. (e.g., for a dog/master playing, suggest "Dosti" or "You Got a Friend in Me").
- Make them incredibly cool, aesthetic, and diverse. Do not repeat the same obvious tracks.

RANDOMNESS SEED: ${Math.random()} (Ensure you pick unique tracks for this seed).

Return ONLY the 12 search queries, one per line. No numbering, no quotes, no explanation.`
          },
          {
            inline_data: {
              mime_type: mimeType,
              data: base64Image
            }
          }
        ]
      }
    ]
  };

  const models = [
    'gemini-2.0-flash',
    'gemini-2.0-flash-lite',
    'gemini-2.5-flash',
  ];

  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      if (response.status === 429) {
        console.warn(`[ImageAI] Model ${model} rate-limited, trying next...`);
        continue;
      }
      if (!response.ok) {
        console.warn(`[ImageAI] Model ${model} returned ${response.status}`);
        continue;
      }

      const data = await response.json();
      if (data.error) {
        console.warn(`[ImageAI] Model ${model} error:`, data.error.message);
        continue;
      }

      if (data.candidates && data.candidates[0]?.content?.parts?.[0]?.text) {
        const text = data.candidates[0].content.parts[0].text.trim();
        const queries = text
          .split('\n')
          .map(q => q.replace(/^[\d.\-*"']+\s*/, '').trim())
          .filter(q => q.length > 0 && q.length < 100);
        if (queries.length > 0) {
          console.log(`[ImageAI] Model ${model} succeeded with ${queries.length} queries`);
          return queries;
        }
      }
    } catch (error) {
      console.warn(`[ImageAI] Model ${model} failed:`, error.message);
      continue;
    }
  }

  console.error('[ImageAI] All models failed');
  return ['chill vibes', 'trending songs'];
};

/**
 * Analyzes user favorites and recently played to recommend new songs.
 */
export const analyzeTasteForRecommendations = async (favorites = [], recent = [], searches = []) => {
  if (!favorites.length && !recent.length && !searches.length) return [];
  
  const favList = favorites.slice(0, 10).map(t => `${t.name} by ${t.artist}`).join(', ');
  const recList = recent.slice(0, 10).map(t => `${t.name} by ${t.artist}`).join(', ');
  const searchList = searches.slice(0, 10).join(', ');

  const prompt = `You are Imagine AI, the world's most advanced music taste profiler. 
Analyze these user signals to create a "Goated" vibe-matched personalized feed:
1. Liked Tracks: ${favList || 'None'}
2. Recent Plays: ${recList || 'None'}
3. Recent Searches: ${searchList || 'None'}

Goal: Identify the user's hidden "Aura" and "Vibe". 
- CRITICAL: Do NOT just repeat artists the user already likes. Instead, find "Vibe-Alike" songs.
- Example: If they like "Tauba Tauba", don't give 5 remixes. Give other high-energy tracks like "Soulmate (Badshah)" or global bangers like "Espresso".
- Mix in "Hidden Gems" (underrated artists with 10/10 vibes).
- Diversity check: Max 2 songs per artist. Include Bollywood, International, and Indie favorites.

Output Specification:
- EXACTLY 15 specific song search queries.
- Format: "Song Name Artist" (One per line).
- ONLY queries. No intro/outro. No numbers.
- RANDOMNESS SEED: ${Math.random()}`;

  const body = { contents: [{ parts: [{ text: prompt }] }] };
  const models = ['gemini-2.0-flash', 'gemini-2.0-flash-lite', 'gemini-2.5-flash'];

  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (response.status === 429) continue;
      if (!response.ok) continue;

      const data = await response.json();
      if (data.error) continue;

      if (data.candidates && data.candidates[0]?.content?.parts?.[0]?.text) {
        const text = data.candidates[0].content.parts[0].text.trim();
        const queries = text.split('\n').map(q => q.replace(/^[\d.\-*"']+\s*/, '').trim()).filter(q => q.length > 0 && q.length < 100);
        if (queries.length > 0) return queries;
      }
    } catch { continue; }
  }
  // Fallback for 429 errors — a curated list of diverse popular tracks
  return [
    'Blinding Lights The Weeknd', 'Levitating Dua Lipa', 'Stay Justin Bieber',
    'Brown Rang Yo Yo Honey Singh', 'Tum Hi Ho Arijit Singh', 'Kesariya Arijit Singh',
    'Flowers Miley Cyrus', 'Anti-Hero Taylor Swift', 'Starboy The Weeknd',
    'Calm Down Rema', 'Pasoori Shae Gill', 'Daku Chani Nattan'
  ];
};

/**
 * Generates cool social media captions for an image.
 * Supports Hindi, English, and Hinglish.
 */
export const generateCaptionForImage = async (base64Image, mimeType, language = 'English') => {
  const prompt = `
    You are Imagine AI, a specialized social media curator. 
    Task: Analyze this image and generate 3 "Goated", "Aesthetic", and "Crazy Cool" captions for Instagram Stories/Reels.
    Language: ${language}.
    
    Caption Philosophies:
    1. The "Aura" Caption: Deep, mysterious, or high-energy (e.g., "Main character energy only.", "Success in silence.").
    2. The "Vibe" Caption: Chill, aesthetic, and emoji-heavy (e.g., "Sky above, sand below, peace within. ✨🌊").
    3. The "Gen-Z/Slang" Caption: Trendy, short, and punchy (e.g., "This hit different.", "Vibe check: Passed. ✅").

    Rules:
    - If language is 'Hindi', use Devanagari.
    - If 'Hinglish', use Roman script with a natural mix (e.g., "Paisa bolta hai, vibe dolti hai 💸✨").
    - Include modern emojis.
    - No hashtags, no quotes around lines, NO intro/outro text.
    - 3 unique lines, one per line.
  `;

  const body = {
    contents: [
      {
        parts: [
          { text: prompt },
          { inline_data: { mime_type: mimeType, data: base64Image } }
        ]
      }
    ]
  };

  const models = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-2.0-flash-lite'];

  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      if (!response.ok) continue;

      const data = await response.json();
      if (data.candidates && data.candidates[0]?.content?.parts?.[0]?.text) {
        const text = data.candidates[0].content.parts[0].text.trim();
        return text.split('\n')
          .filter(line => line.trim().length > 0)
          .map(l => l.replace(/^[\d.-]+\s*/, '').trim())
          .slice(0, 3);
      }
    } catch (error) {
      console.warn(`[CaptionAI] Model ${model} failed, trying next...`);
    }
  }

  return ["Captured the vibe. ✨", "Aesthetic levels: Peak. 🏔️", "One for the memories. 💫"];
};

/**
 * Routes voice commands to specific app actions using a Multi-Model AI approach.
 * Falls back to a high-speed Local Intent Engine if API is unreachable.
 */
export const routeVoiceIntent = async (text) => {
  const original = text;
  const t = text.toLowerCase().trim();
  
  // 1. Precise Wake Word Removal (Internal)
  const clean = t
    .replace(/^imagine\s*music\s*/g, '')
    .replace(/^imagine\s*news\s*/g, '')
    .replace(/^imagine\s*/g, '')
    .replace(/^music\s*/g, '')
    .trim();

  if (clean === '') return { intent: 'search', params: original };

  // --- LOCAL INTENT ENGINE (P0 Fallback / Direct Match) ---
  
  // Playback Controls
  if (clean === 'pause' || clean === 'stop' || clean.includes('stop the music')) return { intent: 'playback', params: 'pause' };
  if (clean === 'play' || clean === 'resume' || clean === 'continue') return { intent: 'playback', params: 'play' };
  if (clean.includes('next') || clean.includes('skip')) return { intent: 'playback', params: 'next' };
  if (clean.includes('previous') || clean.includes('go back')) return { intent: 'playback', params: 'previous' };
  if (clean.includes('shuffle')) return { intent: 'playback', params: 'shuffle' };
  if (clean.includes('repeat')) return { intent: 'playback', params: 'repeat' };
  
  // Shazam / Identification
  if (clean.includes('what is this') || clean.includes('identify') || clean.includes('who is this')) return { intent: 'shazam', params: '' };
  
  // Like/Favorite
  if (clean.includes('like this') || clean.includes('favorite') || clean.includes('love this')) return { intent: 'like', params: '' };

  // Advanced Play Logic: "play [song] by [artist]"
  const playByMatch = clean.match(/^(?:play|listen to|put on)\s+(.+)\s+(?:by|from)\s+(.+)/);
  if (playByMatch) return { intent: 'play_specific', params: `${playByMatch[1]} ${playByMatch[2]}` };

  // Direct Play: "play [song]" or "play music [song]"
  const playMatch = clean.match(/^(?:play|start|listen to|put on)\s+(?:music\s+)?(?:some\s+)?(.+)/);
  if (playMatch) {
    const query = playMatch[1].replace(/\s*music\s*$/i, '').trim();
    if (query) return { intent: 'play_specific', params: query };
  }

  // Search: "search for [song]"
  const searchMatch = clean.match(/^(?:search for|find|look for|show me)\s+(.+)/);
  if (searchMatch) return { intent: 'search', params: searchMatch[1] };

  // Add to Queue
  const queueMatch = clean.match(/^(?:add|put)\s+(.+)\s+(?:to|in)\s+(?:the\s+)?queue/);
  if (queueMatch) return { intent: 'add_to_queue', params: queueMatch[1] };

  // Recommend
  const recMatch = clean.match(/^(?:recommend|suggest)\s+(?:songs?\s+like\s+)?(.+)/);
  if (recMatch) return { intent: 'recommend', params: recMatch[1] };

  // Fallback: If it's a short string, assume it's a song/artist name they want to play
  if (clean.split(' ').length <= 5) {
     return { intent: 'play_specific', params: clean };
  }

  // --- AI ROUTING (Gemini) ---
  const prompt = `
    You are the "Imagine Voice" core assistant. A user said: "${clean}" (Original: "${text}")
    Map this to a structured JSON intent.
    
    CLEAN COMMAND: ${clean}
    - "shazam": identify playing music
    - "play_specific": play a SPECIFIC song/artist
    - "search": general search
    - "recommend": recommendation vibe
    - "playback": controls (stop/pause/next/prev/shuffle)
    - "add_to_queue": add song to queue
    - "like": save song to favorites

    Return ONLY JSON: { "intent": "one_of_above", "params": "target if any" }
  `;

  const body = { contents: [{ parts: [{ text: prompt }] }] };
  const models = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-2.0-flash-lite'];

  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;
      const response = await fetch(url, { method: 'POST', body: JSON.stringify(body) });
      if (!response.ok) continue;

      const data = await response.json();
      const rawText = data.candidates[0].content.parts[0].text.trim();
      return JSON.parse(rawText.replace(/```json|```/g, '').trim());
    } catch (e) {
      console.warn(`[VoiceAI] Model ${model} failed, trying next...`);
    }
  }
  
  // Generic Fallback
  return { intent: 'search', params: text };
};

/**
 * AI-powered vibe matcher: Analyzes a track's profile and finds 10-12 diverse similar vibing tracks.
 */
export const getVibeMatchesForTrack = async (trackName, artistName) => {
  // Check cache first
  const cacheKey = `vibe::${trackName}::${artistName}`.toLowerCase();
  const cached = getCached(cacheKey);
  if (cached) {
    console.log('[VibeMatch] Cache hit for:', trackName);
    return cached;
  }

  const prompt = `
    You are Imagine AI, the world's most accurate music vibe analyzer.
    Input Song Reference: "${trackName}" by "${artistName}"
    
    Task: Identify the core "vibe", "mood", "energy", and "genre" of this specific song. 
    Then, provide exactly 12 DIFFERENT songs (different artists and titles) that match this vibe perfectly.
    
    Philosophies:
    - If it's a Bollywood banger, don't just give more from the same movie. Give other high-energy bangers from different eras or artists.
    - If it's slow/aesthetic, pick tracks that share that "Main Character" story energy.
    - No songs by "${artistName}".
    - No remixes of "${trackName}".
    - Max 2 songs per artist.
    
    Output Format:
    - EXACTLY 12 song search queries.
    - One per line: "Song Name Artist"
    - Return ONLY the queries. No intro, no numbers, no outro.
    - SEED: ${Math.random()}
  `;

  const body = { contents: [{ parts: [{ text: prompt }] }] };
  const models = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-2.0-flash-lite'];

  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!response.ok) continue;

      const data = await response.json();
      if (data.candidates && data.candidates[0]?.content?.parts?.[0]?.text) {
        const text = data.candidates[0].content.parts[0].text.trim();
        const result = text.split('\n').map(q => q.replace(/^[\d.\-*"']+\s*/, '').trim()).filter(q => q.length > 1);
        setCache(cacheKey, result); // Cache the result
        return result;
      }
    } catch (e) {
      console.warn(`[VibeMatch] Model ${model} failed, trying next...`);
    }
  }
  return [];
};
