import React from 'react';
import { Play } from 'lucide-react';

const TrackCard = ({ track }) => {
  // Last.fm image array handling
  const imageUrl = track.image && track.image.length > 2 
    ? track.image[2]['#text'] 
    : 'https://via.placeholder.com/150/111111/FFFFFF/?text=NO+COVER';

  return (
    <a href={track.url} target="_blank" rel="noopener noreferrer" className="track-card glass-panel">
      <div className="track-image-container">
         <img src={imageUrl} alt={track.name} className="track-image" />
         <div className="play-overlay">
           <Play fill="white" size={32} />
         </div>
      </div>
      <div className="track-info">
        <h3 className="track-name">{track.name}</h3>
        <p className="track-artist">{track.artist?.name || track.artist}</p>
      </div>
    </a>
  );
};

export default TrackCard;
