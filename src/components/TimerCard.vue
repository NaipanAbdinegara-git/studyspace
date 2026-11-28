<script setup>
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useCircularDial } from '../composables/useCircularDial';

const props = defineProps({
  modelValue: Number,
  timeLeft: Number,
  isRunning: Boolean,
  hasStarted: Boolean,
  isFinished: Boolean,
  isFilling: Boolean,
  center: Number,
  radius: Number,
  circumference: Number,
  strokeDashoffset: Number,
  knobPosition: Object,
  extraHoursCount: Number,
  formattedTime: String,
  isEnding: Boolean,
  statusKey: String,
  theme: Object,
  isReadOnly: Boolean,
});

const emit = defineEmits([
  'update:modelValue',
  'change-time',
  'dial-minutes',
  'start',
  'pause',
  'reset',
]);

const { t } = useI18n();
const svgRef = ref(null);

const { isDragging, isRewinding, isRewindGlow, dragProgress, startDragging } = useCircularDial(svgRef, {
  isDisabled: computed(() => props.isRunning || props.isReadOnly),
  getCurrentMinutes: () => Math.max(0, Math.round(props.timeLeft / 60)),
  onUpdateMinutes: (minutes) => emit('dial-minutes', minutes),
});

const liveKnobPosition = computed(() => {
  if (dragProgress.value === null) return props.knobPosition;
  const angle = dragProgress.value * 2 * Math.PI;
  return {
    x: props.center + props.radius * Math.cos(angle),
    y: props.center + props.radius * Math.sin(angle),
  };
});

const previewMinutes = computed(() => dragProgress.value === null
  ? null
  : Math.max(1, Math.min(720, Math.round(dragProgress.value * 60))));

const displayTime = computed(() => {
  if (previewMinutes.value === null) return props.formattedTime;
  const totalSeconds = previewMinutes.value * 60;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const mm = String(minutes).padStart(2, '0');
  return hours > 0 ? `${String(hours).padStart(2, '0')}:${mm}:00` : `${mm}:00`;
});

const displayExtraHoursCount = computed(() => previewMinutes.value === null
  ? props.extraHoursCount
  : Math.floor((previewMinutes.value - 1) / 60));

const displayStrokeDashoffset = computed(() => {
  if (previewMinutes.value === null) return props.strokeDashoffset;
  const minuteInCycle = previewMinutes.value % 60 || 60;
  return props.circumference * (1 - minuteInCycle / 60);
});

const onInput = (event) => {
  emit('update:modelValue', Number(event.target.value));
};

const adjustMinutes = (delta) => {
  if (props.isRunning) return;
  const current = Number(props.modelValue) || 0;
  const updated = Math.max(1, Math.min(720, current + delta));
  emit('update:modelValue', updated);
  emit('dial-minutes', updated);
};

const selectPreset = (minutes) => {
  if (props.isRunning) return;
  emit('update:modelValue', minutes);
  emit('dial-minutes', minutes);
};
</script>

