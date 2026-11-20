import { ref, computed, onUnmounted } from 'vue';

export function useTimer(defaultMinutes = 25) {
  const inputMinutes = ref(defaultMinutes);
  const totalSeconds = ref(defaultMinutes * 60);
  const timeLeft = ref(totalSeconds.value);
  const isRunning = ref(false);
  const hasStarted = ref(false); // Menandai sesi sedang berjalan/dijeda (bukan mode atur)
  const isFilling = ref(false);  // Animasi sweep ke 100% saat tombol Mulai pertama ditekan

  let timerInterval = null;
  let fillTimeout = null;

  const center = 124;
  const radius = 98;
  const circumference = 2 * Math.PI * radius;

  // Progress saat mode atur (siklus 60 menit) vs mode hitung mundur (100% -> 0%)
  const ringProgress = computed(() => {
    if (timeLeft.value <= 0) return 0;

    if (hasStarted.value) {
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
    if (timeLeft.value === 0) return 'timer.statusFinished';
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
    const validMinutes = Math.max(1, Math.min(720, Math.round(minutes || 1)));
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
      } else {
        pauseTimer();
      }
    }, 1000);
  };

  const resetTimer = () => {
    pauseTimer();
    hasStarted.value = false;
    isFilling.value = false;
    clearTimeout(fillTimeout);
    timeLeft.value = totalSeconds.value;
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
  };
}