import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import { useToast } from '../context/ToastContext';
import { Camera, LogOut, Heart, Mic, Clock, Edit2, Check, X, Crown, ChevronRight, ListMusic, Plus, Play, ListPlus } from 'lucide-react';

const ProfilePage = ({ isOpen, onClose }) => {
  const { user, isGuest, updateProfile, upgradeGuest, logout, playtime, likedSongs, shazamHistory, playlists, createPlaylist, addTrackToPlaylist, recentlyPlayed, setShowAuthModal } = useAuth();
  const { play, addToQueue, currentTrack } = usePlayer();
  const { addToast } = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (user && !isEditing) setEditName(user.displayName);
  }, [user, isEditing]);

  const [activeTab, setActiveTab] = useState('likes'); // likes, history, playlists
  const [activePlaylistId, setActivePlaylistId] = useState(null);
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [pickingForPlaylistId, setPickingForPlaylistId] = useState(null);

  if (!isOpen || !user) return null;

  const handlePhotoClick = () => {
    if (isGuest) return;
    fileInputRef.current?.click();
  };

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) return alert('Image must be less than 2MB');
      
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          const size = Math.min(img.width, img.height);
          canvas.width = 200; canvas.height = 200;
          ctx.beginPath();
          ctx.arc(100, 100, 100, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(img, (img.width - size)/2, (img.height - size)/2, size, size, 0, 0, 200, 200);
          updateProfile({ profilePhoto: canvas.toDataURL('image/jpeg', 0.8) });
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    }
  };

  const saveName = () => {
    if (editName.trim() && editName !== user.displayName) {
      updateProfile({ displayName: editName });
    }
    setIsEditing(false);
  };

  const formatPlaytime = (seconds) => {
    if (!seconds) return '0s';
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) return `${Math.floor(seconds/60)}m`;
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  };

  const handleCreatePlaylist = () => {
    if (!newPlaylistName.trim()) return;
    const newId = createPlaylist(newPlaylistName);
    setCreatingPlaylist(false);
    setNewPlaylistName('');
    if (newId) setPickingForPlaylistId(newId);
  };

  // If we are actively picking tracks for a playlist:
  if (pickingForPlaylistId) {
    const targetPlaylist = playlists.find(p => p.id === pickingForPlaylistId);
    if (!targetPlaylist) { setPickingForPlaylistId(null); return null; }
    
    // De-duplicate recommendations
    const existingIds = new Set(targetPlaylist.tracks.map(t => t.id));
    const recFavorites = likedSongs.filter(t => !existingIds.has(t.id)).slice(0, 15);
    const recRecent = recentlyPlayed.filter(t => !existingIds.has(t.id) && !recFavorites.some(f => f.id === t.id)).slice(0, 15);

    return (
      <div className={`p-overlay-premium open`}>
        <div className="p-card-premium slide-up">
          <div className="p-card-banner" style={{ height: '80px' }}>
            <div className="banner-gradient"></div>
            <button className="p-close-btn" onClick={() => { setPickingForPlaylistId(null); setActivePlaylistId(targetPlaylist.id); }}><X size={20} /></button>
          </div>
          <div style={{ padding: '0 2rem 2rem', marginTop: '-20px', position: 'relative', zIndex: 10 }}>
            <h2 style={{ fontSize: '1.4rem', color: '#fff', marginBottom: '1.5rem', fontFamily: "'Outfit', sans-serif" }}>
              Add to "{targetPlaylist.name}"
            </h2>

            {recFavorites.length > 0 && (
              <div style={{ marginBottom: '2rem' }}>
                <h4 style={{ fontSize: '0.9rem', color: '#ff6b8a', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Heart size={14} /> Recommended from Favorites
                </h4>
                <div className="p-v-list">
                  {recFavorites.map(track => (
                    <div key={'fav-'+track.id} className="p-hist-item" style={{ cursor: 'pointer' }} onClick={() => addTrackToPlaylist(targetPlaylist.id, track)}>
                      <img src={track.albumArtSmall || track.albumArt} style={{ width: 40, height: 40, borderRadius: 6, objectFit: 'cover' }} />
                      <div className="p-hist-main">
                        <h5>{track.name}</h5><span>{track.artist}</span>
                      </div>
                      <Plus size={18} color="#00e5ff" onClick={(e) => {
                        e.stopPropagation();
                        addTrackToPlaylist(targetPlaylist.id, track);
                        addToast(`Added to ${targetPlaylist.name}`);
                      }} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {recRecent.length > 0 && (
              <div>
                <h4 style={{ fontSize: '0.9rem', color: '#00e5ff', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Clock size={14} /> Recommended from your Vibe (Recent)
                </h4>
                <div className="p-v-list">
                  {recRecent.map(track => (
                    <div key={'rec-'+track.id} className="p-hist-item" style={{ cursor: 'pointer' }} onClick={() => addTrackToPlaylist(targetPlaylist.id, track)}>
                      <img src={track.albumArtSmall || track.albumArt} style={{ width: 40, height: 40, borderRadius: 6, objectFit: 'cover' }} />
                      <div className="p-hist-main">
                        <h5>{track.name}</h5><span>{track.artist}</span>
                      </div>
                      <Plus size={18} color="#00e5ff" onClick={(e) => {
                        e.stopPropagation();
                        addTrackToPlaylist(targetPlaylist.id, track);
                        addToast(`Added to ${targetPlaylist.name}`);
                      }} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(recFavorites.length === 0 && recRecent.length === 0) && (
              <div className="p-empty-state">
                <p>No recommendations left!</p>
                <span>You've added all your favorites and recent tracks.</span>
              </div>
            )}
            
            <button 
              onClick={() => { setPickingForPlaylistId(null); setActivePlaylistId(targetPlaylist.id); }} 
              className="auth-submit-btn" style={{ width: '100%', marginTop: '2rem' }}
            >
              Done Adding
            </button>
          </div>
        </div>
      </div>
    );
  }

  // If viewing a specific playlist
  if (activePlaylistId) {
    const targetPlaylist = playlists.find(p => p.id === activePlaylistId);
    if (!targetPlaylist) { setActivePlaylistId(null); return null; }
    
    const totalDuration = targetPlaylist.tracks.reduce((acc, t) => acc + (t.duration || 0), 0);

    return (
      <div className={`p-overlay-premium open`}>
        <div className="p-card-premium slide-up">
          <div className="p-card-banner" style={{ height: '180px', background: 'linear-gradient(135deg, #1e1e24, #121218)' }}>
            <div className="banner-gradient"></div>
            <button className="p-close-btn" style={{ left: '1.5rem', right: 'auto' }} onClick={() => setActivePlaylistId(null)}><ChevronRight style={{ transform: 'rotate(180deg)' }} size={20} /></button>
            <button className="p-close-btn" onClick={onClose}><X size={20} /></button>
            
            <div style={{ position: 'absolute', bottom: '1.5rem', left: '2rem', right: '2rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <h2 style={{ fontSize: '2rem', fontWeight: 800, color: '#fff', fontFamily: "'Outfit', sans-serif" }}>{targetPlaylist.name}</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', color: 'rgba(255,255,255,0.6)', fontSize: '0.85rem' }}>
                <span>{targetPlaylist.tracks.length} tracks</span>
                <span>•</span>
                <span><Clock size={12} style={{ display: 'inline', marginRight: 4 }} /> {formatPlaytime(totalDuration)}</span>
              </div>
            </div>
          </div>
          
          <div className="p-content-pane" style={{ paddingTop: '2rem' }}>
            <button onClick={() => setPickingForPlaylistId(targetPlaylist.id)} className="btn-upgrade-glow" style={{ marginBottom: '2rem' }}>
              <Plus size={16} /> Add Songs
            </button>
            
            {targetPlaylist.tracks.length === 0 ? (
              <div className="p-empty-state">
                <div className="empty-icon-ring" style={{ background: 'rgba(176,141,255,0.1)', color: '#b08dff', boxShadow: '0 0 0 10px rgba(176,141,255,0.03)' }}>
                  <ListMusic size={24} />
                </div>
                <p>It's quiet in here</p>
                <span>Add some tracks to get the vibe started</span>
              </div>
            ) : (
              <div className="p-v-list">
                {targetPlaylist.tracks.map((track, i) => (
                  <div key={track.id + i} className="p-hist-item" style={{ cursor: 'default' }}>
                    <div className="p-hist-idx" style={{ fontSize: '0.9rem', width: 20 }}>{i + 1}</div>
                    <img src={track.albumArtSmall || track.albumArt} style={{ width: 42, height: 42, borderRadius: 6, objectFit: 'cover' }} />
                    <div className="p-hist-main">
                      <h5 style={{ color: currentTrack?.id === track.id ? '#00e5ff' : '#fff' }}>{track.name}</h5>
                      <span>{track.artist}</span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button onClick={(e) => { e.stopPropagation(); play(track); }} className="p-edit-icon" title="Play">
                        <Play fill={currentTrack?.id === track.id ? '#00e5ff' : 'currentColor'} size={14} color={currentTrack?.id === track.id ? '#00e5ff' : "inherit"} />
                      </button>
                      <button onClick={(e) => { e.stopPropagation(); addToQueue(track); addToast('Added to Queue'); }} className="p-edit-icon" title="Push to Queue">
                        <ListPlus size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`p-overlay-premium ${isOpen ? 'open' : ''}`} onClick={(e) => { if (e.target.classList.contains('p-overlay-premium')) onClose(); }}>
      <div className={`p-card-premium ${isOpen ? 'slide-up' : ''}`}>
        
        {/* Banner area */}
        <div className="p-card-banner">
          <div className="banner-gradient"></div>
          <button className="p-close-btn" onClick={onClose}><X size={20} /></button>
        </div>

        {/* Floating Avatar */}
        <div className="p-avatar-section">
          <div className={`p-avatar-wrapper ${isGuest ? 'guest' : ''}`} onClick={handlePhotoClick}>
            {user.profilePhoto ? (
              <img src={user.profilePhoto} alt={user.displayName} className="p-avatar-img" />
            ) : (
              <div className="p-avatar-placeholder">
                {user.displayName?.charAt(0)?.toUpperCase() || '?'}
              </div>
            )}
            {!isGuest && (
              <div className="p-avatar-overlay">
                <Camera size={24} />
              </div>
            )}
            {isGuest && <div className="p-guest-badge-icon"><Crown size={14} /></div>}
            
            <input type="file" ref={fileInputRef} onChange={handlePhotoChange} accept="image/*" style={{ display: 'none' }} />
          </div>
          
          <div className="p-user-info">
            {isEditing ? (
              <div className="p-edit-name-wrap">
                <input 
                  type="text" 
                  autoFocus 
                  value={editName} 
                  onChange={e => setEditName(e.target.value)} 
                  onKeyDown={e => e.key === 'Enter' && saveName()} 
                  className="p-name-input"
                />
                <button onClick={saveName} className="p-save-btn"><Check size={16} /></button>
              </div>
            ) : (
              <div className="p-name-wrap">
                <h2>{user.displayName}</h2>
                {!isGuest && <button className="p-edit-icon" onClick={() => setIsEditing(true)}><Edit2 size={16} /></button>}
              </div>
            )}
            
            <div className="p-username-badge">
              @{user.username}
              {isGuest && <span className="p-guest-tag">Temporary</span>}
            </div>
          </div>
        </div>

        {/* Upgrade Banner for Guests */}
        {isGuest && (
          <div className="p-upgrade-card">
            <div className="p-upgrade-glow"></div>
            <div className="p-upgrade-content">
              <h4>Guest Session Active</h4>
              <p>Your history and likes will be lost in {Math.floor((user.guestExpiresAt - Date.now())/60000)} minutes.</p>
              <button onClick={() => { onClose(); setShowAuthModal(true); }} className="btn-upgrade-glow">
                Save Account <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Stats Grid */}
        <div className="p-stats-grid">
          <div className="p-stat-box p-stat-playtime" style={{ color: '#b08dff' }}>
            <Clock size={20} className="p-stat-icon" />
            <div className="p-stat-val">{formatPlaytime(playtime)}</div>
            <div className="p-stat-label">Listening Time</div>
          </div>
          <div className="p-stat-box p-stat-likes text-pink">
            <Heart size={20} className="p-stat-icon" />
            <div className="p-stat-val">{likedSongs.length}</div>
            <div className="p-stat-label">Favorites</div>
          </div>
          <div className="p-stat-box p-stat-shazam text-cyan">
            <Mic size={20} className="p-stat-icon" />
            <div className="p-stat-val">{shazamHistory.length}</div>
            <div className="p-stat-label">Shazam Finds</div>
          </div>
        </div>

        <div className="p-divider" />

        {/* Toggle Tabs */}
        <div className="p-tabs-wrap">
          <button className={`p-tab-btn ${activeTab === 'likes' ? 'active pink' : ''}`} onClick={() => setActiveTab('likes')}>
            <Heart size={16} /> Liked
          </button>
          <button className={`p-tab-btn ${activeTab === 'playlists' ? 'active' : ''}`} style={activeTab === 'playlists' ? { background: 'rgba(176,141,255,0.1)', color: '#b08dff', borderColor: 'rgba(176,141,255,0.3)' } : {}} onClick={() => setActiveTab('playlists')}>
            <ListMusic size={16} /> Playlists
          </button>
          <button className={`p-tab-btn ${activeTab === 'history' ? 'active cyan' : ''}`} onClick={() => setActiveTab('history')}>
            <Mic size={16} /> Shazam
          </button>
        </div>

        {/* Content Area */}
        <div className="p-content-pane">
          {activeTab === 'likes' && (
            <div className="p-likes-container">
              {likedSongs.length === 0 ? (
                <div className="p-empty-state">
                  <div className="empty-icon-ring pink"><Heart size={24} /></div>
                  <p>No favorites yet</p>
                  <span>Tap the heart on any song to save it</span>
                </div>
              ) : (
                <div className="p-h-scroll">
                  {likedSongs.map((track) => (
                    <div key={track.id} className="p-track-card-mini" onClick={() => play(track)}>
                      <img src={track.albumArtSmall || track.albumArt} alt={track.name} />
                      <div className="p-card-grad"></div>
                      <div className="p-card-info">
                        <h5>{track.name}</h5>
                        <span>{track.artist}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'playlists' && (
            <div className="p-playlists-container" style={{ paddingRight: '2rem' }}>
              {creatingPlaylist ? (
                <div style={{ background: 'rgba(255,255,255,0.03)', padding: '1.5rem', borderRadius: 16, border: '1px solid rgba(176,141,255,0.3)', marginBottom: '1rem' }}>
                  <h4 style={{ color: '#fff', fontSize: '1.1rem', marginBottom: '1rem' }}>Name your playlist</h4>
                  <input 
                    type="text" autoFocus
                    className="auth-input" style={{ background: 'rgba(0,0,0,0.4)', padding: '0.8rem 1rem', marginBottom: '1rem' }}
                    placeholder="E.g., Late Night Drives..."
                    value={newPlaylistName} onChange={(e) => setNewPlaylistName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleCreatePlaylist()}
                  />
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button className="auth-submit-btn" style={{ flex: 1, padding: '0.6rem' }} onClick={handleCreatePlaylist}>Create & Add Songs</button>
                    <button className="auth-back-btn" style={{ flex: 1, margin: 0, justifyContent: 'center', background: 'rgba(255,255,255,0.05)', borderRadius: 'var(--radius-md)' }} onClick={() => setCreatingPlaylist(false)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setCreatingPlaylist(true)} style={{ width: '100%', padding: '1.2rem', background: 'rgba(176,141,255,0.08)', border: '1px dashed rgba(176,141,255,0.3)', borderRadius: 16, color: '#b08dff', fontFamily: "'Outfit', sans-serif", fontWeight: 600, fontSize: '1rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginBottom: '1.5rem', transition: '0.2s' }}>
                  <Plus size={18} /> Create New Playlist
                </button>
              )}

              {playlists.length === 0 ? (
                !creatingPlaylist && (
                  <div className="p-empty-state">
                    <div className="empty-icon-ring" style={{ background: 'rgba(176,141,255,0.1)', color: '#b08dff', boxShadow: '0 0 0 10px rgba(176,141,255,0.03)' }}>
                      <ListMusic size={24} />
                    </div>
                    <p>No playlists yet</p>
                    <span>Curate your own perfect vibe.</span>
                  </div>
                )
              ) : (
                <div className="p-v-list">
                  {playlists.map((pl) => {
                    const totalDuration = pl.tracks.reduce((acc, t) => acc + (t.duration || 0), 0);
                    return (
                      <div key={pl.id} className="p-hist-item" style={{ cursor: 'pointer', padding: '1.2rem', gap: '1.2rem' }} onClick={() => setActivePlaylistId(pl.id)}>
                        <div style={{ width: 50, height: 50, borderRadius: 8, background: 'linear-gradient(135deg, #2a2a35, #121216)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#b08dff', flexShrink: 0 }}>
                          <ListMusic size={24} />
                        </div>
                        <div className="p-hist-main">
                          <h5 style={{ fontSize: '1.1rem', marginBottom: '0.2rem' }}>{pl.name}</h5>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', opacity: 0.8 }}><Music size={12} /> {pl.tracks.length} songs • {formatPlaytime(totalDuration)}</span>
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                          {pl.tracks.length > 0 && (
                            <button 
                              onClick={(e) => { e.stopPropagation(); playAll(pl.tracks); addToast(`Playing ${pl.name}`); }}
                              className="p-edit-icon"
                              title="Play Playlist"
                            >
                              <Play size={16} fill="currentColor" />
                            </button>
                          )}
                          <ChevronRight size={20} color="rgba(255,255,255,0.2)" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <div className="p-history-container">
              {shazamHistory.length === 0 ? (
                <div className="p-empty-state">
                  <div className="empty-icon-ring cyan"><Mic size={24} /></div>
                  <p>No history yet</p>
                  <span>Use Shazam to identify songs playing around you</span>
                </div>
              ) : (
                <div className="p-v-list">
                  {shazamHistory.map((item, idx) => (
                    <div key={idx} className="p-hist-item">
                      <div className="p-hist-idx">{idx + 1 < 10 ? `0${idx+1}` : idx+1}</div>
                      <div className="p-hist-main">
                        <h5>{item.name}</h5>
                        <span>{item.artist}</span>
                      </div>
                      <div className={`profile-shazam-conf ${item.confidence === 'high' ? 'high' : item.confidence === 'low' ? 'low' : 'medium'}`}>
                        {item.confidence}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-footer-actions">
          <button onClick={() => { onClose(); logout(); }} className="btn-logout-premium">
            <LogOut size={16} /> Log Out
          </button>
          <div className="p-member-date">Joined {new Date(user.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</div>
        </div>
      </div>
    </div>
  );
};

// Quick helper to avoid errors if ArrowRight wasn't imported above
const ArrowRight = ({ size }) => <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>;

export default ProfilePage;
