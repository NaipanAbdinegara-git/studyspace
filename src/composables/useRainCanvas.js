import { watch, onMounted, onUnmounted } from 'vue';
import { RAIN_INTENSITY_CONFIG } from '../constants/themes';

export function useRainCanvas(canvasRef, isRainEnabled, rainIntensity) {
  let animationFrameId = null;
  let drops = [];
  let splashes = [];

  const createDrop = (width, height, randomY = false) => {
    const depth = Math.random() * 0.8 + 0.2;
    return {
      x: Math.random() * (width + 200) - 100,
      y: randomY ? Math.random() * height : -Math.random() * 120,
      depth,
      length: (12 + Math.random() * 18) * depth,
      speed: (11 + Math.random() * 9) * depth,
      groundY: height * (0.86 + Math.random() * 0.12),
    };
  };

  const createSplash = (x, y, depth) => {
    const particles = [];
    const particleCount = depth > 0.6 ? 3 : 2;
    for (let i = 0; i < particleCount; i++) {
      particles.push({
        vx: (Math.random() - 0.5) * 3.2 * depth,
        vy: -(Math.random() * 2.4 + 1.2) * depth,
        x,
        y,
      });
    }
    return { x, y, depth, alpha: 0.55 * depth, rippleRadius: 1, particles };
  };

  const syncDropCount = (width, height) => {
    const baseCount = RAIN_INTENSITY_CONFIG[rainIntensity.value].count;
    // Skala densitas hujan proporsional terhadap luas layar untuk hemat baterai & performa mobile 60 FPS
    const screenRatio = Math.min(1.2, Math.max(0.45, (width * height) / (1280 * 720)));
    const target = Math.round(baseCount * screenRatio);
    while (drops.length < target) {
      drops.push(createDrop(width, height, true));
    }
    if (drops.length > target) {
      drops.length = target;
    }
  };

  const stopRainLoop = () => {
    if (animationFrameId) {
      cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }
    drops = [];
    splashes = [];
    if (canvasRef.value) {
      const ctx = canvasRef.value.getContext('2d');
      ctx.clearRect(0, 0, canvasRef.value.width, canvasRef.value.height);
    }
  };

  const startRainLoop = () => {
    const canvas = canvasRef.value;
    if (!canvas || animationFrameId) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    syncDropCount(canvas.width, canvas.height);

    const ctx = canvas.getContext('2d');

    const render = () => {
      if (!isRainEnabled.value) {
        stopRainLoop();
        return;
      }

      const width = canvas.width;
      const height = canvas.height;
      const cfg = RAIN_INTENSITY_CONFIG[rainIntensity.value];

      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = 'round';

      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        const vx = cfg.wind * d.depth;
        const vy = d.speed * cfg.speedMult;
        const alpha = (0.14 + d.depth * 0.34) * cfg.opacityMult;

        ctx.strokeStyle = `rgba(210, 226, 240, ${alpha})`;
        ctx.lineWidth = 0.6 + d.depth * 1.1;

        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + vx * 1.4, d.y + d.length);
        ctx.stroke();

        d.x += vx;
        d.y += vy;

        if (d.y >= d.groundY) {
          if (d.depth > 0.45 && splashes.length < 140) {
            splashes.push(createSplash(d.x, d.groundY, d.depth));
          }
          Object.assign(d, createDrop(width, height, false));
        } else if (d.x < -120 || d.x > width + 120) {
          Object.assign(d, createDrop(width, height, false));
        }
      }

      for (let i = splashes.length - 1; i >= 0; i--) {
        const s = splashes[i];

        ctx.strokeStyle = `rgba(225, 232, 240, ${s.alpha * 0.65})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, s.rippleRadius * 2.2, s.rippleRadius * 0.65, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = `rgba(240, 244, 248, ${s.alpha})`;
        for (const p of s.particles) {
          ctx.fillRect(p.x, p.y, 1.3, 1.3);
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.22;
        }

        s.rippleRadius += 0.35;
        s.alpha -= 0.032;

        if (s.alpha <= 0) splashes.splice(i, 1);
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();
  };

  const handleResize = () => {
    if (!canvasRef.value) return;
    canvasRef.value.width = window.innerWidth;
    canvasRef.value.height = window.innerHeight;
    if (isRainEnabled.value) {
      syncDropCount(canvasRef.value.width, canvasRef.value.height);
    }
  };

  watch(isRainEnabled, (enabled) => {
    if (enabled) startRainLoop();
    else stopRainLoop();
  });

  watch(rainIntensity, () => {
    if (isRainEnabled.value && canvasRef.value) {
      syncDropCount(canvasRef.value.width, canvasRef.value.height);
    }
  });

  onMounted(() => {
    handleResize();
    if (isRainEnabled.value) startRainLoop();
    window.addEventListener('resize', handleResize);
  });

  onUnmounted(() => {
    window.removeEventListener('resize', handleResize);
    stopRainLoop();
  });
}