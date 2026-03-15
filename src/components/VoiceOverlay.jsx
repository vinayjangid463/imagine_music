import React from 'react';
import { Mic } from 'lucide-react';
import { voiceAssistant } from '../services/voiceAssistant';

const VoiceOverlay = ({ isActive, status, transcript, onDismiss, onToggle }) => {
  if (!isActive) return null;

  return (
    <>
      {/* Full-screen overlay */}
      <div className={`voice-active-overlay status-${status}`} onClick={onDismiss}>
        <div className="siri-orb-container" onClick={(e) => e.stopPropagation()}>
          <div className="siri-orb siri-orb-1"></div>
          <div className="siri-orb siri-orb-2"></div>
          <div className="siri-orb siri-orb-3"></div>
          <div className="siri-orb siri-orb-4"></div>
          <div className="siri-orb-core">
            <Mic size={32} className="siri-mic-icon" />
          </div>
        </div>
        
        <div className="siri-transcript-container" onClick={(e) => e.stopPropagation()}>
          <p className="voice-transcript siri-style">{transcript || 'Imagine Music'}</p>
          <div className="siri-hint">
            {status === 'listening' ? 'Listening carefully...' : 
             status === 'thinking' ? 'Vibe syncing...' : 'Executing command...'}
          </div>
        </div>
        <p className="voice-tap-hint">Tap background to dismiss</p>
      </div>
    </>
  );
};

export const FloatingMicButton = ({ isActive, onToggle }) => (
  <button className="siri-floating-trigger" onClick={onToggle}>
    <Mic className="mic-icon" size={28} />
  </button>
);

export default VoiceOverlay;
