<script setup>
import { ref, toRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useCircularDial } from '../composables/useCircularDial';

const props = defineProps({
  modelValue: Number,
  timeLeft: Number,
  isRunning: Boolean,
  hasStarted: Boolean,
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

const { isDragging, isRewinding, startDragging } = useCircularDial(svgRef, {
  isDisabled: toRef(props, 'isRunning'),
  getCurrentMinutes: () => Math.max(0, Math.round(props.timeLeft / 60)),
  onUpdateMinutes: (minutes) => emit('dial-minutes', minutes),
});

const onInput = (event) => {
  emit('update:modelValue', Number(event.target.value));
};
</script>

<template>
  <main class="glass-card">
    <div class="input-row">
      <label for="minutes">{{ t('timer.durationLabel') }}</label>
      <input
        id="minutes"
        type="number"
        :value="modelValue"
        min="0"
        max="720"
        :disabled="isRunning"
        inputmode="numeric"
        pattern="[0-9]*"
        @input="onInput"
        @change="emit('change-time')"
      />
    </div>

    <div class="circle-wrapper">
      <svg
        ref="svgRef"
        class="progress-ring"
        :class="{
          'is-interactive': !isRunning,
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
            'ring-running': hasStarted && !isEnding,
            'is-filling': isFilling,
            'is-counting': hasStarted && !isFilling && !isDragging,
            'is-rewinding': isRewinding,
            'no-transition': isDragging && !isRewinding,
          }"
          :style="
            hasStarted && !isEnding
              ? { filter: `drop-shadow(0 0 12px ${theme.accentMid}66)` }
              : undefined
          "
          :cx="center"
          :cy="center"
          :r="radius"
          stroke-width="9"
          stroke="url(#themeGlow)"
          :stroke-dasharray="circumference"
          :stroke-dashoffset="strokeDashoffset"
        />

        <!-- Knob Geser (hilang saat timer aktif berjalan) -->
        <circle
          v-if="!hasStarted && !isRunning"
          class="dial-knob"
          :class="{ 'is-rewinding': isRewinding }"
          :cx="knobPosition.x"
          :cy="knobPosition.y"
          r="6.5"
        />
      </svg>

      <div class="time-center">
        <span v-if="extraHoursCount > 0" class="extra-hours-badge">
          {{ t('timer.extraHours', { hours: extraHoursCount }) }}
        </span>
        <span class="time-text" :class="{ 'text-ending': isEnding }">
          {{ formattedTime }}
        </span>
        <span class="status-text">{{ t(statusKey) }}</span>
      </div>
    </div>

    <div class="actions">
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
      <button class="btn-reset" @click="emit('reset')">
        {{ t('timer.reset') }}
      </button>
    </div>
  </main>
</template>