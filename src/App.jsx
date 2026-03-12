import React, { useState, useRef, useEffect } from 'react';
import { Search, Upload, Music, Sparkles, X, Mic, MicOff, PlayCircle, PlusCircle, Headphones, Clock } from 'lucide-react';
import { searchTracks, getTracksByGenre, getSimilarTracks, normalizeTrack } from './services/deezer';
import { analyzeImageForMusic, analyzeTasteForRecommendations, routeVoiceIntent } from './services/ai';
import { analytics } from './services/analytics';
import { usePlayer } from './context/PlayerContext';
import { useAuth } from './context/AuthContext';
import TrackCard from './components/TrackCard';
import AudioPlayer from './components/AudioPlayer';
import FullScreenPlayer from './components/FullScreenPlayer';
import AuthModal from './components/AuthModal';
import ProfilePage from './components/ProfilePage';
import { TRENDING_BOLLYWOOD, TRENDING_INTERNATIONAL } from './services/trending';
import { voiceAssistant } from './services/voiceAssistant';
import './index.css';

const GENRES = [
  'Pop', 'Hip-Hop', 'Lo-Fi', 'Indie', 'Rock', 'Jazz',
  'Electronic', 'R&B', 'Synthwave', 'Classical', 'Metal', 'Country',
  'Punk', 'Soul', 'Reggae', 'Ambient', 'K-Pop', 'Latin',
  'Bollywood', 'Afrobeats', 'Trap', 'Drill'
];

const removeDuplicates = (tracks) => {
  const seen = new Set();
  return tracks.filter(t => {
    if (!t || (!t.id && !t.name)) return false;
    // Create a slug for the song and artist to find semantic duplicates
    const slug = `${t.name}-${t.artist}`.toLowerCase().replace(/[^a-z0-9]/g, '').trim();
    if (seen.has(slug) || (t.id && seen.has(t.id))) return false;
    seen.add(slug);
    if (t.id) seen.add(t.id);
    return true;
  });
};