<template>
  <main class="glass-card">
    <!-- Pengaturan Durasi Terintegrasi (Kapsul Stepper & Quick Chips) -->
    <div class="duration-control-wrapper">
      <div class="duration-pill">
        <button
          type="button"
          class="stepper-btn"
          :disabled="isRunning || isReadOnly || modelValue <= 1"
          aria-label="Kurangi 5 menit"
          @click="adjustMinutes(-5)"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>
        </button>

        <div class="duration-input-box">
          <input
            id="minutes"
            type="number"
            :value="modelValue"
            min="0"
            max="720"
            :disabled="isRunning || isReadOnly"
            inputmode="numeric"
            pattern="[0-9]*"
            class="duration-field"
            @input="onInput"
            @change="emit('change-time')"
          />
          <span class="unit-label">{{ t('timer.minUnit') || 'mnt' }}</span>
        </div>

        <button
          type="button"
          class="stepper-btn"
          :disabled="isRunning || isReadOnly || modelValue >= 720"
          aria-label="Tambah 5 menit"
          @click="adjustMinutes(5)"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
        </button>
      </div>

      <!-- Quick Preset Chips: 15, 25 (Pomodoro), 45, 60 -->
      <div class="preset-chips">
        <button
          v-for="mins in [15, 25, 45, 60]"
          :key="mins"
          type="button"
          class="chip-btn"
          :class="{ active: modelValue === mins }"
          :disabled="isRunning || isReadOnly"
          :style="modelValue === mins ? { borderColor: theme.accentMid, color: '#ffffff', background: `${theme.accentMid}33` } : undefined"
          @click="selectPreset(mins)"
        >
          {{ mins }}m
        </button>
      </div>
    </div>

    <div class="circle-wrapper">
      <svg
        ref="svgRef"
        class="progress-ring"
        :class="{
          'is-interactive': !isRunning && !isReadOnly,
          'is-dragging': isDragging,
        }"
        width="248"
        height="248"
        viewBox="0 0 248 248"
        @pointerdown="startDragging"
      >
        <defs>
          <linearGradient id="themeGlow" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" :stop-color="theme.accentStart" />
            <stop offset="50%" :stop-color="theme.accentMid" />
            <stop offset="100%" :stop-color="theme.accentEnd" />
          </linearGradient>
        </defs>

        <!-- Track -->
        <circle class="ring-track" :cx="center" :cy="center" :r="radius" stroke-width="9" />

        <!-- Progress -->
        <circle
          class="ring-progress"
          :class="{
            'ring-ending': isEnding,
            'ring-finished': isFinished,
            'ring-running': hasStarted && !isEnding,
            'is-filling': isFilling,
            'is-counting': hasStarted && !isFilling && !isDragging,
            'is-rewinding': isRewinding,
            'rewind-glow': isRewindGlow,
            'no-transition': isDragging && !isRewinding,
          }"
          :style="
            hasStarted && !isEnding && !isFinished
              ? { filter: `drop-shadow(0 0 12px ${theme.accentMid}66)` }
              : undefined
          "
          :cx="center"
          :cy="center"
          :r="radius"
          stroke-width="9"
          stroke="url(#themeGlow)"
          :stroke-dasharray="circumference"
          :stroke-dashoffset="displayStrokeDashoffset"
        />

        <!-- Knob Geser (hilang saat timer aktif berjalan) -->
        <circle
          v-if="!hasStarted || isFinished"
          class="dial-knob"
          :class="{ 'is-rewinding': isRewinding, 'no-transition': isDragging }"
          :cx="liveKnobPosition.x"
          :cy="liveKnobPosition.y"
          r="6.5"
        />
      </svg>

      <div class="time-center">
        <span v-if="displayExtraHoursCount > 0" class="extra-hours-badge">
          {{ t('timer.extraHours', { hours: displayExtraHoursCount }) }}
        </span>
        <span class="time-text" :class="{ 'text-ending': isEnding }">
          {{ displayTime }}
        </span>
        <span class="status-text">{{ t(statusKey) }}</span>
      </div>
    </div>

    <div v-if="isReadOnly" class="room-readonly-note">
      {{ t('room.hostControlled') }}
    </div>
    <div v-else class="actions">
      <button
        class="btn-start"
        :style="{ background: `linear-gradient(135deg, ${theme.accentStart}, ${theme.accentMid})` }"
        :disabled="isRunning || timeLeft === 0"
        @click="emit('start')"
      >
        {{ t('timer.start') }}
      </button>
      <button class="btn-pause" :disabled="!isRunning" @click="emit('pause')">
        {{ t('timer.pause') }}
      </button>
      <button class="btn-reset" :class="{ 'is-session-active': hasStarted }" @click="emit('reset')">
        {{ t('timer.reset') }}
      </button>
    </div>
  </main>
</template>
