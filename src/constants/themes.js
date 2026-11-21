export const COOKIE_NAME = 'focus_timer_prefs_v3';

export const THEME_PRESETS = [
  {
    id: 'breeze',
    media: '/backgrounds/breeze.webm',
    fallbackGradient: 'linear-gradient(180deg, #1e2d2b 0%, #2f4842 55%, #5c6b58 100%)',
    accentStart: '#b7e4c7',
    accentMid: '#74c69d',
    accentEnd: '#40916c',
  },
  {
    id: 'cafe',
    media: '/backgrounds/cafe.webm',
    fallbackGradient: 'linear-gradient(180deg, #1b1826 0%, #3d2526 55%, #b8622b 100%)',
    accentStart: '#ffd180',
    accentMid: '#ff9e43',
    accentEnd: '#f26b3a',
  },
  {
    id: 'autumn',
    media: '/backgrounds/autumn.webm',
    fallbackGradient: 'linear-gradient(180deg, #1f1916 0%, #4a2c1d 55%, #9c5227 100%)',
    accentStart: '#f6bd60',
    accentMid: '#e07a3f',
    accentEnd: '#bc472b',
  },
];

export const RAIN_INTENSITY_CONFIG = {
  gerimis: { count: 140, speedMult: 0.75, wind: -1.5, opacityMult: 0.55 },
  sedang: { count: 320, speedMult: 1.0, wind: -2.6, opacityMult: 0.85 },
  deras: { count: 620, speedMult: 1.35, wind: -4.2, opacityMult: 1.0 },
};
