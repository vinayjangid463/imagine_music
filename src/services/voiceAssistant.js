
/**
 * Imagine Voice Assistant Service
 * Uses Web Speech API for always-on wake-word detection and command capture.
 */
class VoiceAssistantService {
  constructor() {
    this.recognition = null;
    this.isListening = false;
    this.onCommand = null;
    this.onWakeWord = null;
    this.onStatusChange = null;
    this.wakeWord = "imagine music";
    this.isProcessing = false;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = true;
      this.recognition.interimResults = false;
      this.recognition.lang = 'en-US';

      this.recognition.onresult = (event) => {
        const lastResultIndex = event.results.length - 1;
        const transcript = event.results[lastResultIndex][0].transcript.toLowerCase().trim();
        
        console.log('[VoiceAssistant] Transcript:', transcript);

        // Check for wake word first
        if (transcript.includes(this.wakeWord)) {
          console.log('[VoiceAssistant] Wake word detected!');
          if (this.onWakeWord) this.onWakeWord();
          
          this.isCommandActive = true;
          if (this.commandTimeout) clearTimeout(this.commandTimeout);
          this.commandTimeout = setTimeout(() => { this.isCommandActive = false; }, 6000);

          // If there's already a command after the wake word, fire it immediately
          const commandPart = transcript.split(this.wakeWord).pop().trim();
          if (commandPart && this.onCommand) {
            this.onCommand(commandPart);
            this.isCommandActive = false; // Processed
          }
        } 
        // If we are in "command mode", treat any transcript as a command
        else if (this.isCommandActive) {
          if (this.onCommand) this.onCommand(transcript);
          this.isCommandActive = false;
          if (this.commandTimeout) clearTimeout(this.commandTimeout);
        }
      };

      this.recognition.onstart = () => {
        this.isListening = true;
        if (this.onStatusChange) this.onStatusChange(true);
      };

      this.recognition.onend = () => {
        this.isListening = false;
        if (this.onStatusChange) this.onStatusChange(false);
        // Restart if not stopped manually
        if (this.shouldBeListening) {
          this.recognition.start();
        }
      };

      this.recognition.onerror = (event) => {
        console.error('[VoiceAssistant] Error:', event.error);
        if (event.error === 'not-allowed') {
          this.shouldBeListening = false;
        }
      };
    }
  }

  start() {
    if (!this.recognition) return;
    this.shouldBeListening = true;
    try {
      this.recognition.start();
    } catch (e) {
      console.warn('[VoiceAssistant] Already started');
    }
  }

  stop() {
    this.shouldBeListening = false;
    if (this.recognition) {
      this.recognition.stop();
    }
  }
}

export const voiceAssistant = new VoiceAssistantService();
export default VoiceAssistantService;
