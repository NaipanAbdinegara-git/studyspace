<script setup>
import { ref, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
const audioRef = ref(null);
const isPlaying = ref(false);

const togglePlay = async () => {
  if (!audioRef.value) return;

  if (isPlaying.value) {
    audioRef.value.pause();
    isPlaying.value = false;
  } else {
    try {
      await audioRef.value.play();
      isPlaying.value = true;
    } catch (err) {
      console.warn('Gagal memutar audio:', err);
      isPlaying.value = false;
    }
  }
};

const onAudioEnded = () => {
  isPlaying.value = false;
};

const onAudioError = (e) => {
  console.warn('Audio error:', e);
  isPlaying.value = false;
};

onMounted(() => {
  if (audioRef.value) {
    audioRef.value.volume = 0.65;
  }
});
</script>

<template>
  <div class="top-right-music">
    <audio
      ref="audioRef"
      loop
      preload="auto"
      @play="isPlaying = true"
      @pause="isPlaying = false"
      @ended="onAudioEnded"
      @error="onAudioError"
    >
      <source src="/music.mp3" type="audio/mpeg" />
      <source src="/music.wav" type="audio/wav" />
    </audio>

    <button
      type="button"
      class="music-btn"
      :class="{ 'is-playing': isPlaying }"
      :aria-label="isPlaying ? t('music.paused') : t('music.playing')"
      @click="togglePlay"
    >
      <!-- Equalizer Wave Bars Animasi saat Musik Sedang Berputar -->
      <span v-if="isPlaying" class="eq-bars" aria-hidden="true">
        <span class="bar bar-1"></span>
        <span class="bar bar-2"></span>
        <span class="bar bar-3"></span>
      </span>

      <!-- Icon Play saat Musik Mati / Dijeda -->
      <svg
        v-else
        class="music-icon"
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <polygon points="5 3 19 12 5 21 5 3" />
      </svg>

      <span class="music-label">{{ isPlaying ? (t('music.playing') || 'Diputar') : (t('music.button') || 'Musik') }}</span>
    </button>
  </div>
</template>
