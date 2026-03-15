import React, { useState, useEffect } from 'react';
import { Play, Pause, SkipForward, SkipBack, Volume2, VolumeX, ListMusic, ChevronDown, Heart, Shuffle, Repeat, Plus, FolderPlus, ArrowLeft, MoreHorizontal, Trash2, X, Music, Mic2 } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { searchTracks, normalizeTrack } from '../services/deezer';
import { FastAverageColor } from 'fast-average-color';
import AudioVisualizer from './AudioVisualizer';
import LyricsView from './LyricsView';

const DIVE_TEXTS = [
  "Diving you into the sound...",
  "Let the music take over...",
  "Entering the vibe zone...",
  "Your soundtrack awaits...",
  "Feel the frequency...",
  "Tuning into your universe...",
  "Syncing with the beat...",
  "Immersing you in rhythm...",
  "Welcome to your sonic escape...",
  "The bass is calling...",
  "Surrendering to the melody...",
  "Your ears will thank you...",
  "Dropping into the groove...",
  "Pure audio bliss loading...",
  "The vibe is immaculate...",
];

const FullScreenPlayer = ({ isOpen, onClose }) => {
  const {
    currentTrack, isPlaying, togglePlay, playNext, playPrev,
    queue, progress, duration, seek, volume, setVolume, muted, setMuted,
    setShowQueue, showQueue, history, addToQueue, play,
    removeFromQueue, clearQueue, isLoadingAudio,
    isShuffle, toggleShuffle, repeatMode, toggleRepeat
  } = usePlayer();
  const { isLiked, toggleLike } = useAuth();
  const { addToast } = useToast();

  const [diveText, setDiveText] = useState('');
  const [showContent, setShowContent] = useState(false);
  const liked = currentTrack ? isLiked(currentTrack.id) : false;
  const [suggestions, setSuggestions] = useState([]);
  const [activeMenu, setActiveMenu] = useState(null);
  const [showLyrics, setShowLyrics] = useState(false);
  const [glowColor, setGlowColor] = useState('rgba(255, 64, 129, 0.4)');

  const handleImageLoad = async (e) => {
    try {
      const fac = new FastAverageColor();
      const color = await fac.getColorAsync(e.target);
      setGlowColor(`rgb(${color.value[0]}, ${color.value[1]}, ${color.value[2]})`);
    } catch (err) {}
  };

  useEffect(() => {
    if (isOpen) {
      setDiveText(DIVE_TEXTS[Math.floor(Math.random() * DIVE_TEXTS.length)]);
      setShowContent(false);
      const timer = setTimeout(() => setShowContent(true), 1800);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // Taste Analysis & Suggestions — based on current song, NOT artist
  useEffect(() => {
    if (isOpen && currentTrack) {
      const songName = currentTrack.name;
      // Search by the song name to find tracks with similar vibes/mood
      searchTracks(songName, 20).then(res => {
        const normalized = res.map(normalizeTrack);
        
        const semanticSeen = new Set();
        const diverse = [];
        
        const getSemanticSlug = (t) => {
          if (!t) return '';
          const name = t.name || '';
          const artist = t.artist || '';
          const cleanName = name.toLowerCase()
            .split('(')[0].split('-')[0].split('feat')[0].split('ft.')[0]
            .replace(/remix|acoustic|sped up|slowed|reverb|cover|live|version|edit|video|official/g, '')
            .replace(/[^a-z0-9]/g, '').trim();
          const artistSlug = artist.toLowerCase().replace(/[^a-z0-9]/g, '').trim();
          return `${cleanName}-${artistSlug}`;
        };

        const currentSlug = getSemanticSlug(currentTrack);
        semanticSeen.add(currentSlug);

        for (const t of normalized) {
          if (t.id === currentTrack.id) continue;
          
          const slug = getSemanticSlug(t);
          if (semanticSeen.has(slug)) continue;

          // Artist Diversity: Max 1 similar track per artist to keep rail fresh
          const artistSlug = t.artist.toLowerCase().replace(/[^a-z0-9]/g, '').trim();
          const artistCount = diverse.filter(d => d.artist.toLowerCase().replace(/[^a-z0-9]/g, '').trim() === artistSlug).length;
          
          if (artistCount < 1 && !semanticSeen.has(slug)) {
            semanticSeen.add(slug);
            diverse.push(t);
          }
          if (diverse.length >= 6) break;
        }
        setSuggestions(diverse);
      });
    }
  }, [isOpen, currentTrack]);

  const handleSeek = (e) => {
    if (!duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = (e.clientX - rect.left) / rect.width;
    seek(pct * duration);
  };

  const handleVolumeChange = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setVolume(pct);
  };

  const formatTime = (s) => {
    if (!s || isNaN(s)) return '0:00';
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  if (!isOpen) return null;

  return (
    <div className="fullscreen-player" style={{ '--dynamic-glow': glowColor }}>
      {/* Background blur from album art */}
      {currentTrack && (
        <div
          className="fp-bg"
          style={{ backgroundImage: `url(${currentTrack.albumArt})` }}
        ></div>
      )}
      <div 
        className="fp-overlay" 
        style={{ background: `linear-gradient(to bottom, rgba(0,0,0,0.6), rgba(0,0,0,0.9)), radial-gradient(circle at center, ${glowColor} -50%, transparent 70%)` }}
      ></div>

      {/* Dive Text Animation */}
      {!showContent && (
        <div className="fp-dive-text">
          <p>{diveText}</p>
        </div>
      )}

      {/* Player Content — horizontal layout: left rail + center player */}
      {showContent && currentTrack && (
        <div className="fp-layout">
          {/* Close / Back button */}
          <button className="fp-close-btn" onClick={onClose}>
            <ArrowLeft size={20} /> <span>Back</span>
          </button>

          {/* Left Suggestion Rail */}
          {suggestions.length > 0 && (
            <aside className="fp-suggestion-rail">
              <div className="fp-rail-header">
                <span className="fp-rail-label">For You</span>
                <span className="fp-rail-sub">Similar to "{currentTrack.name}"</span>
              </div>
              <div className="fp-rail-items">
                {suggestions.map((track, i) => (
                  <div
                    key={track.id}
                    className="fp-rail-item"
                    style={{ '--i': i }}
                  >
                    <div className="fp-rail-art-wrap" onClick={() => play(track)}>
                      <img src={track.albumArtSmall || track.albumArt} alt={track.name} className="fp-rail-art" />
                      <div className="fp-rail-play-icon">
                        <Play size={16} fill="white" />
                      </div>
                    </div>
                    <div className="fp-rail-text">
                      <span className="fp-rail-name">{track.name}</span>
                      <span className="fp-rail-artist">{track.artist}</span>
                    </div>
                    <div className="fp-rail-actions">
                      <button className="fp-rail-action-btn" title="Add to Queue" onClick={() => { addToQueue(track); addToast('Added to Queue'); }}>
                        <Plus size={14} />
                      </button>
                      <button className="fp-rail-action-btn" title="More" onClick={() => setActiveMenu(activeMenu === track.id ? null : track.id)}>
                        <MoreHorizontal size={14} />
                      </button>
                      {activeMenu === track.id && (
                        <div className="fp-rail-menu glass-panel">
                          <button onClick={() => { addToQueue(track); addToast('Added to Queue'); setActiveMenu(null); }}>
                            <Plus size={14} /> Add to Queue
                          </button>
                          <button onClick={() => { setActiveMenu(null); setShowQueue(true); }}>
                            <FolderPlus size={14} /> Add to Playlist
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </aside>
          )}

          {/* Center Player */}
          <div className="fp-content">
            {/* Album art or Lyrics */}
            {showLyrics ? (
              <LyricsView track={currentTrack} progress={progress} />
            ) : (
              <div className={`fp-album-container ${isPlaying ? 'playing' : ''}`} style={{ boxShadow: `0 30px 60px ${glowColor.replace('rgb', 'rgba').replace(')', ', 0.4)')}` }}>
                <img 
                  src={currentTrack.albumArt} 
                  alt={currentTrack.name} 
                  className="fp-album-art" 
                  crossOrigin="anonymous"
                  onLoad={handleImageLoad}
                />
                <div className="fp-vinyl-ring"></div>
              </div>
            )}

            {/* Track info */}
            <div className="fp-track-info">
              <h2 className="fp-track-name">{currentTrack.name}</h2>
              <p className="fp-artist-name">{currentTrack.artist}</p>
            </div>

            {/* Audio Visualizer */}
            <AudioVisualizer isPlaying={isPlaying} color={glowColor} />

            {/* Progress bar */}
            <div className="fp-progress-container">
              <div className="fp-progress-bar" onClick={handleSeek}>
                <div className="fp-progress-fill" style={{ width: duration ? `${(progress / duration) * 100}%` : '0%' }}>
                  <div className="fp-progress-knob"></div>
                </div>
              </div>
              <div className="fp-time-row">
                <span>{formatTime(progress)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            {/* Controls */}
            <div className="fp-controls">
                <button 
                  className={`fp-btn secondary ${isShuffle ? 'active' : ''}`} 
                  title="Shuffle" 
                  onClick={toggleShuffle}
                >
                  <Shuffle size={20} color={isShuffle ? 'var(--accent-primary)' : 'white'} />
                </button>
              <button className="fp-btn" onClick={playPrev}><SkipBack size={28} fill="white" /></button>
              <button className={`fp-btn primary ${isLoadingAudio ? 'loading-pulse' : ''}`} onClick={togglePlay} disabled={isLoadingAudio}>
                {isLoadingAudio ? (
                  <div className="spinner-border" style={{width: '28px', height: '28px', border: '3px solid rgba(255,255,255,0.3)', borderTopColor: 'white', borderRadius: '50%', animation: 'spin 1s linear infinite'}}></div>
                ) : isPlaying ? (
                  <Pause size={36} fill="white" />
                ) : (
                  <Play size={36} fill="white" />
                )}
              </button>
              <button className="fp-btn" onClick={playNext}><SkipForward size={28} fill="white" /></button>
                <button 
                  className={`fp-btn secondary ${repeatMode !== 'none' ? 'active' : ''}`} 
                  title={repeatMode === 'one' ? 'Repeat One' : 'Repeat All'} 
                  onClick={toggleRepeat}
                >
                  {repeatMode === 'one' ? <Repeat size={20} color="var(--accent-primary)" /> : <Repeat size={20} color={repeatMode === 'all' ? 'var(--accent-primary)' : 'white'} />}
                  {repeatMode === 'one' && <span className="repeat-badge">1</span>}
                </button>
            </div>

            {/* Bottom actions */}
            <div className="fp-bottom-actions">
              <button className={`fp-btn secondary ${liked ? 'liked' : ''}`} onClick={() => {
                toggleLike(currentTrack);
                addToast(liked ? 'Removed from Favorites' : 'Added to Favorites', liked ? 'info' : 'success', '#ff4081');
              }}>
                <Heart size={22} fill={liked ? '#ff4081' : 'none'} color={liked ? '#ff4081' : 'white'} />
              </button>
              <button className={`fp-btn secondary ${showLyrics ? 'active' : ''}`} title="Lyrics" onClick={() => setShowLyrics(!showLyrics)}>
                <Mic2 size={22} />
              </button>
              <div className="fp-volume-row">
                <button className="fp-btn secondary" onClick={() => setMuted(!muted)}>
                  {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
                </button>
                <div className="fp-volume-bar" onClick={handleVolumeChange}>
                  <div className="fp-volume-fill" style={{ width: `${(muted ? 0 : volume) * 100}%` }}></div>
                </div>
              </div>
              <button className="fp-btn secondary" onClick={() => setShowQueue(!showQueue)}>
                <ListMusic size={22} />
              </button>
            </div>
          </div>

          {/* Right Queue Panel */}
          <aside className="fp-queue-rail">
            <div className="fp-rail-header">
              <span className="fp-rail-label">Queue</span>
              <span className="fp-rail-sub">{queue.length} track{queue.length !== 1 ? 's' : ''} up next</span>
            </div>

            {/* Now Playing */}
            {currentTrack && (
              <div className="fp-queue-now-playing">
                <span className="fp-queue-section-label">Now Playing</span>
                <div className="fp-rail-item fp-queue-current" style={{ '--i': 0 }}>
                  <div className="fp-rail-art-wrap">
                    <img src={currentTrack.albumArtSmall || currentTrack.albumArt} alt={currentTrack.name} className="fp-rail-art" />
                    <div className="fp-rail-play-icon fp-now-playing-pulse">
                      <Music size={14} />
                    </div>
                  </div>
                  <div className="fp-rail-text">
                    <span className="fp-rail-name">{currentTrack.name}</span>
                    <span className="fp-rail-artist">{currentTrack.artist}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Queue Items */}
            <div className="fp-queue-items-section">
              {queue.length > 0 && (
                <>
                  <div className="fp-queue-section-header">
                    <span className="fp-queue-section-label">Up Next</span>
                    <button className="fp-queue-clear-btn" onClick={clearQueue}>Clear All</button>
                  </div>
                  <div className="fp-rail-items">
                    {queue.map((track, i) => (
                      <div key={track.id} className="fp-rail-item" style={{ '--i': i }}>
                        <div className="fp-rail-art-wrap" onClick={() => play(track)}>
                          <img src={track.albumArtSmall || track.albumArt} alt={track.name} className="fp-rail-art" />
                          <div className="fp-rail-play-icon">
                            <Play size={16} fill="white" />
                          </div>
                        </div>
                        <div className="fp-rail-text">
                          <span className="fp-rail-name">{track.name}</span>
                          <span className="fp-rail-artist">{track.artist}</span>
                        </div>
                        <div className="fp-rail-actions">
                          <button className="fp-rail-action-btn" title="Remove" onClick={() => removeFromQueue(track.id)}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {queue.length === 0 && (
                <div className="fp-queue-empty">
                  <ListMusic size={28} strokeWidth={1.2} />
                  <p>Queue is empty</p>
                  <span>Add songs from suggestions or search</span>
                </div>
              )}
            </div>

            {/* Recently Played */}
            {history.length > 0 && (
              <div className="fp-queue-history-section">
                <span className="fp-queue-section-label">Recently Played</span>
                <div className="fp-rail-items">
                  {history.slice(0, 4).map((track, i) => (
                    <div key={track.id + '-hist-' + i} className="fp-rail-item fp-history-item" style={{ '--i': i }}>
                      <div className="fp-rail-art-wrap" onClick={() => play(track)}>
                        <img src={track.albumArtSmall || track.albumArt} alt={track.name} className="fp-rail-art" />
                        <div className="fp-rail-play-icon">
                          <Play size={16} fill="white" />
                        </div>
                      </div>
                      <div className="fp-rail-text">
                        <span className="fp-rail-name">{track.name}</span>
                        <span className="fp-rail-artist">{track.artist}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};

export default FullScreenPlayer;
