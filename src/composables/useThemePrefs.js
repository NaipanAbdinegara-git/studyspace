import { ref, computed, watch, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { COOKIE_NAME, THEME_PRESETS } from '../constants/themes';
import { setCookie, getCookie } from '../utils/cookie';

export function useThemePrefs() {
  const { locale } = useI18n();
  const saved = getCookie(COOKIE_NAME) || {};

  // Langsung inisialisasi dari cookie agar tidak flicker saat halaman dibuka
  if (saved.locale) locale.value = saved.locale;

  const selectedThemeId = ref(saved.theme || 'breeze');
  const customMediaUrl = ref(saved.customUrl || '');
  const customMediaType = ref(saved.customType || 'image');
  const isRainEnabled = ref(typeof saved.rainEnabled === 'boolean' ? saved.rainEnabled : false);
  const rainIntensity = ref(saved.rainIntensity || 'sedang');

  const currentTheme = computed(() => {
    return THEME_PRESETS.find((t) => t.id === selectedThemeId.value) || THEME_PRESETS[0];
  });

  // Menyesuaikan base URL Vite agar aman saat dev maupun build
  const resolveAssetPath = (path) => {
    if (!path || /^(https?:|blob:|data:)/.test(path)) return path;
    const base = import.meta.env.BASE_URL || '/';
    return `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
  };

  const activeMediaUrl = computed(() => {
    if (selectedThemeId.value === 'custom' && customMediaUrl.value) {
      return customMediaUrl.value;
    }
    return resolveAssetPath(currentTheme.value.media);
  });

  const isVideoMedia = computed(() => {
    if (selectedThemeId.value === 'custom' && customMediaType.value === 'video') {
      return true;
    }
    return /\.(mp4|webm|ogg)(\?.*)?$/i.test(activeMediaUrl.value);
  });

  const activeVideoUrl = computed(() => (isVideoMedia.value ? activeMediaUrl.value : ''));
  const activeImageUrl = computed(() => (!isVideoMedia.value ? activeMediaUrl.value : ''));

  const selectTheme = (id) => {
    selectedThemeId.value = id;
  };

  const setLanguage = (lang) => {
    locale.value = lang;
  };

  const setCustomFile = (file) => {
    if (!file) return;
    if (customMediaUrl.value.startsWith('blob:')) {
      URL.revokeObjectURL(customMediaUrl.value);
    }
    customMediaUrl.value = URL.createObjectURL(file);
    customMediaType.value = file.type.startsWith('video/') ? 'video' : 'image';
    selectedThemeId.value = 'custom';
  };

  const setCustomUrl = (url) => {
    const trimmed = url.trim();
    if (!trimmed) return;
    if (customMediaUrl.value.startsWith('blob:')) {
      URL.revokeObjectURL(customMediaUrl.value);
    }
    customMediaUrl.value = trimmed;
    customMediaType.value = /\.(mp4|webm|ogg)(\?.*)?$/i.test(trimmed) ? 'video' : 'image';
    selectedThemeId.value = 'custom';
  };

  watch(
    [locale, selectedThemeId, customMediaUrl, customMediaType, isRainEnabled, rainIntensity],
    () => {
      const isBlob = customMediaUrl.value.startsWith('blob:');
      setCookie(COOKIE_NAME, {
        locale: locale.value,
        theme: isBlob ? 'breeze' : selectedThemeId.value,
        customUrl: isBlob ? '' : customMediaUrl.value,
        customType: isBlob ? 'image' : customMediaType.value,
        rainEnabled: isRainEnabled.value,
        rainIntensity: rainIntensity.value,
      });
    }
  );

  onUnmounted(() => {
    if (customMediaUrl.value.startsWith('blob:')) {
      URL.revokeObjectURL(customMediaUrl.value);
    }
  });

  return {
    locale,
    themePresets: THEME_PRESETS,
    selectedThemeId,
    customMediaUrl,
    isRainEnabled,
    rainIntensity,
    currentTheme,
    activeVideoUrl,
    activeImageUrl,
    selectTheme,
    setLanguage,
    setCustomFile,
    setCustomUrl,
  };
}