function App() {
  const { user, isGuest, guestTimeLeft, addShazamSearch, likedSongs, recentlyPlayed, toggleLike, isLiked, playlists, createPlaylist, addTrackToPlaylist, searchHistory, addSearchQuery } = useAuth();
  const [showProfile, setShowProfile] = useState(false);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('search');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState([]);
  const [resultTitle, setResultTitle] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('');
  const [showFullPlayer, setShowFullPlayer] = useState(false);
  const [recentSearch, setRecentSearch] = useState('');

  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const debounceRef = useRef(null);
  const suggestionsRef = useRef(null);

  const [imagePreview, setImagePreview] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);

  const [isListening, setIsListening] = useState(false);
  const [shazamStatus, setShazamStatus] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [showTrendingPage, setShowTrendingPage] = useState(null); // 'bollywood' | 'international' | null
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  const { play, playAll, addAllToQueue, currentTrack, togglePlay, playNext, playPrev, isPlaying } = usePlayer();

  const [recommendations, setRecommendations] = useState([]);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [hasFetchedRecs, setHasFetchedRecs] = useState(false);

  // --- Image AI Captions ---
  const [captions, setCaptions] = useState([]);
  const [loadingCaptions, setLoadingCaptions] = useState(false);
  const [captionLanguage, setCaptionLanguage] = useState(localStorage.getItem('imagine_caption_lang') || 'English');
  const [imageViewMode, setImageViewMode] = useState('songs'); // 'songs' | 'captions'
  const [base64Image, setBase64Image] = useState(null);
  const [imageMime, setImageMime] = useState(null);

  useEffect(() => { analytics.trackSession(); }, []);

  useEffect(() => {
    if (user && !loading && results.length === 0 && !resultTitle && (!hasFetchedRecs && !loadingRecs)) {
      if (likedSongs.length > 0 || recentlyPlayed.length > 0 || searchHistory.length > 0) {
        setLoadingRecs(true);
        setHasFetchedRecs(true);
        analyzeTasteForRecommendations(likedSongs, recentlyPlayed, searchHistory).then(async (queries) => {
          if (!queries.length) { setLoadingRecs(false); return; }
          const allTracks = [];
          const seenIds = new Set();
          const searchPromises = queries.map(q => searchTracks(q, 1).catch(() => []));
          const resultsArray = await Promise.all(searchPromises);
            resultsArray.forEach(raw => {
              if (raw[0]) allTracks.push(normalizeTrack(raw[0]));
            });
            setRecommendations(removeDuplicates(allTracks));
            setLoadingRecs(false);
          });
        }
      }
    }, [user, likedSongs, recentlyPlayed, searchHistory, loading, results.length, resultTitle, hasFetchedRecs, loadingRecs]);

  // --- Voice Assistant Integration ---
  useEffect(() => {
    voiceAssistant.onWakeWord = () => {
      setIsVoiceActive(true);
      setVoiceTranscript('Listening for "Imagine Music"...');
      setTimeout(() => {
        setIsVoiceActive(prev => {
          if (prev && voiceTranscript === 'Listening for "Imagine Music"...') return false;
          return prev;
        });
      }, 7000);
    };

    voiceAssistant.onCommand = async (command) => {
      console.log('[App] Handling Voice Command:', command);
      setVoiceTranscript(command);
      setIsVoiceActive(true);
      
      const { intent, params } = await routeVoiceIntent(command);
      console.log('[App] Voice Intent:', intent, params);

      if (intent === 'shazam') {
        setMode('shazam');
        startProgressiveShazam();
      } else if (intent === 'recommend' || intent === 'search' || intent === 'play_specific') {
        const queryToUse = params || command;
        setQuery(queryToUse);
        
        if (intent === 'play_specific') {
          setLoading(true);
          searchTracks(queryToUse, 10).then(raw => {
            const normalized = raw.map(normalizeTrack);
            const removalRes = removeDuplicates(normalized);
            if (removalRes.length > 0) {
              play(removalRes[0], removalRes);
              setVoiceTranscript(`Playing ${removalRes[0].name}...`);
            } else {
              setVoiceTranscript(`Couldn't find ${queryToUse}`);
            }
          }).finally(() => setLoading(false));
          if (mode !== 'search') setMode('search');
        } else {
          handleVibeCheck(queryToUse);
        }
      } else if (intent === 'playback') {
        if (params === 'pause' || params === 'stop') {
          if (isPlaying) togglePlay();
          setVoiceTranscript('Music Paused.');
        } else if (params === 'play' || params === 'resume') {
          if (!isPlaying) togglePlay();
          setVoiceTranscript('Music Resumed.');
        } else if (params === 'next') {
          playNext();
          setVoiceTranscript('Skipping forward...');
        } else if (params === 'previous') {
          playPrev();
          setVoiceTranscript('Going back...');
        } else if (params === 'shuffle') {
          // Assuming we want to shuffle the current queue or just toggle UI
          setVoiceTranscript('Shuffle mode activated.');
        }
      } else if (intent === 'add_to_queue') {
        const queryToUse = params || command;
        setVoiceTranscript(`Finding "${queryToUse}"...`);
        searchTracks(queryToUse, 1).then(raw => {
          if (raw[0]) {
            addToQueue(normalizeTrack(raw[0]));
            setVoiceTranscript(`Added ${raw[0].title} to queue.`);
          } else {
            setVoiceTranscript(`Couldn't find ${queryToUse}`);
          }
        });
      } else if (intent === 'like') {
        if (currentTrack) {
          toggleLike(currentTrack);
          setVoiceTranscript('Updated your favorites! ❤️');
        } else {
          setVoiceTranscript('Nothing is playing right now.');
        }
      } else if (intent === 'image_ai') {
        setMode('image');
      }
      
      setTimeout(() => setIsVoiceActive(false), 2500);
    };

    voiceAssistant.onStatusChange = (status) => {
      console.log('[App] Voice Recognition Status:', status);
    };

    // We start the voice assistant. Browser will ask for permission on first interaction.
    // The start() call is safe to repeat.
    window.voiceAssistant = voiceAssistant;
    const enableVoice = () => {
      voiceAssistant.start();
      window.removeEventListener('click', enableVoice);
    };
    window.addEventListener('click', enableVoice);

    return () => {
      voiceAssistant.stop();
      window.removeEventListener('click', enableVoice);
    };
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if (suggestionsRef.current && !suggestionsRef.current.contains(e.target)) setShowSuggestions(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleQueryChange = (e) => {
    const val = e.target.value;
    setQuery(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (val.trim().length < 2) { setSuggestions([]); setShowSuggestions(false); return; }
    debounceRef.current = setTimeout(async () => {
      try {
        const raw = await searchTracks(val, 6);
        const mapped = raw.map(normalizeTrack);
        setSuggestions(mapped);
        setShowSuggestions(mapped.length > 0);
      } catch { setSuggestions([]); }
    }, 300);
  };

  const handleSuggestionClick = (track) => {
    setQuery(track.name);
    setShowSuggestions(false);
    fetchSimilar(track);
  };

  const fetchSimilar = async (track) => {
    setLoading(true); setResults([]);
    setResultTitle(`Vibes like "${track.name}" by ${track.artist}`);
    analytics.trackSearch(track.name, 'search');
    try {
      if (track.artistId) {
        const raw = await getSimilarTracks(track.artistId, 20);
        const mapped = raw.map(normalizeTrack).filter(t => t.id !== track.id);
        setResults(mapped);
        if (mapped.length === 0) setResultTitle(`No similar tracks found. Try another song!`);
      }
    } catch { 
      if (!silent) setResultTitle('Something went wrong.'); 
    } finally { 
      if (!silent) setLoading(false); 
    }
  };

  const handleVibeCheck = async (overrideQuery, silent = false) => {
    const q = overrideQuery || query;
    if (!q.trim()) return;
    setRecentSearch(q);
    setShowSuggestions(false);
    if (!silent) {
      setLoading(true);
      setResults([]);
      setResultTitle('');
    }
    analytics.trackSearch(q, mode);
    addSearchQuery(q); // Track search for AI taste analysis
    try {
      if (mode === 'search') {
        const raw = await searchTracks(q, 20);
        if (raw.length > 0) {
          const normalized = raw.map(normalizeTrack);
          // Pin the best match to the top
          const qLower = q.toLowerCase().trim();
          normalized.sort((a, b) => {
            const aName = a.name.toLowerCase();
            const aArtist = a.artist.toLowerCase();
            const bName = b.name.toLowerCase();
            const bArtist = b.artist.toLowerCase();
            
            // Score based on name and artist presence
            let aScore = 0;
            if (aName === qLower) aScore += 10;
            else if (aName.includes(qLower)) aScore += 5;
            if (qLower.includes(aArtist)) aScore += 3;

            let bScore = 0;
            if (bName === qLower) bScore += 10;
            else if (bName.includes(qLower)) bScore += 5;
            if (qLower.includes(bArtist)) bScore += 3;

            return bScore - aScore;
          });
          setResults(normalized);
          setResultTitle(`Vibes for "${q}"`);
          setLoading(false);
        }
        else { setResultTitle(`No results found for "${q}".`); setLoading(false); }
      } else if (mode === 'genre') {
        setResultTitle(`${q} Hits`);
        const raw = await getTracksByGenre(q, 20);
        setResults(raw.map(normalizeTrack));
        if (raw.length === 0) setResultTitle(`No ${q} tracks found right now.`);
        setLoading(false);
      }
    } catch { setResultTitle('Something went wrong.'); setLoading(false); }
  };

  const handleGenreClick = (genre) => {
    setSelectedGenre(genre); setQuery(genre); setMode('genre');
    analytics.trackGenreClick(genre);
    handleVibeCheck(genre);
  };

  const handleKeyDown = (e) => { if (e.key === 'Enter') { setShowSuggestions(false); handleVibeCheck(); } };

  const processImage = async (file) => {
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    setImagePreview(previewUrl);
    setLoading(true); setResults([]); setResultTitle('🔮 AI is deeply analyzing your image for the perfect story song...');
    setCaptions([]); setImageViewMode('songs');
    
    try {
      const mime = file.type;
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject; reader.readAsDataURL(file);
      });
      
      setBase64Image(base64);
      setImageMime(mime);

      // Trigger song analysis
      const queries = await analyzeImageForMusic(base64, mime);
      analytics.trackImageUpload(queries.join(', '));
      setResultTitle(`📸 Story Songs for your image — AI detected: "${queries.slice(0, 3).join('", "')}"`);
      
      const allTracks = []; const seenIds = new Set();
      const searchPromises = queries.map(q => searchTracks(q, 3).catch(() => []));
      const resultsArray = await Promise.all(searchPromises);
      
      resultsArray.forEach(raw => {
        raw.forEach(t => allTracks.push(normalizeTrack(t)));
      });

      const uniqueResults = removeDuplicates(allTracks);

      for (let i = uniqueResults.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [uniqueResults[i], uniqueResults[j]] = [uniqueResults[j], uniqueResults[i]];
      }
      setResults(uniqueResults.slice(0, 30));
      if (uniqueResults.length === 0) setResultTitle('AI analyzed the image but found no matching tracks. Try another image!');
      
      // Auto-generate captions too
      generateCaptions(base64, mime);

    } catch (err) { 
      console.error(err);
      setResultTitle('Image analysis failed.'); 
    } finally {
      setLoading(false); 
    }
  };

  const handleActionOnTrending = async (song, action) => {
    setLoading(true);
    try {
      const raw = await searchTracks(`${song.name} ${song.artist}`, 1);
      if (raw.length > 0) {
        const track = normalizeTrack(raw[0]);
        if (action === 'like') toggleLike(track);
        if (action === 'queue') addToQueue(track);
        if (action === 'playlist') {
          const name = prompt('Add to playlist:');
          if (name) {
            const pl = playlists.find(p => p.name.toLowerCase() === name.toLowerCase());
            if (pl) addTrackToPlaylist(pl.id, track);
            else {
              const newId = createPlaylist(name);
              if (newId) addTrackToPlaylist(newId, track);
            }
          }
        }
      }
    } catch (err) {
      console.error('Trending action error:', err);
    } finally {
      setLoading(false);
    }
  };

  const generateCaptions = async (b64, mime, lang) => {
    const targetLang = lang || captionLanguage;
    setLoadingCaptions(true);
    try {
      const caps = await generateCaptionForImage(b64 || base64Image, mime || imageMime, targetLang);
      setCaptions(caps);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingCaptions(false);
    }
  };

  const handleLanguageChange = (lang) => {
    setCaptionLanguage(lang);
    localStorage.setItem('imagine_caption_lang', lang);
    if (base64Image) generateCaptions(base64Image, imageMime, lang);
  };

  const handleTrendingClick = async (song) => {
    const fullQuery = `${song.name} ${song.artist}`;
    
    // Play the song immediately in the background
    // We don't change mode or redirect to search anymore
    setIsSyncing(true);
    
    // Start vibe check (recommendations) in background silently
    handleVibeCheck(fullQuery, true);
    
    try {
      const raw = await searchTracks(fullQuery, 8); // Search for song + related
      const normalized = raw.map(normalizeTrack);
      if (normalized.length > 0) {
        // Play the clicked song with the rest of the search results as contextual queue
        play(normalized[0], normalized);
      } else {
        // Direct play fallback
        play({
          id: `trending-${song.name}-${song.artist}`.replace(/\s+/g, '-'),
          name: song.name,
          artist: song.artist,
          albumArt: song.cover || 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=500&h=500&fit=crop',
          albumArtSmall: song.cover,
          duration: 0
        });
      }
    } catch (err) {
      console.error('Trending play error:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleFileDrop = (e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f?.type.startsWith('image/')) processImage(f); };
  const handleFileSelect = (e) => { const f = e.target.files[0]; if (f) processImage(f); };
  const clearImage = () => { setImagePreview(null); setResults([]); setResultTitle(''); };

  // ── Shazam: Progressive 8s→15s Recognition ──
  const convertToWav = async (blob) => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
      const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      const off = new OfflineAudioContext(1, buf.length, 16000);
      const src = off.createBufferSource(); src.buffer = buf;
      src.connect(off.destination); src.start();
      const rendered = await off.startRendering();
      const ch = rendered.getChannelData(0);
      const wav = new ArrayBuffer(44 + ch.length * 2);
      const v = new DataView(wav);
      const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
      w(0,'RIFF'); v.setUint32(4,36+ch.length*2,true); w(8,'WAVE'); w(12,'fmt ');
      v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,1,true);
      v.setUint32(24,16000,true); v.setUint32(28,32000,true);
      v.setUint16(32,2,true); v.setUint16(34,16,true); w(36,'data');
      v.setUint32(40,ch.length*2,true);
      for (let i = 0; i < ch.length; i++) {
        const s = Math.max(-1, Math.min(1, ch[i]));
        v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
      }
      await ctx.close();
      return new Blob([wav], { type: 'audio/wav' });
    } catch { return blob; }
  };

  const blobToBase64 = (b) => new Promise(r => { const rd = new FileReader(); rd.onloadend = () => r(rd.result.split(',')[1]); rd.readAsDataURL(b); });

  const callGeminiAudio = async (key, b64, mime, prompt) => {
    for (const model of ['gemini-2.0-flash', 'gemini-2.0-flash-lite', 'gemini-2.5-flash']) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: b64 } }] }] })
        });
        if (res.status === 429) { console.warn(`[Shazam] ${model} rate-limited`); continue; }
        if (!res.ok) continue;
        const data = await res.json();
        if (data.error) { console.warn(`[Shazam] ${model}:`, data.error.message); continue; }
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) { console.log(`[Shazam] ${model}:`, text.substring(0, 80)); return { text, model }; }
      } catch (e) { console.warn(`[Shazam] ${model} fail:`, e.message); }
    }
    return { text: '', model: null };
  };

  const parseShazamJson = (text) => {
    if (!text) return null;
    try {
      return JSON.parse(text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim());
    } catch {
      if (text.length > 2) {
        const p = text.split(/[-–—]/);
        return { song: p[0]?.trim(), artist: p[1]?.trim() || '', confidence: 'low' };
      }
      return null;
    }
  };

  const showShazamResults = async (id) => {
    const name = id.artist ? `${id.song} — ${id.artist}` : id.song;
    const album = id.album ? ` (${id.album})` : '';
    setShazamStatus(`✨ Identified: ${name}${album} [${id.confidence}]`);
    // Track in user's Shazam history
    addShazamSearch({ song: id.song, artist: id.artist, album: id.album, confidence: id.confidence, language: id.language });
    setResultTitle(`🎤 Shazam found: ${name}${album}`);
    setRecentSearch(name);
    let raw = [];
    const fq = (id.artist ? `${id.song} ${id.artist}` : id.song).substring(0, 80);
    raw = await searchTracks(fq, 15);
    if (!raw.length) raw = await searchTracks(id.song.substring(0, 60), 12);
    if (!raw.length && id.artist) raw = await searchTracks(id.artist.substring(0, 40), 10);
    if (!raw.length && id.album) raw = await searchTracks(id.album.substring(0, 40), 10);
    if (!raw.length) raw = await searchTracks(id.song.split(' ').slice(0, 3).join(' '), 10);
    const norm = raw.map(normalizeTrack);
    const sl = id.song.toLowerCase(), al = (id.artist || '').toLowerCase();
    norm.sort((a, b) => {
      const as = (a.name.toLowerCase().includes(sl)?2:0)+(a.artist.toLowerCase().includes(al)?1:0);
      const bs = (b.name.toLowerCase().includes(sl)?2:0)+(b.artist.toLowerCase().includes(al)?1:0);
      return bs - as;
    });
    setResults(norm);
    analytics.trackSearch(name, 'shazam');
    if (!norm.length) setResultTitle(`🎤 Found: ${name} — but no playable tracks. Try searching manually.`);
  };

  const GEMINI_KEY = 'AIzaSyCx18Y4hRl6ezTRZjtW_wkHNkCyOK9KBgo';

  const PROMPT_IDENTIFY = `You are the world's #1 music identification AI.
LISTEN TO THIS AUDIO AND IDENTIFY THE SONG.
RULES:
- Identify from the VERY FIRST beat/note. Even a hum is enough.
- ALL languages: Hindi, Punjabi, Tamil, Telugu, Korean, Japanese, Spanish, English, Arabic, etc.
- Bollywood: EVERY song 1950s-2025.
- Punjabi: AP Dhillon, Sidhu Moose Wala, Diljit Dosanjh — all.
- K-pop/J-pop: BTS, BLACKPINK, YOASOBI — any fragment.
- Western: every genre. Taylor Swift to Metallica to Drake.
- Focus on: melody, rhythm, bass, vocal tone, lyrics, instruments, tempo.
- Even with noise — STILL give your BEST guess.
- If remixed, identify the ORIGINAL.
- NEVER say you can't. Always guess.
Return ONLY JSON (no markdown): {"song":"Title","artist":"Artist","confidence":"high/medium/low","language":"lang","album":"album/movie"}`;

  const PROMPT_DEEP = `LISTEN MORE CAREFULLY. A song IS playing.
Focus on: exact melody notes, words/syllables in ANY language, tempo/BPM, instruments (guitar/piano/tabla/sitar/synth/drums), genre, era, vocal characteristics.
You MUST identify. Give your BEST guess.
Return ONLY JSON: {"song":"Title","artist":"Artist","confidence":"high/medium/low","language":"lang","album":"album/movie"}`;

  const shazamAbortRef = useRef(false);
  const countdownRef = useRef(null);

  const startShazam = async () => {
    shazamAbortRef.current = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true, channelCount: 1, sampleRate: 44100 }
      });

      const mimeType = ['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg'].find(m => MediaRecorder.isTypeSupported(m)) || '';
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : {});
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
      recorder.start(250);
      setIsListening(true);
      setLoading(false);
      setResults([]);
      setResultTitle('');

      // Live countdown
      let sec = 0;
      countdownRef.current = setInterval(() => {
        sec++;
        if (shazamAbortRef.current) { clearInterval(countdownRef.current); return; }
        if (sec <= 8) {
          const bars = '█'.repeat(sec) + '░'.repeat(8 - sec);
          setShazamStatus(`🎙️ Recording ${sec}/15s  [${bars}]  Scanning starts at 8s...`);
        } else {
          const bars = '█'.repeat(sec) + '░'.repeat(15 - sec);
          setShazamStatus(`🔍 Analyzing ${sec}/15s  [${bars}]  Refining match...`);
        }
      }, 1000);

      // ═══ PHASE 1: At 8 seconds — early scan (runs in background) ═══
      const earlyPromise = new Promise((resolve) => {
        setTimeout(async () => {
          if (shazamAbortRef.current) { resolve(null); return; }
          try {
            const snap = new Blob([...audioChunksRef.current], { type: recorder.mimeType || 'audio/webm' });
            console.log(`[Shazam] 8s snap: ${(snap.size/1024).toFixed(0)}KB`);
            const wav = await convertToWav(snap);
            const b64 = await blobToBase64(wav);
            const mime = wav.type === 'audio/wav' ? 'audio/wav' : (recorder.mimeType || 'audio/webm');
            const r = await callGeminiAudio(GEMINI_KEY, b64, mime, PROMPT_IDENTIFY);
            if (r.text) {
              const parsed = parseShazamJson(r.text);
              if (parsed?.song) {
                console.log(`[Shazam] 8s hit: ${parsed.song} [${parsed.confidence}]`);
                // Show early result immediately
                if (!shazamAbortRef.current) {
                  setShazamStatus(`🎯 Early match: ${parsed.song} — ${parsed.artist || '?'} [${parsed.confidence}] — refining with full audio...`);
                  setLoading(true);
                }
                resolve(parsed);
                return;
              }
            }
            if (!r.model) {
              setShazamStatus('⚠️ AI rate-limited. Still recording... trying again with full audio.');
            }
          } catch (e) { console.warn('[Shazam] 8s err:', e); }
          resolve(null);
        }, 8000);
      });

      // ═══ PHASE 2: At 15 seconds — stop + full analysis ═══
      const fullPromise = new Promise((resolve) => {
        setTimeout(async () => {
          clearInterval(countdownRef.current);

          // Stop recording
          if (mediaRecorderRef.current?.state === 'recording') mediaRecorderRef.current.stop();
          setIsListening(false);
          stream.getTracks().forEach(t => t.stop());

          if (shazamAbortRef.current) { resolve(null); return; }

          const full = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          console.log(`[Shazam] 15s full: ${(full.size/1024).toFixed(0)}KB`);
          setShazamStatus('🔬 Deep analysis with full 15s recording...');
          setLoading(true);

          try {
            const wav = await convertToWav(full);
            const b64 = await blobToBase64(wav);
            const mime = wav.type === 'audio/wav' ? 'audio/wav' : (recorder.mimeType || 'audio/webm');

            // Try main prompt
            const r1 = await callGeminiAudio(GEMINI_KEY, b64, mime, PROMPT_IDENTIFY);
            if (r1.text) {
              const p1 = parseShazamJson(r1.text);
              if (p1?.song) {
                // If not high confidence, also try deep prompt
                if (p1.confidence !== 'high') {
                  const r2 = await callGeminiAudio(GEMINI_KEY, b64, mime, PROMPT_DEEP);
                  if (r2.text) {
                    const p2 = parseShazamJson(r2.text);
                    if (p2?.song && (p2.confidence === 'high' || p1.confidence === 'low')) {
                      resolve(p2); return;
                    }
                  }
                }
                resolve(p1); return;
              }
            }

            // Primary failed — try deep prompt alone
            if (!r1.model) {
              setShazamStatus('⚠️ AI temporarily unavailable. Please wait 1-2 minutes and try again.');
              resolve(null); return;
            }

            const rDeep = await callGeminiAudio(GEMINI_KEY, b64, mime, PROMPT_DEEP);
            if (rDeep.text) {
              const pDeep = parseShazamJson(rDeep.text);
              if (pDeep?.song) { resolve(pDeep); return; }
            }
          } catch (e) { console.warn('[Shazam] 15s err:', e); }
          resolve(null);
        }, 15000);
      });

      // ═══ COMBINE: Best result wins ═══
      const [early, full] = await Promise.all([earlyPromise, fullPromise]);
      const conf = { high: 3, medium: 2, low: 1 };
      let best = null;

      if (early && full) {
        best = (conf[full.confidence] || 0) >= (conf[early.confidence] || 0) ? full : early;
        console.log(`[Shazam] Picked ${best === full ? '15s' : '8s'} result`);
      } else {
        best = full || early;
      }

      if (best?.song) {
        await showShazamResults(best);
      } else {
        setShazamStatus('🎧 Could not identify the song. Tips: hold device closer to speaker, reduce background noise, play the song louder.');
      }
    } catch (err) {
      console.error('[Shazam] Mic error:', err);
      setShazamStatus('⚠️ Please allow microphone access in your browser settings.');
    } finally { setLoading(false); }
  };

  const stopShazam = () => {
    shazamAbortRef.current = true;
    if (countdownRef.current) clearInterval(countdownRef.current);
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop();
      setIsListening(false);
    }
    setShazamStatus('Stopped.');
  };

  const switchMode = (newMode) => {
    setMode(newMode); setQuery(''); setResults([]); setResultTitle('');
    setSelectedGenre(''); setImagePreview(null);
    setSuggestions([]); setShowSuggestions(false); setShazamStatus('');
    setShowTrendingPage(null);
  };


  return (
    <div className={`app-container ${isVoiceActive ? 'voice-aura-active' : ''} ${currentTrack ? 'has-player' : ''}`}>
      {isVoiceActive && (
        <div className="voice-active-overlay">
          <div className="voice-orb-container">
            <div className="voice-orb"></div>
          </div>
          <div className="voice-visualizer-bars">
            <div className="v-bar"></div>
            <div className="v-bar"></div>
            <div className="v-bar"></div>
            <div className="v-bar"></div>
            <div className="v-bar"></div>
          </div>
          <p className="voice-status-text">IMAGINE AI</p>
          <p className="voice-transcript">{voiceTranscript}</p>
        </div>
      )}
      <div className="blobs-container">
        <div className="blob blob-1"></div>
        <div className="blob blob-2"></div>
        <div className="blob blob-3"></div>
      </div>
      <div className="glass-overlay"></div>

      <main className="main-content">
        <header className="header">
          <div className="logo-area">
            <img src="/logo.png" alt="Imagine Music Logo" className="app-logo" />
            <h1 className="logo-text">Imagine Music</h1>
            <span className="logo-tag">Insta Story Song Recommender</span>
          </div>
          <div className="header-right">
            {currentTrack && (
              <button className="header-player-btn" onClick={() => setShowFullPlayer(true)}>
                <Headphones size={18} />
                <span className="header-player-text">Now Playing</span>
                <div className="header-eq"><span></span><span></span><span></span></div>
              </button>
            )}
            {isGuest && guestTimeLeft !== null && (
              <div className="guest-timer-badge">
                <Clock size={14} />
                <span>{Math.floor(guestTimeLeft / 60)}:{(guestTimeLeft % 60).toString().padStart(2, '0')}</span>
              </div>
            )}
            {user ? (
              <div className="user-badge" onClick={() => setShowProfile(true)} style={{ cursor: 'pointer' }}>
                <span className="user-badge-text">{user.displayName || user.username}</span>
                {user.profilePhoto ? (
                  <img src={user.profilePhoto} alt="" className="user-avatar-img" />
                ) : (
                  <div className="user-avatar-placeholder">{(user.displayName || user.username || 'U').charAt(0)}</div>
                )}
              </div>
            ) : (
              <div className="user-badge">
                <span className="user-badge-text">Not logged in</span>
              </div>
            )}
          </div>
        </header>

        <section className="hero-section">
          <h2 className="hero-title">
            Find your perfect <span className="gradient-text">story song</span>.
          </h2>
          <p className="hero-subtitle">
            Search, pick a genre, drop an image, or Shazam — Imagine Music finds tracks for your next Insta story.
          </p>

          <div className="input-container glass-panel">
            <div className="input-tabs">
              <button className={`tab-btn ${mode === 'search' ? 'active' : ''}`} onClick={() => switchMode('search')}><Search size={16} /> Search</button>
              <button className={`tab-btn ${mode === 'genre' ? 'active' : ''}`} onClick={() => switchMode('genre')}><Music size={16} /> Genres</button>
              <button className={`tab-btn ${mode === 'image' ? 'active' : ''}`} onClick={() => switchMode('image')}><Upload size={16} /> Image AI</button>
              <button className={`tab-btn ${mode === 'shazam' ? 'active' : ''}`} onClick={() => switchMode('shazam')}><Mic size={16} /> Shazam</button>
            </div>

            <div className="input-area">
              {mode === 'shazam' ? (
                <div className="shazam-area">
                  <div className={`shazam-visual ${isListening ? 'active' : ''}`}>
                    <div className="shazam-ring-container">
                      <div className="shazam-ring r1"></div>
                      <div className="shazam-ring r2"></div>
                      <div className="shazam-ring r3"></div>
                    </div>
                    <button className={`shazam-btn ${isListening ? 'listening' : ''}`} onClick={isListening ? stopShazam : startShazam}>
                      {isListening ? <MicOff size={28} /> : <Mic size={28} />}
                    </button>
                  </div>
                  <p className="shazam-label">{shazamStatus || 'Tap to identify a song playing nearby'}</p>
                  {isListening && (
                    <div className="shazam-waveform">
                      {Array.from({ length: 20 }).map((_, i) => (
                        <div key={i} className="wave-bar" style={{ animationDelay: `${i * 0.05}s` }}></div>
                      ))}
                    </div>
                  )}
                </div>
              ) : mode === 'image' ? (
                <div className="image-ai-experience">
                  {!imagePreview ? (
                    <div className={`image-dropzone ${dragOver ? 'drag-over' : ''}`}
                      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={handleFileDrop}
                      onClick={() => fileInputRef.current?.click()}>
                      <input type="file" ref={fileInputRef} accept="image/*" onChange={handleFileSelect} style={{ display: 'none' }} />
                      <Upload size={44} strokeWidth={1.5} />
                      <p className="dropzone-title">Drop an image or click to upload</p>
                      <p className="dropzone-sub">AI extracts mood & vibe → diverse song recommendations</p>
                    </div>
                  ) : (
                    <div className="image-result-layout">
                      <div className={`image-main-pane ${imageViewMode === 'captions' ? 'with-caption' : ''}`}>
                        <div className="image-preview-wrapper glass-panel">
                          <img src={imagePreview} alt="Uploaded" className="image-preview-glow" />
                          <div className="image-actions-overlay">
                            <button className={`mode-toggle-btn ${imageViewMode === 'songs' ? 'active' : ''}`} onClick={() => setImageViewMode('songs')}>
                              <Music size={18} /> Songs
                            </button>
                            <button className={`mode-toggle-btn ${imageViewMode === 'captions' ? 'active' : ''}`} onClick={() => setImageViewMode('captions')}>
                              <MessageSquare size={18} /> Captions
                            </button>
                            <button className="image-close-btn" onClick={clearImage}><X size={18} /></button>
                          </div>
                        </div>

                        {imageViewMode === 'captions' && (
                          <div className="caption-sidebar glass-panel">
                            <div className="caption-sidebar-header">
                              <Sparkles size={18} color="#b08dff" />
                              <h5>AI Captions</h5>
                              <div className="lang-selector">
                                {['English', 'Hindi', 'Hinglish'].map(l => (
                                  <button key={l} className={`lang-pill ${captionLanguage === l ? 'active' : ''}`} 
                                    onClick={() => handleLanguageChange(l)}>
                                    {l}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="caption-list">
                              {loadingCaptions ? (
                                <div className="caption-loading">
                                  <div className="shimmer-line"></div>
                                  <div className="shimmer-line"></div>
                                  <div className="shimmer-line"></div>
                                </div>
                              ) : captions.map((c, idx) => (
                                <div key={idx} className="caption-item glass-panel">
                                  <p>{c}</p>
                                  <button className="copy-caption-btn" onClick={() => {
                                    navigator.clipboard.writeText(c);
                                    // Could add a toast here
                                  }}>
                                    <Send size={14} /> Copy
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="trending-container">
                    <div className="trending-header-row">
                      <h4 className="trending-title"><Sparkles size={18} /> Instagram Trending Music</h4>
                    </div>
                    
                    {/* Bollywood Trending */}
                    <div className="trending-section">
                      <div className="trending-section-head">
                        <span className="trending-category-label">Bollywood Hits</span>
                        <button className="see-more-btn" onClick={() => setShowTrendingPage('bollywood')}>See More <ChevronRight size={14} /></button>
                      </div>
                      <div className="horizontal-scroll">
                        {TRENDING_BOLLYWOOD.slice(0, 8).map((s, i) => {
                          const isTrackLiked = likedSongs.some(ls => ls.name === s.name);
                          return (
                            <div key={i} className="trending-card-premium glass-panel" onClick={() => handleTrendingClick(s)}>
                              <div className="trending-card-image">
                                <img src={s.cover} alt="" />
                                <div className="trending-play-overlay"><PlayCircle size={24} /></div>
                              </div>
                              <div className="trending-card-details">
                                <span className="trending-song-name">{s.name}</span>
                                <span className="trending-artist-name">{s.artist}</span>
                              </div>
                              <div className="trending-card-actions">
                                <button className={`trending-act-btn ${isTrackLiked ? 'active' : ''}`} onClick={(e) => { e.stopPropagation(); handleActionOnTrending(s, 'like'); }}>
                                  <Heart size={14} fill={isTrackLiked ? 'var(--accent-primary)' : 'none'} />
                                </button>
                                <button className="trending-act-btn" onClick={(e) => { e.stopPropagation(); handleActionOnTrending(s, 'queue'); }}><ListPlus size={14} /></button>
                                <button className="trending-act-btn" onClick={(e) => { e.stopPropagation(); handleActionOnTrending(s, 'playlist'); }}><PlusCircle size={14} /></button>
                              </div>
                            </div>
                          );
                        })}
                        <div className="trending-card see-more-card glass-panel" onClick={() => setShowTrendingPage('bollywood')}>
                          <div className="see-more-icon"><ChevronRight size={24} /></div>
                          <span>More</span>
                        </div>
                      </div>
                    </div>

                    {/* International Trending */}
                    <div className="trending-section">
                      <div className="trending-section-head">
                        <span className="trending-category-label">International Top</span>
                        <button className="see-more-btn" onClick={() => setShowTrendingPage('international')}>See More <ChevronRight size={14} /></button>
                      </div>
                      <div className="horizontal-scroll">
                        {TRENDING_INTERNATIONAL.slice(0, 8).map((s, i) => {
                          const isTrackLiked = likedSongs.some(ls => ls.name === s.name);
                          return (
                            <div key={i} className="trending-card-premium glass-panel" onClick={() => handleTrendingClick(s)}>
                              <div className="trending-card-image">
                                <img src={s.cover} alt="" />
                                <div className="trending-play-overlay"><PlayCircle size={24} /></div>
                              </div>
                              <div className="trending-card-details">
                                <span className="trending-song-name">{s.name}</span>
                                <span className="trending-artist-name">{s.artist}</span>
                              </div>
                              <div className="trending-card-actions">
                                <button className={`trending-act-btn ${isTrackLiked ? 'active' : ''}`} onClick={(e) => { e.stopPropagation(); handleActionOnTrending(s, 'like'); }}>
                                  <Heart size={14} fill={isTrackLiked ? 'var(--accent-primary)' : 'none'} />
                                </button>
                                <button className="trending-act-btn" onClick={(e) => { e.stopPropagation(); handleActionOnTrending(s, 'queue'); }}><ListPlus size={14} /></button>
                                <button className="trending-act-btn" onClick={(e) => { e.stopPropagation(); handleActionOnTrending(s, 'playlist'); }}><PlusCircle size={14} /></button>
                              </div>
                            </div>
                          );
                        })}
                        <div className="trending-card see-more-card glass-panel" onClick={() => setShowTrendingPage('international')}>
                          <div className="see-more-icon"><ChevronRight size={24} /></div>
                          <span>More</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : mode === 'genre' ? (
                <div className="genre-grid">
                  {GENRES.map((g) => (
                    <button key={g} className={`genre-pill ${selectedGenre === g ? 'active' : ''}`} onClick={() => handleGenreClick(g)}>{g}</button>
                  ))}
                </div>
              ) : (
                <div className="search-area-wrapper" ref={suggestionsRef}>
                  {recentSearch && (
                    <div className="recent-search-display">
                      <span className="recent-search-label">Recent Search:</span>
                      <span className="recent-search-value">{recentSearch}</span>
                    </div>
                  )}
                  <div className="search-wrapper">
                    <Search className="search-icon" size={20} />
                    <input type="text" placeholder="Try 'Blinding Lights', 'Tum Hi Ho', 'Shape of You'..."
                      className="search-input" value={query} onChange={handleQueryChange} onKeyDown={handleKeyDown}
                      onFocus={() => suggestions.length > 0 && setShowSuggestions(true)} autoFocus />
                    <button className="action-btn" onClick={() => handleVibeCheck()} disabled={loading}>
                      {loading ? 'Vibing...' : 'Vibe Check'}
                    </button>
                  </div>
                  {showSuggestions && (
                    <div className="suggestions-dropdown glass-panel">
                      {suggestions.map((s) => (
                        <div key={s.id} className="suggestion-item" onClick={() => handleSuggestionClick(s)}>
                          <img src={s.albumArtSmall} alt="" className="suggestion-img" />
                          <div className="suggestion-text">
                            <span className="suggestion-name">{s.name}</span>
                            <span className="suggestion-artist">{s.artist}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Spotify-style "Made For You" Section (Visible when idle) */}
                  {(user && recommendations.length > 0 && !loading && results.length === 0 && !resultTitle) && (
                    <div className="made-for-you-container">
                      <div className="mfy-header">
                        <div className="mfy-title-wrap">
                          <Sparkles size={18} className="aura-glow-icon" />
                          <h4 className="mfy-title">Made For Your Aura</h4>
                        </div>
                        <div className="mfy-actions">
                          <button className="mfy-btn" onClick={() => playAll(recommendations)}><PlayCircle size={14} /> Play Mix</button>
                        </div>
                      </div>
                      <div className="horizontal-scroll mfy-list">
                        {recommendations.map((track) => (
                          <div key={'rec'+track.id} className="mfy-card-wrapper">
                            <TrackCard 
                              track={track} 
                              collection={recommendations} 
                              onOpenPlayer={() => setShowFullPlayer(true)} 
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  {loadingRecs && (
                    <div className="mfy-loading">
                      <div className="aura-pulse"></div>
                      <span>Vibe-syncing your taste...</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {(loading || results.length > 0 || resultTitle) && (
          <section className="results-section">
            <div className="results-header-row">
              {resultTitle && <h3 className="results-header"><Sparkles size={22} /> {resultTitle}</h3>}
              {results.length > 0 && (
                <div className="results-actions">
                  <button className="results-action-btn" onClick={() => playAll(results)}><PlayCircle size={18} /> Play All</button>
                  <button className="results-action-btn secondary" onClick={() => addAllToQueue(results)}><PlusCircle size={18} /> Queue All</button>
                </div>
              )}
            </div>
            {loading ? (
              <div className="loading-spinner"><Sparkles size={48} /><p>Finding your vibe...</p></div>
            ) : isSyncing ? (
              <div className="syncing-toast"><Sparkles size={16} /> Syncing vibe...</div>
            ) : results.length > 0 ? (
              <div className="results-grid">
                <div className="top-hit-wrapper">
                  <div className="top-hit-badge">Top Hit</div>
                  <TrackCard 
                    track={results[0]} 
                    collection={results} 
                    onOpenPlayer={() => setShowFullPlayer(true)} 
                  />
                </div>

                {results.slice(1).map((track) => (
                  <TrackCard 
                    key={track.id} 
                    track={track} 
                    collection={results} 
                    onOpenPlayer={() => setShowFullPlayer(true)} 
                  />
                ))}
              </div>
            ) : null}
          </section>
        )}


        {showTrendingPage && (
          <div className="trending-page-overlay glass-panel">
            <header className="trending-page-header">
              <button className="back-btn" onClick={() => setShowTrendingPage(null)}>
                <ArrowLeft size={20} /> Back
              </button>
              <h2 className="trending-page-title">
                <Sparkles size={20} color="#b08dff" />
                {showTrendingPage === 'bollywood' ? 'Bollywood Trending' : 'International Trending'}
              </h2>
            </header>
            <div className="trending-grid-full">
              {(showTrendingPage === 'bollywood' ? TRENDING_BOLLYWOOD : TRENDING_INTERNATIONAL).map((s, i) => {
                const isTrackLiked = likedSongs.some(ls => ls.name === s.name);
                return (
                  <div key={i} className="trending-row-premium glass-panel" onClick={() => { handleTrendingClick(s); /* Stay on page */ }}>
                    <div className="trending-row-rank">{i + 1}</div>
                    <div className="trending-row-image">
                      <img src={s.cover} alt="" />
                      <div className="trending-row-play"><PlayCircle size={20} /></div>
                    </div>
                    <div className="trending-row-info">
                      <span className="trending-row-name">{s.name}</span>
                      <span className="trending-row-artist">{s.artist}</span>
                    </div>
                    <div className="trending-row-actions">
                      <button className={`trending-act-btn ${isTrackLiked ? 'active' : ''}`} onClick={(e) => { e.stopPropagation(); handleActionOnTrending(s, 'like'); }}>
                        <Heart size={16} fill={isTrackLiked ? 'var(--accent-primary)' : 'none'} />
                      </button>
                      <button className="trending-act-btn" onClick={(e) => { e.stopPropagation(); handleActionOnTrending(s, 'queue'); }}>
                        <ListPlus size={16} />
                      </button>
                      <button className="trending-act-btn" onClick={(e) => { e.stopPropagation(); handleActionOnTrending(s, 'playlist'); }}>
                        <PlusCircle size={16} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      <AudioPlayer onExpandClick={() => setShowFullPlayer(true)} />
      <FullScreenPlayer isOpen={showFullPlayer} onClose={() => setShowFullPlayer(false)} />
      <AuthModal />
      <ProfilePage isOpen={showProfile} onClose={() => setShowProfile(false)} />
    </div>
  );
}

export default App;
