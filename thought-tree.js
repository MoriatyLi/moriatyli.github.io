(function () {
  'use strict';

  const section = document.getElementById('thoughtTree');
  const canvas = document.getElementById('thoughtTreeCanvas');
  if (!section || !canvas) return;

  const context = canvas.getContext('2d');

  const bubble = document.getElementById('thoughtBubble');
  const bubbleText = document.getElementById('thoughtBubbleText');
  const bubbleIndex = document.getElementById('thoughtBubbleIndex');
  const prevButton = document.getElementById('thoughtPrev');
  const nextButton = document.getElementById('thoughtNext');
  const copyButton = document.getElementById('thoughtCopy');
  const closeButton = document.getElementById('thoughtClose');
  const replayButton = document.getElementById('thoughtReplay');
  const progressText = document.getElementById('thoughtProgress');
  const startBrowseButton = document.getElementById('thoughtStartBrowse');
  const hintElement = section.querySelector('.thought-tree__hint');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(pointer: fine)');
  // Precomputed samples work over file:// as well as HTTP, without a tainted Canvas.
  const POSTER_SCRIPT_SRC = 'assets/moriaty-observer-particles.js';
  let posterData = window.MORIATY_POSTER || null;
  let posterLoading = null;

  const timeline = { form: 900, hold: 2050, morph: 2850, end: 4900 };
  let posterCache = null;
  let groundRingsCache = null;
  let groundCacheX = 0;
  let groundCacheY = 0;
  let groundCacheW = 0;
  let groundCacheH = 0;
  let treeParticles = [];
  let treeInteractive = false;
  const particleColors = ['#b77b40', '#cf9654', '#e0ad68', '#edc483', '#ffe0a6'];
  const crownLobes = [
    [.25, .40, .19, .14], [.36, .30, .19, .16], [.49, .25, .20, .16],
    [.62, .29, .20, .17], [.76, .39, .19, .15], [.40, .43, .22, .13],
    [.60, .43, .23, .14]
  ];
  // Primary and secondary golden boughs emerging from upper trunk into the crown volumes.
  const treeBranches = [
    { x0: .50, y0: .53, cx: .39, cy: .46, x1: .24, y1: .40, w0: .022, w1: .004 },
    { x0: .50, y0: .49, cx: .41, cy: .39, x1: .33, y1: .29, w0: .020, w1: .004 },
    { x0: .50, y0: .47, cx: .49, cy: .35, x1: .48, y1: .23, w0: .018, w1: .004 },
    { x0: .50, y0: .49, cx: .59, cy: .39, x1: .66, y1: .29, w0: .020, w1: .004 },
    { x0: .50, y0: .53, cx: .62, cy: .46, x1: .76, y1: .39, w0: .022, w1: .004 },
    { x0: .44, y0: .44, cx: .39, cy: .37, x1: .42, y1: .27, w0: .011, w1: .003 },
    { x0: .56, y0: .44, cx: .61, cy: .38, x1: .58, y1: .27, w0: .011, w1: .003 }
  ];
  const particleSprites = particleColors.map(makeParticleSprite);
  const thoughts = [
    "成为自己，并不意味着保持不变。",
    "现实先于叙事。",
    "人永远比解释他的标签更完整。",
    "不能被现实修正的理论，最终只能解释自己。",
    "行动，是思想向现实提交的证据。",
    "结构塑造人，但不能替人完成选择。",
    "真正的自由，不只是能够选择，也包括能够拒绝。",
    "信用保存过去，信任组织当下，信心指向未来。",
    "言行可以观察，动机只能假设。",
    "问题被看见的那一刻，才真正进入可解决的世界。",
    "理论应当是工具，而不是身份。",
    "理性帮助我们理解世界，感性告诉我们为何值得活在其中。",
    "工具可以扩展认知，却不能替人承担目的与责任。",
    "世界不是一个静止的答案，而是一场持续发生的拟合。",
    "真正延续下来的，不是不变之物，而是能够在变化中保存自身连续性的东西。",
    "正义是一种张力",
    "人具有一定特点",
    "知行合一是欲望与能力的正义",
    "拉拢一批，中立一批，打倒一批",
    "阐释赋予现实意义，也赋予现实混乱",
    "真实提供选择，选择创造信任",
    "金钱并非万能，但至少能维持你已经拥有的一切",
    "可见即可解决",
    "智能=平庸的大脑+优秀的组织架构",
    "在我不断追寻抵达终极之前，永恒就是我最大的敌人。",
    "如果人生的意义大于一场游戏，那么人生便索然无味。",
    "短期看似单纯利他的行为其实才是长期视角下真正利己的行为。"
];
  const nodeLayer = document.getElementById('thoughtNodes');
  const thoughtNodes = [];
  const visitedNodes = new Set();
  let hoveredNode = -1;
  let focusedNode = -1;
  let pinnedNode = -1;
  let pointerX = -9999;
  let pointerY = -9999;
  let pointerActive = false;
  let visitTimer = 0;

  let width = 0;
  let height = 0;
  let ratio = 1;
  let treeTop = 0;
  let treeHeight = 0;
  let treeWidthRatio = .64;
  let bubbleBottomY = 0;
  let sphereCx = 0;
  let sphereCy = 0;
  let particles = [];
  let ambientBuckets = [[], [], []];
  let raf = 0;
  let resizeTimer = 0;
  let copyTimer = 0;
  let started = false;
  let ready = false;
  let isInView = false;
  let startTime = 0;
  let pausedAt = 0;
  let seed = 872341;

  // Reusable phase output to eliminate per-particle heap allocations inside the 60fps loop.
  const phaseOut = { x: 0, y: 0, alpha: 0, tree: 0, gold: 0 };

  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
  const ease = (value) => {
    const t = clamp(value);
    return t * t * (3 - 2 * t);
  };
  const easeOutCubic = (value) => {
    const t = 1 - clamp(value);
    return 1 - t * t * t;
  };

  function particleLimit() {
    // Tuned per-frame budget for steady 60fps across desktop and mobile without losing density.
    return Math.min(5400, Math.max(2600, Math.round(width * height / 280)));
  }

  function makeParticleSprite(color) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 48;
    const pen = sprite.getContext('2d');
    if (!pen) return sprite;
    const glow = pen.createRadialGradient(24, 24, 0, 24, 24, 24);
    glow.addColorStop(0, '#fff0cf');
    glow.addColorStop(.14, color);
    glow.addColorStop(.25, color + 'd9');
    glow.addColorStop(.43, color + '40');
    glow.addColorStop(1, color + '00');
    pen.fillStyle = glow;
    pen.fillRect(0, 0, 48, 48);
    return sprite;
  }

  function buildGroundRingsCache() {
    const baseRadius = Math.min(width * .39, height * .72);
    const pad = 28;
    const rx = baseRadius + pad;
    const ry = baseRadius * .15 + pad;
    groundCacheW = Math.max(2, Math.ceil(rx * 2));
    groundCacheH = Math.max(2, Math.ceil(ry * 2));
    groundCacheX = width * .5 - groundCacheW * .5;
    groundCacheY = treeTop + treeHeight * .95 - groundCacheH * .5;

    const cache = document.createElement('canvas');
    cache.width = Math.round(groundCacheW * ratio);
    cache.height = Math.round(groundCacheH * ratio);
    const pen = cache.getContext('2d');
    if (!pen) {
      groundRingsCache = null;
      return;
    }
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    const cx = groundCacheW * .5;
    const cy = groundCacheH * .5;

    // Pay the shadowBlur cost once on resize instead of on every animation frame.
    pen.save();
    pen.lineWidth = .85;
    pen.strokeStyle = '#bf8d48';
    pen.shadowColor = '#d4a14c';
    pen.shadowBlur = 12;
    [1, .83, .66, .48, .31, .17].forEach((scale) => {
      pen.globalAlpha = .1 + (1 - scale) * .18;
      pen.beginPath();
      pen.ellipse(cx, cy, baseRadius * scale, baseRadius * scale * .135, 0, 0, Math.PI * 2);
      pen.stroke();
    });
    pen.restore();

    const glow = pen.createRadialGradient(cx, cy, 0, cx, cy, baseRadius * .62);
    glow.addColorStop(0, 'rgba(211, 157, 78, .17)');
    glow.addColorStop(.32, 'rgba(161, 104, 43, .085)');
    glow.addColorStop(1, 'rgba(89, 55, 24, 0)');
    pen.fillStyle = glow;
    pen.beginPath();
    pen.ellipse(cx, cy, baseRadius * .66, baseRadius * .11, 0, 0, Math.PI * 2);
    pen.fill();
    groundRingsCache = cache;
  }

  function layoutTree() {
    // Measure actual visual bottom of the bubble and reserve room above the bottom hint.
    const sectionRect = section.getBoundingClientRect();
    const bubbleRect = bubble.getBoundingClientRect();
    const measuredBottom = bubbleRect.height > 0
      ? bubbleRect.bottom - sectionRect.top
      : bubble.offsetTop + bubble.offsetHeight;
    bubbleBottomY = Math.max(140, measuredBottom);
    const hintHeight = hintElement ? hintElement.offsetHeight : 18;
    const bottomReserve = Math.max(58, hintHeight + 42);
    treeTop = Math.max(bubbleBottomY + 8, height * .24);
    treeHeight = Math.max(260, height - bottomReserve - treeTop);
    treeWidthRatio = Math.min(.8, .64 + Math.max(0, 1.3 - width / height) * .2);
    sphereCx = width * .5;
    sphereCy = treeTop + treeHeight * .46;
  }

  function resize(force = false) {
    const bounds = section.getBoundingClientRect();
    const nextWidth = Math.max(1, bounds.width);
    const nextHeight = Math.max(1, bounds.height);
    // Ignore minor vertical-only mobile browser bar height shifts to avoid jarring re-layouts on scroll.
    if (!force && width > 0 && Math.abs(nextWidth - width) < 2 && Math.abs(nextHeight - height) < 88) {
      return;
    }
    width = nextWidth;
    height = nextHeight;
    layoutTree();
    ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    buildGroundRingsCache();
    if (ready) {
      samplePoster();
      draw(performance.now());
    }
  }

  function scheduleResize() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => resize(false), 150);
  }

  function targetPoint() {
    const targetKind = random();
    let part;
    let x;
    let y;
    let branchT = 0;
    if (targetKind < .64) {
      part = 'crown';
      // Overlapping volumes give the crown a rounded, irregular contour and a dense core.
      const [cx, cy, rx, ry] = crownLobes[Math.floor(random() * crownLobes.length)];
      const angle = random() * Math.PI * 2;
      const depth = random() * 2 - 1;
      const radius = Math.cbrt(random()) * Math.sqrt(1 - depth * depth);
      x = cx + Math.cos(angle) * radius * rx;
      y = cy + Math.sin(angle) * radius * ry;
      y += Math.sin(x * 27 + cy * 16) * .012;
    } else if (targetKind < .79) {
      part = 'branch';
      const b = treeBranches[Math.floor(random() * treeBranches.length)];
      branchT = Math.pow(random(), .82);
      const omt = 1 - branchT;
      const bx = omt * omt * b.x0 + 2 * omt * branchT * b.cx + branchT * branchT * b.x1;
      const by = omt * omt * b.y0 + 2 * omt * branchT * b.cy + branchT * branchT * b.y1;
      // Tangent perpendicular thickness tapers naturally from bough base to tip.
      const tx = 2 * omt * (b.cx - b.x0) + 2 * branchT * (b.x1 - b.cx);
      const ty = 2 * omt * (b.cy - b.y0) + 2 * branchT * (b.y1 - b.cy);
      const len = Math.hypot(tx, ty) || 1;
      const spread = (b.w0 + (b.w1 - b.w0) * branchT) * (random() + random() - 1);
      x = bx + (-ty / len) * spread;
      y = by + (tx / len) * spread;
    } else if (targetKind < .96) {
      part = 'trunk';
      // Tapered trunk with an organic flared root base anchoring into the ground rings.
      y = .43 + random() * .53;
      const progress = (y - .43) / .53;
      const shoulder = .095 * Math.pow(1 - progress, 2.5);
      const rootFlare = .062 * Math.pow(progress, 5.5);
      const widthAtY = .021 + shoulder + rootFlare;
      const center = .5 + Math.sin(progress * 5.0) * .015;
      x = center + (random() + random() - 1) * widthAtY;
    } else {
      part = 'ground';
      const angle = random() * Math.PI * 2;
      const radius = .08 + random() * .44;
      x = .5 + Math.cos(angle) * radius;
      y = .92 + Math.sin(angle) * radius * .075;
    }
    return {
      x: width * (.5 + (x - .5) * treeWidthRatio),
      y: treeTop + y * treeHeight,
      u: x,
      v: y,
      part,
      branchT,
      seed: random() * Math.PI * 2
    };
  }

  function makeParticles(sourcePoints) {
    if (!sourcePoints.length) throw new Error('The observer source contains no visible samples.');
    const count = sourcePoints.length;
    const treeCount = Math.min(count, particleLimit());
    const sizeScale = clamp(Math.sqrt(width * height / 1200000), .85, 1.3);
    const maxGatherRadius = Math.min(width * .18, treeHeight * .24);
    particles = [];
    for (let index = 0; index < count; index++) {
      // Every source sample is retained; the tree has its own bounded particle budget.
      const source = sourcePoints[index];
      const belongsToTree = Math.floor((index + 1) * treeCount / count) > Math.floor(index * treeCount / count);
      const target = targetPoint();
      const gatherAngle = random() * Math.PI * 2;
      const gatherRadius = Math.sqrt(random()) * maxGatherRadius;
      const gatherX = sphereCx + Math.cos(gatherAngle) * gatherRadius;
      const gatherY = sphereCy + Math.sin(gatherAngle) * gatherRadius;
      const depth = random();
      const highlight = target.part === 'branch' ? random() > .88 : random() > .95;
      const colorIndex = highlight
        ? 4
        : target.part === 'branch'
          ? Math.min(3, 1 + Math.floor(depth * 3))
          : Math.min(3, Math.floor(depth * 4));
      const centerDistance = Math.hypot(source.u - .5, source.v - .62);
      const observerCore = Math.abs(source.u - .5) < .08 && source.v > .49 && source.v < .83;
      // Outer geometry peels into the vortex first; the observer silhouette lingers briefly before dissolving.
      const morphDelay = observerCore
        ? .22 + random() * .16
        : clamp((.52 - centerDistance) * .36 + random() * .16, 0, .24);
      // Staggered organic growth: ground settles first, trunk rises, boughs reach out, crown blooms last.
      const crownDist = Math.hypot(target.u - .5, target.v - .36);
      const growStart = target.part === 'ground'
        ? .65 + random() * .05
        : target.part === 'trunk'
          ? .68 + (1 - clamp((target.v - .43) / .53)) * .07
          : target.part === 'branch'
            ? .70 + target.branchT * .09
            : .73 + clamp(crownDist * .26, 0, .12) + random() * .03;
      // Quadratic arc control point gives each rising ember a gentle curved trajectory instead of linear sliding.
      const arcSign = (target.x >= sphereCx ? 1 : -1) * (.5 + random() * .7);
      const arcSpread = Math.min(width * .09, 95);
      const ctrlX = (gatherX + target.x) * .5 + arcSign * arcSpread * (target.part === 'crown' ? .65 : .25);
      const ctrlY = (gatherY + target.y) * .5 - (target.part === 'ground' ? -18 : 26 + random() * 38);
      // Gentle tangential swirl during poster-to-sphere collapse.
      const dxGather = gatherX - source.x;
      const dyGather = gatherY - source.y;
      const swirlDir = ((index & 1) ? 1 : -1) * (.14 + random() * .18);
      const spin = (.65 + depth * .7) * ((index % 3 === 0) ? -1 : 1);

      particles.push({
        sx: source.x,
        sy: source.y,
        tx: target.x,
        ty: target.y,
        gx: gatherX,
        gy: gatherY,
        gDx: gatherX - sphereCx,
        gDy: gatherY - sphereCy,
        cx: ctrlX,
        cy: ctrlY,
        swirlX: -dyGather * swirlDir,
        swirlY: dxGather * swirlDir,
        u: target.u,
        v: target.v,
        part: target.part,
        alpha: 1,
        radius: source.radius,
        posterColor: source.color,
        belongsToTree,
        treeAlpha: belongsToTree ? .54 + depth * .39 : 0,
        treeRadius: (highlight ? 2.5 + random() * .55 : .9 + depth * 1.05) * sizeScale,
        sprite: particleSprites[colorIndex],
        seed: target.seed,
        formDelay: random() * .42,
        morphDelay,
        growStart,
        spin,
        highlight,
        observerCore
      });
    }
    treeParticles = particles.filter((particle) => particle.belongsToTree);
    positionThoughtNodes(treeParticles);

    ambientBuckets = [[], [], []];
    const ambientCount = Math.min(360, Math.max(150, Math.round(width * .24)));
    for (let index = 0; index < ambientCount; index++) {
      const angle = index * 2.399963;
      const spread = .18 + ((index * 37) % 101) / 100 * .48;
      const bucket = index % 9 === 0 ? 0 : index % 3 === 0 ? 1 : 2;
      ambientBuckets[bucket].push({
        x: width * (.5 + Math.cos(angle) * spread),
        y: treeTop + ((index * 53) % 97) / 100 * treeHeight * .62,
        radius: .45 + ((index * 17) % 10) / 10 * .75,
        phase: angle,
        alpha: .08 + ((index * 19) % 10) / 100
      });
    }
  }

  function samplePoster() {
    if (!posterData?.points || !posterData.palette?.length) {
      throw new Error('Moriaty poster particle data is missing.');
    }
    seed = 872341;
    const bytes = atob(posterData.points);
    const scale = Math.min(width * .9 / posterData.width, height * .88 / posterData.height);
    const imageWidth = posterData.width * scale;
    const imageHeight = posterData.height * scale;
    const left = (width - imageWidth) / 2;
    const top = (height - imageHeight) / 2 - height * .018;
    const radius = posterData.step * scale * .44;
    const recordCount = Math.floor(bytes.length / 5);
    const sampleCount = Math.min(recordCount, particleLimit());
    const sampleStride = recordCount / sampleCount;
    const points = [];
    for (let index = 0; index < sampleCount; index++) {
      // Keep motion samples spread evenly across the entire poster image.
      const offset = Math.floor(index * sampleStride) * 5;
      const x = bytes.charCodeAt(offset) | bytes.charCodeAt(offset + 1) << 8;
      const y = bytes.charCodeAt(offset + 2) | bytes.charCodeAt(offset + 3) << 8;
      const color = posterData.palette[bytes.charCodeAt(offset + 4)];
      points.push({
        x: left + x * scale,
        y: top + y * scale,
        u: x / posterData.width,
        v: y / posterData.height,
        radius,
        color
      });
    }
    makeParticles(points);
    // Cache the full-resolution stationary portrait once per resize.
    posterCache = document.createElement('canvas');
    posterCache.width = canvas.width;
    posterCache.height = canvas.height;
    const pen = posterCache.getContext('2d');
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    for (let offset = 0; offset < bytes.length; offset += 5) {
      const x = bytes.charCodeAt(offset) | bytes.charCodeAt(offset + 1) << 8;
      const y = bytes.charCodeAt(offset + 2) | bytes.charCodeAt(offset + 3) << 8;
      pen.fillStyle = posterData.palette[bytes.charCodeAt(offset + 4)];
      const px = left + x * scale;
      const py = top + y * scale;
      pen.fillRect(px - radius, py - radius, radius * 2, radius * 2);
    }
  }

  function drawGroundRings(progress, now) {
    if (progress <= .01 || !groundRingsCache) return;
    const breath = reducedMotion.matches ? 1 : 1 + Math.sin(now * .00075) * .009;
    const drawW = groundCacheW * breath;
    const drawH = groundCacheH * breath;
    const drawX = width * .5 - drawW * .5;
    const drawY = groundCacheY + (groundCacheH - drawH) * .5;
    context.save();
    context.globalAlpha = progress;
    context.drawImage(groundRingsCache, drawX, drawY, drawW, drawH);
    context.restore();
  }

  function drawAmbient(progress, now) {
    if (progress <= .01) return;
    const bucketColors = ['#e4c28a', '#c49351', '#986a35'];
    const staticMode = reducedMotion.matches;
    context.save();
    for (let b = 0; b < 3; b++) {
      const list = ambientBuckets[b];
      context.fillStyle = bucketColors[b];
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        const driftX = staticMode ? 0 : Math.sin(now * .00045 + p.phase) * 4;
        const driftY = staticMode ? 0 : Math.cos(now * .00032 + p.phase) * 2.5;
        const size = p.radius * 2;
        context.globalAlpha = p.alpha * progress;
        context.fillRect(p.x + driftX - p.radius, p.y + driftY - p.radius, size, size);
      }
    }
    context.restore();
  }

  function computePhase(elapsed, particle, out) {
    if (elapsed < timeline.form) {
      const amount = easeOutCubic((elapsed / timeline.form - particle.formDelay * .32) / .74);
      const scatterX = particle.sx + Math.sin(particle.seed) * width * .15;
      const scatterY = particle.sy + Math.cos(particle.seed * 1.3) * height * .15;
      out.x = scatterX + (particle.sx - scatterX) * amount;
      out.y = scatterY + (particle.sy - scatterY) * amount;
      out.alpha = amount;
      out.tree = 0;
      out.gold = 0;
      return;
    }
    if (elapsed < timeline.hold) {
      out.x = particle.sx;
      out.y = particle.sy;
      out.alpha = 1;
      out.tree = 0;
      out.gold = 0;
      return;
    }

    const morph = clamp((elapsed - timeline.hold) / timeline.morph);
    const gatherEnd = .50;
    const sphereEnd = .68;

    // 3a. Staggered vortex collapse using morphDelay and observerCore.
    if (morph < gatherEnd) {
      const localStart = particle.morphDelay * .42;
      const span = Math.max(.14, gatherEnd - localStart);
      const rawGather = clamp((morph - localStart) / span);
      const gather = ease(rawGather);
      const swirl = Math.sin(gather * Math.PI);
      out.x = particle.sx + (particle.gx - particle.sx) * gather + particle.swirlX * swirl;
      out.y = particle.sy + (particle.gy - particle.sy) * gather + particle.swirlY * swirl;
      out.alpha = 1 - gather * (particle.belongsToTree ? .28 : 1);
      out.tree = 0;
      out.gold = gather;
      return;
    }

    if (!particle.belongsToTree) {
      out.alpha = 0;
      out.tree = 0;
      out.gold = 1;
      return;
    }

    // Alive rotating + gently inhaling golden sphere during hold window.
    const sphereSpan = sphereEnd - gatherEnd;
    const sphereProgress = clamp((morph - gatherEnd) / sphereSpan);
    const rotAngle = sphereProgress * 1.1 * particle.spin;
    const cosA = Math.cos(rotAngle);
    const sinA = Math.sin(rotAngle);
    const inhale = 1 - .085 * Math.sin(sphereProgress * Math.PI);
    const rx = sphereCx + (particle.gDx * cosA - particle.gDy * sinA) * inhale;
    const ry = sphereCy + (particle.gDx * sinA + particle.gDy * cosA) * inhale;

    if (morph < particle.growStart) {
      out.x = rx;
      out.y = ry;
      out.alpha = .72 + .12 * Math.sin(sphereProgress * Math.PI);
      out.tree = 0;
      out.gold = 1;
      return;
    }

    // 3c. Layered curved bloom along quadratic Bézier paths.
    const growSpan = Math.max(.14, 1 - particle.growStart);
    const form = easeOutCubic((morph - particle.growStart) / growSpan);
    const omt = 1 - form;
    out.x = omt * omt * rx + 2 * omt * form * particle.cx + form * form * particle.tx;
    out.y = omt * omt * ry + 2 * omt * form * particle.cy + form * form * particle.ty;
    out.alpha = .74;
    out.tree = form;
    out.gold = 1;
  }

  function drawTether(selected, now) {
    if (!treeInteractive || !selected) return;
    const sectionRect = section.getBoundingClientRect();
    const bubbleRect = bubble.getBoundingClientRect();
    const anchorX = width * .5;
    const anchorY = bubbleRect.height > 0
      ? bubbleRect.bottom - sectionRect.top - 22
      : bubbleBottomY - 22;
    const startX = selected.x;
    const startY = selected.y;
    const midX = startX + (anchorX - startX) * .35;
    const midY = Math.min(startY, anchorY) + (startY - anchorY) * .45 - 18;
    const isPinned = pinnedNode >= 0 && currentThoughtIndex() === pinnedNode;

    context.save();
    const grad = context.createLinearGradient(startX, startY, anchorX, anchorY);
    grad.addColorStop(0, isPinned ? 'rgba(255, 240, 200, .62)' : 'rgba(243, 205, 130, .42)');
    grad.addColorStop(.55, isPinned ? 'rgba(224, 173, 104, .28)' : 'rgba(210, 158, 86, .18)');
    grad.addColorStop(1, 'rgba(224, 173, 104, 0)');
    context.strokeStyle = grad;
    context.lineWidth = isPinned ? 1.25 : .95;
    context.beginPath();
    context.moveTo(startX, startY);
    context.quadraticCurveTo(midX, midY, anchorX, anchorY);
    context.stroke();

    if (!reducedMotion.matches) {
      const t = (now * .00048) % 1;
      const omt = 1 - t;
      const px = omt * omt * startX + 2 * omt * t * midX + t * t * anchorX;
      const py = omt * omt * startY + 2 * omt * t * midY + t * t * anchorY;
      const pulseAlpha = Math.sin(t * Math.PI) * (isPinned ? .85 : .6);
      context.globalAlpha = pulseAlpha;
      context.fillStyle = '#fff2d0';
      context.beginPath();
      context.arc(px, py, isPinned ? 2.1 : 1.6, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function draw(now) {
    if (!context || !ready || !width || !height) return;
    context.clearRect(0, 0, width, height);
    const elapsed = started ? now - startTime : 0;
    const treeProgress = ease((elapsed - timeline.hold - timeline.morph * .65) / (timeline.morph * .35));
    const interactive = elapsed >= timeline.end;
    if (interactive !== treeInteractive) setTreeInteractive(interactive);

    // Pure hold frame: single cached portrait draw.
    if (elapsed >= timeline.form && elapsed < timeline.hold && posterCache) {
      context.drawImage(posterCache, 0, 0, width, height);
      return;
    }

    drawGroundRings(treeProgress, now);
    drawAmbient(treeProgress, now);

    // Smooth cross-fade out of full-resolution portrait as morph begins (eliminates sudden pop).
    let posterOverlayAlpha = 0;
    if (posterCache) {
      if (elapsed > timeline.form - 260 && elapsed < timeline.form) {
        posterOverlayAlpha = ease((elapsed - (timeline.form - 260)) / 260);
      } else if (elapsed >= timeline.hold && elapsed < timeline.hold + 320) {
        posterOverlayAlpha = 1 - ease((elapsed - timeline.hold) / 320);
      }
    }

    context.save();
    const settled = elapsed >= timeline.end;
    const idle = settled && !reducedMotion.matches;
    const activeIndex = currentThoughtIndex();
    const selected = activeIndex >= 0 ? thoughtNodes[activeIndex] : null;
    const hasHoverOrFocus = hoveredNode >= 0 || focusedNode >= 0;
    const nearRadius = Math.min(46, width * .055);
    const nearRadiusSq = nearRadius * nearRadius;
    const usePointerField = idle && treeInteractive && pointerActive && finePointer.matches;
    const fieldRadius = 74;
    const fieldRadiusSq = fieldRadius * fieldRadius;
    const visibleParticles = settled ? treeParticles : particles;
    const count = visibleParticles.length;

    for (let i = 0; i < count; i++) {
      const particle = visibleParticles[i];
      let px;
      let py;
      let baseAlpha;
      let treeAmt;
      let goldAmt;

      if (settled) {
        px = particle.tx;
        py = particle.ty;
        baseAlpha = particle.treeAlpha;
        treeAmt = 1;
        goldAmt = 1;
      } else {
        computePhase(elapsed, particle, phaseOut);
        if (phaseOut.alpha <= .001 && phaseOut.tree <= .001) continue;
        px = phaseOut.x;
        py = phaseOut.y;
        baseAlpha = phaseOut.alpha + (particle.treeAlpha - phaseOut.alpha) * phaseOut.tree;
        treeAmt = phaseOut.tree;
        goldAmt = phaseOut.gold;
      }

      let nearActive = false;
      if (treeInteractive && selected) {
        const dx = particle.tx - selected.x;
        const dy = particle.ty - selected.y;
        nearActive = dx * dx + dy * dy < nearRadiusSq;
      }

      let pointerBoost = 0;
      if (usePointerField && !particle.thoughtNode) {
        const pdx = px - pointerX;
        const pdy = py - pointerY;
        const distSq = pdx * pdx + pdy * pdy;
        if (distSq > 1 && distSq < fieldRadiusSq) {
          const dist = Math.sqrt(distSq);
          const falloff = 1 - dist / fieldRadius;
          const push = falloff * falloff * 5.2;
          px += (pdx / dist) * push;
          py += (pdy / dist) * push;
          pointerBoost = falloff * .18;
        }
      }

      const drift = idle && !particle.thoughtNode ? Math.sin(now * .00075 + particle.seed) * 1.25 : 0;
      const hoverBoost = hasHoverOrFocus && nearActive ? .3 : 0;
      const clickBoost = pinnedNode >= 0 && nearActive ? .18 : 0;
      const breathing = idle ? 1 + Math.sin(now * .001 + particle.seed) * .07 : 1;
      const alpha = baseAlpha * (1 + hoverBoost + clickBoost + pointerBoost) * breathing;
      if (alpha <= .001) continue;

      const radius = (particle.radius + (particle.treeRadius - particle.radius) * Math.max(treeAmt, goldAmt)) * (nearActive ? 1.18 : 1);

      if (goldAmt <= .001 && treeAmt <= 0) {
        context.globalAlpha = clamp(alpha, 0, 1);
        context.fillStyle = particle.posterColor;
        context.fillRect(px - radius, py - radius, radius * 2, radius * 2);
      } else if (goldAmt < .42 && treeAmt <= 0) {
        // Smooth ink-to-stardust material dissolve instead of a 1-frame jump.
        const blend = ease(goldAmt / .42);
        const grainAlpha = clamp(alpha * (1 - blend), 0, 1);
        if (grainAlpha > .01) {
          context.globalAlpha = grainAlpha;
          context.fillStyle = particle.posterColor;
          context.fillRect(px - radius, py - radius, radius * 2, radius * 2);
        }
        const glowAlpha = clamp(alpha * blend, 0, 1);
        if (glowAlpha > .01) {
          const size = radius * 6;
          context.globalAlpha = glowAlpha;
          context.drawImage(particle.sprite, px - size * .5, py - size * .5, size, size);
        }
      } else {
        const size = radius * 6;
        context.globalAlpha = clamp(alpha, 0, 1);
        context.drawImage(particle.sprite, px - size * .5, py + drift - size * .5, size, size);
      }
    }
    context.restore();

    if (posterOverlayAlpha > .01 && posterCache) {
      context.save();
      context.globalAlpha = posterOverlayAlpha;
      context.drawImage(posterCache, 0, 0, width, height);
      context.restore();
    }

    drawTether(selected, now);
  }

  function frame(now) {
    draw(now);
    if (!reducedMotion.matches && isInView && !document.hidden) {
      raf = window.requestAnimationFrame(frame);
    } else {
      raf = 0;
    }
  }

  function pauseLoop() {
    if (raf) {
      window.cancelAnimationFrame(raf);
      raf = 0;
    }
    if (started && !treeInteractive && !pausedAt) {
      pausedAt = performance.now();
    }
  }

  function resumeLoop() {
    if (!started || !ready || !isInView || document.hidden) return;
    if (pausedAt) {
      startTime += performance.now() - pausedAt;
      pausedAt = 0;
    }
    if (reducedMotion.matches) {
      draw(performance.now());
      return;
    }
    if (!raf) raf = window.requestAnimationFrame(frame);
  }

  function startAnimation() {
    if (started || !ready) return;
    started = true;
    pausedAt = 0;
    startTime = performance.now();
    if (reducedMotion.matches) {
      startTime -= timeline.end;
      draw(performance.now());
      return;
    }
    if (!raf) raf = window.requestAnimationFrame(frame);
  }

  function replayAnimation() {
    if (!ready || reducedMotion.matches) return;
    dismissThought();
    setTreeInteractive(false);
    started = true;
    pausedAt = 0;
    startTime = performance.now();
    if (!raf) raf = window.requestAnimationFrame(frame);
  }

  function currentThoughtIndex() {
    return hoveredNode >= 0 ? hoveredNode : focusedNode >= 0 ? focusedNode : pinnedNode;
  }

  function markVisited(index) {
    if (index < 0 || visitedNodes.has(index)) return;
    visitedNodes.add(index);
    const node = thoughtNodes[index];
    if (node) node.button.classList.add('is-visited');
    if (progressText) {
      progressText.textContent = `已阅 ${visitedNodes.size} / ${thoughts.length}`;
    }
  }

  function refreshThought() {
    const index = treeInteractive ? currentThoughtIndex() : -1;
    const visible = index >= 0;
    const showingPinned = visible && pinnedNode >= 0 && index === pinnedNode;
    window.clearTimeout(visitTimer);
    if (visible) {
      bubbleText.textContent = thoughts[index];
      bubbleText.lang = /^[A-Za-z]/.test(thoughts[index]) ? 'en' : 'zh-CN';
      if (bubbleIndex) {
        const num = String(index + 1).padStart(2, '0');
        const total = String(thoughts.length).padStart(2, '0');
        bubbleIndex.textContent = `NO. ${num} / ${total}`;
      }
      if (showingPinned || focusedNode === index) {
        markVisited(index);
      } else {
        visitTimer = window.setTimeout(() => {
          if (currentThoughtIndex() === index) markVisited(index);
        }, 360);
      }
    }
    if (copyButton) {
      window.clearTimeout(copyTimer);
      copyButton.textContent = '复制';
    }
    section.classList.toggle('thought-tree--has-active', visible);
    bubble.classList.toggle('is-visible', visible);
    bubble.classList.toggle('is-pinned', showingPinned);
    bubble.setAttribute('aria-hidden', String(!visible));
    thoughtNodes.forEach((node, nodeIndex) => {
      node.button.classList.toggle('is-active', nodeIndex === index);
      node.button.classList.toggle('is-pinned', nodeIndex === pinnedNode);
      node.button.setAttribute('aria-pressed', String(nodeIndex === pinnedNode));
      node.button.setAttribute('aria-expanded', String(visible && nodeIndex === index));
    });
    if (reducedMotion.matches) draw(performance.now());
  }

  function stepThought(delta) {
    if (!treeInteractive || !thoughts.length) return;
    const base = currentThoughtIndex();
    const next = base < 0
      ? (delta > 0 ? 0 : thoughts.length - 1)
      : (base + delta + thoughts.length) % thoughts.length;
    pinnedNode = next;
    hoveredNode = focusedNode = -1;
    refreshThought();
  }

  function copyCurrentThought() {
    const index = currentThoughtIndex();
    if (index < 0 || !copyButton) return;
    const text = thoughts[index];
    const markCopied = () => {
      copyButton.textContent = '已复制';
      window.clearTimeout(copyTimer);
      copyTimer = window.setTimeout(() => { copyButton.textContent = '复制'; }, 1600);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(markCopied).catch(() => {});
    } else {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try { document.execCommand('copy'); markCopied(); } catch {}
      area.remove();
    }
  }

  function dismissThought() {
    hoveredNode = focusedNode = pinnedNode = -1;
    refreshThought();
  }

  function createThoughtNodes() {
    if (progressText) progressText.textContent = `${thoughts.length} PROPOSITIONS`;
    nodeLayer.setAttribute('aria-label', `树冠上的 ${thoughts.length} 个思想光点`);
    thoughts.forEach((thought, index) => {
      const button = document.createElement('button');
      button.className = 'thought-node';
      button.type = 'button';
      button.disabled = true;
      button.setAttribute('aria-label', `思想 ${index + 1}：${thought}`);
      button.setAttribute('aria-controls', 'thoughtBubble');
      button.setAttribute('aria-expanded', 'false');
      button.setAttribute('aria-pressed', 'false');
      button.style.setProperty('--pulse-delay', `${index * -.37}s`);
      button.addEventListener('pointerenter', (event) => {
        if (!treeInteractive || event.pointerType === 'touch') return;
        hoveredNode = index;
        refreshThought();
      });
      button.addEventListener('pointerleave', () => {
        if (hoveredNode === index) hoveredNode = -1;
        refreshThought();
      });
      button.addEventListener('focus', () => {
        if (!treeInteractive) return;
        focusedNode = index;
        refreshThought();
      });
      button.addEventListener('blur', () => {
        if (focusedNode === index) focusedNode = -1;
        refreshThought();
      });
      button.addEventListener('click', () => {
        if (!treeInteractive) return;
        pinnedNode = pinnedNode === index ? -1 : index;
        hoveredNode = focusedNode = -1;
        refreshThought();
      });
      thoughtNodes.push({ button, x: 0, y: 0 });
      nodeLayer.appendChild(button);
    });
    prevButton?.addEventListener('click', (event) => {
      event.stopPropagation();
      stepThought(-1);
    });
    nextButton?.addEventListener('click', (event) => {
      event.stopPropagation();
      stepThought(1);
    });
    copyButton?.addEventListener('click', (event) => {
      event.stopPropagation();
      copyCurrentThought();
    });
    closeButton?.addEventListener('click', (event) => {
      event.stopPropagation();
      dismissThought();
    });
    startBrowseButton?.addEventListener('click', (event) => {
      event.stopPropagation();
      stepThought(1);
    });
    replayButton?.addEventListener('click', (event) => {
      event.stopPropagation();
      replayAnimation();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') dismissThought();
      if (!treeInteractive || !isInView) return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target.isContentEditable) return;
      const insideTree = event.target instanceof Element && Boolean(event.target.closest('#thoughtTree'));
      const rect = section.getBoundingClientRect();
      const dominatesView = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0) > window.innerHeight * .45;
      if (!insideTree && !dominatesView) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepThought(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepThought(1);
      }
    });
    // Forgiving nearest-node selection when tapping inside the canopy (especially helpful on mobile),
    // while tapping clear background dismisses the active thought.
    section.addEventListener('click', (event) => {
      if (event.target.closest('.thought-node, #thoughtBubble, .thought-tree__tools, .thought-tree__brand, .thought-tree__idle')) {
        return;
      }
      if (treeInteractive && thoughtNodes.length) {
        const rect = section.getBoundingClientRect();
        const clickX = event.clientX - rect.left;
        const clickY = event.clientY - rect.top;
        let nearestIndex = -1;
        let nearestDistSq = 48 * 48;
        for (let i = 0; i < thoughtNodes.length; i++) {
          const dx = thoughtNodes[i].x - clickX;
          const dy = thoughtNodes[i].y - clickY;
          const d2 = dx * dx + dy * dy;
          if (d2 < nearestDistSq) {
            nearestDistSq = d2;
            nearestIndex = i;
          }
        }
        if (nearestIndex >= 0) {
          pinnedNode = pinnedNode === nearestIndex ? -1 : nearestIndex;
          hoveredNode = focusedNode = -1;
          refreshThought();
          return;
        }
      }
      dismissThought();
    });
    section.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' || !treeInteractive || reducedMotion.matches) return;
      const rect = section.getBoundingClientRect();
      pointerX = event.clientX - rect.left;
      pointerY = event.clientY - rect.top;
      pointerActive = true;
    }, { passive: true });
    section.addEventListener('pointerleave', () => {
      pointerActive = false;
    });
    // Close the thought when leaving this chapter.
    window.addEventListener('scroll', () => {
      if (!bubble.classList.contains('is-visible')) return;
      const bounds = section.getBoundingClientRect();
      if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) dismissThought();
    }, { passive: true });
  }

  function positionThoughtNodes(points) {
    // Select actual crown particles, inset from the silhouette and clear of the trunk shoulder.
    const candidates = points.filter((point) => point.part === 'crown' &&
      !(point.v > .40 && Math.abs(point.u - .51) < .14) &&
      crownLobes.some(([cx, cy, rx, ry]) =>
        ((point.u - cx) / rx) ** 2 + ((point.v - cy) / ry) ** 2 < .68));
    if (candidates.length < thoughts.length) throw new Error('Insufficient crown particles for the thought nodes.');
    const distance = (a, b) => (a.tx - b.tx) ** 2 + (a.ty - b.ty) ** 2;
    const nearest = (center) => candidates.reduce((best, candidate) =>
      distance(candidate, center) < distance(best, center) ? candidate : best);
    let anchors = [nearest({ tx: width * .5, ty: treeTop + treeHeight * .27 })];
    const minDistances = candidates.map((candidate) => distance(candidate, anchors[0]));
    // Farthest-point sampling spreads the nodes across the entire crown in screen space.
    while (anchors.length < thoughts.length) {
      let bestIndex = 0;
      minDistances.forEach((value, index) => { if (value > minDistances[bestIndex]) bestIndex = index; });
      const next = candidates[bestIndex];
      anchors.push(next);
      candidates.forEach((candidate, index) => {
        minDistances[index] = Math.min(minDistances[index], distance(candidate, next));
      });
    }
    // Relax toward equally covered areas, then snap back onto real particles.
    for (let pass = 0; pass < 3; pass++) {
      const regions = anchors.map(() => ({ tx: 0, ty: 0, count: 0 }));
      candidates.forEach((candidate) => {
        let best = 0;
        anchors.forEach((anchor, index) => { if (distance(candidate, anchor) < distance(candidate, anchors[best])) best = index; });
        regions[best].tx += candidate.tx;
        regions[best].ty += candidate.ty;
        regions[best].count++;
      });
      const relaxed = regions.map((region, index) => region.count
        ? nearest({ tx: region.tx / region.count, ty: region.ty / region.count }) : anchors[index]);
      const hasCollision = relaxed.some((anchor, index) => relaxed.some((other, otherIndex) =>
        index !== otherIndex && distance(anchor, other) < 46 * 46));
      if (hasCollision) break;
      anchors = relaxed;
    }
    // Keep reading order predictable, while the sentence bound to each button never changes.
    anchors.sort((a, b) => Math.floor(a.v / .10) - Math.floor(b.v / .10) || a.u - b.u);
    const nearestGap = Math.sqrt(Math.min(...anchors.flatMap((anchor, index) =>
      anchors.slice(index + 1).map((other) => distance(anchor, other)))));
    const hitSize = Math.max(24, Math.min(44, nearestGap - 4));
    const centerX = width * .5;
    const centerY = treeTop + treeHeight * .33;
    const maxDist = Math.max(1, ...anchors.map((a) => Math.hypot(a.tx - centerX, a.ty - centerY)));
    points.forEach((point) => { point.thoughtNode = false; });
    anchors.forEach((particle, index) => {
      particle.thoughtNode = true;
      const node = thoughtNodes[index];
      node.x = particle.tx;
      node.y = particle.ty;
      node.particle = particle;
      const radialNorm = Math.hypot(particle.tx - centerX, particle.ty - centerY) / maxDist;
      node.button.style.setProperty('--node-size', `${hitSize}px`);
      node.button.style.setProperty('--reveal-delay', `${Math.round(radialNorm * 460)}ms`);
      node.button.style.left = `${particle.tx / width * 100}%`;
      node.button.style.top = `${particle.ty / height * 100}%`;
    });
  }

  function setTreeInteractive(interactive) {
    treeInteractive = interactive;
    section.classList.toggle('thought-tree--ready', interactive);
    nodeLayer.inert = !interactive;
    thoughtNodes.forEach(({ button }) => { button.disabled = !interactive; });
    if (!interactive) dismissThought();
  }

  function showFallbackTree() {
    const svg = section.querySelector('.thought-tree__fallback');
    if (!svg) return;
    const bounds = section.getBoundingClientRect();
    width = Math.max(1, bounds.width);
    height = Math.max(1, bounds.height);
    layoutTree();
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    seed = 872341;
    const dots = document.createDocumentFragment();
    const fallbackPoints = [];
    for (let index = 0; index < Math.min(5400, particleLimit()); index++) {
      const point = targetPoint();
      fallbackPoints.push({ ...point, tx: point.x, ty: point.y });
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', point.x);
      dot.setAttribute('cy', point.y);
      dot.setAttribute('r', .9 + random() * 1.4);
      dot.setAttribute('fill', particleColors[Math.floor(random() * particleColors.length)]);
      dot.setAttribute('opacity', .55 + random() * .4);
      dots.appendChild(dot);
    }
    svg.replaceChildren(dots);
    positionThoughtNodes(fallbackPoints);
    section.classList.add('thought-tree--fallback');
    setTreeInteractive(true);
  }

  function ensurePosterData() {
    if (posterData?.points) return Promise.resolve(posterData);
    if (window.MORIATY_POSTER?.points) {
      posterData = window.MORIATY_POSTER;
      return Promise.resolve(posterData);
    }
    if (posterLoading) return posterLoading;
    posterLoading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = POSTER_SCRIPT_SRC;
      script.async = true;
      script.onload = () => {
        if (window.MORIATY_POSTER?.points) {
          posterData = window.MORIATY_POSTER;
          resolve(posterData);
        } else {
          reject(new Error('Poster particle payload missing after load.'));
        }
      };
      script.onerror = () => reject(new Error('Failed to load observer particle data.'));
      document.head.appendChild(script);
    });
    return posterLoading;
  }

  function initParticles() {
    if (ready) return;
    ensurePosterData()
      .then(() => {
        resize(true);
        samplePoster();
        ready = true;
        if (isInView) {
          startAnimation();
        } else {
          draw(performance.now());
        }
      })
      .catch((error) => {
        console.warn('The observer particle data could not be loaded.', error);
        showFallbackTree();
        window.addEventListener('resize', showFallbackTree, { passive: true });
      });
  }

  createThoughtNodes();
  setTreeInteractive(false);
  if (!context) {
    showFallbackTree();
    window.addEventListener('resize', showFallbackTree, { passive: true });
    return;
  }
  resize(true);

  // Lazy-load the 320KB poster particle payload only when the visitor nears the Thought Tree.
  if (location.hash === '#thoughtTree') {
    initParticles();
  } else {
    const prefetchObserver = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        prefetchObserver.disconnect();
        initParticles();
      }
    }, { rootMargin: '700px 0px' });
    prefetchObserver.observe(section);
  }

  const observer = new IntersectionObserver((entries) => {
    const entry = entries[entries.length - 1];
    if (!entry) return;
    isInView = entry.isIntersecting;
    if (isInView) {
      initParticles();
      if (ready) {
        if (!started) {
          startAnimation();
        } else {
          resumeLoop();
        }
      }
    } else {
      pauseLoop();
    }
  }, { threshold: .28 });
  observer.observe(section);
  window.addEventListener('resize', scheduleResize, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pauseLoop();
    } else {
      resumeLoop();
    }
  });

  reducedMotion.addEventListener?.('change', () => {
    if (reducedMotion.matches) {
      pauseLoop();
      pausedAt = 0;
      if (started) startTime = performance.now() - timeline.end;
      draw(performance.now());
    } else if (started && ready && isInView && !raf) {
      pausedAt = 0;
      startTime = performance.now() - timeline.end;
      raf = window.requestAnimationFrame(frame);
    }
  });
}());
