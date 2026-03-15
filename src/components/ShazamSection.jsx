import React from 'react';
import { Mic, MicOff } from 'lucide-react';

const ShazamSection = ({ isListening, shazamStatus, onStart, onStop }) => (
  <div className="shazam-glass-container">
    <div className={`shazam-visual ${isListening ? 'active' : ''}`}>
      <div className="shazam-ring-container">
        <div className="shazam-ring r1"></div>
        <div className="shazam-ring r2"></div>
        <div className="shazam-ring r3"></div>
        <div className="shazam-ring r4"></div>
      </div>
      <button className={`shazam-btn-large ${isListening ? 'listening' : ''}`} onClick={isListening ? onStop : onStart}>
        {isListening ? <MicOff size={42} strokeWidth={1.5} /> : <Mic size={42} strokeWidth={1.5} />}
      </button>
    </div>
    
    <div className="shazam-text-content">
      <h3 className="shazam-title">{isListening ? 'Listening...' : 'Tap to Shazam'}</h3>
      <p className="shazam-label">{shazamStatus || 'Identify any song playing around you instantly.'}</p>
    </div>

    {isListening && (
      <div className="shazam-waveform-premium">
        {Array.from({ length: 24 }).map((_, i) => (
          <div key={i} className="wave-bar-premium" style={{ animationDelay: `${i * 0.05}s` }}></div>
        ))}
      </div>
    )}
  </div>
);

export default ShazamSection;
