/**
 * Snowfall Effect — оптимизированная версия с поддержкой светлой и тёмной темы
 * Подключение: <script src="snow.js"></script> (в конце body или с defer)
 */
(function () {
  'use strict';

  // Настройки
  const CONFIG = {
    count: 120,
    minSize: 1.5,
    maxSize: 4.5,
    minSpeed: 0.4,
    maxSpeed: 1.6,
    wind: 0.3,
    windVariation: 0.2,
    darkColor: '255, 255, 255',   // цвет для тёмной темы (белый)
    lightColor: '110, 130, 165',  // цвет для светлой темы (холодный серо-голубой)
    darkOpacity: 0.85,
    lightOpacity: 0.75,
    maxDPR: 2
  };

  const canvas = document.createElement('canvas');
  if (!canvas.getContext) return;

  const ctx = canvas.getContext('2d', { alpha: true });
  canvas.style.cssText =
    'position:fixed;top:0;left:0;width:100%;height:100%;' +
    'pointer-events:none;z-index:9999;';

  document.body.appendChild(canvas);

  let width = 0;
  let height = 0;
  let dpr = 1;
  let snowflakes = [];
  let rafId = null;
  let running = true;

  // Текущий цвет и прозрачность в зависимости от темы
  let currentColor = CONFIG.darkColor;
  let currentOpacity = CONFIG.darkOpacity;

  function updateThemeColor() {
    const isLight = document.body.classList.contains('light');
    currentColor = isLight ? CONFIG.lightColor : CONFIG.darkColor;
    currentOpacity = isLight ? CONFIG.lightOpacity : CONFIG.darkOpacity;
  }

  // Отслеживаем переключение класса .light на <body> в реальном времени
  const themeObserver = new MutationObserver(updateThemeColor);
  themeObserver.observe(document.body, {
    attributes: true,
    attributeFilter: ['class']
  });
  updateThemeColor();

  // Уважение к prefers-reduced-motion
  const reducedMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) {
    themeObserver.disconnect();
    canvas.remove();
    return;
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, CONFIG.maxDPR);
    width = window.innerWidth;
    height = window.innerHeight;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function createFlake(randomY) {
    const size = CONFIG.minSize + Math.random() * (CONFIG.maxSize - CONFIG.minSize);
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -size * 2,
      size: size,
      speed: CONFIG.minSpeed + Math.random() * (CONFIG.maxSpeed - CONFIG.minSpeed),
      drift: (Math.random() - 0.5) * CONFIG.windVariation,
      phase: Math.random() * Math.PI * 2,
      phaseSpeed: 0.005 + Math.random() * 0.01,
      alpha: 0.4 + Math.random() * 0.6
    };
  }

  function initFlakes() {
    snowflakes = [];
    const count = Math.min(
      CONFIG.count,
      Math.floor((width * height) / 12000)
    );
    for (let i = 0; i < count; i++) {
      snowflakes.push(createFlake(true));
    }
  }

  function update(dt) {
    for (let i = 0; i < snowflakes.length; i++) {
      const f = snowflakes[i];

      f.phase += f.phaseSpeed * dt;
      f.y += f.speed * dt;
      f.x += (CONFIG.wind + f.drift + Math.sin(f.phase) * 0.5) * dt;

      if (f.y - f.size > height) {
        snowflakes[i] = createFlake(false);
        snowflakes[i].x = Math.random() * width;
      }
      if (f.x < -f.size * 2) f.x = width + f.size;
      if (f.x > width + f.size * 2) f.x = -f.size;
    }
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < snowflakes.length; i++) {
      const f = snowflakes[i];
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${currentColor}, ${f.alpha * currentOpacity})`;
      ctx.fill();
    }
  }

  let lastTime = 0;

  function loop(time) {
    if (!running) return;

    if (!lastTime) lastTime = time;
    const dt = Math.min((time - lastTime) / 16.667, 3);
    lastTime = time;

    update(dt);
    draw();

    rafId = requestAnimationFrame(loop);
  }

  function start() {
    if (rafId === null) {
      running = true;
      lastTime = 0;
      rafId = requestAnimationFrame(loop);
    }
  }

  function stop() {
    running = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  let resizeTimer = null;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      resize();
      initFlakes();
    }, 150);
  }

  function onVisibilityChange() {
    if (document.hidden) {
      stop();
    } else {
      start();
    }
  }

  resize();
  initFlakes();

  window.addEventListener('resize', onResize, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);

  window.addEventListener('pagehide', function () {
    stop();
    themeObserver.disconnect();
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    if (canvas.parentNode) canvas.remove();
  });

  start();
})();
