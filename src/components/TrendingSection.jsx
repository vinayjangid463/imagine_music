import React from 'react';
import { PlayCircle, Heart, ListPlus, PlusCircle, ChevronRight, Sparkles, ArrowLeft } from 'lucide-react';
import { TRENDING_BOLLYWOOD, TRENDING_INTERNATIONAL } from '../services/trending';

const TrendingCardList = ({ songs, likedSongs, onPlay, onAction, onSeeMore }) => (
  <div className="horizontal-scroll">
    {songs.slice(0, 8).map((s, i) => {
      const isTrackLiked = likedSongs.some(ls => ls.name === s.name);
      return (
        <div key={i} className="trending-card-premium glass-panel" onClick={() => onPlay(s)}>
          <div className="trending-card-image">
            <img src={s.cover} alt="" />
            <div className="trending-play-overlay"><PlayCircle size={24} /></div>
          </div>
          <div className="trending-card-details">
            <span className="trending-song-name">{s.name}</span>
            <span className="trending-artist-name">{s.artist}</span>
          </div>
          <div className="trending-card-actions">
            <button className={`trending-act-btn ${isTrackLiked ? 'active' : ''}`} onClick={(e) => { e.stopPropagation(); onAction(s, 'like'); }}>
              <Heart size={14} fill={isTrackLiked ? 'var(--accent-primary)' : 'none'} />
            </button>
            <button className="trending-act-btn" onClick={(e) => { e.stopPropagation(); onAction(s, 'queue'); }}><ListPlus size={14} /></button>
            <button className="trending-act-btn" onClick={(e) => { e.stopPropagation(); onAction(s, 'playlist'); }}><PlusCircle size={14} /></button>
          </div>
        </div>
      );
    })}
    <div className="trending-card see-more-card glass-panel" onClick={onSeeMore}>
      <div className="see-more-icon"><ChevronRight size={24} /></div>
      <span>More</span>
    </div>
  </div>
);

const TrendingSection = ({ likedSongs, onPlay, onAction, onShowMore }) => (
  <div className="trending-container">
    <div className="trending-header-row">
      <h4 className="trending-title"><Sparkles size={18} /> Instagram Trending Music</h4>
    </div>
    
    <div className="trending-section">
      <div className="trending-section-head">
        <span className="trending-category-label">Bollywood Hits</span>
        <button className="see-more-btn" onClick={() => onShowMore('bollywood')}>See More <ChevronRight size={14} /></button>
      </div>
      <TrendingCardList songs={TRENDING_BOLLYWOOD} likedSongs={likedSongs} onPlay={onPlay} onAction={onAction} onSeeMore={() => onShowMore('bollywood')} />
    </div>

    <div className="trending-section">
      <div className="trending-section-head">
        <span className="trending-category-label">International Top</span>
        <button className="see-more-btn" onClick={() => onShowMore('international')}>See More <ChevronRight size={14} /></button>
      </div>
      <TrendingCardList songs={TRENDING_INTERNATIONAL} likedSongs={likedSongs} onPlay={onPlay} onAction={onAction} onSeeMore={() => onShowMore('international')} />
    </div>
  </div>
);

export const TrendingFullPage = ({ category, likedSongs, onPlay, onAction, onBack }) => {
  const songs = category === 'bollywood' ? TRENDING_BOLLYWOOD : TRENDING_INTERNATIONAL;
  const title = category === 'bollywood' ? 'Bollywood Trending' : 'International Trending';

  return (
    <div className="trending-page-overlay glass-panel">
      <header className="trending-page-header">
        <button className="back-btn" onClick={onBack}><ArrowLeft size={20} /> Back</button>
        <h2 className="trending-page-title"><Sparkles size={20} color="#b08dff" /> {title}</h2>
      </header>
      <div className="trending-grid-full">
        {songs.map((s, i) => {
          const isTrackLiked = likedSongs.some(ls => ls.name.toLowerCase() === s.name.toLowerCase() && ls.artist.toLowerCase() === s.artist.toLowerCase());
          return (
            <div key={i} className="trending-row-premium glass-panel" onClick={() => onPlay(s)}>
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
                <button className={`trending-act-btn ${isTrackLiked ? 'active' : ''}`} onClick={(e) => { e.stopPropagation(); onAction(s, 'like'); }}>
                  <Heart size={16} fill={isTrackLiked ? 'var(--accent-primary)' : 'none'} />
                </button>
                <button className="trending-act-btn" onClick={(e) => { e.stopPropagation(); onAction(s, 'queue'); }}><ListPlus size={16} /></button>
                <button className="trending-act-btn" onClick={(e) => { e.stopPropagation(); onAction(s, 'playlist'); }}><PlusCircle size={16} /></button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default TrendingSection;
