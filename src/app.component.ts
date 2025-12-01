import { Component, ChangeDetectionStrategy, signal, inject, ViewChild, ElementRef, afterNextRender, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { GeminiService } from './services/gemini.service';
import { ChatMessage } from './models/chat-message.model';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { TranslationService } from './services/translation.service';

type Mode = 'chat' | 'summarize' | 'image' | 'document' | 'code';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule, FormsModule]
})
export class AppComponent {
  @ViewChild('chatContainer') private chatContainer!: ElementRef;

  geminiService = inject(GeminiService);
  sanitizer = inject(DomSanitizer);
  translationService = inject(TranslationService);

  // --- UI State ---
  activeMode = signal<Mode>('chat');
  isSettingsOpen = signal(false);
  isFeaturesMenuOpen = signal(false);

  // --- TTS State ---
  private utterance: SpeechSynthesisUtterance | null = null;
  private availableVoices: SpeechSynthesisVoice[] = [];
  speakingMessageId = signal<string | null>(null);
  
  // --- Chat State ---
  userInput = signal<string>('');
  messages = signal<ChatMessage[]>([]);
  isChatLoading = signal<boolean>(false);
  chatError = signal<string | null>(null);

  // --- Summarize State ---
  summarizeInput = signal('');
  summarizeResult = signal('');
  isSummarizing = signal(false);
  summarizeError = signal<string | null>(null);

  // --- Image Generation State ---
  imagePrompt = signal('');
  generatedImageUrl = signal('');
  isGeneratingImage = signal(false);
  imageError = signal<string | null>(null);

  // --- Document Analysis State ---
  documentInput = signal('');
  documentQuestion = signal('');
  documentAnswer = signal('');
  isAnalyzingDocument = signal(false);
  documentError = signal<string | null>(null);

  // --- Code Generation State ---
  codeInput = signal('');
  codeResult = signal<SafeHtml>('');
  isGeneratingCode = signal(false);
  codeError = signal<string | null>(null);

  // Helper for template translation
  t = (key: string) => this.translationService.translate(key);

  constructor() {
    // Set initial message once translations are loaded
    effect(() => {
      const initialGreeting = this.t('initial_greeting');
      if (initialGreeting && initialGreeting !== 'initial_greeting' && this.messages().length === 0) {
        this.messages.set([{
          id: crypto.randomUUID(),
          role: 'ai',
          text: initialGreeting
        }]);
      }
    });

    afterNextRender(() => {
      this.scrollToBottom();
      this.initializeSpeechSynthesis();
    });
  }
  
  private initializeSpeechSynthesis(): void {
    if ('speechSynthesis' in window) {
      const loadVoices = () => {
        this.availableVoices = speechSynthesis.getVoices();
        if (this.availableVoices.length === 0) {
            // In some browsers, voices are loaded asynchronously.
            speechSynthesis.onvoiceschanged = () => {
                this.availableVoices = speechSynthesis.getVoices();
            };
        }
      };
      loadVoices();
    } else {
        console.error('Text-to-Speech not supported in this browser.');
    }
  }

  // --- UI Control ---
  toggleSettings(): void {
    this.isSettingsOpen.update(v => !v);
  }

  toggleFeaturesMenu(): void {
    this.isFeaturesMenuOpen.update(v => !v);
  }
  
  selectFeature(mode: Mode): void {
    this.activeMode.set(mode);
    this.isFeaturesMenuOpen.set(false);
  }

  goBackToChat(): void {
    this.activeMode.set('chat');
  }

  // --- Language Control ---
  changeLanguage(lang: 'ar' | 'en'): void {
    this.translationService.setLanguage(lang);
    this.isSettingsOpen.set(false);
    this.stopSpeaking(); // Stop speech when language changes
  }

  // --- Accessibility: Text-to-Speech (High-Quality) ---
  private getBestVoice(lang: 'ar' | 'en'): SpeechSynthesisVoice | null {
      if (this.availableVoices.length === 0) return null;

      const langCode = lang === 'ar' ? 'ar' : 'en';
      const voices = this.availableVoices.filter(v => v.lang.startsWith(langCode));

      if (voices.length === 0) return null;
      
      const highQualityNames: Record<string, string[]> = {
          'ar': ['majed', 'leila', 'tarik'],
          'en': ['samantha', 'alex', 'daniel', 'fiona', 'google', 'microsoft', 'zoe', 'ava']
      };

      const qualityKeywords = ['enhanced', 'natural', 'premium', 'wavenet'];

      // Score voices to find the best one
      const scoredVoices = voices.map(voice => {
          let score = 0;
          const name = voice.name.toLowerCase();

          // Highest priority for known high-quality voices
          if (highQualityNames[langCode]?.some(hqName => name.includes(hqName))) {
              score += 150;
          }

          // Prefer cloud-based voices strongly
          if (!voice.localService) {
              score += 50;
          }

          // Bonus for quality keywords in the name
          if (qualityKeywords.some(keyword => name.includes(keyword))) {
              score += 30;
          }

          // Bonus for being the default voice
          if (voice.default) {
              score += 10;
          }

          return { voice, score };
      });

      scoredVoices.sort((a, b) => b.score - a.score);
      
      console.log('Voice selection scores for language "' + langCode + '":', scoredVoices.map(v => ({name: v.voice.name, score: v.score, local: v.voice.localService, lang: v.voice.lang})));

      return scoredVoices[0]?.voice || null;
  }

