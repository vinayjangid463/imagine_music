import React, { useState } from 'react';
import { Play, Pause, SkipForward, SkipBack, Volume2, VolumeX, ListMusic, X, Trash2, ChevronUp, ChevronDown, Shuffle, Repeat } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useAuth } from '../context/AuthContext';

const AudioPlayer = ({ onExpandClick }) => {
  const {
    currentTrack, isPlaying, togglePlay, playNext, playPrev,
    queue, removeFromQueue, clearQueue, showQueue, setShowQueue,
    progress, duration, seek, volume, setVolume, muted, setMuted,
    playAll, isLoadingAudio, isShuffle, toggleShuffle, repeatMode, toggleRepeat
  } = usePlayer();

  const { playlists, deletePlaylist } = useAuth();

  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState('queue'); // 'queue' | 'playlists'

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

  if (!currentTrack) return null;

  return (
    <>
      {/* Main player bar */}
      <div className={`audio-player ${expanded ? 'expanded' : ''}`}>
        {/* Full-width progress bar on top */}
        <div className="player-top-progress" onClick={handleSeek}>
          <div className="player-top-progress-fill" style={{ width: duration ? `${(progress / duration) * 100}%` : '0%' }}></div>
        </div>

        <div className="player-inner">
          {/* Track info */}
          <div className="player-track-info" onClick={onExpandClick}>
            <img src={currentTrack.albumArtSmall || currentTrack.albumArt} alt="" className="player-album-art" />
            <div className="player-text">
              <p className="player-track-name">{currentTrack.name}</p>
              <p className="player-artist-name">{currentTrack.artist}</p>
            </div>
          </div>

          {/* Controls */}
          <div className="player-controls">
            <div className="player-buttons">
              <button className={`player-btn ${isShuffle ? 'active' : ''}`} onClick={toggleShuffle} title="Shuffle">
                <Shuffle size={16} />
              </button>
              <button className="player-btn" onClick={playPrev} title="Previous"><SkipBack size={18} /></button>
              <button className={`player-btn primary ${isLoadingAudio ? 'loading-pulse' : ''}`} onClick={togglePlay} disabled={isLoadingAudio}>
                {isLoadingAudio ? (
                  <div className="spinner-border" style={{width: '18px', height: '18px', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: 'white', borderRadius: '50%', animation: 'spin 1s linear infinite'}}></div>
                ) : isPlaying ? (
                  <Pause size={20} fill="white" />
                ) : (
                  <Play size={20} fill="white" />
                )}
              </button>
              <button className="player-btn" onClick={playNext} title="Next"><SkipForward size={18} /></button>
              <button className={`player-btn ${repeatMode !== 'none' ? 'active' : ''}`} onClick={toggleRepeat} title={`Repeat: ${repeatMode}`}>
                <Repeat size={16} />
                {repeatMode === 'one' && <span className="repeat-one-indicator">1</span>}
              </button>
            </div>
            <div className="player-time-row">
              <span className="player-time">{formatTime(progress)}</span>
              <div className="player-progress-bar" onClick={handleSeek}>
                <div className="player-progress-fill" style={{ width: duration ? `${(progress / duration) * 100}%` : '0%' }}></div>
              </div>
              <span className="player-time">{formatTime(duration)}</span>
            </div>
          </div>

          {/* Right side */}
          <div className="player-right">
            <button className="player-btn" onClick={() => setMuted(!muted)} title={muted ? 'Unmute' : 'Mute'}>
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <div className="volume-bar" onClick={handleVolumeChange}>
              <div className="volume-fill" style={{ width: `${(muted ? 0 : volume) * 100}%` }}></div>
            </div>
            <button className={`player-btn ${showQueue ? 'active' : ''}`} onClick={() => setShowQueue(!showQueue)} title="Queue & Playlists">
              <ListMusic size={18} />
            </button>
            {queue.length > 0 && <span className="queue-badge">{queue.length}</span>}
          </div>
        </div>
      </div>

      {/* Queue / Playlist Sidebar */}
      {showQueue && (
        <div className="queue-sidebar glass-panel">
          <div className="queue-header">
            <div className="queue-tabs">
              <button className={`queue-tab ${activeTab === 'queue' ? 'active' : ''}`} onClick={() => setActiveTab('queue')}>
                Queue ({queue.length})
              </button>
              <button className={`queue-tab ${activeTab === 'playlists' ? 'active' : ''}`} onClick={() => setActiveTab('playlists')}>
                Playlists ({playlists.length})
              </button>
            </div>
            <button className="player-btn" onClick={() => setShowQueue(false)}><X size={18} /></button>
          </div>

          {activeTab === 'queue' ? (
            <div className="queue-content">
              {/* Now playing */}
              {currentTrack && (
                <div className="queue-section">
                  <h4 className="queue-section-title">Now Playing</h4>
                  <div className="queue-item now-playing-item">
                    <img src={currentTrack.albumArtSmall || currentTrack.albumArt} alt="" className="queue-item-img" />
                    <div className="queue-item-text">
                      <span className="queue-item-name">{currentTrack.name}</span>
                      <span className="queue-item-artist">{currentTrack.artist}</span>
                    </div>
                    <div className="queue-eq-mini"><span></span><span></span><span></span></div>
                  </div>
                </div>
              )}

              {/* Up next */}
              <div className="queue-section">
                <div className="queue-section-header">
                  <h4 className="queue-section-title">Up Next</h4>
                  {queue.length > 0 && (
                    <button className="queue-clear-btn" onClick={clearQueue}>Clear All</button>
                  )}
                </div>
                {queue.length === 0 ? (
                  <p className="queue-empty">Queue is empty. Click + on any track to add it.</p>
                ) : (
                  queue.map((t, i) => (
                    <div key={`${t.id}-${i}`} className="queue-item">
                      <img src={t.albumArtSmall || t.albumArt} alt="" className="queue-item-img" />
                      <div className="queue-item-text">
                        <span className="queue-item-name">{t.name}</span>
                        <span className="queue-item-artist">{t.artist}</span>
                      </div>
                      <button className="queue-remove-btn" onClick={() => removeFromQueue(t.id)}>
                        <X size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="queue-content">
              {playlists.length === 0 ? (
                <p className="queue-empty">No playlists yet. Use the ••• menu on any track to create one.</p>
              ) : (
                playlists.map(pl => (
                  <div key={pl.id} className="playlist-card glass-panel">
                    <div className="playlist-card-header">
                      <div>
                        <h4 className="playlist-card-name">{pl.name}</h4>
                        <span className="playlist-card-count">{pl.tracks.length} tracks</span>
                      </div>
                      <div className="playlist-card-actions">
                        {pl.tracks.length > 0 && (
                          <button className="player-btn" onClick={() => playAll(pl.tracks)} title="Play all">
                            <Play size={16} fill="white" />
                          </button>
                        )}
                        <button className="player-btn" onClick={() => deletePlaylist(pl.id)} title="Delete">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    <div className="playlist-tracks">
                      {pl.tracks.slice(0, 5).map(t => (
                        <img key={t.id} src={t.albumArtSmall} alt="" className="playlist-mini-img" title={t.name} />
                      ))}
                      {pl.tracks.length > 5 && <span className="playlist-more">+{pl.tracks.length - 5}</span>}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
};

export default AudioPlayer;
