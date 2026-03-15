import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import YouTube from 'react-youtube';
import { analytics } from '../services/analytics';
import { searchYouTubeVideoId } from '../services/youtube';
import { auth } from '../services/auth';
import { searchTracks, getSimilarTracks, normalizeTrack, getTracksByGenre } from '../services/deezer';

const PlayerContext = createContext(null);

// ─── YouTube Video ID Cache (LRU, 50 entries) ───
const ytCache = new Map();
const YT_CACHE_MAX = 50;
const getCachedVideoId = async (name, artist) => {
  const key = `${name}::${artist}`.toLowerCase();
  if (ytCache.has(key)) {
    const val = ytCache.get(key);
    ytCache.delete(key);
    ytCache.set(key, val); // Move to end (most recent)
    return val;
  }
  const vidId = await searchYouTubeVideoId(name, artist);
  if (vidId) {
    if (ytCache.size >= YT_CACHE_MAX) {
      const oldest = ytCache.keys().next().value;
      ytCache.delete(oldest);
    }
    ytCache.set(key, vidId);
  }
  return vidId;
};

// ─── Fisher-Yates Shuffle (unbiased) ───
const fisherYatesShuffle = (arr) => {
  const shuffled = [...arr];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
};

export const usePlayer = () => useContext(PlayerContext);

