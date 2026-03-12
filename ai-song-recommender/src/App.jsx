import React, { useState, useEffect } from 'react';
import { Search, Upload, Music, Sparkles } from 'lucide-react';
import { searchTrack, getSimilarTracks, getTopTracksByTag } from './services/lastfm';
import TrackCard from './components/TrackCard';
import './components/TrackCard.css';
import './index.css';

const ADJECTIVES = ['Neon', 'Midnight', 'Quantum', 'Cosmic', 'Astral', 'Sonic', 'Lunar', 'Solar', 'Electric', 'Nova'];
const NOUNS = ['Samurai', 'Wave', 'Drifter', 'Nomad', 'Phantom', 'Ghost', 'Rider', 'Pulse', 'Echo', 'Vibe'];

const generateSessionName = () => {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  return `${adj} ${noun}`;
};

function App() {
  const [username, setUsername] = useState('');
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('search'); // 'search', 'image', 'genre'
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState([]);
  const [errorHeader, setErrorHeader] = useState('');

  useEffect(() => {
    setUsername(generateSessionName());
  }, []);

  const handleVibeCheck = async () => {
    if (!query.trim()) return;
    
    setLoading(true);
    setResults([]);
    setErrorHeader('');

    try {
      if (mode === 'search') {
        // Step 1: Search for the track strictly to find the artist
        const searchResults = await searchTrack(query);
        
        if (searchResults && searchResults.length > 0) {
          const topMatch = searchResults[0];
          setErrorHeader(`Vibes like: ${topMatch.name} by ${topMatch.artist}`);
          
          // Step 2: Get recommendations based on that track
          const similar = await getSimilarTracks(topMatch.artist, topMatch.name);
          setResults(similar);
          
          if(similar.length === 0) {
             setErrorHeader(`Found the track, but Last.fm has no similar recommendations for it.`);
          }
        } else {
          setErrorHeader(`Could not find a track matching "${query}". Try another vibe.`);
        }
      } else if (mode === 'genre') {
         setErrorHeader(`Top tracks for vibe: ${query}`);
         const tagTracks = await getTopTracksByTag(query);
         setResults(tagTracks);
         
         if(tagTracks.length === 0) {
            setErrorHeader(`No tracks found for genre/tag "${query}".`);
         }
      }
    } catch (err) {
      console.error(err);
      setErrorHeader("The vibes were too strong. An error occurred fetching the data.");
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleVibeCheck();
    }
  };

  return (
    <div className="app-container">
      <div className="blobs-container">
        <div className="blob blob-1"></div>
        <div className="blob blob-2"></div>
        <div className="blob blob-3"></div>
      </div>
      <div className="glass-overlay"></div>

      <main className="main-content">
        <header className="header">
          <div className="logo-area">
             <Sparkles className="logo-icon" size={32} />
             <h1 className="logo-text">Aura</h1>
          </div>
          <div className="user-badge" title="Frictionless Session Username">
            <span className="user-badge-text">{username}</span>
            <div className="user-avatar-placeholder">
              {username.charAt(0)}
            </div>
          </div>
        </header>

        <section className="hero-section">
           <h2 className="hero-title">Discover your next <span>obsession</span>.</h2>
           <p className="hero-subtitle">Instantly drop a song, mood, or genre to find tracks that match your exact vibe right now.</p>
           
           <div className="input-container glass-panel">
               <div className="input-tabs">
                 <button 
                  className={`tab-btn ${mode === 'search' ? 'active' : ''}`}
                  onClick={() => { setMode('search'); setQuery(''); setResults([]); setErrorHeader(''); }}
                 >
                    <Search size={18}/> Search Song
                 </button>
                 <button 
                  className={`tab-btn ${mode === 'genre' ? 'active' : ''}`}
                  onClick={() => { setMode('genre'); setQuery(''); setResults([]); setErrorHeader(''); }}
                 >
                    <Music size={18} /> Genres & Tags
                 </button>
                 <button 
                  className={`tab-btn ${mode === 'image' ? 'active' : ''}`}
                  onClick={() => setMode('image')}
                 >
                    <Upload size={18} /> Deep Image AI
                 </button>
               </div>
               
               <div className="input-area">
                  {mode === 'image' ? (
                     <div style={{ textAlign: 'center', padding: '2rem', color: 'rgba(255,255,255,0.6)' }}>
                        <Upload size={48} style={{ marginBottom: '1rem', opacity: 0.5 }} />
                        <p>Image-to-Music powered by Gemini AI.</p>
                        <p style={{ fontSize: '0.9rem', marginTop: '0.5rem' }}>Coming up next in the build process!</p>
                     </div>
                  ) : (
                    <div className="search-wrapper">
                      <Search className="search-icon" size={20} />
                      <input 
                        type="text" 
                        placeholder={mode === 'search' ? "Type a song like 'Blinding Lights'..." : "Type a genre like 'lo-fi' or 'synthpop'"} 
                        className="search-input" 
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={handleKeyDown}
                        autoFocus
                      />
                      <button className="action-btn" onClick={handleVibeCheck} disabled={loading}>
                        {loading ? 'Vibing...' : 'Vibe Check'}
                      </button>
                    </div>
                  )}
               </div>
           </div>
        </section>

        {/* Results Section */}
        {(loading || results.length > 0 || errorHeader) && (
          <section className="results-section">
            {errorHeader && <h3 className="results-header">{errorHeader}</h3>}
            
            {loading ? (
              <div className="loading-spinner">
                 <Sparkles size={48} />
              </div>
            ) : results.length > 0 ? (
               <div className="results-grid">
                 {results.map((track, idx) => (
                   <TrackCard key={`${track.name}-${idx}`} track={track} />
                 ))}
               </div>
            ) : null}
          </section>
        )}

      </main>
    </div>
  );
}

export default App;
