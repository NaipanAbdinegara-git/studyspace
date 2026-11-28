<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Hls from 'hls.js';

const { t } = useI18n();
const audioRef = ref(null);
const ytIframeRef = ref(null);
const fileInputRef = ref(null);
const hlsPlayer = ref(null);

const isPlaying = ref(false);
const isPickerOpen = ref(false);
const isImportOpen = ref(false);
const isExtracting = ref(false);
const importError = ref('');
const customUrl = ref('');
const customTrack = ref(null);
const selectedTrackId = ref('lofi-radio');
const isRadioPlayPending = ref(false);
const longPressTriggered = ref(false);
const isPressing = ref(false);

let hoverTimer = null;
let pressTimer = null;
let closeTimer = null;
let customObjectUrl = null;

const LOFI_RADIO_URL = 'https://mugenradio.com/hls/live.m3u8';

const origin = typeof window !== 'undefined' ? window.location.origin : '';

const tracks = computed(() => [
  { id: 'lofi-radio', label: t('music.lofiRain'), src: LOFI_RADIO_URL, type: 'hls' },
  ...(customTrack.value
    ? [{ id: 'custom', label: customTrack.value.name, ...customTrack.value }]
    : []),
]);

const selectedTrack = computed(
  () => tracks.value.find((track) => track.id === selectedTrackId.value) || tracks.value[0]
);

const isYouTubeTrack = computed(() => selectedTrack.value?.type === 'youtube');

const ytEmbedUrl = computed(() => {
  if (!isYouTubeTrack.value || !selectedTrack.value.videoId) return '';
  const id = selectedTrack.value.videoId;
  const params = new URLSearchParams({
    autoplay: '1',
    loop: '1',
    playlist: id,
    enablejsapi: '1',
    controls: '0',
    playsinline: '1',
    origin,
  });
  return `https://www.youtube.com/embed/${id}?${params.toString()}`;
});

const extractYouTubeId = (url) => {
  const match = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  return match ? match[1] : null;
};

const sendYtCommand = (func, args = []) => {
  ytIframeRef.value?.contentWindow?.postMessage(
    JSON.stringify({ event: 'command', func, args }),
    'https://www.youtube.com'
  );
};

const destroyHlsPlayer = () => {
  if (!hlsPlayer.value) return;
  hlsPlayer.value.destroy();
  hlsPlayer.value = null;
};

const startHlsRadio = async () => {
  const audio = audioRef.value;
  const track = selectedTrack.value;
  if (!audio || !track) return;

  isRadioPlayPending.value = true;

  if (Hls.isSupported()) {
    if (!hlsPlayer.value) {
      const player = new Hls();
      hlsPlayer.value = player;
      player.on(Hls.Events.MANIFEST_PARSED, () => {
        if (isRadioPlayPending.value) {
          audio.play().catch((err) => {
            console.warn('Gagal memutar radio Lofi:', err);
            isRadioPlayPending.value = false;
            isPlaying.value = false;
          });
        }
      });
      player.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        console.warn('Stream radio Lofi bermasalah:', data.type);
        isRadioPlayPending.value = false;
        isPlaying.value = false;
        destroyHlsPlayer();
      });
      player.loadSource(track.src);
      player.attachMedia(audio);
    } else {
      hlsPlayer.value.startLoad();
    }

    try {
      await audio.play();
    } catch {
      // HLS.js will retry playback when its manifest and media source are ready.
    }
    return;
  }

  if (audio.canPlayType('application/vnd.apple.mpegurl')) {
    audio.src = track.src;
    audio.load();
    try {
      await audio.play();
    } catch (err) {
      console.warn('Gagal memutar radio Lofi:', err);
      isRadioPlayPending.value = false;
      isPlaying.value = false;
    }
    return;
  }

  isRadioPlayPending.value = false;
  isPlaying.value = false;
};