export const PlayerProvider = ({ children }) => {
  const [currentTrack, setCurrentTrack] = useState(() => {
    try { const saved = localStorage.getItem('aura_currentTrack'); return saved ? JSON.parse(saved) : null; } catch { return null; }
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [queue, setQueue] = useState(() => {
    try { const saved = localStorage.getItem('aura_queue'); return saved ? JSON.parse(saved) : []; } catch { return []; }
  });
  const [history, setHistory] = useState(() => {
    try { const saved = localStorage.getItem('aura_history'); return saved ? JSON.parse(saved) : []; } catch { return []; }
  });
  const [showQueue, setShowQueue] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(() => {
    try { const saved = localStorage.getItem('aura_volume'); return saved ? parseFloat(saved) : 0.8; } catch { return 0.8; }
  });
  const [muted, setMuted] = useState(false);
  const [isShuffle, setIsShuffle] = useState(() => {
    try { return localStorage.getItem('aura_shuffle') === 'true'; } catch { return false; }
  });
  const [repeatMode, setRepeatMode] = useState(() => {
    try { return localStorage.getItem('aura_repeat') || 'none'; } catch { return 'none'; } // none, one, all
  });
  
  // YouTube Player State
  const [youtubeVideoId, setYoutubeVideoId] = useState(() => {
    try { return localStorage.getItem('aura_ytVidId'); } catch { return null; }
  });
  const ytPlayerRef = useRef(null);
  const progressTimerRef = useRef(null);
  const playtimeRef = useRef(null);
  const originalQueueRef = useRef([]); // Backup for un-shuffling
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);

  // Save state to localStorage
  useEffect(() => { try { localStorage.setItem('aura_currentTrack', currentTrack ? JSON.stringify(currentTrack) : ''); } catch {} }, [currentTrack]);
  useEffect(() => { try { localStorage.setItem('aura_queue', JSON.stringify(queue)); } catch {} }, [queue]);
  useEffect(() => { try { localStorage.setItem('aura_history', JSON.stringify(history)); } catch {} }, [history]);
  useEffect(() => { try { localStorage.setItem('aura_volume', volume.toString()); } catch {} }, [volume]);
  useEffect(() => { try { localStorage.setItem('aura_shuffle', isShuffle.toString()); } catch {} }, [isShuffle]);
  useEffect(() => { try { localStorage.setItem('aura_repeat', repeatMode); } catch {} }, [repeatMode]);
  useEffect(() => { try { if (youtubeVideoId) localStorage.setItem('aura_ytVidId', youtubeVideoId); } catch {} }, [youtubeVideoId]);

  // Handle restoring progress upon refresh if track exists
  useEffect(() => {
    if (currentTrack && youtubeVideoId) {
      // We don't auto-play to avoid browser blocking, but state is ready
      setIsLoadingAudio(false);
    }
    // Cleanup all intervals on unmount to prevent memory leaks
    return () => {
      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
      if (playtimeRef.current) clearInterval(playtimeRef.current);
    };
  }, []);

  // Volume/mute sync for YouTube
  useEffect(() => {
    if (ytPlayerRef.current) {
      if (muted) {
        ytPlayerRef.current.mute();
      } else {
        ytPlayerRef.current.unMute();
        ytPlayerRef.current.setVolume(volume * 100);
      }
    }
  }, [volume, muted]);

  // Handle YouTube player state changes
  const onReady = (event) => {
    ytPlayerRef.current = event.target;
    if (muted) ytPlayerRef.current.mute();
    ytPlayerRef.current.setVolume(volume * 100);
  };

  const onStateChange = (event) => {
    // 0 = ended, 1 = playing, 2 = paused, 3 = buffering
    if (event.data === 1) {
      setIsPlaying(true);
      setDuration(event.target.getDuration());
      setIsLoadingAudio(false);
      
      // Start progress tracking loop
      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
      progressTimerRef.current = setInterval(() => {
        const time = event.target.getCurrentTime();
        if (time !== undefined) setProgress(time);
      }, 500);

      // Track playtime every 30s
      if (playtimeRef.current) clearInterval(playtimeRef.current);
      playtimeRef.current = setInterval(() => {
        try {
          const session = auth.getCurrentUser();
          if (session) auth.addPlaytime(session.id, 30);
        } catch {}
      }, 30000);
    } else if (event.data === 2) {
      setIsPlaying(false);
      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
      if (playtimeRef.current) clearInterval(playtimeRef.current);
    } else if (event.data === 0) {
      setIsPlaying(false);
      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
      if (playtimeRef.current) clearInterval(playtimeRef.current);
      playNext();
    } else if (event.data === 3) {
      setIsLoadingAudio(true);
    }
  };

  const play = useCallback(async (track, tracks = []) => {
    if (!track) return;
    
    // If it's the same track and it's already playing, just toggle
    if (currentTrack?.id === track.id) {
      if (ytPlayerRef.current) {
        try {
          if (isPlaying) ytPlayerRef.current.pauseVideo();
          else ytPlayerRef.current.playVideo();
        } catch (e) {
          console.warn('[Player] Toggle failed:', e);
        }
        setIsPlaying(!isPlaying);
      }
      return;
    }

    // Stop existing playback immediately
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.stopVideo();
        ytPlayerRef.current.clearVideo();
      } catch (e) {
        // Player may already be destroyed — safe to ignore
      }
    }
    setIsPlaying(false);
    setYoutubeVideoId(null);

    // Add current to history before switching
    if (currentTrack) {
      setHistory(h => [currentTrack, ...h.slice(0, 49)]);
    }

    // Set up queue if a list was provided
    if (tracks.length > 0) {
      const idx = tracks.findIndex(t => t.id === track.id);
      if (idx !== -1) {
        setQueue(tracks.slice(idx + 1));
      }
    }

    // Reset progress and start loading
    setCurrentTrack(track);
    setIsPlaying(true);
    setIsLoadingAudio(true);
    setProgress(0);
    setDuration(0);
    analytics.trackPlay(track);

    // Sync recently played to the user session
    try {
      const session = auth.getCurrentUser();
      if (session) auth.addRecentlyPlayed(session.id, track);
    } catch {}
    
    // Safety timeout: if player doesn't start in 15s, stop loading pulse
    const loadTimeout = setTimeout(() => {
      setIsLoadingAudio(false);
    }, 15000);

    try {
      const vidId = await getCachedVideoId(track.name, track.artist);
      clearTimeout(loadTimeout);
      if (vidId) {
        setYoutubeVideoId(vidId);
      } else {
        console.warn('[Player] Could not find video for:', track.name);
        setIsLoadingAudio(false);
        setIsPlaying(false);
      }
    } catch (e) {
      console.error('[Player] Play error:', e);
      clearTimeout(loadTimeout);
      setIsLoadingAudio(false);
      setIsPlaying(false);
    }
  }, [currentTrack, isPlaying]);

  const togglePlay = useCallback(() => {
    if (!currentTrack || !ytPlayerRef.current) return;
    try {
      if (isPlaying) { 
        ytPlayerRef.current.pauseVideo();
      } else { 
        ytPlayerRef.current.playVideo(); 
      }
    } catch (e) {
      console.warn('[Player] Toggle play failed:', e);
    }
    // State is managed by onStateChange, but we proactively toggle for UI snappiness
    setIsPlaying(p => !p);
  }, [currentTrack, isPlaying]);

  const toggleShuffle = useCallback(() => {
    setIsShuffle(prev => {
      const newVal = !prev;
      if (newVal && queue.length > 0) {
        // Turning ON: Backup original order, apply Fisher-Yates shuffle
        originalQueueRef.current = [...queue];
        setQueue(fisherYatesShuffle(queue));
      } else if (!newVal && originalQueueRef.current.length > 0) {
        // Turning OFF: Restore original order, filtered by what's still in queue
        const currentIds = new Set(queue.map(t => t.id));
        const restored = originalQueueRef.current.filter(t => currentIds.has(t.id));
        setQueue(restored.length > 0 ? restored : queue);
        originalQueueRef.current = [];
      }
      return newVal;
    });
  }, [queue]);

  const toggleRepeat = useCallback(() => {
    setRepeatMode(prev => {
      let next;
      if (prev === 'none') next = 'all';
      else if (prev === 'all') next = 'one';
      else next = 'none';
      analytics.trackRepeatToggle(next);
      return next;
    });
  }, []);

  const playNext = useCallback(async () => {
    if (repeatMode === 'one' && currentTrack) {
      if (ytPlayerRef.current) ytPlayerRef.current.seekTo(0);
      setIsPlaying(true);
      return;
    }

    if (queue.length > 0) {
      const [next, ...rest] = queue;
      setQueue(rest);
      play(next);
    } else if (repeatMode === 'all' && history.length > 0) {
      // Loop: Re-add history to queue and play first
      const reversedHistory = [...history].reverse();
      const [first, ...rest] = reversedHistory;
      setQueue(rest);
      setHistory([]); // Reset history when looping to avoid infinite stack
      play(first);
    } else {
      // Smart Auto-play v2.1 — Flawless Genre Consistency & Quality Control
      if (currentTrack) {
        try {
          setIsLoadingAudio(true);
          // Use search instead of just similar-artist to get better genre-matched results
          const genreQuery = currentTrack.genre || currentTrack.artist || 'popular';
          const raw = await searchTracks(genreQuery, 40); 
          
          const cleanCurrentName = currentTrack.name.toLowerCase().split('(')[0].trim();
          
          const filtered = raw.map(normalizeTrack).filter(t => {
            const lowName = t.name.toLowerCase();
            const lowCleanName = lowName.split('(')[0].trim();
            
            // 1. No same song (even by different artists per user request)
            if (lowCleanName === cleanCurrentName) return false;
            
            // 2. Strict Quality Control (No remixes, lofi, reverb, etc.)
            const banned = ['remix', 'lofi', 'prod by', 'cover', 'reverb', 'slowed', '8d', 'mashup', 'tribute'];
            if (banned.some(word => lowName.includes(word))) return false;
            
            return true;
          });

          if (filtered.length > 0) {
            // Randomize and pick a diverse selection
            const shuffled = filtered.sort(() => Math.random() - 0.5);
            
            // Ensure artist and title diversity in the first few tracks
            const seenArtists = new Set();
            const seenTitles = new Set();
            const finalPicks = [];
            
            for (const t of shuffled) {
              const cleanName = t.name.toLowerCase().split('(')[0].trim();
              if (!seenArtists.has(t.artist) && !seenTitles.has(cleanName)) {
                finalPicks.push(t);
                seenArtists.add(t.artist);
                seenTitles.add(cleanName);
              }
              if (finalPicks.length >= 15) break; 
            }

            // Fallback: If we couldn't find enough diverse tracks, just take what we have
            if (finalPicks.length < 5) {
              for (const t of shuffled) {
                if (finalPicks.length >= 15) break;
                if (!finalPicks.some(p => p.id === t.id)) finalPicks.push(t);
              }
            }

            const nextUp = finalPicks.length > 0 ? finalPicks[0] : shuffled[0];
            const remaining = finalPicks.length > 1 ? finalPicks.slice(1) : shuffled.slice(1, 15);
            
            setQueue(remaining);
            play(nextUp);
          } else {
            // Fallback to top hits
            const top = await getTracksByGenre('popular', 10);
            const [first, ...rest] = top.map(normalizeTrack);
            setQueue(rest);
            play(first);
          }
        } catch (err) {
          console.error('[Player] Smart play failed:', err);
        } finally {
          setIsLoadingAudio(false);
        }
      }
    }
  }, [queue, history, play, isShuffle, repeatMode, currentTrack]);

  const playPrev = useCallback(() => {
    // If we're more than 3 seconds in, restart current track
    if (progress > 3 && ytPlayerRef.current) {
      ytPlayerRef.current.seekTo(0);
      return;
    }
    
    if (history.length > 0) {
      const [prev, ...rest] = history;
      setHistory(rest);
      if (currentTrack) setQueue(q => [currentTrack, ...q]);
      play(prev);
    }
  }, [history, currentTrack, progress, play]);

  const addToQueue = useCallback((track) => {
    if (!track) return;
    setQueue(q => {
      if (q.some(t => t.id === track.id)) return q;
      return [...q, track];
    });
  }, []);

  const removeFromQueue = useCallback((trackId) => {
    setQueue(q => q.filter(t => t.id !== trackId));
  }, []);

  const clearQueue = useCallback(() => setQueue([]), []);

  const playAll = useCallback((tracks) => {
    if (!tracks || tracks.length === 0) return;
    const [first, ...rest] = tracks;
    setQueue(rest);
    play(first);
  }, [play]);

  const addAllToQueue = useCallback((tracks) => {
    if (!tracks) return;
    setQueue(q => {
      const existingIds = new Set(q.map(t => t.id));
      const newTracks = tracks.filter(t => !existingIds.has(t.id));
      return [...q, ...newTracks];
    });
  }, []);

  const seek = useCallback((time) => {
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.seekTo(time);
      } catch (e) {
        console.warn('[Player] Seek failed:', e);
      }
      setProgress(time);
    }
  }, []);

  const value = {
    currentTrack, isPlaying, queue, history,
    showQueue, progress, duration, volume, muted, isLoadingAudio,
    isShuffle, repeatMode,
    play, togglePlay, playNext, playPrev,
    toggleShuffle, toggleRepeat,
    addToQueue, removeFromQueue, clearQueue,
    playAll, addAllToQueue,
    seek, setVolume, setMuted: () => setMuted(m => !m),
    setShowQueue,
  };

  return (
    <PlayerContext.Provider value={value}>
      {children}
      {/* Hidden YouTube Player for Audio Streaming */}
      {youtubeVideoId && (
        <div style={{ display: 'none' }}>
          <YouTube
            videoId={youtubeVideoId}
            opts={{
              height: '0',
              width: '0',
              playerVars: {
                autoplay: 1,
                controls: 0,
                disablekb: 1,
                fs: 0,
                playsinline: 1,
                modestbranding: 1
              },
            }}
            onReady={onReady}
            onStateChange={onStateChange}
          />
        </div>
      )}
    </PlayerContext.Provider>
  );
};
