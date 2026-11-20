import { createI18n } from 'vue-i18n';
import { messages } from './locales';
import { getCookie } from '../utils/cookie';
import { COOKIE_NAME } from '../constants/themes';

const savedPrefs = typeof document !== 'undefined' ? getCookie(COOKIE_NAME) : null;

export const i18n = createI18n({
  legacy: false,
  locale: savedPrefs?.locale || 'id',
  fallbackLocale: 'id',
  messages,
});