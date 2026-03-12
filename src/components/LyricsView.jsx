import React, { useState, useEffect, useRef, useCallback } from 'react';
import './LyricsView.css';

const LyricsView = ({ track, progress }) => {
  const [lyricsData, setLyricsData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const scrollRef = useRef(null);
  const prevTrackId = useRef(null);

  // Fetch lyrics whenever track changes
  useEffect(() => {
    if (!track || track.id === prevTrackId.current) return;
    prevTrackId.current = track.id;

    const fetchLyrics = async () => {
      setLoading(true);
      setError(null);
      setLyricsData(null);
      setActiveIndex(-1);

      // Try multiple search strategies for better hit rate
      const strategies = [
        // Strategy 1: exact name + artist
        `track_name=${encodeURIComponent(track.name)}&artist_name=${encodeURIComponent(track.artist)}`,
        // Strategy 2: cleaned song name (remove feat., remix, etc.)
        `track_name=${encodeURIComponent(track.name.replace(/\s*[\(\[].*?[\)\]]/g, '').trim())}&artist_name=${encodeURIComponent(track.artist.split(/[,&]/)[0].trim())}`,
        // Strategy 3: search endpoint
        null
      ];

      for (const params of strategies) {
        try {
          let url;
          if (params) {
            url = `https://lrclib.net/api/get?${params}`;
          } else {
            // Use the search endpoint as a last resort
            const q = `${track.name} ${track.artist}`.substring(0, 60);
            url = `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`;
          }

          const res = await fetch(url);
          if (!res.ok) continue;

          const data = await res.json();
          // search endpoint returns array
          const result = Array.isArray(data) ? data[0] : data;

          if (result && (result.syncedLyrics || result.plainLyrics)) {
            setLyricsData(result);
            setLoading(false);
            return;
          }
        } catch (err) {
          continue;
        }
      }

      setError("Lyrics not found for this track.");
      setLoading(false);
    };

    fetchLyrics();
  }, [track]);

  // Parse synced lyrics into array of {time, text}
  const parsedLyrics = React.useMemo(() => {
    if (!lyricsData || !lyricsData.syncedLyrics) return null;
    const lines = lyricsData.syncedLyrics.split('\n');
    return lines.map(line => {
      const match = line.match(/\[(\d+):(\d+(?:\.\d+)?)\](.*)/);
      if (match) {
        const m = parseInt(match[1]);
        const s = parseFloat(match[2]);
        return { time: m * 60 + s, text: match[3].trim() };
      }
      return null;
    }).filter(Boolean);
  }, [lyricsData]);

  // Update active line based on progress — use useCallback for performance
  const findActiveIndex = useCallback((currentProgress) => {
    if (!parsedLyrics || parsedLyrics.length === 0) return -1;
    for (let i = parsedLyrics.length - 1; i >= 0; i--) {
      if (currentProgress >= parsedLyrics[i].time) {
        return i;
      }
    }
    return -1;
  }, [parsedLyrics]);

  // Track progress changes and update active index
  useEffect(() => {
    const newIndex = findActiveIndex(progress);
    if (newIndex !== activeIndex) {
      setActiveIndex(newIndex);
    }
  }, [progress, findActiveIndex, activeIndex]);

  // Auto-scroll to active line
  useEffect(() => {
    if (activeIndex >= 0 && scrollRef.current) {
      const items = scrollRef.current.querySelectorAll('.lyric-line');
      const activeEl = items[activeIndex];
      if (activeEl) {
        const container = scrollRef.current;
        const containerHeight = container.clientHeight;
        const elTop = activeEl.offsetTop;
        const elHeight = activeEl.offsetHeight;
        const scrollTarget = elTop - (containerHeight / 2) + (elHeight / 2);
        container.scrollTo({ top: scrollTarget, behavior: 'smooth' });
      }
    }
  }, [activeIndex]);

  if (loading) return <div className="lyrics-container"><div className="lyrics-message">✨ Searching for lyrics...</div></div>;
  if (error) return <div className="lyrics-container"><div className="lyrics-message">{error}</div></div>;
  if (!lyricsData) return null;

  if (parsedLyrics && parsedLyrics.length > 0) {
    return (
      <div className="lyrics-container" ref={scrollRef}>
        <div className="lyrics-padding"></div>
        {parsedLyrics.map((line, i) => (
          <p 
            key={i} 
            className={`lyric-line ${i === activeIndex ? 'active' : ''} ${i < activeIndex ? 'passed' : ''}`}
          >
            {line.text || "♪"}
          </p>
        ))}
        <div className="lyrics-padding"></div>
      </div>
    );
  }

  // Fallback to plain lyrics
  if (lyricsData.plainLyrics) {
    return (
      <div className="lyrics-container static">
        {lyricsData.plainLyrics.split('\n').map((line, i) => (
          <p key={i} className="lyric-line-static">{line || "♪"}</p>
        ))}
      </div>
    );
  }

  return <div className="lyrics-container"><div className="lyrics-message">Instrumental / No lyrics available.</div></div>;
};

export default LyricsView;