const playSelectedAudio = async () => {
  if (selectedTrack.value.type === 'hls') {
    await startHlsRadio();
    return;
  }

  const audio = audioRef.value;
  if (!audio) return;
  try {
    await audio.play();
  } catch (err) {
    console.warn('Gagal memutar audio:', err);
    isPlaying.value = false;
  }
};

const onYtIframeLoad = () => {
  ytIframeRef.value?.contentWindow?.postMessage(
    JSON.stringify({ event: 'listening', id: 1 }),
    'https://www.youtube.com'
  );
  sendYtCommand('unMute');
  sendYtCommand('setVolume', [65]);
  if (isPlaying.value) sendYtCommand('playVideo');
};

const onWindowMessage = (event) => {
  if (event.origin !== 'https://www.youtube.com') return;
  try {
    const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
    if (data?.event === 'onError') {
      isPlaying.value = false;
      isPickerOpen.value = true;
      isImportOpen.value = true;
      importError.value =
        'Video ini dibatasi pemilik hak cipta untuk diputar di luar YouTube. Coba link versi lain (misal audio/lirik/cover).';
    }
    if (data?.event === 'onStateChange') {
      if (data.info === 1) isPlaying.value = true;
      if (data.info === 2) isPlaying.value = false;
    }
  } catch {
    // Abaikan message non-JSON dari extension browser
  }
};

const togglePlay = async () => {
  if (longPressTriggered.value) {
    longPressTriggered.value = false;
    return;
  }

  if (isYouTubeTrack.value) {
    if (isPlaying.value) {
      sendYtCommand('pauseVideo');
      isPlaying.value = false;
    } else {
      sendYtCommand('unMute');
      sendYtCommand('setVolume', [65]);
      sendYtCommand('playVideo');
      isPlaying.value = true;
    }
    return;
  }

  const audio = audioRef.value;
  if (!audio) return;

  if (isPlaying.value) {
    isRadioPlayPending.value = false;
    audio.pause();
    if (selectedTrack.value.type === 'hls') hlsPlayer.value?.stopLoad();
    return;
  }

  await playSelectedAudio();
};

const togglePicker = () => {
  if (isPickerOpen.value) {
    isPickerOpen.value = false;
    isImportOpen.value = false;
  } else {
    openPicker();
  }
};

const selectTrack = async (trackId) => {
  audioRef.value?.pause();
  isRadioPlayPending.value = false;
  destroyHlsPlayer();
  sendYtCommand('pauseVideo');

  selectedTrackId.value = trackId;
  isPickerOpen.value = false;
  isImportOpen.value = false;
  importError.value = '';

  await nextTick();

  if (selectedTrack.value.type === 'youtube') {
    isPlaying.value = true;
    return;
  }

  if (selectedTrack.value.type === 'hls') {
    await startHlsRadio();
    return;
  }

  const audio = audioRef.value;
  if (!audio) return;
  audio.load();
  try {
    await audio.play();
    isRadioPlayPending.value = false;
  } catch (err) {
    console.warn('Gagal memutar audio:', err);
    isRadioPlayPending.value = false;
    isPlaying.value = false;
  }
};

const onFileChange = (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  if (customObjectUrl) URL.revokeObjectURL(customObjectUrl);
  customObjectUrl = URL.createObjectURL(file);
  customTrack.value = { name: file.name, src: customObjectUrl, type: 'audio' };
  selectTrack('custom');
  event.target.value = '';
};

