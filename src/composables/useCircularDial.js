import { ref, onUnmounted } from 'vue';

export function useCircularDial(svgRef, { isDisabled, getCurrentMinutes, onUpdateMinutes }) {
  const isDragging = ref(false);
  const isRewinding = ref(false);
  const isRewindGlow = ref(false);
  const dragProgress = ref(null);
  let rewindTimeout = null;
  let rewindGlowTimeout = null;
  let lastAngle = 0;
  let accumulatedRadians = 0;
  let startingMinutes = 0;

  // Hitung sudut dari titik tengah lingkaran (0 rad = arah jam 12, searah jarum jam 0..2π)
  const getPointerAngle = (clientX, clientY) => {
    const rect = svgRef.value.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    let angle = Math.atan2(clientY - centerY, clientX - centerX) + Math.PI / 2;
    if (angle < 0) angle += 2 * Math.PI;
    return angle;
  };

  const onPointerMove = (event) => {
    if (!isDragging.value || !svgRef.value) return;

    const currentAngle = getPointerAngle(event.clientX, event.clientY);
    let delta = currentAngle - lastAngle;

    // Deteksi melewati titik jam 12 (wrap-around) untuk menghitung putaran penuh berikutnya
    let isClockwiseWrap = false;
    if (delta > Math.PI) {
      delta -= 2 * Math.PI;
    } else if (delta < -Math.PI) {
      delta += 2 * Math.PI;
      // Melewati jam 12 searah jarum jam: slider baru saja penuh (60 mnt) dan berputar ke awal
      isClockwiseWrap = true;
    }

    lastAngle = currentAngle;

    // Batasi minimal 1 menit dan maksimal 12 putaran (720 menit)
    const minRadians = (1 / 60) * 2 * Math.PI;
    const maxRadians = 12 * 2 * Math.PI;
    accumulatedRadians = Math.min(maxRadians, Math.max(minRadians, accumulatedRadians + delta));
    dragProgress.value = accumulatedRadians / (2 * Math.PI);

    if (isClockwiseWrap) {
      isRewinding.value = true;
      isRewindGlow.value = true;
      clearTimeout(rewindTimeout);
      clearTimeout(rewindGlowTimeout);
      rewindTimeout = setTimeout(() => {
        isRewinding.value = false;
      }, 450);
      rewindGlowTimeout = setTimeout(() => {
        isRewindGlow.value = false;
      }, 700);
    }
  };

  const stopDragging = (event) => {
    if (!isDragging.value) return;
    const finalMinutes = Math.max(1, Math.round((accumulatedRadians / (2 * Math.PI)) * 60));
    isDragging.value = false;
    dragProgress.value = null;
    if (event?.target?.releasePointerCapture && event.pointerId !== undefined) {
      try {
        event.target.releasePointerCapture(event.pointerId);
      } catch {}
    }
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', stopDragging);
    window.removeEventListener('pointercancel', stopDragging);
    if (finalMinutes !== startingMinutes) onUpdateMinutes(finalMinutes);
  };

  const startDragging = (event) => {
    if (isDisabled.value || !svgRef.value) return;
    event.preventDefault();

    if (event.target?.setPointerCapture && event.pointerId !== undefined) {
      try {
        event.target.setPointerCapture(event.pointerId);
      } catch {}
    }

    isDragging.value = true;
    // Sinkronkan total sudut awal berdasarkan menit saat ini
    startingMinutes = Math.max(1, Math.min(720, Math.round(getCurrentMinutes())));
    accumulatedRadians = (startingMinutes / 60) * 2 * Math.PI;
    dragProgress.value = accumulatedRadians / (2 * Math.PI);
    lastAngle = getPointerAngle(event.clientX, event.clientY);

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', stopDragging);
    window.addEventListener('pointercancel', stopDragging);
  };

  onUnmounted(() => {
    stopDragging();
    clearTimeout(rewindTimeout);
    clearTimeout(rewindGlowTimeout);
  });

  return {
    isDragging,
    isRewinding,
    isRewindGlow,
    dragProgress,
    startDragging,
  };
}
