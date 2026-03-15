
/**
 * Imagine Voice Assistant v3.0
 * Ultra-low latency wake detection + premium female TTS.
 * Uses Web Speech API for always-on wake-word detection and command capture.
 * 
 * v3.0 Fixes:
 * - Robust auto-restart with exponential backoff
 * - Wake-word cooldown to prevent duplicate events
 * - Proper cleanup on stop()
 * - Better error recovery
 */
class VoiceAssistantService {
  constructor() {
    this.recognition = null;
    this.isListening = false;
    this.shouldBeListening = false;
    this.isCommandActive = false;
    this.commandTimeout = null;
    
    // Callbacks - set by App.jsx
    this.onCommand = null;
    this.onWakeWord = null;
    this.onTranscript = null;
    this.onStatusChange = null;
    this.onStatusUpdate = null;
    
    this.isOffline = !navigator.onLine;
    this.wakeWord = "imagine music";
    this.isProcessing = false;
    this.status = 'idle'; // 'idle' | 'listening' | 'thinking' | 'executing'
    this.selectedVoice = null;
    this.wakeWordCooldown = false;
    this.restartAttempts = 0;
    this.maxRestartAttempts = 10;

    // ─── Hot Intent Keywords (Interim Execution) ───
    this.hotIntents = [
      'pause', 'stop', 'play', 'resume', 'next', 'skip', 'shuffle', 
      'previous', 'go back', 'repeat', 'like', 'love this'
    ];

    // ─── Pre-load TTS Voice ───
    this._initVoice();
    if (window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = () => this._initVoice();
    }

    window.addEventListener('online', () => { 
      this.isOffline = false; 
      if (this.shouldBeListening) this._safeStart();
    });
    window.addEventListener('offline', () => { this.isOffline = true; });

    this._initRecognition();
  }

