/* ─── Featured bakes — spread fan gallery ───
   All 8 cakes visible in a horizontal flavor-color fan.
   Hover + scroll to cycle infinitely; auto-advances every 5 s when idle.
   Only wheel events reset the idle timer — mouse movement does not.
   Mobile / reduced-motion: flat horizontal snap-scroll (CSS). */
(function () {
  const section = document.getElementById('featured');
  if (!section) return;
  const track = document.getElementById('spread-track');
  if (!track) return;

  const captionEl    = document.getElementById('spread-caption');
  const captionName  = document.getElementById('spread-caption-name');
  const captionDesc  = document.getElementById('spread-caption-desc');
  const captionPrice = document.getElementById('spread-caption-price');

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mobile       = window.matchMedia('(max-width: 768px)');

  const X_STEP      = 145;    // horizontal px per position step (wider spread)
  const ANGLE_STEP  = 22;     // rotateY degrees per position step
  const PERSP       = 1400;   // perspective px applied inline per card
  const LERP        = 0.14;   // animation smoothing factor (0–1)
  const SENSITIVITY = 0.008;  // wheel-pixel → position-unit conversion
  const AUTO_MS     = 5000;   // ms of no scrolling before auto-advancing

  let galleryData  = null;
  let slots        = [];
  let lastSnapped  = -1;
  let captionTimer = null;

  // Unbounded position — wrapping applied only at render time for infinite cycling
  let targetPos  = 0;
  let currentPos = 0;
  let rafId      = null;
  let snapTimer  = null;
  let autoTimer  = null;
  let isHovering = false;

  /* Circular offset in (−N/2, N/2] — handles JS signed % correctly. */
  function circularOffset(i, activeExact, N) {
    const raw = i - activeExact;
    let off = ((raw % N) + N) % N;
    if (off >= N / 2) off -= N;
    return off;
  }

  function updateFan(activeExact) {
    const N = slots.length;
    if (!N) return;
    slots.forEach((slot, i) => {
      const card    = slot.firstElementChild;
      const off     = circularOffset(i, activeExact, N);
      const dist    = Math.abs(off);
      const x       = off * X_STEP;
      const angle   = off * ANGLE_STEP;
      const scale   = Math.max(0.52, 1.08 - dist * 0.13);
      const opacity = Math.max(0.18, 1 - dist * 0.2);

      slot.style.transform = `translateX(${x.toFixed(1)}px)`;
      slot.style.zIndex    = String(Math.round(50 - dist * 15));
      card.style.transform = `perspective(${PERSP}px) rotateY(${angle.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
      card.style.opacity   = opacity.toFixed(3);
    });

    const N2 = slots.length;
    const activeIdx = ((Math.round(activeExact) % N2) + N2) % N2;
    if (activeIdx !== lastSnapped && galleryData) {
      lastSnapped = activeIdx;
      updateCaption(galleryData[activeIdx]);
    }
  }

  function updateCaption(cake) {
    if (!captionEl || !cake) return;
    captionEl.style.opacity = '0';
    clearTimeout(captionTimer);
    captionTimer = setTimeout(() => {
      if (captionName)  captionName.textContent  = cake.name;
      if (captionDesc)  captionDesc.textContent  = cake.description;
      if (captionPrice) captionPrice.textContent = cake.price_note;
      captionEl.style.opacity = '1';
    }, 150);
  }

  /* rAF loop — lerps currentPos toward targetPos then stops when settled. */
  function tick() {
    const N = slots.length;
    if (!N) { rafId = null; return; }

    const diff = targetPos - currentPos;
    if (Math.abs(diff) < 0.0008) {
      currentPos = targetPos;
      rafId = null;
    } else {
      currentPos += diff * LERP;
      rafId = requestAnimationFrame(tick);
    }

    const wrapped = ((currentPos % N) + N) % N;
    updateFan(wrapped);
  }

  function startRaf() {
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  /* Schedules (or reschedules) the auto-advance.
     Only wheel events reset this — mousemove is intentionally ignored. */
  function scheduleAutoAdvance() {
    clearTimeout(autoTimer);
    if (reduceMotion.matches || mobile.matches) return;
    autoTimer = setTimeout(() => {
      targetPos = Math.round(targetPos) + 1;
      startRaf();
      scheduleAutoAdvance(); // keep looping
    }, AUTO_MS);
  }

  function onWheel(e) {
    if (!isHovering || mobile.matches || reduceMotion.matches) return;
    e.preventDefault();

    // Normalize across deltaMode variants
    let delta = e.deltaY;
    if (e.deltaMode === 1) delta *= 40;   // lines → pixels
    if (e.deltaMode === 2) delta *= 800;  // pages → pixels

    targetPos += delta * SENSITIVITY;

    clearTimeout(snapTimer);
    startRaf();

    // After 350 ms idle: snap to nearest cake, then restart auto-advance
    snapTimer = setTimeout(() => {
      targetPos = Math.round(targetPos);
      startRaf();
      scheduleAutoAdvance();
    }, 350);
  }

  function initSpread() {
    slots.forEach(s => {
      s.style.transform = '';
      s.style.zIndex    = '';
      const c = s.firstElementChild;
      if (c) { c.style.transform = ''; c.style.opacity = ''; }
    });

    if (!mobile.matches && !reduceMotion.matches && slots.length) {
      const N = slots.length;
      const wrapped = ((currentPos % N) + N) % N;
      updateFan(wrapped);
    }
  }

  async function build() {
    galleryData = await fetchJSON('content/gallery.json');
    if (!galleryData) {
      renderError(track, "Couldn't load featured bakes. Please refresh.");
      return;
    }

    track.innerHTML = galleryData.map(c => `
      <div class="spread-slot">
        <article class="spread-card" style="--flavor:${c.flavor_color};">
          <div class="spread-card-img">
            <img src="${c.image}" alt="${c.name}" loading="eager" width="400" height="400">
          </div>
        </article>
      </div>`).join('');

    slots = Array.from(track.querySelectorAll('.spread-slot'));

    if (galleryData[0]) {
      lastSnapped = 0;
      updateCaption(galleryData[0]);
    }

    // Scope hover + scroll capture to just the visual content area, not the full 100vh section
    const hotzone = document.getElementById('spread-hotzone');
    if (hotzone) {
      hotzone.addEventListener('mouseenter', () => { isHovering = true; });
      hotzone.addEventListener('mouseleave', () => { isHovering = false; });
      hotzone.addEventListener('wheel', onWheel, { passive: false });
    }

    initSpread();
    scheduleAutoAdvance(); // start the idle auto-advance from page load

    // Mobile: update caption as user swipes through cards
    if (mobile.matches && galleryData) {
      const scene = track.parentElement; // .spread-scene
      if (scene) {
        scene.addEventListener('scroll', () => {
          const sceneRect = scene.getBoundingClientRect();
          const centerX = sceneRect.left + sceneRect.width / 2;
          let closestIdx = 0;
          let closestDist = Infinity;
          slots.forEach((slot, i) => {
            const rect = slot.getBoundingClientRect();
            const dist = Math.abs((rect.left + rect.width / 2) - centerX);
            if (dist < closestDist) { closestDist = dist; closestIdx = i; }
          });
          if (galleryData[closestIdx] && closestIdx !== lastSnapped) {
            lastSnapped = closestIdx;
            updateCaption(galleryData[closestIdx]);
          }
        }, { passive: true });
      }
    }
  }

  window.addEventListener('resize', initSpread);
  if (mobile.addEventListener)       mobile.addEventListener('change', initSpread);
  if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', initSpread);

  build();
})();
