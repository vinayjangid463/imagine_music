import React, { useRef } from 'react';
import { Upload, Music, MessageSquare, X, Sparkles, Send } from 'lucide-react';

const ImageAISection = ({
  imagePreview,
  dragOver,
  setDragOver,
  handleFileDrop,
  handleFileSelect,
  aiLimitedMode,
  imageViewMode,
  setImageViewMode,
  clearImage,
  captions,
  loadingCaptions,
  captionLanguage,
  handleLanguageChange,
}) => {
  const fileInputRef = useRef(null);

  return (
    <>
      {!imagePreview ? (
        <div className={`image-dropzone ${dragOver ? 'drag-over' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleFileDrop}
          onClick={() => fileInputRef.current?.click()}>
          <input type="file" ref={fileInputRef} accept="image/*" onChange={handleFileSelect} style={{ display: 'none' }} />
          <Upload size={44} strokeWidth={1.5} />
          <p className="dropzone-title">Drop an image or click to upload</p>
          <p className="dropzone-sub">AI extracts mood & vibe → diverse song recommendations</p>
          {aiLimitedMode && (
            <div className="limited-mode-badge" style={{ marginTop: '10px', fontSize: '12px', color: '#b08dff', fontWeight: '500' }}>
              ⚡ AI Busy: High-Speed Mode ON
            </div>
          )}
        </div>
      ) : (
        <div className="image-result-layout">
          <div className={`image-main-pane ${imageViewMode === 'captions' ? 'with-caption' : ''}`}>
            <div className="image-preview-wrapper glass-panel">
              <img src={imagePreview} alt="Uploaded" className="image-preview-glow" />
              <div className="image-actions-overlay">
                <button className={`mode-toggle-btn ${imageViewMode === 'songs' ? 'active' : ''}`} onClick={() => setImageViewMode('songs')}>
                  <Music size={18} /> Songs
                </button>
                <button className={`mode-toggle-btn ${imageViewMode === 'captions' ? 'active' : ''}`} onClick={() => setImageViewMode('captions')}>
                  <MessageSquare size={18} /> Captions
                </button>
                <button className="image-close-btn" onClick={clearImage}><X size={18} /></button>
              </div>
            </div>

            {imageViewMode === 'captions' && (
              <div className="caption-sidebar glass-panel">
                <div className="caption-sidebar-header">
                  <Sparkles size={18} color="#b08dff" />
                  <h5>AI Captions</h5>
                  <div className="lang-selector">
                    {['English', 'Hindi', 'Hinglish'].map(l => (
                      <button key={l} className={`lang-pill ${captionLanguage === l ? 'active' : ''}`} 
                        onClick={() => handleLanguageChange(l)}>
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="caption-list">
                  {loadingCaptions ? (
                    <div className="caption-loading">
                      <div className="shimmer-line"></div>
                      <div className="shimmer-line"></div>
                      <div className="shimmer-line"></div>
                    </div>
                  ) : captions.map((c, idx) => (
                    <div key={idx} className="caption-item glass-panel">
                      <p>{c}</p>
                      <button className="copy-caption-btn" onClick={() => navigator.clipboard.writeText(c)}>
                        <Send size={14} /> Copy
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default ImageAISection;
