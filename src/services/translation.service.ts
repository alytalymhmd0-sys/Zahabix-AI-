import { Injectable, computed, signal } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class TranslationService {
  private translations = signal<Record<string, string>>({});
  currentLang = signal<'ar' | 'en'>('ar');
  direction = computed<'rtl' | 'ltr'>(() => this.currentLang() === 'ar' ? 'rtl' : 'ltr');

  constructor() {
    const browserLang = navigator.language.split('-')[0];
    const defaultLang = ['ar', 'en'].includes(browserLang) ? browserLang as 'ar' | 'en' : 'ar';
    this.setLanguage(defaultLang);
  }

  async setLanguage(lang: 'ar' | 'en'): Promise<void> {
    try {
      // Use dynamic import to bundle translations with the app, avoiding network errors.
      const module = await import(`../assets/i18n/${lang}.json`);
      this.translations.set(module.default);
      this.currentLang.set(lang);
      document.documentElement.lang = lang;
      document.documentElement.dir = this.direction();
    } catch (error) {
      console.error(`Could not load translations for ${lang}. Full error:`, error);
      // Fallback to English if loading fails to ensure some UI is available
      if (lang !== 'en') {
        await this.setLanguage('en');
      }
    }
  }

  translate(key: string): string {
    return this.translations()[key] || key;
  }
}