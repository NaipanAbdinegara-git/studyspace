<script setup>
import { ref, watch } from 'vue';
import './assets/styles/timer.css';
import { useTimer } from './composables/useTimer';
import { useThemePrefs } from './composables/useThemePrefs';
import { useRainCanvas } from './composables/useRainCanvas';
import AtmosphereDock from './components/AtmosphereDock.vue';
import TimerCard from './components/TimerCard.vue';

const canvasRef = ref(null);

const timer = useTimer(25);
const prefs = useThemePrefs();
useRainCanvas(canvasRef, prefs.isRainEnabled, prefs.rainIntensity);

// Efek lighting transisi atmosferik saat ganti tema
const isLighting = ref(false);
let lightingTimer = null;

watch(prefs.selectedThemeId, () => {
  isLighting.value = true;
  clearTimeout(lightingTimer);
  lightingTimer = setTimeout(() => {
    isLighting.value = false;
  }, 850);
});
</script>

<template>
  <div
    class="scene-container"
    :style="{ backgroundImage: prefs.currentTheme.value.fallbackGradient }"
  >
    <!-- Efek Lighting Flare saat Ganti Tema -->
    <div
      class="theme-lighting-flare"
      :class="{ 'is-active': isLighting }"
      :style="{
        '--flare-accent': prefs.currentTheme.value.accentMid,
        '--flare-light': prefs.currentTheme.value.accentStart,
      }"
      aria-hidden="true"
    ></div>

    <!-- Video Loop -->
    <video
      v-if="prefs.activeVideoUrl.value"
      :key="prefs.activeVideoUrl.value"
      :src="prefs.activeVideoUrl.value"
      class="bg-media"
      autoplay
      loop
      muted
      playsinline
    ></video>

    <!-- GIF / Gambar Latar dengan Crossfade Halus -->
    <Transition name="bg-crossfade">
      <img
        v-if="prefs.activeImageUrl.value"
        :key="prefs.activeImageUrl.value"
        :src="prefs.activeImageUrl.value"
        class="bg-media"
        alt=""
        @load="(e) => { e.target.style.display = ''; }"
        @error="(e) => { console.error('Gagal memuat latar:', prefs.activeImageUrl.value); e.target.style.display = 'none'; }"
      />
    </Transition>

    <div
      class="ambient-atmosphere"
      :class="{ 'is-rainy': prefs.isRainEnabled.value }"
      aria-hidden="true"
    ></div>

    <canvas v-show="prefs.isRainEnabled.value" ref="canvasRef" class="rain-canvas"></canvas>

    <AtmosphereDock
      :locale="prefs.locale.value"
      :presets="prefs.themePresets"
      :selected-theme-id="prefs.selectedThemeId.value"
      :custom-media-url="prefs.customMediaUrl.value"
      v-model:is-rain-enabled="prefs.isRainEnabled.value"
      v-model:rain-intensity="prefs.rainIntensity.value"
      @select-language="prefs.setLanguage"
      @select-theme="prefs.selectTheme"
      @upload-file="prefs.setCustomFile"
      @apply-url="prefs.setCustomUrl"
    />

    <TimerCard
      v-model="timer.inputMinutes.value"
      :time-left="timer.timeLeft.value"
      :is-running="timer.isRunning.value"
      :has-started="timer.hasStarted.value"
      :is-filling="timer.isFilling.value"
      :center="timer.center"
      :radius="timer.radius"
      :circumference="timer.circumference"
      :stroke-dashoffset="timer.strokeDashoffset.value"
      :knob-position="timer.knobPosition.value"
      :extra-hours-count="timer.extraHoursCount.value"
      :formatted-time="timer.formattedTime.value"
      :is-ending="timer.isEnding.value"
      :status-key="timer.statusKey.value"
      :theme="prefs.currentTheme.value"
      :is-lighting="isLighting"
      @change-time="timer.setTime"
      @dial-minutes="timer.applyMinutes"
      @start="timer.startTimer"
      @pause="timer.pauseTimer"
      @reset="timer.resetTimer"
    />
  </div>
</template>