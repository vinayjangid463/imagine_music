import { useState, useEffect, useCallback } from 'react';

export const useTilt = (ref, options = {}) => {
  const { max = 15, scale = 1.05, speed = 400, glare = true } = options;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    let reqId;
    
    // Add glare effect element
    let glareEl;
    if (glare) {
      glareEl = document.createElement('div');
      glareEl.className = 'tilt-glare';
      const innerGlare = document.createElement('div');
      innerGlare.className = 'tilt-glare-inner';
      glareEl.appendChild(innerGlare);
      el.appendChild(glareEl);
      
      el.style.position = 'relative';
      el.style.overflow = 'hidden';
      // Inline styles for glare
      glareEl.style.position = 'absolute';
      glareEl.style.top = '0';
      glareEl.style.left = '0';
      glareEl.style.width = '100%';
      glareEl.style.height = '100%';
      glareEl.style.pointerEvents = 'none';
      
      innerGlare.style.position = 'absolute';
      innerGlare.style.top = '50%';
      innerGlare.style.left = '50%';
      innerGlare.style.pointerEvents = 'none';
      innerGlare.style.backgroundImage = `linear-gradient(0deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.4) 100%)`;
      innerGlare.style.width = `${el.offsetWidth * 2}px`;
      innerGlare.style.height = `${el.offsetWidth * 2}px`;
      innerGlare.style.transform = 'rotate(180deg) translate(-50%, -50%)';
      innerGlare.style.transformOrigin = '0% 0%';
      innerGlare.style.opacity = '0';
    }

    const handleMouseMove = (e) => {
      const rect = el.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      
      const xPct = Math.min(Math.max(x / rect.width, 0), 1);
      const yPct = Math.min(Math.max(y / rect.height, 0), 1);
      
      const tiltX = (max / 2 - xPct * max).toFixed(2);
      const tiltY = (yPct * max - max / 2).toFixed(2);
      
      reqId = requestAnimationFrame(() => {
        el.style.transform = `perspective(1000px) rotateX(${tiltY}deg) rotateY(${tiltX}deg) scale3d(${scale}, ${scale}, ${scale})`;
        
        if (glareEl) {
          const angle = Math.atan2(x - rect.width / 2, - (y - rect.height / 2)) * (180 / Math.PI);
          const innerGlare = glareEl.firstElementChild;
          innerGlare.style.transform = `rotate(${angle}deg) translate(-50%, -50%)`;
          innerGlare.style.opacity = `${xPct * 0.4}`;
        }
      });
    };

    const handleMouseLeave = () => {
      reqId = requestAnimationFrame(() => {
        el.style.transform = `perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)`;
        if (glareEl) {
          glareEl.firstElementChild.style.opacity = '0';
        }
      });
    };
    
    const handleMouseEnter = () => {
      el.style.transition = `transform ${speed}ms cubic-bezier(.03,.98,.52,.99)`;
      if (glareEl) {
        glareEl.firstElementChild.style.transition = `opacity ${speed}ms cubic-bezier(.03,.98,.52,.99)`;
      }
    };

    el.addEventListener('mousemove', handleMouseMove);
    el.addEventListener('mouseleave', handleMouseLeave);
    el.addEventListener('mouseenter', handleMouseEnter);

    return () => {
      cancelAnimationFrame(reqId);
      el.removeEventListener('mousemove', handleMouseMove);
      el.removeEventListener('mouseleave', handleMouseLeave);
      el.removeEventListener('mouseenter', handleMouseEnter);
      if (glareEl) el.removeChild(glareEl);
    };
  }, [ref, max, scale, speed, glare]);
};
