const GEMINI_API_KEY = 'AIzaSyCx18Y4hRl6ezTRZjtW_wkHNkCyOK9KBgo';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`;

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
Analyze these user signals to create a "Goated" Spotify-style personalized feed:
1. Liked Tracks: ${favList || 'None'}
2. Recent Plays: ${recList || 'None'}
3. Recent Searches: ${searchList || 'None'}

Goal: Identify the user's hidden "Aura" and "Vibe". 
- If they like Bollywood, don't just give Arijit Singh; give the latest trending underground or soul-stirring hits.
- If they like International, pick tracks that are "vibing" on Instagram Reels and Spotify Viral 50.
- Ensure a "Crazy" variety: high-energy bangers, slow-reverb aesthetics, and modern classics.

Output Specification:
- EXACTLY 12 specific song search queries.
- Format: "Song Name Artist"
- Return ONLY the queries, one per line. No extra characters.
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
  if (!window.aiConfigured && !import.meta.env.VITE_GEMINI_API_KEY) {
    return ["Vibe check complete. ✨", "Aesthetic mode: ON. 🏔️", "Just living for the moments. 💫"];
  }
  
  if (!genAI) initAI();
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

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

  try {
    const result = await model.generateContent([
      prompt,
      { inlineData: { data: base64Image, mimeType } }
    ]);
    const text = result.response.text();
    return text.trim().split('\n').filter(line => line.trim().length > 0).map(l => l.replace(/^[\d.-]+\s*/, '').trim()).slice(0, 3);
  } catch (error) {
    console.error("Error generating captions:", error);
    return ["Captured the vibe. ✨", "Aesthetic levels: Peak. 🏔️", "One for the memories. 💫"];
  }
};

/**
 * Routes voice commands to specific app actions using a Multi-Model AI approach.
 * Falls back to a high-speed Local Intent Engine if API is unreachable.
 */
export const routeVoiceIntent = async (text) => {
  const t = text.toLowerCase();
  
  // --- LOCAL INTENT ENGINE (P0 Fallback / Direct Match) ---
  if (t.includes('pause') || t.includes('stop') || t.includes('wait')) return { intent: 'playback', params: 'pause' };
  if (t.includes('resume') || t.includes('continue') || t.includes('play music')) return { intent: 'playback', params: 'play' };
  if (t.includes('next') || t.includes('skip')) return { intent: 'playback', params: 'next' };
  if (t.includes('previous') || t.includes('back')) return { intent: 'playback', params: 'previous' };
  if (t.includes('what is this') || t.includes('who is singing') || t.includes('search for this song')) return { intent: 'shazam', params: '' };
  if (t.includes('shuffle')) return { intent: 'playback', params: 'shuffle' };
  if (t.includes('like') || t.includes('love') || t.includes('favorite')) return { intent: 'like', params: '' };
  
  // Queue Regex: "add [song] to queue"
  const queueMatch = t.match(/(?:add|put)\s+(.+)\s+(?:to|in)\s+(?:the\s+)?queue/);
  if (queueMatch) return { intent: 'add_to_queue', params: queueMatch[1] };

  // Direct Play Regex: "play [song name]"
  const playMatch = t.match(/play\s+(.+)/);
  if (playMatch && !t.includes('playlist') && !t.includes('similar')) {
    return { intent: 'play_specific', params: playMatch[1] };
  }

  // Recommendation Regex: "recommend [song]"
  const recMatch = t.match(/recommend\s+(?:songs?\s+like\s+)?(.+)/);
  if (recMatch) return { intent: 'recommend', params: recMatch[1] };

  // --- AI ROUTING (Gemini) ---
  const prompt = `
    You are the "Imagine Voice" core assistant. A user said: "${text}"
    Map this to a structured JSON intent.
    
    INTENTS:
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
