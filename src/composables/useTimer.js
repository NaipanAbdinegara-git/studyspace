import { ref, computed, onUnmounted } from 'vue';

export function useTimer(defaultMinutes = 25) {
  const inputMinutes = ref(defaultMinutes);
  const totalSeconds = ref(defaultMinutes * 60);
  const timeLeft = ref(totalSeconds.value);
  const isRunning = ref(false);
  const hasStarted = ref(false); // Menandai sesi sedang berjalan/dijeda (bukan mode atur)
  const isFilling = ref(false);  // Animasi sweep ke 100% saat tombol Mulai pertama ditekan
  const isFinished = ref(false); // Menandai hitung mundur selesai mencapai nol

  let timerInterval = null;
  let fillTimeout = null;

  const center = 124;
  const radius = 98;
  const circumference = 2 * Math.PI * radius;

  // Progress saat mode atur (siklus 60 menit) vs mode hitung mundur (100% -> 0%)
  const ringProgress = computed(() => {
    if (timeLeft.value <= 0) return 0;

    if (hasStarted.value) {
      if (totalSeconds.value <= 0) return 0;
      return timeLeft.value / totalSeconds.value;
    }

    const remainder = timeLeft.value % 3600;
    const activeCycleSeconds = remainder === 0 ? 3600 : remainder;
    return activeCycleSeconds / 3600;
  });

  const extraHoursCount = computed(() => {
    if (hasStarted.value || timeLeft.value <= 3600) return 0;
    return Math.floor((timeLeft.value - 1) / 3600);
  });

  const strokeDashoffset = computed(() => {
    return circumference * (1 - ringProgress.value);
  });

  const knobPosition = computed(() => {
    const angle = ringProgress.value * 2 * Math.PI;
    return {
      x: center + radius * Math.cos(angle),
      y: center + radius * Math.sin(angle),
    };
  });

  const formattedTime = computed(() => {
    const hours = Math.floor(timeLeft.value / 3600);
    const minutes = Math.floor((timeLeft.value % 3600) / 60);
    const seconds = timeLeft.value % 60;

    const mm = String(minutes).padStart(2, '0');
    const ss = String(seconds).padStart(2, '0');

    if (hours > 0) {
      return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
    }
    return `${mm}:${ss}`;
  });

  const isEnding = computed(() => hasStarted.value && timeLeft.value <= 10 && timeLeft.value > 0);

  const statusKey = computed(() => {
    if (isRunning.value) return 'timer.statusRunning';
    if (isFinished.value) return 'timer.statusFinished';
    return 'timer.statusReady';
  });

  const pauseTimer = () => {
    isRunning.value = false;
    clearInterval(timerInterval);
    timerInterval = null;
  };

  const applyMinutes = (minutes) => {
    hasStarted.value = false;
    isFilling.value = false;
    isFinished.value = false;
    const validMinutes = Math.max(0, Math.min(720, Math.round(Number(minutes) || 0)));
    inputMinutes.value = validMinutes;
    totalSeconds.value = validMinutes * 60;
    timeLeft.value = totalSeconds.value;
  };

  const setTime = () => {
    pauseTimer();
    applyMinutes(inputMinutes.value);
  };

  const startTimer = () => {
    if (isRunning.value || timeLeft.value <= 0) return;

    isFinished.value = false;

    // Jika baru mulai dari awal (bukan resume dari jeda), picu animasi penuh 100%
    if (!hasStarted.value) {
      hasStarted.value = true;
      isFilling.value = true;
      clearTimeout(fillTimeout);
      fillTimeout = setTimeout(() => {
        isFilling.value = false;
      }, 650);
    }

    isRunning.value = true;
    timerInterval = setInterval(() => {
      if (timeLeft.value > 0) {
        timeLeft.value--;
        if (timeLeft.value === 0) {
          pauseTimer();
          isFinished.value = true;
        }
      } else {
        pauseTimer();
        isFinished.value = true;
      }
    }, 1000);
  };

  const resetTimer = () => {
    pauseTimer();
    hasStarted.value = false;
    isFilling.value = false;
    isFinished.value = false;
    clearTimeout(fillTimeout);
    inputMinutes.value = 0;
    totalSeconds.value = 0;
    timeLeft.value = 0;
  };

  /** Sync local timer state from a server snapshot without drifting. */
  const syncFromServer = (state) => {
    if (!state) return;
    pauseTimer();
    clearTimeout(fillTimeout);

    const wasStarted = hasStarted.value;
    inputMinutes.value = state.inputMinutes ?? 0;
    totalSeconds.value = state.totalSeconds ?? 0;
    hasStarted.value = Boolean(state.hasStarted);
    isFinished.value = Boolean(state.isFinished);

    const clockOffset = typeof state.serverTime === 'number' ? Date.now() - state.serverTime : 0;
    const computeLeft = () => {
      if (!state.isRunning || !state.endsAt) {
        return Math.max(0, state.remainingSeconds ?? 0);
      }
      const adjustedNow = Date.now() - clockOffset;
      return Math.max(0, Math.ceil((state.endsAt - adjustedNow) / 1000));
    };

    timeLeft.value = computeLeft();

    if (state.isRunning && timeLeft.value > 0) {
      if (!wasStarted) {
        isFilling.value = true;
        fillTimeout = setTimeout(() => {
          isFilling.value = false;
        }, 650);
      } else {
        isFilling.value = false;
      }
      isRunning.value = true;
      timerInterval = setInterval(() => {
        const left = computeLeft();
        timeLeft.value = left;
        if (left <= 0) {
          pauseTimer();
          isFinished.value = true;
        }
      }, 500);
    } else {
      isFilling.value = false;
      isRunning.value = false;
      if (state.hasStarted && timeLeft.value === 0) {
        isFinished.value = true;
      }
    }
  };

  onUnmounted(() => {
    clearInterval(timerInterval);
    clearTimeout(fillTimeout);
  });

  return {
    inputMinutes,
    timeLeft,
    isRunning,
    hasStarted,
    isFilling,
    isFinished,
    center,
    radius,
    circumference,
    strokeDashoffset,
    knobPosition,
    extraHoursCount,
    formattedTime,
    isEnding,
    statusKey,
    setTime,
    applyMinutes,
    startTimer,
    pauseTimer,
    resetTimer,
    syncFromServer,
  };
}
