import { createI18n } from 'vue-i18n';
import en from './locales/en.json';
import zh from './locales/zh.json';
import zhTW from './locales/zh-tw.json';
import ja from './locales/ja.json';
import es from './locales/es.json';

const i18n = createI18n({
  legacy: false, // Use Composition API
  locale: 'en', // default locale
  fallbackLocale: 'en',
  messages: {
    en,
    zh,
    'zh-tw': zhTW,
    ja,
    es
  }
});

export default i18n;
