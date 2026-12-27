/**
 * Snowfall Effect — процедурные случайные узоры снежинок
 */
(function () {
  'use strict';

  const CONFIG = {
    count: 120,
    minSize: 1.5,
    maxSize: 4.5,
    minSpeed: 0.4,
    maxSpeed: 1.6,
    wind: 0.3,
    windVariation: 0.2,
    darkColor: '255, 255, 255',
    lightColor: '110, 130, 165',
    darkOpacity: 0.85,
    lightOpacity: 0.75,
    maxDPR: 2,
    // Порог, ниже которого рисуем просто круг (лучи не видны)
    detailThreshold: 2.2
  };

  const canvas = document.createElement('canvas');
  if (!canvas.getContext) return;

  const ctx = canvas.getContext('2d', { alpha: true });
  canvas.style.cssText =
    'position:fixed;top:0;left:0;width:100%;height:100%;' +
    'pointer-events:none;z-index:9999;';
  document.body.appendChild(canvas);

  let width = 0, height = 0, dpr = 1;
  let snowflakes = [];
  let rafId = null;
  let running = true;

  let currentColor = CONFIG.darkColor;
  let currentOpacity = CONFIG.darkOpacity;

  function updateThemeColor() {
    const isLight = document.body.classList.contains('light');
    currentColor = isLight ? CONFIG.lightColor : CONFIG.darkColor;
    currentOpacity = isLight ? CONFIG.lightOpacity : CONFIG.darkOpacity;
  }

  const themeObserver = new MutationObserver(updateThemeColor);
  themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  updateThemeColor();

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

  // ---- Генерация случайного узора ----
  // Возвращает дескриптор, который потом "проигрывается" в draw.
  function generatePattern() {
    // Число лучей: чаще 6, но бывают 4, 5, 7, 8
    const armRoll = Math.random();
    let arms;
    if (armRoll < 0.45) arms = 6;
    else if (armRoll < 0.65) arms = 4;
    else if (armRoll < 0.8) arms = 8;
    else if (armRoll < 0.9) arms = 5;
    else arms = 7;

    // Глубина ветвления: 1–3 уровня
    const depth = 1 + Math.floor(Math.random() * 3);

    // Симметрия: иногда все лучи одинаковые (классическая снежинка),
    // иногда каждый луч "свой" (хаотичная)
    const symmetric = Math.random() < 0.7;

    // Генерируем шаблон веточек для одного "сектора" (или для каждого луча)
    const branches = [];
    const baseArm = Math.PI * 2 / arms;

    for (let a = 0; a < arms; a++) {
      const armAngle = a * baseArm;
      const armBranches = symmetric
        ? generateArmBranches(depth)
        : generateArmBranches(depth);

      for (const b of armBranches) {
        branches.push({
          armAngle: armAngle,
          level: b.level,
          offset: b.offset,       // доля длины луча, где сидит веточка
          angle: b.angle,         // угол относительно луча (рад)
          length: b.length,       // доля длины луча
          side: b.side            // +1 / -1 / 0
        });
      }
    }

    return {
      arms,
      depth,
      branches,
      coreRadius: 0.25 + Math.random() * 0.35,  // доля от size
      hasDots: Math.random() < 0.4,
      dotRadius: 0.2 + Math.random() * 0.25
    };
  }

  // Веточки для одного луча (без привязки к углу — угол добавим позже)
  function generateArmBranches(depth) {
    const list = [];
    // На каждом уровне — 1 или 2 веточки
    for (let level = 1; level <= depth; level++) {
      const count = Math.random() < 0.5 ? 1 : 2;
      const baseOffset = level / (depth + 1); // распределяем по лучу
      for (let i = 0; i < count; i++) {
        const side = count === 1
          ? (Math.random() < 0.5 ? 1 : -1)
          : (i === 0 ? 1 : -1);
        list.push({
          level,
          offset: baseOffset + (Math.random() - 0.5) * 0.08,
          angle: (Math.PI / 4) + Math.random() * (Math.PI / 6), // 45–75°
          length: 0.18 + Math.random() * 0.22,                  // доля луча
          side
        });
      }
    }
    return list;
  }

  // ---- Создание снежинки ----
  function createFlake(randomY) {
    const size = CONFIG.minSize + Math.random() * (CONFIG.maxSize - CONFIG.minSize);
    const detailed = size >= CONFIG.detailThreshold;

    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -size * 2,
      size: size,
      speed: CONFIG.minSpeed + Math.random() * (CONFIG.maxSpeed - CONFIG.minSpeed),
      drift: (Math.random() - 0.5) * CONFIG.windVariation,
      phase: Math.random() * Math.PI * 2,
      phaseSpeed: 0.005 + Math.random() * 0.01,
      alpha: 0.4 + Math.random() * 0.6,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.015,
      twinklePhase: Math.random() * Math.PI * 2,
      twinkleSpeed: 0.01 + Math.random() * 0.02,
      pattern: detailed ? generatePattern() : null
    };
  }

  function initFlakes() {
    snowflakes = [];
    const count = Math.min(CONFIG.count, Math.floor((width * height) / 12000));
    for (let i = 0; i < count; i++) snowflakes.push(createFlake(true));
  }

  function update(dt) {
    for (let i = 0; i < snowflakes.length; i++) {
      const f = snowflakes[i];
      f.phase += f.phaseSpeed * dt;
      f.twinklePhase += f.twinkleSpeed * dt;
      f.rotation += f.rotSpeed * dt;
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

  // ---- Отрисовка ----
  function drawFlake(f, alpha) {
    const s = f.size;

    // Мелкие — просто круги
    if (!f.pattern) {
      ctx.beginPath();
      ctx.arc(f.x, f.y, s, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${currentColor}, ${alpha})`;
      ctx.fill();
      return;
    }

    const p = f.pattern;
    const armLength = s * 1.4;

    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.rotation);
    ctx.strokeStyle = `rgba(${currentColor}, ${alpha})`;
    ctx.fillStyle = `rgba(${currentColor}, ${alpha})`;
    ctx.lineWidth = Math.max(0.5, s * 0.22);
    ctx.lineCap = 'round';

    // 1) Лучи
    ctx.beginPath();
    for (let a = 0; a < p.arms; a++) {
      const ang = a * (Math.PI * 2 / p.arms);
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang) * armLength, Math.sin(ang) * armLength);
    }
    ctx.stroke();

    // 2) Веточки
    ctx.beginPath();
    for (let i = 0; i < p.branches.length; i++) {
      const b = p.branches[i];
      const baseX = Math.cos(b.armAngle) * armLength * b.offset;
      const baseY = Math.sin(b.armAngle) * armLength * b.offset;
      const branchAngle = b.armAngle + b.side * b.angle;
      const bx = baseX + Math.cos(branchAngle) * armLength * b.length;
      const by = baseY + Math.sin(branchAngle) * armLength * b.length;
      ctx.moveTo(baseX, baseY);
      ctx.lineTo(bx, by);
    }
    ctx.stroke();

    // 3) Точки на концах лучей (опционально)
    if (p.hasDots) {
      const r = Math.max(0.5, s * p.dotRadius * 0.6);
      for (let a = 0; a < p.arms; a++) {
        const ang = a * (Math.PI * 2 / p.arms);
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * armLength, Math.sin(ang) * armLength, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4) Центр
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0.7, s * p.coreRadius), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    for (let i = 0; i < snowflakes.length; i++) {
      const f = snowflakes[i];
      const twinkle = 0.75 + 0.25 * Math.sin(f.twinklePhase);
      drawFlake(f, f.alpha * currentOpacity * twinkle);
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
    if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
  }

  let resizeTimer = null;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { resize(); initFlakes(); }, 150);
  }
  function onVisibilityChange() {
    if (document.hidden) stop(); else start();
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