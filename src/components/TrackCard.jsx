import React, { useState, useRef } from 'react';
import { Play, Pause, Plus, ListPlus, MoreHorizontal, Heart } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTilt } from '../hooks/useTilt';
import { FastAverageColor } from 'fast-average-color';

const TrackCard = ({ track, collection = [], onAction }) => {
  const { play, isPlaying, currentTrack, addToQueue } = usePlayer();
  const { toggleLike, isLiked, playlists, createPlaylist, addTrackToPlaylist } = useAuth();
  const { addToast } = useToast();
  const liked = isLiked(track.id);
  const [showMenu, setShowMenu] = useState(false);
  const [showPlaylistMenu, setShowPlaylistMenu] = useState(false);
  const [glowColor, setGlowColor] = useState('rgba(255,255,255,0.05)');
  const cardRef = useRef(null);
  
  // Apply premium 3D tilt effect
  useTilt(cardRef, { max: 20, scale: 1.05, speed: 400, glare: true });

  const isCurrentlyPlaying = isPlaying && currentTrack?.id === track.id;
  const isCurrent = currentTrack?.id === track.id;

  const handleAddToPlaylist = (playlistId) => {
    addTrackToPlaylist(playlistId, track);
    const pl = playlists.find(p => p.id === playlistId);
    addToast(`Added to ${pl?.name || 'playlist'}`, 'success');
    setShowPlaylistMenu(false);
    setShowMenu(false);
    if (onAction) onAction('playlist');
  };

  const handleNewPlaylist = () => {
    const name = prompt('Playlist name:');
    if (name) {
      const newId = createPlaylist(name);
      if (newId) {
        addTrackToPlaylist(newId, track);
        addToast(`Created playlist "${name}"`, 'success');
      }
    }
    setShowPlaylistMenu(false);
    setShowMenu(false);
    if (onAction) onAction('playlist');
  };

  const handleImageLoad = async (e) => {
    try {
      const fac = new FastAverageColor();
      const color = await fac.getColorAsync(e.target);
      setGlowColor(`rgba(${color.value[0]}, ${color.value[1]}, ${color.value[2]}, 0.5)`);
    } catch (err) {}
  };

  return (
    <div 
      ref={cardRef}
      className={`track-card glass-panel ${isCurrent ? 'now-playing' : ''}`}
      style={{ '--glow-color': glowColor }}
    >
      <div className="track-image-container" onClick={() => play(track, collection)}>
        <img 
          src={track.albumArt || track.albumArtSmall} 
          alt={track.name} 
          className="track-image" 
          crossOrigin="anonymous"
          onLoad={handleImageLoad}
          loading="lazy" 
        />
        <div className={`play-overlay ${isCurrent ? 'active' : ''}`}>
          {isCurrentlyPlaying ? <Pause fill="white" size={32} /> : <Play fill="white" size={32} />}
        </div>
        {isCurrentlyPlaying && (
          <div className="equalizer-bars">
            <span></span><span></span><span></span><span></span>
          </div>
        )}
      </div>

      <div className="track-bottom-row">
        <div className="track-info" onClick={() => play(track, collection)}>
          <h3 className="track-name">{track.name}</h3>
          <p className="track-artist">{track.artist}</p>
        </div>

        <div className="track-actions">
          <button
            className={`track-action-btn like-btn ${liked ? 'liked' : ''}`}
            title={liked ? 'Unlike' : 'Like'}
            onClick={(e) => { 
              e.stopPropagation(); 
              toggleLike(track); 
              addToast(liked ? 'Removed from Favorites' : 'Added to Favorites', liked ? 'info' : 'success', '#ff4081');
              if (onAction) onAction('like');
            }}
          >
            <Heart size={16} fill={liked ? 'var(--accent-primary)' : 'none'} stroke={liked ? 'var(--accent-primary)' : 'currentColor'} />
          </button>
          <button className="track-action-btn" title="Add to queue" onClick={(e) => { 
            e.stopPropagation(); 
            addToQueue(track); 
            addToast('Added to Queue');
            if (onAction) onAction('queue');
          }}>
            <Plus size={16} />
          </button>
          <button className="track-action-btn" title="More options" onClick={(e) => { e.stopPropagation(); setShowMenu(!showMenu); }}>
            <MoreHorizontal size={16} />
          </button>
        </div>
      </div>

      {/* Context menu */}
      {showMenu && (
        <div className="track-context-menu glass-panel" onMouseLeave={() => { setShowMenu(false); setShowPlaylistMenu(false); }}>
          <button onClick={() => { 
            addToQueue(track); 
            addToast('Added to Queue');
            setShowMenu(false); 
            if (onAction) onAction('queue');
          }}>
            <Plus size={14} /> Add to Queue
          </button>
          <button onClick={() => setShowPlaylistMenu(!showPlaylistMenu)}>
            <ListPlus size={14} /> Add to Playlist
          </button>
          {showPlaylistMenu && (
            <div className="playlist-submenu">
              {playlists.map(pl => (
                <button key={pl.id} onClick={() => handleAddToPlaylist(pl.id)}>
                  {pl.name} ({pl.tracks.length})
                </button>
              ))}
              <button className="new-playlist-btn" onClick={handleNewPlaylist}>
                + New Playlist
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default TrackCard;
