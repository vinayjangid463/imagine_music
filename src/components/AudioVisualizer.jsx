import React from 'react';
import './AudioVisualizer.css';

const AudioVisualizer = ({ isPlaying, color = '#ffffff' }) => {
  // Generate 32 bars for a wide, detailed visualizer
  const bars = Array.from({ length: 32 });

  return (
    <div className={`audio-visualizer ${isPlaying ? 'active' : ''}`}>
      {bars.map((_, i) => {
        // Create a pseudo-random animation duration for each bar,
        // and adjust max height slightly to form a generic EQ curve
        const centerOffset = Math.abs(16 - i);
        const heightScale = 1 - (centerOffset / 20); 
        const animDuration = 0.3 + Math.random() * 0.5;
        const animDelay = Math.random() * -1;
        
        return (
          <div 
            key={i} 
            className="viz-bar"
            style={{
              '--bar-bg': color,
              '--bar-height': `${Math.max(20, heightScale * 100)}%`,
              '--anim-dur': `${animDuration}s`,
              '--anim-del': `${animDelay}s`,
            }}
          ></div>
        );
      })}
    </div>
  );
};

export default AudioVisualizer;
