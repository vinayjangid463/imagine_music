import React, { useEffect, useState } from 'react';
import { CheckCircle, Info, XCircle, X } from 'lucide-react';

const Toast = ({ message, type = 'success', duration = 3000, color = 'var(--accent-primary)', onIdClose }) => {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false);
      setTimeout(onIdClose, 300); // Wait for fade out animation
    }, duration);
    return () => clearTimeout(timer);
  }, [duration, onIdClose]);

  const icons = {
    success: <CheckCircle size={18} style={{ color: '#00ff82' }} />,
    error: <XCircle size={18} style={{ color: '#ff6b6b' }} />,
    info: <Info size={18} style={{ color: color }} />,
  };

  return (
    <div className={`toast-notification ${visible ? 'show' : 'hide'} glass-panel`}>
      <div className="toast-icon">{icons[type]}</div>
      <div className="toast-content">
        <p className="toast-message">{message}</p>
      </div>
      <button className="toast-close" onClick={() => setVisible(false)}>
        <X size={14} />
      </button>
      <div className="toast-progress" style={{ '--duration': `${duration}ms`, '--progress-color': type === 'success' ? '#00ff82' : color }}></div>
    </div>
  );
};

export default Toast;