const applyCustomUrl = async () => {
  const url = customUrl.value.trim();
  if (!url || isExtracting.value) return;

  importError.value = '';
  if (customObjectUrl) {
    URL.revokeObjectURL(customObjectUrl);
    customObjectUrl = null;
  }

  const videoId = extractYouTubeId(url);
  if (videoId) {
    isExtracting.value = true;
    try {
      let title = 'YouTube Audio';
      const res = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`
      );
      if (res.ok) {
        const data = await res.json();
        if (data.title) title = data.title;
      }
      customTrack.value = { name: title, videoId, type: 'youtube' };
      await selectTrack('custom');
      customUrl.value = '';
    } catch {
      customTrack.value = { name: 'YouTube Audio', videoId, type: 'youtube' };
      await selectTrack('custom');
      customUrl.value = '';
    } finally {
      isExtracting.value = false;
    }
    return;
  }

  customTrack.value = {
    name: url.split('/').pop()?.split(/[?#]/)[0] || t('music.customTrack'),
    src: url,
    type: 'audio',
  };
  await selectTrack('custom');
  customUrl.value = '';
};

// --- Interaksi Desktop (Hover) & Mobile (Long-Press 500ms + Tap Chevron) ---
const openPicker = () => {
  isPickerOpen.value = true;
  isImportOpen.value = false;
  importError.value = '';
};

const schedulePickerClose = () => {
  if (isExtracting.value) return;
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => {
    isPickerOpen.value = false;
    isImportOpen.value = false;
  }, 220);
};

const onPointerEnter = (e) => {
  if (e.pointerType === 'touch') return;
  clearTimeout(closeTimer);
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(openPicker, 900);
};

const onPointerLeave = (e) => {
  if (e.pointerType === 'touch') return;
  clearTimeout(hoverTimer);
  schedulePickerClose();
};

const onPressStart = (e) => {
  if (e.pointerType !== 'touch') return;
  longPressTriggered.value = false;
  isPressing.value = true;
  clearTimeout(pressTimer);
  pressTimer = setTimeout(() => {
    longPressTriggered.value = true;
    isPressing.value = false;
    navigator.vibrate?.(18);
    openPicker();
  }, 500);
};

const onPressEnd = (e) => {
  isPressing.value = false;
  clearTimeout(pressTimer);
  if (e.type === 'pointercancel') longPressTriggered.value = false;
};

const onDocumentPointerDown = (e) => {
  if (!e.target.closest('.top-right-music') && !isExtracting.value) {
    isPickerOpen.value = false;
    isImportOpen.value = false;
  }
};

const onKeydown = (e) => {
  if (e.key === 'Escape' && !isExtracting.value) {
    isPickerOpen.value = false;
    isImportOpen.value = false;
  }
};

onMounted(() => {
  if (audioRef.value) audioRef.value.volume = 0.65;
  window.addEventListener('message', onWindowMessage);
  document.addEventListener('pointerdown', onDocumentPointerDown);
  document.addEventListener('keydown', onKeydown);
});

onUnmounted(() => {
  clearTimeout(hoverTimer);
  clearTimeout(pressTimer);
  clearTimeout(closeTimer);
  window.removeEventListener('message', onWindowMessage);
  document.removeEventListener('pointerdown', onDocumentPointerDown);
  document.removeEventListener('keydown', onKeydown);
  if (customObjectUrl) URL.revokeObjectURL(customObjectUrl);
  destroyHlsPlayer();
});
</script>

<template>
  <div class="top-right-music" @pointerenter="onPointerEnter" @pointerleave="onPointerLeave">
    <audio
      v-show="false"
      ref="audioRef"
      :src="selectedTrack.type === 'audio' ? selectedTrack.src : undefined"
      loop
      preload="none"
      @play="isPlaying = true; isRadioPlayPending = false"
      @pause="isPlaying = false"
      @ended="isPlaying = false"
      @error="isPlaying = false; isRadioPlayPending = false"
    ></audio>

    <iframe
      v-if="isYouTubeTrack"
      ref="ytIframeRef"
      :key="selectedTrack.videoId"
      :src="ytEmbedUrl"
      allow="autoplay; encrypted-media"
      tabindex="-1"
      aria-hidden="true"
      style="position: fixed; bottom: 0; right: 0; width: 200px; height: 200px; opacity: 0.001; pointer-events: none; border: 0; z-index: -1;"
      @load="onYtIframeLoad"
    ></iframe>

    <!-- Split Pill: Kiri untuk Play/Pause, Kanan (▾) untuk buka daftar lagu -->
    <div
      class="music-pill-group"
      :class="{
        'is-playing': isPlaying,
        'is-picker-open': isPickerOpen,
        'is-pressing': isPressing,
      }"
      @contextmenu.prevent
    >
      <button
        type="button"
        class="music-btn music-main-trigger"
        :aria-label="isPlaying ? t('music.paused') : t('music.playing')"
        @pointerdown="onPressStart"
        @pointerup="onPressEnd"
        @pointercancel="onPressEnd"
        @click="togglePlay"
      >
        <span v-if="isPlaying" class="eq-bars" aria-hidden="true">
          <span class="bar bar-1"></span><span class="bar bar-2"></span><span class="bar bar-3"></span>
        </span>
        <svg v-else class="music-icon" width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <polygon points="5 3 19 12 5 21 5 3" />
        </svg>
        <span class="music-label">{{ isPlaying ? t('music.playing') : t('music.button') }}</span>
        <span class="music-selected-track">{{ selectedTrack.label }}</span>
      </button>

      <button
        type="button"
        class="music-picker-trigger"
        :class="{ open: isPickerOpen }"
        :aria-label="t('music.chooseTrack')"
        :aria-expanded="isPickerOpen"
        aria-haspopup="dialog"
        @click.stop="togglePicker"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
    </div>

    <Transition name="music-picker">
      <section v-if="isPickerOpen" class="music-picker" role="dialog" :aria-label="t('music.chooseTrack')">
        <div class="music-picker-heading">
          <span>{{ t('music.chooseTrack') }}</span>
        </div>

        <div class="music-track-options">
          <button
            v-for="track in tracks"
            :key="track.id"
            type="button"
            class="music-track-option"
            :class="{ active: selectedTrackId === track.id }"
            @click="selectTrack(track.id)"
          >
            <span class="track-option-icon" aria-hidden="true">{{ selectedTrackId === track.id && isPlaying ? '♫' : '♪' }}</span>
            <span class="track-option-name">{{ track.label }}</span>
            <span v-if="selectedTrackId === track.id" class="track-option-check" aria-hidden="true">✓</span>
          </button>

          <button
            type="button"
            class="music-track-option import-option"
            :class="{ active: isImportOpen }"
            @click="isImportOpen = !isImportOpen"
          >
            <span class="track-option-icon" aria-hidden="true">＋</span>
            <span class="track-option-name">{{ t('music.importShort') }}</span>
          </button>
        </div>

        <a
          v-if="selectedTrackId === 'lofi-radio'"
          class="music-radio-credit"
          href="https://mugenradio.com/stream-safe.html"
          target="_blank"
          rel="noreferrer"
        >
          MUGEN Radio · CC BY-NC 4.0
        </a>

        <Transition name="music-import">
          <div v-if="isImportOpen" class="music-import-panel">
            <input
              ref="fileInputRef"
              class="music-file-input"
              type="file"
              accept="audio/*"
              @change="onFileChange"
            />
            <button type="button" class="music-import-file" :disabled="isExtracting" @click="fileInputRef?.click()">
              {{ t('music.chooseFile') }}
            </button>
            <form class="music-url-form" @submit.prevent="applyCustomUrl">
              <input
                v-model="customUrl"
                type="url"
                :disabled="isExtracting"
                :placeholder="t('music.urlPlaceholder')"
                :aria-label="t('music.urlPlaceholder')"
              />
              <button type="submit" :disabled="!customUrl.trim() || isExtracting">
                {{ isExtracting ? '...' : t('music.addUrl') }}
              </button>
            </form>
            <p v-if="importError" class="music-import-error">{{ importError }}</p>
          </div>
        </Transition>
      </section>
    </Transition>
  </div>
</template>
