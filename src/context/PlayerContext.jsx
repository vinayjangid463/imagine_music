import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import YouTube from 'react-youtube';
import { analytics } from '../services/analytics';
import { searchYouTubeVideoId } from '../services/youtube';
import { auth } from '../services/auth';

const PlayerContext = createContext(null);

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
  
  // YouTube Player State
  const [youtubeVideoId, setYoutubeVideoId] = useState(() => {
    try { return localStorage.getItem('aura_youtubeVideoId') || null; } catch { return null; }
  });
  const ytPlayerRef = useRef(null);
  const progressTimerRef = useRef(null);
  const playtimeRef = useRef(null);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);

  // Save state to localStorage
  useEffect(() => { try { localStorage.setItem('aura_currentTrack', JSON.stringify(currentTrack)); } catch {} }, [currentTrack]);
  useEffect(() => { try { localStorage.setItem('aura_queue', JSON.stringify(queue)); } catch {} }, [queue]);
  useEffect(() => { try { localStorage.setItem('aura_history', JSON.stringify(history)); } catch {} }, [history]);
  useEffect(() => { try { localStorage.setItem('aura_volume', volume.toString()); } catch {} }, [volume]);
  useEffect(() => { if(youtubeVideoId) { try { localStorage.setItem('aura_youtubeVideoId', youtubeVideoId); } catch {} } }, [youtubeVideoId]);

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
        if (isPlaying) ytPlayerRef.current.pauseVideo();
        else ytPlayerRef.current.playVideo();
        setIsPlaying(!isPlaying);
      }
      return;
    }

    // Stop existing playback immediately
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.stopVideo();
        ytPlayerRef.current.clearVideo();
      } catch (e) {}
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
      const vidId = await searchYouTubeVideoId(track.name, track.artist);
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
      setIsLoadingAudio(false);
      setIsPlaying(false);
    }
  }, [currentTrack, isPlaying]);

  const togglePlay = useCallback(() => {
    if (!currentTrack || !ytPlayerRef.current) return;
    if (isPlaying) { 
      ytPlayerRef.current.pauseVideo();
    } else { 
      ytPlayerRef.current.playVideo(); 
    }
    // State is managed by onStateChange, but we proactively toggle for UI snappiness
    setIsPlaying(p => !p);
  }, [currentTrack, isPlaying]);

  const playNext = useCallback(() => {
    if (queue.length > 0) {
      const [next, ...rest] = queue;
      setQueue(rest);
      play(next);
    } else {
      setIsPlaying(false);
      if (ytPlayerRef.current) ytPlayerRef.current.stopVideo();
    }
  }, [queue, play]);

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
      ytPlayerRef.current.seekTo(time);
      setProgress(time);
    }
  }, []);

  const value = {
    currentTrack, isPlaying, queue, history,
    showQueue, progress, duration, volume, muted, isLoadingAudio,
    play, togglePlay, playNext, playPrev,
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
