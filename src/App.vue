<script setup>
import { ref, watch, onUnmounted } from 'vue';
import './assets/styles/timer.css';
import { useTimer } from './composables/useTimer';
import { useThemePrefs } from './composables/useThemePrefs';
import { useRainCanvas } from './composables/useRainCanvas';
import AtmosphereDock from './components/AtmosphereDock.vue';
import MusicPlayer from './components/MusicPlayer.vue';
import TimerCard from './components/TimerCard.vue';
import SummaryOverlay from './components/SummaryOverlay.vue';

const canvasRef = ref(null);
const timer = useTimer(25);
const completedSession = ref(null);
const isSummaryOpen = ref(false);
const prefs = useThemePrefs();
useRainCanvas(canvasRef, prefs.isRainEnabled, prefs.rainIntensity);

let recordedFinish = false;
watch(timer.isFinished, (finished) => {
  if (!finished || recordedFinish) return;
  recordedFinish = true;
  completedSession.value = {
    id: Date.now(),
    durationMinutes: Math.max(1, Math.round(timer.inputMinutes.value)),
  };
});
watch(timer.hasStarted, (started) => { if (!started) recordedFinish = false; });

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

onUnmounted(() => {
  clearTimeout(lightingTimer);
});
</script>

<template>
  <div
    class="scene-container"
    :style="{ backgroundImage: prefs.currentTheme.value.fallbackGradient }"
  >
    <!-- Transisi Cahaya Putih dari Ujung Kanan ke Ujung Kiri saat Ganti Tema -->
    <div
      class="white-light-sweep"
      :class="{ 'is-sweeping': isLighting }"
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

    <!-- Pengaturan Pojok Kiri Atas -->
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

    <!-- Kontrol pojok kanan atas -->
    <div class="top-right-controls">
      <SummaryOverlay
        :completed-session="completedSession"
        @open-change="isSummaryOpen = $event"
      />
      <MusicPlayer />
    </div>

    <!-- Kartu Timer Utama -->
    <Transition name="card-swap">
      <TimerCard
        v-show="!isSummaryOpen"
        v-model="timer.inputMinutes.value"
        :time-left="timer.timeLeft.value"
        :is-running="timer.isRunning.value"
        :has-started="timer.hasStarted.value"
        :is-finished="timer.isFinished.value"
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
        @change-time="timer.setTime"
        @dial-minutes="timer.applyMinutes"
        @start="timer.startTimer"
        @pause="timer.pauseTimer"
        @reset="timer.resetTimer"
      />
    </Transition>

  </div>
</template>