  _initRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.warn('[ImagineVoice] Speech Recognition not supported in this browser.');
      return;
    }

    this.recognition = new SpeechRecognition();
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.lang = 'en-US';
    this.recognition.maxAlternatives = 1;

    this.recognition.onresult = (event) => {
      this.restartAttempts = 0;

      const isWakeWord = (text) => {
        const t = text.toLowerCase();
        return t.includes('imagine music') || 
               (t.includes('imagine') && t.includes('music')) ||
               t.includes('imagined music') ||
               t.includes('image music') ||
               t.includes('imagine news') ||
               t.includes('hey imagine');
      };

      const stripWake = (text) => {
        return text
          .replace(/hey\s*/gi, '')
          .replace(/imagined?\s*music/gi, '')
          .replace(/imagined?\s*news/gi, '')
          .replace(/image\s*music/gi, '')
          .trim();
      };

      let interimTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const transcript = event.results[i][0].transcript.toLowerCase();
        
        if (event.results[i].isFinal) {
          const finalTranscript = transcript.trim();
          console.log('[ImagineVoice] Final:', finalTranscript);
          
          if (this.isCommandActive) {
            this.setStatus('thinking');
            const cleanFinal = stripWake(finalTranscript);
            if (cleanFinal.length > 1) {
              if (this.onCommand) this.onCommand(cleanFinal);
              this.isCommandActive = false;
              if (this.commandTimeout) clearTimeout(this.commandTimeout);
            }
          } else if (isWakeWord(finalTranscript)) {
            if (!this.wakeWordCooldown) {
              if (this.onWakeWord) this.onWakeWord();
              this.wakeWordCooldown = true;
              setTimeout(() => { this.wakeWordCooldown = false; }, 3000);
            }
            
            const commandPart = stripWake(finalTranscript);
            if (commandPart.length > 1) {
              if (this.onCommand) this.onCommand(commandPart);
            } else {
              this.isCommandActive = true;
              this.setStatus('listening');
              if (this.commandTimeout) clearTimeout(this.commandTimeout);
              this.commandTimeout = setTimeout(() => { 
                this.isCommandActive = false; 
                this.setStatus('idle');
              }, 10000);
            }
          }
        } else {
          interimTranscript += transcript;
          
          // ─── HOT INTENT DETECTION (Interim) ───
          if (this.isCommandActive) {
            const cleanInterim = stripWake(interimTranscript);
            const words = cleanInterim.split(/\s+/);
            const lastWord = words[words.length - 1];
            
            if (this.hotIntents.includes(lastWord) || this.hotIntents.includes(cleanInterim)) {
              console.log('[ImagineVoice] 🔥 Hot Intent detected:', cleanInterim);
              if (this.onCommand) this.onCommand(cleanInterim, true); // true = isHot
              this.isCommandActive = false;
              this.setStatus('executing');
              if (this.commandTimeout) clearTimeout(this.commandTimeout);
            }
          }
        }
      }

      // Fast wake detection from interim
      if (!this.isCommandActive && !this.wakeWordCooldown && isWakeWord(interimTranscript)) {
        if (this.onWakeWord) this.onWakeWord();
        this.isCommandActive = true;
        this.setStatus('listening');
        this.wakeWordCooldown = true;
        setTimeout(() => { this.wakeWordCooldown = false; }, 3000);
        if (this.commandTimeout) clearTimeout(this.commandTimeout);
        this.commandTimeout = setTimeout(() => { 
          this.isCommandActive = false; 
          this.setStatus('idle');
        }, 10000);
      }

      if (this.onTranscript) {
        const displayTranscript = this.isCommandActive ? stripWake(interimTranscript) : interimTranscript;
        this.onTranscript(displayTranscript);
      }
    };

    this.recognition.onstart = () => {
      this.isListening = true;
      this.restartAttempts = 0;
      if (this.onStatusChange) this.onStatusChange(true);
    };

    this.recognition.onend = () => {
      this.isListening = false;
      if (this.onStatusChange) this.onStatusChange(false);
      
      if (this.shouldBeListening) {
        // Redesigned: Super-aggressive restart (100ms base)
        const delay = Math.min(100 * Math.pow(1.2, this.restartAttempts), 2000);
        this.restartAttempts++;
        
        if (this.restartAttempts <= this.maxRestartAttempts) {
          setTimeout(() => this._safeStart(), delay);
        } else {
          this.restartAttempts = 0;
        }
      }
    };

    this.recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'security') {
        this.shouldBeListening = false;
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        this.resetState();
      }
    };
  }

  _initVoice() {
    if (!window.speechSynthesis) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return;

    const preferredVoices = ['Samantha', 'Victoria', 'Karen', 'Moira', 'Google US English'];
    this.selectedVoice = voices.find(v => preferredVoices.some(pv => v.name.includes(pv)));
    if (!this.selectedVoice) {
      this.selectedVoice = voices.find(v => v.lang.startsWith('en'));
    }
  }

  _safeStart() {
    if (!this.recognition || this.isListening) return;
    try {
      this.recognition.start();
    } catch (e) {}
  }

  resetState() {
    this.isCommandActive = false;
    this.wakeWordCooldown = false;
    if (this.commandTimeout) clearTimeout(this.commandTimeout);
  }

  speak(text) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    if (this.selectedVoice) utterance.voice = this.selectedVoice;
    utterance.pitch = 1.1;
    utterance.rate = 1.05;
    utterance.volume = 1.0;

    window.speechSynthesis.speak(utterance);
  }

  start() {
    if (!this.recognition) return;
    this.shouldBeListening = true;
    this.restartAttempts = 0;
    this._safeStart();
  }

  setStatus(s) {
    this.status = s;
    if (this.onStatusUpdate) this.onStatusUpdate(s);
  }

  stop() {
    this.shouldBeListening = false;
    this.isCommandActive = false;
    this.wakeWordCooldown = false;
    this.restartAttempts = 0;
    this.setStatus('idle');
    if (this.recognition) {
      try { this.recognition.stop(); } catch (e) {}
    }
    if (this.commandTimeout) {
      clearTimeout(this.commandTimeout);
      this.commandTimeout = null;
    }
  }
}

export const voiceAssistant = new VoiceAssistantService();
export default VoiceAssistantService;