  speak(message: ChatMessage): void {
    if (!('speechSynthesis' in window)) return;
    
    if (this.speakingMessageId() === message.id) {
      this.stopSpeaking();
      return;
    }
    this.stopSpeaking();

    this.utterance = new SpeechSynthesisUtterance(message.text);
    const bestVoice = this.getBestVoice(this.translationService.currentLang());
    
    if (bestVoice) {
        this.utterance.voice = bestVoice;
    }
    this.utterance.lang = this.translationService.currentLang();
    
    this.utterance.onstart = () => {
      this.speakingMessageId.set(message.id);
    };
    
    this.utterance.onend = () => {
      this.speakingMessageId.set(null);
      this.utterance = null;
    };

    this.utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
      console.error('SpeechSynthesisUtterance.onerror:', event);
      let explanation = 'An unknown speech synthesis error occurred.';

      switch (event.error) {
        case 'not-allowed':
          explanation = 'Speech synthesis is not allowed. The browser might require user interaction (a click) before speech can be initiated.';
          break;
        case 'synthesis-unavailable':
          explanation = 'No speech synthesis engine is available on the system for the requested language.';
          break;
        case 'network':
          explanation = 'A network error occurred while trying to fetch a cloud-based voice. Please check your internet connection.';
          break;
        case 'voice-unavailable':
          explanation = 'The selected voice is not available. The system may have removed it or it failed to load.';
          break;
        case 'synthesis-failed':
          explanation = 'The speech synthesis failed for an unspecified reason.';
          break;
        case 'audio-busy':
          explanation = 'The audio output device is currently busy and cannot play the speech.';
          break;
        // FIX: Removed 'lang-unavailable' case as it is not a valid SpeechSynthesisErrorCode.
        // The 'synthesis-unavailable' case should cover issues with language support.
      }
      console.error(`Explanation: ${explanation}`);
      this.speakingMessageId.set(null);
      this.utterance = null;
    };

    speechSynthesis.speak(this.utterance);
  }

  stopSpeaking(): void {
    if (speechSynthesis.speaking) {
      speechSynthesis.cancel();
      this.speakingMessageId.set(null);
    }
  }

  // --- Core Logic ---
  async sendMessage(): Promise<void> {
    const userText = this.userInput().trim();
    if (!userText || this.isChatLoading()) return;
    
    this.messages.update(current => [...current, { id: crypto.randomUUID(), role: 'user', text: userText }]);
    this.userInput.set('');
    this.isChatLoading.set(true);
    this.chatError.set(null);
    this.scrollToBottomAfterUpdate();

    try {
      const aiResponse = await this.geminiService.generateContent(userText);
      this.messages.update(current => [...current, { id: crypto.randomUUID(), role: 'ai', text: aiResponse }]);
    } catch (e: any) {
      this.chatError.set(this.t('error_chat'));
      console.error(e);
    } finally {
      this.isChatLoading.set(false);
      this.scrollToBottomAfterUpdate();
    }
  }

  async summarize(): Promise<void> {
    const textToSummarize = this.summarizeInput().trim();
    if (!textToSummarize || this.isSummarizing()) return;
    
    this.isSummarizing.set(true);
    this.summarizeResult.set('');
    this.summarizeError.set(null);

    try {
      const summary = await this.geminiService.summarizeText(textToSummarize);
      this.summarizeResult.set(summary);
    } catch (e) {
      this.summarizeError.set(this.t('error_summarize'));
      console.error(e);
    } finally {
      this.isSummarizing.set(false);
    }
  }

  async createImage(): Promise<void> {
    const prompt = this.imagePrompt().trim();
    if (!prompt || this.isGeneratingImage()) return;

    this.isGeneratingImage.set(true);
    this.generatedImageUrl.set('');
    this.imageError.set(null);

    try {
      const imageUrl = await this.geminiService.generateImage(prompt);
      this.generatedImageUrl.set(imageUrl);
    } catch (e) {
      this.imageError.set(this.t('error_image'));
      console.error(e);
    } finally {
      this.isGeneratingImage.set(false);
    }
  }

  async analyzeDocument(): Promise<void> {
    const doc = this.documentInput().trim();
    const question = this.documentQuestion().trim();
    if (!doc || !question || this.isAnalyzingDocument()) return;

    this.isAnalyzingDocument.set(true);
    this.documentAnswer.set('');
    this.documentError.set(null);
    
    try {
      const answer = await this.geminiService.answerFromDocument(doc, question);
      this.documentAnswer.set(answer);
    } catch (e) {
      this.documentError.set(this.t('error_document'));
       console.error(e);
    } finally {
      this.isAnalyzingDocument.set(false);
    }
  }
  
  async processCode(): Promise<void> {
    const request = this.codeInput().trim();
    if (!request || this.isGeneratingCode()) return;

    this.isGeneratingCode.set(true);
    this.codeResult.set('');
    this.codeError.set(null);

    try {
      const result = await this.geminiService.generateCode(request);
      const htmlResult = result
        .replace(/```(\w*)\n([\s\S]*?)```/g, '<pre class="bg-gray-800 p-2 rounded-md overflow-x-auto"><code class="language-$1">$2</code></pre>')
        .replace(/`([^`]+)`/g, '<code class="bg-gray-700 rounded px-1 py-0.5">$1</code>');
      this.codeResult.set(this.sanitizer.bypassSecurityTrustHtml(htmlResult));
    } catch(e) {
      this.codeError.set(this.t('error_code'));
      console.error(e);
    } finally {
      this.isGeneratingCode.set(false);
    }
  }

  private scrollToBottomAfterUpdate(): void {
    setTimeout(() => this.scrollToBottom(), 0);
  }

  private scrollToBottom(): void {
    try {
      if (this.chatContainer) {
        this.chatContainer.nativeElement.scrollTop = this.chatContainer.nativeElement.scrollHeight;
      }
    } catch (err) {
      console.error("Could not scroll to bottom:", err);
    }
  }
}