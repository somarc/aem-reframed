/*
 * Cinematic hero.
 * Full-bleed stage: field fallback → optional poster → optional muted loop
 * video → generative atmosphere canvas → scrim → type stack → CTA row.
 * Authors may add a video row (a link to an .mp4) and/or a poster image row
 * above the content row; with neither, the gradient field + atmosphere hold.
 */

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');

/**
 * Splits authored rows into media and content.
 * @param {Element} block The hero block
 * @returns {{ videoLink: Element|null, poster: Element|null, content: Element[] }}
 */
function classifyRows(block) {
  let videoLink = null;
  let poster = null;
  const content = [];
  [...block.children].forEach((row) => {
    const hasHeading = row.querySelector('h1, h2, h3');
    const mp4 = row.querySelector('a[href$=".mp4"]');
    const picture = row.querySelector('picture, img');
    if (!hasHeading && mp4) {
      videoLink = mp4;
    } else if (!hasHeading && picture && !row.textContent.trim()) {
      poster = picture.closest('picture') || picture;
    } else {
      content.push(row);
    }
    row.remove();
  });
  return { videoLink, poster, content };
}

/**
 * Builds the muted, looping, inline video layer.
 * @param {string} src The mp4 URL
 * @returns {HTMLVideoElement} The video element
 */
function buildVideo(src) {
  const video = document.createElement('video');
  video.className = 'hero-video';
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-hidden', 'true');
  video.preload = 'metadata';
  const source = document.createElement('source');
  source.src = src;
  source.type = 'video/mp4';
  video.append(source);
  video.addEventListener('canplay', () => {
    video.classList.add('is-ready');
    if (!REDUCED_MOTION.matches) video.play().catch(() => {});
  });
  return video;
}

/**
 * Starts the generative atmosphere: drifting motes over a breathing glow,
 * paused when hidden, off-screen, or when reduced motion is requested.
 * @param {Element} stage The stage layer container
 * @param {Element} block The hero block (for visibility observation)
 */
function startAtmosphere(stage, block) {
  const canvas = document.createElement('canvas');
  canvas.className = 'hero-atmosphere';
  canvas.setAttribute('aria-hidden', 'true');
  stage.append(canvas);

  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let width = 0;
  let height = 0;
  let raf = 0;
  let last = 0;
  let running = false;
  let motes = [];

  const spawnMote = () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    r: 0.4 + Math.random() * 1.1,
    vx: 6 + Math.random() * 14,
    vy: -(3 + Math.random() * 10),
    base: 0.08 + Math.random() * 0.4,
    phase: Math.random() * Math.PI * 2,
    signal: Math.random() < 0.12,
  });

  const resize = () => {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    motes = Array.from({ length: Math.min(90, Math.round(width / 16)) }, spawnMote);
  };

  const frame = (t) => {
    if (!running) return;
    raf = window.requestAnimationFrame(frame);
    if (t - last < 33) return;
    const dt = Math.min((t - last) / 1000, 0.1);
    last = t;

    ctx.clearRect(0, 0, width, height);

    const pulse = 0.5 + 0.5 * Math.sin(t / 4500);
    const glow = ctx.createRadialGradient(
      width * 0.78,
      height * 0.32,
      0,
      width * 0.78,
      height * 0.32,
      Math.max(width, height) * 0.5,
    );
    glow.addColorStop(0, `rgba(108, 229, 255, ${0.04 + 0.05 * pulse})`);
    glow.addColorStop(1, 'rgba(108, 229, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    motes.forEach((mote) => {
      mote.x += mote.vx * dt;
      mote.y += mote.vy * dt;
      if (mote.x > width + 4) mote.x = -4;
      if (mote.y < -4) mote.y = height + 4;
      const twinkle = 0.65 + 0.35 * Math.sin(t / 900 + mote.phase);
      ctx.globalAlpha = mote.base * twinkle;
      ctx.fillStyle = mote.signal ? 'rgb(216 255 62)' : 'rgb(108 229 255)';
      ctx.beginPath();
      ctx.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  };

  const start = () => {
    if (running || REDUCED_MOTION.matches) return;
    running = true;
    last = 0;
    raf = window.requestAnimationFrame(frame);
  };

  const stop = () => {
    running = false;
    window.cancelAnimationFrame(raf);
  };

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(
    (entries) => entries.forEach((entry) => (entry.isIntersecting ? start() : stop())),
  ).observe(block);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });
  REDUCED_MOTION.addEventListener('change', () => {
    if (REDUCED_MOTION.matches) {
      stop();
      ctx.clearRect(0, 0, width, height);
    } else {
      start();
    }
  });

  resize();
  start();
}

/**
 * Tags the type stack and groups CTA buttons into one row.
 * @param {Element} content The hero content container
 */
function decorateTypeStack(content) {
  const h1 = content.querySelector('h1');
  const eyebrow = h1?.previousElementSibling;
  if (eyebrow?.matches('p:not(.button-wrapper)')) eyebrow.classList.add('hero-eyebrow');

  let sibling = h1?.nextElementSibling;
  const ledes = [];
  while (sibling && sibling.matches('p:not(.button-wrapper)')) {
    ledes.push(sibling);
    sibling = sibling.nextElementSibling;
  }
  if (ledes[0]) ledes[0].classList.add('hero-lede');
  ledes.slice(1).forEach((p) => p.classList.add('hero-sub'));

  const buttons = [...content.querySelectorAll(':scope > .button-wrapper')];
  if (buttons.length) {
    const ctas = document.createElement('div');
    ctas.className = 'hero-ctas';
    buttons[0].before(ctas);
    ctas.append(...buttons);
  }
}

/**
 * Decorates the cinematic hero block.
 * @param {Element} block The hero block element
 */
export default function decorate(block) {
  const { videoLink, poster, content } = classifyRows(block);

  const stage = document.createElement('div');
  stage.className = 'hero-stage';
  stage.setAttribute('aria-hidden', 'true');
  if (poster) {
    poster.classList.add('hero-poster');
    stage.append(poster);
  }
  if (videoLink) {
    stage.append(buildVideo(videoLink.href));
  } else {
    startAtmosphere(stage, block);
  }
  const scrim = document.createElement('div');
  scrim.className = 'hero-scrim';
  stage.append(scrim);

  const body = document.createElement('div');
  body.className = 'hero-content';
  content.forEach((row) => {
    [...row.children].forEach((cell) => body.append(...cell.children));
  });
  decorateTypeStack(body);

  block.append(stage, body);
}
