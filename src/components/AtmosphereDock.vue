<script setup>
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';

defineProps({
  locale: String,
  presets: Array,
  selectedThemeId: String,
  customMediaUrl: String,
  isRainEnabled: Boolean,
  rainIntensity: String,
});

const emit = defineEmits([
  'select-language',
  'select-theme',
  'upload-file',
  'apply-url',
  'update:isRainEnabled',
  'update:rainIntensity',
]);

const { t } = useI18n();
const isPanelOpen = ref(false);
const fileInputRef = ref(null);
const urlInput = ref('');

const onFileChange = (event) => {
  const file = event.target.files?.[0];
  if (file) emit('upload-file', file);
};

const onUrlSubmit = () => {
  if (urlInput.value.trim()) emit('apply-url', urlInput.value);
};
</script>

<template>
  <aside class="top-left-dock">
    <!-- Backdrop overlay untuk menutup panel saat klik di luar -->
    <div
      v-if="isPanelOpen"
      class="dock-backdrop"
      aria-hidden="true"
      @click="isPanelOpen = false"
    ></div>

    <button
      type="button"
      class="dock-toggle"
      :class="{ active: isPanelOpen }"
      :aria-expanded="isPanelOpen"
      @click="isPanelOpen = !isPanelOpen"
    >
      <span class="dot-indicator" :class="{ raining: isRainEnabled }"></span>
      <span>{{ t('dock.button') }}</span>
    </button>

    <Transition name="popover">
      <div v-if="isPanelOpen" class="customizer-panel">
        <!-- Pengaturan Bahasa -->
        <div class="panel-section">
          <span class="section-title">{{ t('dock.language') }}</span>
          <div class="lang-group">
            <button
              type="button"
              class="lang-btn"
              :class="{ active: locale === 'id' }"
              @click="emit('select-language', 'id')"
            >
              Indonesia
            </button>
            <button
              type="button"
              class="lang-btn"
              :class="{ active: locale === 'en' }"
              @click="emit('select-language', 'en')"
            >
              English
            </button>
          </div>
        </div>

        <div class="panel-divider"></div>

        <!-- Preset Tema & GIF -->
        <div class="panel-section">
          <span class="section-title">{{ t('dock.themeSection') }}</span>
          <div class="theme-list">
            <button
              v-for="theme in presets"
              :key="theme.id"
              type="button"
              class="theme-item"
              :class="{ active: selectedThemeId === theme.id }"
              @click="emit('select-theme', theme.id)"
            >
              {{ t(`themes.${theme.id}`) }}
            </button>

            <input
              ref="fileInputRef"
              type="file"
              accept="image/*,video/mp4,video/webm"
              class="hidden-input"
              @change="onFileChange"
            />
            <button
              type="button"
              class="theme-item upload-item"
              :class="{ active: selectedThemeId === 'custom' && customMediaUrl.startsWith('blob:') }"
              @click="fileInputRef?.click()"
            >
              {{ t('dock.uploadMedia') }}
            </button>
          </div>
        </div>

        <!-- Link GIF Eksternal -->
        <div class="panel-section">
          <span class="section-title">{{ t('dock.urlSection') }}</span>
          <div class="url-row">
            <input
              v-model="urlInput"
              type="url"
              :placeholder="t('dock.urlPlaceholder')"
              @keyup.enter="onUrlSubmit"
            />
            <button type="button" class="apply-url-btn" @click="onUrlSubmit">
              {{ t('dock.applyBtn') }}
            </button>
          </div>
        </div>

        <div class="panel-divider"></div>

        <!-- Efek Hujan -->
        <div class="panel-section row-between">
          <span class="section-title">{{ t('dock.rainToggle') }}</span>
          <button
            type="button"
            role="switch"
            :aria-checked="isRainEnabled"
            class="switch-btn"
            :class="{ on: isRainEnabled }"
            @click="emit('update:isRainEnabled', !isRainEnabled)"
          >
            <span class="switch-thumb"></span>
          </button>
        </div>

        <div class="panel-section" :class="{ disabled: !isRainEnabled }">
          <span class="section-title">{{ t('dock.intensity') }}</span>
          <div class="intensity-group">
            <button
              v-for="level in ['gerimis', 'sedang', 'deras']"
              :key="level"
              type="button"
              class="intensity-btn"
              :class="{ active: rainIntensity === level }"
              :disabled="!isRainEnabled"
              @click="emit('update:rainIntensity', level)"
            >
              {{ t(`dock.levels.${level}`) }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </aside>
</template>