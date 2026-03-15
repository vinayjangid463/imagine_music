import React, { useState, useRef, useEffect } from 'react';
import { Search, Upload, Music, Sparkles, X, Mic, MicOff, PlayCircle, PlusCircle, Headphones, Clock, Heart, ListPlus, ChevronRight, MessageSquare, Send, ArrowLeft, User } from 'lucide-react';
import { searchTracks, getTracksByGenre, getSimilarTracks, normalizeTrack } from './services/deezer';
import { analyzeImageForMusic, analyzeTasteForRecommendations, routeVoiceIntent, getVibeMatchesForTrack, generateCaptionForImage } from './services/ai';
import { analytics } from './services/analytics';
import { usePlayer } from './context/PlayerContext';
import { useAuth } from './context/AuthContext';
import TrackCard from './components/TrackCard';
import AudioPlayer from './components/AudioPlayer';
import FullScreenPlayer from './components/FullScreenPlayer';
import AuthModal from './components/AuthModal';
import ProfilePage from './components/ProfilePage';
import VoiceOverlay, { FloatingMicButton } from './components/VoiceOverlay';
import ShazamSection from './components/ShazamSection';
import ImageAISection from './components/ImageAISection';
import TrendingSection, { TrendingFullPage } from './components/TrendingSection';
import { TRENDING_BOLLYWOOD, TRENDING_INTERNATIONAL } from './services/trending';
import { voiceAssistant } from './services/voiceAssistant';
import { identifyWithShazam } from './services/shazam';
import Toast from './components/Toast';
import './index.css';

const GENRES = [
  'Pop', 'Hip-Hop', 'Lo-Fi', 'Indie', 'Rock', 'Jazz',
  'Electronic', 'R&B', 'Synthwave', 'Classical', 'Metal', 'Country',
  'Punk', 'Soul', 'Reggae', 'Ambient', 'K-Pop', 'Latin',
  'Bollywood', 'Afrobeats', 'Trap', 'Drill'
];

const getCleanTitle = (name) => {
  if (!name) return "";
  return name.toLowerCase()
    .split('(')[0].split('-')[0].split('feat')[0].split('ft.')[0].split('with')[0]
    .replace(/\b(remix|dance mix|mix|acoustic|sped up|slowed|reverb|cover|live|version|edit|video|official|lyrics|instrumental|karaoke|tribute|rendition|vocal|piano|strings|orchestra|quartet|jazz|lofi|lullaby|punjabi|hindi|bengali|tamil|telugu|kannada|malayalam|marathi|gujarati|bhojpuri|original|soundtrack|from the|main|full)\b/gi, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
};

const removeDuplicates = (tracks, maxPerArtist = 3, strictName = false) => {
  const seen = new Set();
  const semanticSeen = new Set();
  const artistCounts = {};

  return tracks.filter(t => {
    if (!t || (!t.id && !t.name)) return false;
    
    // 1. Exact ID check
    if (t.id && seen.has(t.id)) return false;
    
    // 2. Semantic Slug
    const cleanName = getCleanTitle(t.name);
    const artistSlug = (t.artist || "").toLowerCase().replace(/[^a-z0-9]/g, '').trim();
    
    // If strictName is true, we ONLY care about the song name uniqueness (ignoring artist)
    const semanticSlug = strictName ? cleanName : `${cleanName}-${artistSlug}`;
    
    if (semanticSeen.has(semanticSlug)) return false;

    // 3. Artist Diversity Check
    const count = artistCounts[artistSlug] || 0;
    if (maxPerArtist && count >= maxPerArtist) return false;

    if (t.id) seen.add(t.id);
    semanticSeen.add(semanticSlug);
    artistCounts[artistSlug] = count + 1;
    return true;
  });
};

/** Neural Priority Sorting Helper */
const sortNeuralPriority = (tracks, query) => {
  const qLower = query.toLowerCase().trim();
  const qClean = qLower.replace(/[^a-z0-9]/g, '');
  const SUPERSTARS = ['the weeknd', 'pritam', 'arijit singh', 'justin bieber', 'drake', 'taylor swift', 'ed sheeran', 'post malone', 'dua lipa', 'badshah', 'diljit dosanjh', 'shreya ghoshal', 'vishal mishra', 'sidhu moose wala', 'yo yo honey singh', 'ariana grande', 'bruno mars', 'ar rahman', 'anirudh ravichander'];
  const COVER_INDICATORS = ['piano', 'lofi', 'lullaby', 'cover', 'instrumental', 'karaoke', 'trio', 'smooth jazz', 'fruits music', 'rockabye', 'relaxing', 'quartet', 'string', 'orchestra', 'tribute', 'rendition', 'vocal', 'jazz all stars', 'vitamin', 'pop hits'];

  return tracks.sort((a, b) => {
    const aName = a.name.toLowerCase();
    const bName = b.name.toLowerCase();
    const aArtist = a.artist.toLowerCase();
    const bArtist = b.artist.toLowerCase();
    
    let aScore = 0;
    let bScore = 0;

    // 1. Semantic Title Match (Handles "Starboy feat. Daft Punk" vs "Starboy")
    const aClean = getCleanTitle(aName);
    const bClean = getCleanTitle(bName);
    if (aClean === qClean) aScore += 500;
    if (bClean === qClean) bScore += 500;

    // 1b. Bonus for shorter (original) title if both match cleans
    if (aClean === qClean && aName.length <= bName.length) aScore += 50;
    if (bClean === qClean && bName.length <= aName.length) bScore += 50;

    // 2. Superstar Boost
    const cleanAArtist = aArtist.replace(/[^a-z]/g, '');
    const cleanBArtist = bArtist.replace(/[^a-z]/g, '');
    if (SUPERSTARS.some(s => cleanAArtist.includes(s.replace(/[^a-z]/g, '')))) aScore += 200;
    if (SUPERSTARS.some(s => cleanBArtist.includes(s.replace(/[^a-z]/g, '')))) bScore += 200;

    // 3. Cover Penalty
    if (COVER_INDICATORS.some(c => aArtist.includes(c) || aName.includes(c))) aScore -= 1000;
    if (COVER_INDICATORS.some(c => bArtist.includes(c) || bName.includes(c))) bScore -= 1000;

    // 4. "Original" vs "Remix" Check
    const aIsRemix = /remix|acoustic|live|edit|slowed|sped up|reverb/i.test(a.name);
    const bIsRemix = /remix|acoustic|live|edit|slowed|sped up|reverb/i.test(b.name);
    if (!aIsRemix) aScore += 50;
    if (!bIsRemix) bScore += 50;

    // 5. Keyword inclusion
    if (aName.includes(qLower) || aArtist.includes(qLower)) aScore += 20;
    if (bName.includes(qLower) || bArtist.includes(qLower)) bScore += 20;

    return bScore - aScore;
  });
};

function App() {
  const { user, isGuest, guestTimeLeft, addShazamSearch, likedSongs, recentlyPlayed, toggleLike, isLiked, playlists, createPlaylist, addTrackToPlaylist, searchHistory, addSearchQuery, setShowAuthModal } = useAuth();
  const [showProfile, setShowProfile] = useState(false);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('search');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState([]);
  const [searchResults, setSearchResults] = useState([]); // Section 1: Direct search matches
  const [vibeResults, setVibeResults] = useState([]);     // Section 2: Songs Like This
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
  const [showTrendingPage, setShowTrendingPage] = useState(null); // 'bollywood' | 'international' | null
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceStatus, setVoiceStatus] = useState('listening'); // 'listening' | 'thinking' | 'executing'
  const [isSyncing, setIsSyncing] = useState(false); // Bug fix: was missing — called but never declared
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  const { play, playAll, addAllToQueue, addToQueue, currentTrack, togglePlay, playNext, playPrev, isPlaying, toggleShuffle, toggleRepeat } = usePlayer();
  const playingRef = useRef(isPlaying);
  useEffect(() => { playingRef.current = isPlaying; }, [isPlaying]);
  const transcriptRef = useRef(voiceTranscript);
  useEffect(() => { transcriptRef.current = voiceTranscript; }, [voiceTranscript]);

  const [recommendations, setRecommendations] = useState([]);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [recsBatchId, setRecsBatchId] = useState(0); // Used to trigger re-fetches
  const [toasts, setToasts] = useState([]);
  const [aiLimitedMode, setAiLimitedMode] = useState(false);

  // --- Image AI Captions ---
  const [captions, setCaptions] = useState([]);
  const [loadingCaptions, setLoadingCaptions] = useState(false);
  const [captionLanguage, setCaptionLanguage] = useState(localStorage.getItem('imagine_caption_lang') || 'English');
  const [imageViewMode, setImageViewMode] = useState('songs'); // 'songs' | 'captions'
  const [base64Image, setBase64Image] = useState(null);
  const [imageMime, setImageMime] = useState(null);

  useEffect(() => { analytics.trackSession(); }, []);

  const addToast = (message, type = 'success', color) => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type, color }]);
  };

  // --- Keyboard Shortcuts ---
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      // Don't trigger if user is typing in the search bar or input fields
      if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) {
        return;
      }
      
      if (e.key === 'ArrowRight' || e.key === '>') {
        playNext();
      } else if (e.key === 'ArrowLeft' || e.key === '<') {
        playPrev();
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [playNext, playPrev]);

  useEffect(() => {
    // Recommendations logic: Trigger on interaction signals or manual refresh
    if (user && !loading && (likedSongs.length > 0 || recentlyPlayed.length > 0 || searchHistory.length > 0)) {
      // We only fetch if recommendations are empty or we want to force an update (recsBatchId)
      if (recommendations.length === 0 || recsBatchId > 0) {
        setLoadingRecs(true);
        analyzeTasteForRecommendations(likedSongs, recentlyPlayed, searchHistory).then(async (queries) => {
          if (!queries.length) { setLoadingRecs(false); return; }
          const allTracks = [];
          // Fetch 2 candidate tracks per AI query for better diversity
          const searchPromises = queries.map(q => searchTracks(q, 2).catch(() => []));
          const resultsArray = await Promise.all(searchPromises);
          resultsArray.forEach(raw => {
            raw.forEach(track => {
              if (track) allTracks.push(normalizeTrack(track));
            });
          });
          // Apply semantic deduplication and limit to max 2 tracks per artist for a balanced feed
          setRecommendations(removeDuplicates(allTracks, 2));
          setLoadingRecs(false);
          setRecsBatchId(0); // Reset after fetch
        });
      }
    }
  }, [user, likedSongs.length, recentlyPlayed.length, searchHistory.length, loading, recsBatchId]);

  // --- Refs for latest values (avoids stale closures in voice callbacks) ---
  const currentTrackRef = useRef(currentTrack);
  const likedSongsRef = useRef(likedSongs);
  const modeRef = useRef(mode);
  useEffect(() => { currentTrackRef.current = currentTrack; }, [currentTrack]);
  useEffect(() => { likedSongsRef.current = likedSongs; }, [likedSongs]);
  useEffect(() => { modeRef.current = mode; }, [mode]);

  // --- Voice Assistant Integration (runs once, uses refs for latest state) ---
  useEffect(() => {
    voiceAssistant.onTranscript = (text) => setVoiceTranscript(text);
    voiceAssistant.onStatusUpdate = (s) => setVoiceStatus(s);

    voiceAssistant.onWakeWord = () => {
      setIsVoiceActive(true);
      setVoiceStatus('listening');
      setVoiceTranscript('');
      window.speechSynthesis?.cancel();
    };

    voiceAssistant.onCommand = async (command) => {
      setVoiceStatus('executing');
      console.log('[App] Handling Voice Command:', command);
      
      const displayCommand = command
        .replace(/imagine\s*music/i, '')
        .replace(/imagine\s*news/i, '')
        .replace(/imagine/i, '')
        .replace(/music/i, '')
        .replace(/search\s*for/i, '')
        .trim();
      
      setVoiceTranscript(`Imagine Voice: ${displayCommand || command}`);
      setIsVoiceActive(true);
      
      try {
        const { intent, params } = await routeVoiceIntent(command);
        console.log('[App] Voice Intent:', intent, params);
        const queryToUse = params || command;

        switch (intent) {
          case 'shazam':
            voiceAssistant.speak('Sure, let me identify this song for you.');
            setMode('shazam');
            startShazam();
            setTimeout(() => setIsVoiceActive(false), 2000);
            break;
          case 'search':
          case 'recommend':
            voiceAssistant.speak(`Searching vibes for ${queryToUse}.`);
            setQuery(queryToUse);
            handleVibeCheck(queryToUse);
            setTimeout(() => { setIsVoiceActive(false); setVoiceStatus('listening'); }, 2000);
            break;
          case 'play_specific':
            setLoading(true);
            setQuery(queryToUse);
            
            searchTracks(queryToUse, 15).then(raw => {
              const normalized = raw.map(normalizeTrack);
              sortNeuralPriority(normalized, queryToUse);
              const unique = removeDuplicates(normalized);

              if (unique.length > 0) {
                const target = unique[0];
                setVoiceTranscript(`Playing ${target.name} by ${target.artist}`);
                voiceAssistant.speak(`Playing ${target.name} now.`);
                addToast(`Playing ${target.name}`, 'success', '#00e5ff');

                getVibeMatchesForTrack(target.name, target.artist).then(async (vibeQueries) => {
                  let vibeTracks = [];
                  if (vibeQueries.length > 0) {
                    const vibePromises = vibeQueries.slice(0, 10).map(vq => searchTracks(vq, 1).catch(() => []));
                    const vibeResultsArray = await Promise.all(vibePromises);
                    vibeResultsArray.forEach(vr => {
                      if (vr[0]) vibeTracks.push(normalizeTrack(vr[0]));
                    });
                  }
                  const filteredVibes = removeDuplicates(vibeTracks).filter(t => 
                    getCleanTitle(t.name) !== getCleanTitle(target.name)
                  );
                  play(target, [target, ...filteredVibes]);
                }).catch(() => {
                  play(target, unique.slice(0, 5));
                });
                
                addSearchQuery(queryToUse);
              } else {
                voiceAssistant.speak(`Sorry, I couldn't find ${queryToUse}.`);
                setVoiceTranscript(`Couldn't find "${queryToUse}"`);
                addToast(`Couldn't find "${queryToUse}"`, 'error');
              }
            }).finally(() => {
              setLoading(false);
              if (modeRef.current !== 'search') setMode('search');
              setTimeout(() => setIsVoiceActive(false), 3000);
            });
            break;
          case 'add_to_queue':
            searchTracks(queryToUse, 5).then(raw => {
              const normalized = raw.map(normalizeTrack);
              const sorted = sortNeuralPriority(normalized, queryToUse);
              const unique = removeDuplicates(sorted);

              if (unique.length > 0) {
                const target = unique[0];
                addToQueue(target);
                voiceAssistant.speak(`${target.name} by ${target.artist} is in queue now.`);
                setVoiceTranscript(`Imagine Voice: Queued ${target.name}`);
                addToast(`Queued ${target.name}`, 'info');
              } else {
                voiceAssistant.speak(`I couldn't find ${queryToUse} to add to your queue.`);
              }
            }).finally(() => {
              setTimeout(() => setIsVoiceActive(false), 3000);
            });
            break;
          case 'playback': {
            const p = params;
            if (p === 'pause' || p === 'stop') {
              if (playingRef.current) togglePlay();
              voiceAssistant.speak('Music paused.');
              setVoiceTranscript('Imagine Voice: Music Paused.');
            } else if (p === 'play' || p === 'resume') {
              if (!playingRef.current) togglePlay();
              voiceAssistant.speak('Resuming your music.');
              setVoiceTranscript('Imagine Voice: Music Resumed.');
            } else if (p === 'next') {
              playNext();
              voiceAssistant.speak('Playing next song.');
              setVoiceTranscript('Imagine Voice: Skipping forward...');
            } else if (p === 'previous') {
              playPrev();
              voiceAssistant.speak('Playing previous song.');
              setVoiceTranscript('Imagine Voice: Going back...');
            } else if (p === 'shuffle') {
              toggleShuffle();
              voiceAssistant.speak('Shuffle toggled.');
              setVoiceTranscript('Imagine Voice: Shuffle toggled.');
            } else if (p === 'repeat') {
              toggleRepeat();
              voiceAssistant.speak('Repeat mode updated.');
              setVoiceTranscript('Imagine Voice: Repeat mode changed.');
            }
            setTimeout(() => setIsVoiceActive(false), 2000);
            break;
          }
          case 'like':
            if (currentTrackRef.current) {
              toggleLike(currentTrackRef.current);
              const isNowLiked = likedSongsRef.current.some(s => s.id === currentTrackRef.current.id);
              const likeMsg = !isNowLiked ? 'Removed from favorites.' : 'Added to favorites!';
              voiceAssistant.speak(likeMsg);
              setVoiceTranscript(`Imagine Voice: ${likeMsg}`);
            } else {
              voiceAssistant.speak('Nothing is playing right now.');
              setVoiceTranscript('Imagine Voice: Nothing is playing right now.');
            }
            setTimeout(() => setIsVoiceActive(false), 2000);
            break;
          default:
            voiceAssistant.speak(`I heard "${displayCommand || command}" but I'm not sure what to do with that.`);
            setVoiceTranscript(`Imagine Voice: Heard "${displayCommand || command}"`);
            setTimeout(() => setIsVoiceActive(false), 3000);
        }
      } catch (err) {
        console.error('[App] Voice command processing error:', err);
        voiceAssistant.speak('Sorry, something went wrong. Please try again.');
        setVoiceTranscript('Imagine Voice: Error processing command');
        setTimeout(() => setIsVoiceActive(false), 2000);
      }
    };

    voiceAssistant.onStatusChange = (active) => {
      console.log('[App] Voice Recognition Active:', active);
    };

    // Auto-start voice assistant on first user interaction (required by browsers)
    window.voiceAssistant = voiceAssistant;
    let voiceStarted = false;
    const enableVoice = () => {
      if (!voiceStarted) {
        voiceStarted = true;
        voiceAssistant.start();
        console.log('[App] Voice Assistant started via user interaction');
      }
    };
    // Listen on multiple events to ensure it starts
    window.addEventListener('click', enableVoice, { once: true });
    window.addEventListener('keydown', enableVoice, { once: true });
    window.addEventListener('touchstart', enableVoice, { once: true });

    // Heartbeat: auto-recover if recognition drops
    const heartbeat = setInterval(() => {
      if (voiceAssistant.shouldBeListening && !voiceAssistant.isListening) {
        console.warn('[Heartbeat] Voice Assistant lost. Restarting...');
        voiceAssistant.start();
      }
    }, 15000);

    return () => {
      voiceAssistant.stop();
      clearInterval(heartbeat);
      window.removeEventListener('click', enableVoice);
      window.removeEventListener('keydown', enableVoice);
      window.removeEventListener('touchstart', enableVoice);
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

  const fetchSimilar = async (track, silent = false) => {
    if (!silent) { setLoading(true); setResults([]); }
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
      setSearchResults([]);
      setVibeResults([]);
      setResultTitle('');
    }
    analytics.trackSearch(q, mode);
    addSearchQuery(q);
    setRecsBatchId(prev => prev + 1); // Force 'Recommended For You' to instantly rebuild based on this vibe
    try {
      if (mode === 'search') {
        const raw = await searchTracks(q, 15);
        if (raw.length > 0) {
          // ─── Section 1: Search Results (Neural Priority sorted) ───
          const normalized = raw.map(normalizeTrack);
          sortNeuralPriority(normalized, q);
          const topHit = normalized[0];
          const dedupedSearch = removeDuplicates(normalized, 2);
          setSearchResults(dedupedSearch);
          setResults(dedupedSearch); // backward compat for queue/play-all
          setResultTitle(`Search Results for "${q}"`);
          if (!silent) setLoading(false); // Show section 1 instantly

          // ─── Section 2: Songs Like This (AI Vibe Match — async) ───
          try {
            const vibeQueries = await getVibeMatchesForTrack(topHit.name, topHit.artist);
            if (vibeQueries.length > 0) {
              const vibePromises = vibeQueries.map(vq => searchTracks(vq, 1).catch(() => []));
              const vibeResultsArray = await Promise.all(vibePromises);
              const vibeTracks = [];
              vibeResultsArray.forEach(vr => {
                if (vr[0]) vibeTracks.push(normalizeTrack(vr[0]));
              });
              const queryClean = getCleanTitle(q);
              const filtered = vibeTracks.filter(t => getCleanTitle(t.name) !== queryClean);
              setVibeResults(removeDuplicates(filtered, 1, true));
            }
          } catch (vibeErr) {
            console.error('[App] Vibe sync failed:', vibeErr);
          }
        }
        else { setResultTitle(`No results found for "${q}".`); if (!silent) setLoading(false); }
      } else if (mode === 'genre') {
        setResultTitle(`${q} Hits`);
        const raw = await getTracksByGenre(q, 20);
        const genreResults = removeDuplicates(raw.map(normalizeTrack));
        setResults(genreResults);
        setSearchResults(genreResults);
        if (raw.length === 0) setResultTitle(`No ${q} tracks found right now.`);
        if (!silent) setLoading(false);
      }
    } catch { setResultTitle('Something went wrong.'); if (!silent) setLoading(false); }
  };

  const handleGenreClick = (genre) => {
    setSelectedGenre(genre); setQuery(genre); setMode('genre');
    analytics.trackGenreClick(genre);
    handleVibeCheck(genre);
  };

  const handleKeyDown = (e) => { if (e.key === 'Enter') { setShowSuggestions(false); handleVibeCheck(); } };

  const processImage = async (file) => {
    if (!file) return;
    // Revoke previous object URL to prevent memory leak
    if (imagePreview) URL.revokeObjectURL(imagePreview);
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
      let allTracks = [];
      try {
        const queries = await analyzeImageForMusic(base64, mime);
        
        // Check for fallback tokens to show "Limited Mode"
        if (queries.includes('chill vibes') || queries.includes('trending songs')) {
          setAiLimitedMode(true);
        } else {
          setAiLimitedMode(false);
        }

        analytics.trackImageUpload(queries.join(', '));
        setResultTitle(`📸 Story Songs for your image — AI detected: "${queries.slice(0, 3).join('", "')}"`);
        
        const searchPromises = queries.map(q => searchTracks(q, 5).catch(() => []));
        const resultsArray = await Promise.all(searchPromises);
        
        resultsArray.forEach(raw => {
          raw.forEach(t => allTracks.push(normalizeTrack(t)));
        });

      } catch (aiErr) {
        console.error('[App] Image AI failed:', aiErr);
        setAiLimitedMode(true);
        setResultTitle('📸 Story Songs (High-Speed Mode) — Using trending vibes');
        const fallbackRaw = await searchTracks('trending hits', 10);
        allTracks = fallbackRaw.map(normalizeTrack);
      }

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
    try {
      // Show immediate feedback
      addToast(`Processing "${song.name}"...`, 'info', '#b08dff');
      
      // We need the full track data (ID, stream info) from Deezer
      const raw = await searchTracks(`${song.name} ${song.artist}`, 1);
      
      if (raw && raw.length > 0) {
        const track = normalizeTrack(raw[0]);
        console.log('[TrendingAction] Found track:', track);

        if (action === 'like') {
          toggleLike(track);
          const isCurrentlyLiked = likedSongs.some(ls => ls.name.toLowerCase() === track.name.toLowerCase());
          addToast(!isCurrentlyLiked ? 'Added to Favorites' : 'Removed from Favorites', !isCurrentlyLiked ? 'success' : 'info', '#ff4081');
          setRecsBatchId(prev => prev + 1);
        } else if (action === 'queue') {
          addToQueue(track);
          addToast(`"${track.name}" added to queue`);
        } else if (action === 'playlist') {
          const plName = prompt(`Add "${track.name}" to playlist:`, 'My Vibe');
          if (plName) {
            const existingPl = playlists.find(p => p.name.toLowerCase() === plName.toLowerCase());
            if (existingPl) {
              addTrackToPlaylist(existingPl.id, track);
              addToast(`Added to ${existingPl.name}`);
            } else {
              const newPlId = createPlaylist(plName);
              if (newPlId) {
                addTrackToPlaylist(newPlId, track);
                addToast(`Created & added to "${plName}"`);
              }
            }
            setRecsBatchId(prev => prev + 1);
          }
        }
      } else {
        addToast(`Could not sync "${song.name}" with streaming services.`, 'error');
        console.warn('[TrendingAction] No track found for:', song);
      }
    } catch (err) {
      console.error('[TrendingAction] Error:', err);
      addToast('Action failed. Try again.', 'error');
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

  // Note: Space-bar toggle is handled by the global keyboard shortcut handler at lines 176-191

  const handleTrendingClick = async (s) => {
    const fullQuery = `${s.name} ${s.artist}`;
    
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
        // Direct play fallback (Bug fix: was referencing undefined `song` instead of `s`)
        play({
          id: `trending-${s.name}-${s.artist}`.replace(/\s+/g, '-'),
          name: s.name,
          artist: s.artist,
          albumArt: s.cover || 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=500&h=500&fit=crop',
          albumArtSmall: s.cover,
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
  const clearImage = () => {
    // Revoke object URL to prevent memory leak
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImagePreview(null); setResults([]); setResultTitle('');
  };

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
    
    // Switch to Search Mode instead of overlay to show standard TrackCards
    if (norm.length > 0) {
      setSearchResults(norm);
      setResults(norm);
      setVibeResults([]);
      setResultTitle(`🎤 Shazam Match: ${name}${album}`);
      setMode('search');
    } else {
      setResultTitle(`🎤 Found: ${name} — but no playable tracks. Try searching manually.`);
    }
    analytics.trackSearch(name, 'shazam');
  };

  const GEMINI_KEY = import.meta.env.VITE_GEMINI_API_KEY || '';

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

      // ═══ PHASE 0: At 5 seconds — Shazam API (primary, real fingerprint) ═══
      const shazamApiPromise = new Promise((resolve) => {
        setTimeout(async () => {
          if (shazamAbortRef.current) { resolve(null); return; }
          try {
            const snap = new Blob([...audioChunksRef.current], { type: recorder.mimeType || 'audio/webm' });
            console.log(`[Shazam API] 5s snap: ${(snap.size/1024).toFixed(0)}KB`);
            setShazamStatus('🔍 Shazam API scanning...');
            const result = await identifyWithShazam(snap);
            if (result && result.song) {
              console.log(`[Shazam API] Match: ${result.song} by ${result.artist}`);
              if (!shazamAbortRef.current) {
                setShazamStatus(`🎯 Shazam: ${result.song} — ${result.artist} ✓`);
                setLoading(true);
              }
              resolve(result);
              return;
            }
          } catch (e) { console.warn('[Shazam API] 5s err:', e); }
          resolve(null);
        }, 5000);
      });

      // ═══ PHASE 1: At 8 seconds — AI scan fallback (Gemini) ═══
      const earlyPromise = new Promise((resolve) => {
        setTimeout(async () => {
          if (shazamAbortRef.current) { resolve(null); return; }
          try {
            const snap = new Blob([...audioChunksRef.current], { type: recorder.mimeType || 'audio/webm' });
            console.log(`[Shazam AI] 8s snap: ${(snap.size/1024).toFixed(0)}KB`);
            const wav = await convertToWav(snap);
            const b64 = await blobToBase64(wav);
            const mime = wav.type === 'audio/wav' ? 'audio/wav' : (recorder.mimeType || 'audio/webm');
            const r = await callGeminiAudio(GEMINI_KEY, b64, mime, PROMPT_IDENTIFY);
            if (r.text) {
              const parsed = parseShazamJson(r.text);
              if (parsed?.song) {
                console.log(`[Shazam AI] 8s hit: ${parsed.song} [${parsed.confidence}]`);
                if (!shazamAbortRef.current) {
                  setShazamStatus(`🎯 AI match: ${parsed.song} — ${parsed.artist || '?'} [${parsed.confidence}] — refining...`);
                  setLoading(true);
                }
                resolve(parsed);
                return;
              }
            }
            if (!r.model) {
              setShazamStatus('⚠️ AI rate-limited. Still recording... trying again with full audio.');
            }
          } catch (e) { console.warn('[Shazam AI] 8s err:', e); }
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

      // ═══ COMBINE: Best result wins (Shazam API > Gemini Full > Gemini Early) ═══
      const [shazamApi, early, full] = await Promise.all([shazamApiPromise, earlyPromise, fullPromise]);
      const conf = { high: 3, medium: 2, low: 1 };
      let best = null;

      // Shazam API is always highest priority
      if (shazamApi) {
        best = shazamApi;
        console.log('[Shazam] Using API result');
      } else if (early && full) {
        best = (conf[full.confidence] || 0) >= (conf[early.confidence] || 0) ? full : early;
        console.log(`[Shazam] Picked ${best === full ? '15s' : '8s'} AI result`);
      } else {
        best = full || early;
      }

      if (best?.song) {
        await parseAndShowShazamId(best);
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
    setMode(newMode); setQuery(''); setResults([]); setSearchResults([]); setVibeResults([]);
    setResultTitle(''); setSelectedGenre(''); setImagePreview(null);
    setSuggestions([]); setShowSuggestions(false); setShazamStatus('');
    setShowTrendingPage(null);
  };


  return (
    <div className={`app-container ${isVoiceActive ? 'voice-aura-active' : ''} ${currentTrack ? 'has-player' : ''}`}>
      <VoiceOverlay
        isActive={isVoiceActive}
        status={voiceStatus}
        transcript={voiceTranscript}
        onDismiss={() => { setIsVoiceActive(false); setVoiceTranscript(''); voiceAssistant.stop(); }}
      />

      <FloatingMicButton
        isActive={isVoiceActive}
        onToggle={() => {
          if (isVoiceActive) {
            setIsVoiceActive(false);
            voiceAssistant.stop();
          } else {
            setIsVoiceActive(true);
            setVoiceStatus('listening');
            setVoiceTranscript('');
            voiceAssistant.start();
          }
        }}
      />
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
              <div className="user-premium-badge" onClick={() => setShowProfile(true)}>
                <div className="user-badge-content">
                  <span className="user-badge-name">{user.displayName || user.username}</span>
                  <div className="user-avatar-premium">
                    {user.profilePhoto ? (
                      <img src={user.profilePhoto} alt="" className="avatar-img-glow" />
                    ) : (
                      <div className="avatar-gradient-placeholder">
                        <User size={16} />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="user-premium-badge guest" onClick={() => setShowAuthModal(true)}>
                <span className="user-badge-name">Sign In</span>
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
                <ShazamSection
                  isListening={isListening}
                  shazamStatus={shazamStatus}
                  onStart={startShazam}
                  onStop={stopShazam}
                />
              ) : mode === 'image' ? (
                <div className="image-ai-experience">
                  <ImageAISection
                    imagePreview={imagePreview}
                    dragOver={dragOver}
                    setDragOver={setDragOver}
                    handleFileDrop={handleFileDrop}
                    handleFileSelect={handleFileSelect}
                    aiLimitedMode={aiLimitedMode}
                    imageViewMode={imageViewMode}
                    setImageViewMode={setImageViewMode}
                    clearImage={clearImage}
                    captions={captions}
                    loadingCaptions={loadingCaptions}
                    captionLanguage={captionLanguage}
                    handleLanguageChange={handleLanguageChange}
                  />
                  <TrendingSection
                    likedSongs={likedSongs}
                    onPlay={handleTrendingClick}
                    onAction={handleActionOnTrending}
                    onShowMore={setShowTrendingPage}
                  />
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
                              onAction={(action) => {
                                if (action === 'like' || action === 'playlist') setRecsBatchId(prev => prev + 1);
                              }}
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

        {/* ═══ V2 RESULTS — 3 SECTIONS ═══ */}
        {(loading || searchResults.length > 0 || resultTitle) && (
          <section className="results-section">
            {loading && !searchResults.length ? (
              <div className="loading-spinner"><Sparkles size={48} /><p>Finding your vibe...</p></div>
            ) : (
              <>
                {/* ─── SECTION 1: Search Results ─── */}
                {searchResults.length > 0 && (
                  <div className="v2-results-block">
                    <div className="v2-section-header">
                      <h3 className="v2-section-title"><Search size={20} /> {resultTitle || `Search Results`}</h3>
                      <div className="results-actions">
                        <button className="results-action-btn" onClick={() => playAll(searchResults)}><PlayCircle size={16} /> Play All</button>
                        <button className="results-action-btn secondary" onClick={() => addAllToQueue(searchResults)}><PlusCircle size={16} /> Queue All</button>
                      </div>
                    </div>
                    <div className="horizontal-scroll-section">
                      {searchResults.map((track, idx) => (
                        <div key={track.id} className={`v2-scroll-card ${idx === 0 ? 'top-hit-card' : ''}`}>
                          {idx === 0 && <div className="top-hit-badge">Top Hit</div>}
                          <TrackCard 
                            track={track} 
                            collection={searchResults} 
                            onOpenPlayer={() => setShowFullPlayer(true)} 
                            onAction={(action) => {
                              if (action === 'like' || action === 'playlist') setRecsBatchId(prev => prev + 1);
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ─── SECTION 2: Songs Like This ─── */}
                {vibeResults.length > 0 && (
                  <div className="v2-results-block">
                    <div className="v2-section-header">
                      <h3 className="v2-section-title"><Sparkles size={20} /> Songs Like {searchResults[0]?.name || recentSearch}</h3>
                    </div>
                    <div className="horizontal-scroll-section">
                      {vibeResults.map((track) => (
                        <div key={track.id} className="v2-scroll-card">
                          <TrackCard 
                            track={track} 
                            collection={vibeResults} 
                            onOpenPlayer={() => setShowFullPlayer(true)} 
                            onAction={(action) => {
                              if (action === 'like' || action === 'playlist') setRecsBatchId(prev => prev + 1);
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ─── SECTION 3: Recommended For You ─── */}
                {recommendations.length > 0 && (
                  <div className="v2-results-block">
                    <div className="v2-section-header">
                      <h3 className="v2-section-title"><Heart size={20} /> Recommended For You</h3>
                      <button className="results-action-btn" onClick={() => playAll(recommendations)}><PlayCircle size={16} /> Play Mix</button>
                    </div>
                    <div className="v2-vertical-list">
                      {recommendations.slice(0, 12).map((track) => (
                        <TrackCard 
                          key={'rec-v2-' + track.id} 
                          track={track} 
                          collection={recommendations} 
                          onOpenPlayer={() => setShowFullPlayer(true)} 
                          onAction={(action) => {
                            if (action === 'like' || action === 'playlist') setRecsBatchId(prev => prev + 1);
                          }}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        )}


        {showTrendingPage && (
          <TrendingFullPage
            category={showTrendingPage}
            likedSongs={likedSongs}
            onPlay={handleTrendingClick}
            onAction={handleActionOnTrending}
            onBack={() => setShowTrendingPage(null)}
          />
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
