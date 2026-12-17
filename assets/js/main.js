/* PaterneLatiphe — progressive enhancement only.
   The page stays readable without this file, without the CDN and without motion. */

(function () {
  'use strict';

  var root = document.documentElement;
  root.classList.add('has-js');

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(pointer: fine)');
  var lowEnd =
    (navigator.deviceMemory && navigator.deviceMemory < 4) ||
    (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);
  var supports3d =
    window.CSS && window.CSS.supports && window.CSS.supports('transform', 'rotateX(1deg)');

  /* Small ES5 helpers: one clock, one scheduler, guarded numbers. */
  /* Shared motion vocabulary: reuse the CSS tokens when they exist, so the
     tilt feels exactly like the hover/entrance animations (same easing, same
     ~0.5s tempo). Defaults keep the page intact if the tokens are absent. */
  var EASING = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
  var tiltSpeed = 500;
  var cssVars = window.getComputedStyle ? window.getComputedStyle(root) : null;
  if (cssVars) {
    var cssEase = (cssVars.getPropertyValue('--ease-ui') || '').trim();
    if (cssEase.indexOf('cubic-bezier') === 0) EASING = cssEase;
    var cssSlow = (cssVars.getPropertyValue('--t-slow') || '').trim();
    var slowSeconds = parseFloat(cssSlow);
    if (cssSlow.indexOf('ms') !== -1 && isFinite(slowSeconds)) slowSeconds /= 1000;
    if (isFinite(slowSeconds) && slowSeconds >= 0.2 && slowSeconds <= 1) {
      tiltSpeed = Math.round(slowSeconds * 1000);
    }
  }

  var raf = window.requestAnimationFrame || function (fn) {
    return window.setTimeout(function () { fn(Date.now()); }, 16);
  };
  var caf = window.cancelAnimationFrame || function (id) { window.clearTimeout(id); };
  var now = (window.performance && typeof window.performance.now === 'function')
    ? function () { return window.performance.now(); }
    : function () { return Date.now(); };

  function isNumber(value) {
    return typeof value === 'number' && isFinite(value);
  }

  function clamp(value, min, max) {
    if (!isNumber(value)) return min;
    return value < min ? min : (value > max ? max : value);
  }

  /* Shared registries: a single scroll/resize listener and a single frame,
     instead of one RAF loop per feature. Nothing is ever added mid-flight. */
  var motionCallbacks = [];
  var pointerCallbacks = [];
  var scrollCallbacks = [];
  var scrollFrame = 0;

  function onMotionChange(fn) {
    if (typeof fn === 'function') motionCallbacks.push(fn);
  }
  function onPointerChange(fn) {
    if (typeof fn === 'function') pointerCallbacks.push(fn);
  }
  function onScroll(fn) {
    if (typeof fn === 'function') scrollCallbacks.push(fn);
  }

  function watchMedia(mq, fn) {
    if (!mq || typeof fn !== 'function') return;
    if (typeof mq.addEventListener === 'function') mq.addEventListener('change', fn);
    else if (typeof mq.addListener === 'function') mq.addListener(fn);
  }

  function notify(list) {
    for (var i = 0; i < list.length; i += 1) list[i]();
  }

  watchMedia(reduceMotion, function () { notify(motionCallbacks); });
  watchMedia(finePointer, function () { notify(pointerCallbacks); });

  function runScrollFrame() {
    scrollFrame = 0;
    notify(scrollCallbacks);
  }
  function requestScrollFrame() {
    if (!scrollFrame) scrollFrame = raf(runScrollFrame);
  }
  window.addEventListener('scroll', requestScrollFrame, { passive: true });
  window.addEventListener('resize', requestScrollFrame, { passive: true });

  /* ------------------------------------------------------------------
     1. Canvas starfield: drift, twinkle and occasional shooting stars
     ------------------------------------------------------------------ */
  (function starfield() {
    var canvas = document.getElementById('particle-field');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var w = 0;
    var h = 0;
    var dpr = 1;
    var stars = [];
    var comets = [];
    var frame = 0;
    var lastDraw = 0;
    var nextComet = 0;
    var frameInterval = lowEnd ? 33 : 0;

    function paused() {
      return reduceMotion.matches || document.hidden || w < 1 || h < 1;
    }

    function buildStars() {
      var area = w * h;
      var maxStars = lowEnd ? 70 : 120;
      var count = Math.min(maxStars, Math.max(area ? 32 : 0, Math.round(area / (lowEnd ? 20000 : 13000))));
      stars = [];
      for (var i = 0; i < count; i += 1) {
        var depth = Math.random();
        stars.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 0.35 + depth * 1.1,
          base: Math.random() * 0.42 + 0.14,
          phase: Math.random() * Math.PI * 2,
          twinkle: Math.random() * 0.018 + 0.004,
          vx: (Math.random() - 0.5) * 0.07 * (0.5 + depth),
          vy: -(Math.random() * 0.075 + 0.018) * (0.5 + depth),
          gold: Math.random() > 0.86
        });
      }
    }

    function resize() {
      /* Measure the element itself: window.innerWidth can include a scrollbar
         and an inline pixel width would fight the responsive CSS. */
      var box = canvas.getBoundingClientRect();
      var nextW = Math.max(1, Math.round(box.width || canvas.clientWidth || window.innerWidth || 1));
      var nextH = Math.max(1, Math.round(box.height || canvas.clientHeight || window.innerHeight || 1));
      var nextDpr = Math.min(window.devicePixelRatio || 1, lowEnd ? 1.25 : 1.6);
      if (nextW === w && nextH === h && nextDpr === dpr) return;
      w = nextW;
      h = nextH;
      dpr = nextDpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      comets.length = 0;
      nextComet = now() + 2200;
      buildStars();
      if (paused()) draw(0, 0);
    }

    function maybeComet(time) {
      if (w < 1 || h < 1 || time < nextComet || comets.length >= 2) return;
      nextComet = now() + 7000 + Math.random() * 8000;
      comets.push({
        x: Math.random() * w * 0.7,
        y: Math.random() * h * 0.55,
        length: 90 + Math.random() * 130,
        life: 0,
        ttl: 1000 + Math.random() * 600,
        vx: 5.2 + Math.random() * 3.2,
        vy: 2.1 + Math.random() * 1.3
      });
    }

    function draw(time, dt) {
      var step = dt > 0 ? Math.min(dt, 50) / 16.67 : 0;
      ctx.clearRect(0, 0, w, h);

      for (var i = 0; i < stars.length; i += 1) {
        var s = stars[i];
        if (step && !reduceMotion.matches) {
          var shimmer = Math.sin(s.phase);
          s.x += (s.vx + shimmer * 0.006) * step;
          s.y += s.vy * step;
          if (!isNumber(s.x) || !isNumber(s.y)) {
            s.x = Math.random() * w;
            s.y = Math.random() * h;
          }
          if (s.y < -6) { s.y = h + 6; s.x = Math.random() * w; }
          if (s.x < -6) s.x = w + 6;
          if (s.x > w + 6) s.x = -6;
          s.phase += s.twinkle * step;
        }
        var alpha = s.base * (0.68 + 0.32 * Math.sin(s.phase));
        ctx.beginPath();
        ctx.fillStyle = s.gold
          ? 'rgba(227,168,63,' + alpha.toFixed(3) + ')'
          : 'rgba(244,238,224,' + alpha.toFixed(3) + ')';
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (reduceMotion.matches) return;

      maybeComet(time);
      for (var j = comets.length - 1; j >= 0; j -= 1) {
        var c = comets[j];
        c.life += dt > 0 ? dt : 16.67;
        c.x += c.vx * step;
        c.y += c.vy * step;
        var t = clamp(c.life / c.ttl, 0, 1);
        var fade = Math.sin(Math.PI * t) * 0.45;
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(227,168,63,' + fade.toFixed(3) + ')';
        ctx.lineWidth = 1.1;
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(c.x - c.length, c.y - c.length * 0.34);
        ctx.stroke();
        if (t >= 1 || !isNumber(c.x) || !isNumber(c.y)) comets.splice(j, 1);
      }
    }

    function tick(time) {
      /* Self-stopping safety net: even if a motion/visibility event is missed,
         a frozen starfield never keeps a 60fps loop alive. */
      if (reduceMotion.matches || document.hidden) {
        frame = 0;
        comets.length = 0;
        draw(0, 0);
        return;
      }
      frame = raf(tick);
      if (frameInterval && time - lastDraw < frameInterval) return;
      var dt = lastDraw ? clamp(time - lastDraw, 0, 50) : 16.67;
      lastDraw = time;
      draw(time, dt);
    }

    function start() {
      caf(frame);
      frame = 0;
      lastDraw = 0;
      if (paused()) {
        comets.length = 0;
        draw(0, 0);
        return;
      }
      nextComet = now() + 2200;
      frame = raf(tick);
    }

    var resizeFrame = 0;
    window.addEventListener('resize', function () {
      caf(resizeFrame);
      resizeFrame = raf(function () { resizeFrame = 0; resize(); });
    }, { passive: true });

    document.addEventListener('visibilitychange', start);
    onMotionChange(start);

    resize();
    start();
  })();

  /* ------------------------------------------------------------------
     2. Scroll progress and slow sky parallax
     ------------------------------------------------------------------ */
  (function scrollSky() {
    var skyInitialised = false;

    function update() {
      var viewport = window.innerHeight || root.clientHeight || 1;
      var max = Math.max(1, (root.scrollHeight || 0) - viewport);
      var y = window.pageYOffset || root.scrollTop || 0;
      if (!isNumber(y)) y = 0;
      root.style.setProperty('--progress', clamp(y / max, 0, 1).toFixed(4));
      /* When motion is turned off mid-scroll, keep the last offset instead of
         snapping the band back to zero: reduced state = frozen, not jumped. */
      if (reduceMotion.matches && skyInitialised) return;
      root.style.setProperty(
        '--sky-shift',
        reduceMotion.matches ? '0px' : clamp(-y * 0.018, -2000, 2000).toFixed(1) + 'px'
      );
      skyInitialised = true;
    }

    onScroll(update);
    onMotionChange(update);
    update();
  })();

  /* ------------------------------------------------------------------
     3. Reveal on scroll (invisible only when JS is active)
     ------------------------------------------------------------------ */
  (function reveal() {
    var items = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
    if (!items.length) return;
    var observer = null;

    function finish(el) {
      if (!el || !el.classList || !el.classList.contains('reveal')) return;
      el.removeEventListener('animationend', onEnd);
      if (el.__revealTimer) {
        window.clearTimeout(el.__revealTimer);
        el.__revealTimer = 0;
      }
      el.classList.remove('reveal', 'in-view');
      el.classList.add('is-revealed');
    }

    function onEnd(event) {
      if (event.target === this) finish(this);
    }

    function finishAll() {
      items.forEach(finish);
      if (observer) {
        observer.disconnect();
        observer = null;
      }
    }

    items.forEach(function (el) { el.addEventListener('animationend', onEnd); });

    if (!('IntersectionObserver' in window) || reduceMotion.matches) {
      finishAll();
      return;
    }

    observer = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('in-view');
        obs.unobserve(entry.target);
        /* Safety net if the animation is interrupted or never fires. */
        entry.target.__revealTimer = window.setTimeout(function () {
          entry.target.__revealTimer = 0;
          finish(entry.target);
        }, 1600);
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });

    items.forEach(function (el) { observer.observe(el); });

    onMotionChange(function () {
      if (reduceMotion.matches) finishAll();
    });
  })();

  /* ------------------------------------------------------------------
     4. 3D tilt on cards, only when it is safe and visible
     ------------------------------------------------------------------ */
  (function cards3d() {
    var cards = Array.prototype.slice.call(document.querySelectorAll('.tilt-card'));
    if (!cards.length) return;
    var tiltObserver = null;

    function canTilt() {
      return !reduceMotion.matches && finePointer.matches && !lowEnd && supports3d &&
        typeof window.VanillaTilt !== 'undefined' &&
        typeof window.VanillaTilt.init === 'function' && 'IntersectionObserver' in window;
    }

    function destroyAll() {
      cards.forEach(function (el) {
        if (el.vanillaTilt && typeof el.vanillaTilt.destroy === 'function') {
          try { el.vanillaTilt.destroy(); } catch (ignore) { /* keep the page usable */ }
        }
      });
    }

    function setup() {
      if (tiltObserver) {
        tiltObserver.disconnect();
        tiltObserver = null;
      }
      destroyAll();
      if (!canTilt()) return;

      tiltObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          var el = entry.target;
          if (entry.isIntersecting && !el.vanillaTilt) {
            try {
              window.VanillaTilt.init(el, {
                max: 6,
                speed: tiltSpeed,
                easing: EASING,
                perspective: 1200,
                scale: 1.01,
                glare: false,
                gyroscope: false,
                reset: true
              });
            } catch (ignore) { /* enhancement is optional */ }
          } else if (!entry.isIntersecting && el.vanillaTilt) {
            try { el.vanillaTilt.destroy(); } catch (ignore) { /* ignore */ }
          }
        });
      }, { rootMargin: '120px 0px', threshold: 0.01 });

      cards.forEach(function (el) { tiltObserver.observe(el); });
    }

    setup();
    onMotionChange(setup);
    onPointerChange(setup);
  })();

  /* ------------------------------------------------------------------
     5. Pointer parallax on the hero orbit (max. one read per frame)
     ------------------------------------------------------------------ */
  (function orbitParallax() {
    var scene = document.querySelector('.orbit-scene');
    if (!scene || !supports3d) return;
    var attached = false;
    var frame = 0;
    var pending = null;

    function reset() {
      scene.style.setProperty('--px', '0deg');
      scene.style.setProperty('--py', '0deg');
    }

    function apply() {
      frame = 0;
      if (!pending || reduceMotion.matches) {
        pending = null;
        return;
      }
      var point = pending;
      pending = null;
      var box = scene.getBoundingClientRect();
      if (!(box.width > 0) || !(box.height > 0)) return;
      var x = clamp((point.x - box.left) / box.width - 0.5, -0.5, 0.5);
      var y = clamp((point.y - box.top) / box.height - 0.5, -0.5, 0.5);
      scene.style.setProperty('--px', (x * 12).toFixed(2) + 'deg');
      scene.style.setProperty('--py', (y * -12).toFixed(2) + 'deg');
    }

    function onMove(event) {
      if (reduceMotion.matches) return;
      pending = { x: event.clientX, y: event.clientY };
      if (!frame) frame = raf(apply);
    }

    function onLeave() {
      pending = null;
      if (frame) {
        caf(frame);
        frame = 0;
      }
      reset();
    }

    function sync() {
      var shouldAttach = finePointer.matches && !reduceMotion.matches;
      if (shouldAttach && !attached) {
        scene.addEventListener('pointermove', onMove, { passive: true });
        scene.addEventListener('pointerleave', onLeave);
        scene.addEventListener('pointercancel', onLeave);
        attached = true;
      } else if (!shouldAttach && attached) {
        scene.removeEventListener('pointermove', onMove);
        scene.removeEventListener('pointerleave', onLeave);
        scene.removeEventListener('pointercancel', onLeave);
        attached = false;
      }
      if (!shouldAttach) onLeave();
    }

    sync();
    onMotionChange(sync);
    onPointerChange(sync);
  })();

  /* ------------------------------------------------------------------
     6. Nav highlighting — reading line, cleared at the top of the page
     ------------------------------------------------------------------ */
  (function navHighlight() {
    var links = Array.prototype.slice.call(document.querySelectorAll('.site-nav a[href^="#"]'));
    var header = document.querySelector('.site-header');
    var pairs = [];
    links.forEach(function (link) {
      var id = link.getAttribute('href').slice(1);
      var target = id ? document.getElementById(id) : null;
      if (target) pairs.push({ link: link, target: target });
    });
    if (!pairs.length) return;
    var current = null;

    function update() {
      var y = window.pageYOffset || root.scrollTop || 0;
      if (!isNumber(y)) y = 0;
      var viewport = window.innerHeight || root.clientHeight || 1;
      var offset = header ? clamp(header.offsetHeight || 76, 0, 160) : 76;
      var line = y + offset + viewport * 0.22;
      var active = null;
      var activeTop = -Infinity;

      pairs.forEach(function (pair) {
        var top = pair.target.getBoundingClientRect().top + y;
        if (isNumber(top) && top <= line && top > activeTop) {
          active = pair;
          activeTop = top;
        }
      });

      if (active === current) return;
      pairs.forEach(function (pair) {
        pair.link.classList.remove('is-active');
        pair.link.removeAttribute('aria-current');
      });
      if (active) {
        active.link.classList.add('is-active');
        active.link.setAttribute('aria-current', 'location');
      }
      current = active;
    }

    onScroll(update);
    update();
  })();

  /* ------------------------------------------------------------------
     7. In-page targets become programmatically focusable (no behaviour
        change without JS, no extra tab stop, no focus trap).
     ------------------------------------------------------------------ */
  (function anchorTargets() {
    var links = Array.prototype.slice.call(document.querySelectorAll('a[href^="#"]'));
    links.forEach(function (link) {
      var id = link.getAttribute('href').slice(1);
      if (!id) return;
      var target = document.getElementById(id);
      if (target && !target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    });
  })();

  /* ------------------------------------------------------------------
     8. Project filters — one button set, cards toggled by category,
        visible count announced to screen readers.
     ------------------------------------------------------------------ */
  (function projectFilters() {
    var bar = document.querySelector('[data-project-filters]');
    if (!bar) return;
    var buttons = Array.prototype.slice.call(bar.querySelectorAll('button[data-filter]'));
    var items = Array.prototype.slice.call(document.querySelectorAll('[data-project]'));
    var status = document.querySelector('[data-filter-status]');
    if (!buttons.length || !items.length) return;

    function countLabel(count) {
      return count + (count === 1 ? ' projet affiché' : ' projets affichés');
    }

    function apply(value) {
      var shown = 0;
      items.forEach(function (item) {
        var categories = (item.getAttribute('data-category') || '').split(/\s+/);
        var visible = value === 'tous' || categories.indexOf(value) !== -1;
        item.hidden = !visible;
        if (visible) shown += 1;
      });
      buttons.forEach(function (button) {
        var pressed = button.getAttribute('data-filter') === value;
        button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
      });
      if (status) status.textContent = countLabel(shown);
    }

    buttons.forEach(function (button) {
      button.addEventListener('click', function () {
        apply(button.getAttribute('data-filter'));
      });
    });
  })();

  /* ------------------------------------------------------------------
     9. Debris impacts on the glass: a streak out of the depth of the
        starfield, then a flash, a shockwave, sparks and a staying crack.
     ------------------------------------------------------------------ */
  (function debrisImpacts() {
    var canvas = document.getElementById('impact-field');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var w = 0;
    var h = 0;
    var dpr = 1;
    var debris = [];
    var bursts = [];
    var cracks = [];
    var frame = 0;
    var lastDraw = 0;
    var spawnTimer = 0;
    var maxCracks = lowEnd ? 5 : 9;
    /* Cracks are static once drawn: keep them on their own bitmap and
       rebuild it only when one is added, instead of every frame. */
    var glass = document.createElement('canvas');
    var glassCtx = glass.getContext('2d');

    function paused() {
      return reduceMotion.matches || document.hidden || w < 1 || h < 1;
    }

    function random(min, max) {
      return min + Math.random() * (max - min);
    }

    /* Seeded PRNG so a crack keeps its exact shape when rebuilt. */
    function seeded(seed) {
      return function () {
        seed |= 0;
        seed = seed + 0x6D2B79F5 | 0;
        var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
      };
    }

    function crackPath(g, x, y, seed, power) {
      var rnd = seeded(seed);
      var p = power || 1;
      var rays = 5 + Math.floor(rnd() * (3 + p * 4));
      g.save();
      g.translate(x, y);
      g.fillStyle = 'rgba(244, 238, 224,' + (0.08 + p * 0.05).toFixed(3) + ')';
      g.beginPath();
      g.arc(0, 0, 1.4 + p, 0, Math.PI * 2);
      g.fill();
      for (var i = 0; i < rays; i += 1) {
        var angle = (i / rays) * Math.PI * 2 + rnd() * 0.6;
        var length = (10 + rnd() * 24) * (0.55 + p * 0.55);
        var segments = 3 + Math.floor(rnd() * 3);
        var px = 0;
        var py = 0;
        g.beginPath();
        g.moveTo(0, 0);
        for (var s = 0; s < segments; s += 1) {
          var seg = length / segments;
          angle += (rnd() - 0.5) * 0.5;
          px += Math.cos(angle) * seg;
          py += Math.sin(angle) * seg;
          g.lineTo(px, py);
          if (rnd() > 0.6) {
            var branch = angle + (rnd() > 0.5 ? 1 : -1) * (0.5 + rnd() * 0.5);
            var blen = seg * (0.5 + rnd() * 0.8);
            g.moveTo(px, py);
            g.lineTo(px + Math.cos(branch) * blen, py + Math.sin(branch) * blen);
            g.moveTo(px, py);
          }
        }
        g.strokeStyle = 'rgba(244, 238, 224, ' + ((0.1 + rnd() * 0.14) * (0.75 + p * 0.25)).toFixed(3) + ')';
        g.lineWidth = (0.7 + rnd() * 0.8) * (0.8 + p * 0.2);
        g.stroke();
      }
      var rings = p > 1.2 ? 2 : 1;
      for (var r = 0; r < rings; r += 1) {
        g.beginPath();
        var ring = (6 + rnd() * 8) * p * (1 - r * 0.45);
        var points = 16 + Math.round(p * 6);
        for (var k = 0; k <= points; k += 1) {
          var a = (k / points) * Math.PI * 2;
          var rr = ring * (0.7 + rnd() * 0.5);
          if (k === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        g.strokeStyle = 'rgba(244, 238, 224, ' + (0.1 - r * 0.04).toFixed(3) + ')';
        g.lineWidth = 0.6;
        g.stroke();
      }
      g.restore();
    }

    function rebuildGlass() {
      glassCtx.setTransform(1, 0, 0, 1, 0, 0);
      glassCtx.clearRect(0, 0, glass.width, glass.height);
      glassCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (var i = 0; i < cracks.length; i += 1) {
        crackPath(glassCtx, cracks[i].x, cracks[i].y, cracks[i].seed, cracks[i].power);
      }
    }

    function resize() {
      var box = canvas.getBoundingClientRect();
      var nextW = Math.max(1, Math.round(box.width || window.innerWidth || 1));
      var nextH = Math.max(1, Math.round(box.height || window.innerHeight || 1));
      var nextDpr = Math.min(window.devicePixelRatio || 1, lowEnd ? 1.25 : 1.6);
      if (nextW === w && nextH === h && nextDpr === dpr) return;
      w = nextW;
      h = nextH;
      dpr = nextDpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      glass.width = canvas.width;
      glass.height = canvas.height;
      rebuildGlass();
      ctx.clearRect(0, 0, w, h);
      if (cracks.length) ctx.drawImage(glass, 0, 0, w, h);
    }

    function spawn(tx, ty, el) {
      if (paused()) return;
      /* Debris come out of the depth of the sky, not from the screen
         edges: start from a far point inside the starfield itself. */
      var minDist = Math.min(w, h) * 0.3;
      var sx = random(0, w);
      var sy = random(0, h);
      for (var tries = 0; tries < 12; tries += 1) {
        var ddx = sx - tx;
        var ddy = sy - ty;
        if (Math.sqrt(ddx * ddx + ddy * ddy) >= minDist) break;
        sx = random(0, w);
        sy = random(0, h);
      }
      var speed = lowEnd ? random(420, 620) : random(620, 980);
      var dx = tx - sx;
      var dy = ty - sy;
      var dist = Math.sqrt(dx * dx + dy * dy) || 1;
      /* Speed is per second; the draw loop steps in frames. */
      var perFrame = speed / 60;
      debris.push({
        x: sx,
        y: sy,
        vx: dx / dist * perFrame,
        vy: dy / dist * perFrame,
        tx: tx,
        ty: ty,
        total: dist,
        el: el || null
      });
      wake();
    }

    function impact(x, y, el) {
      /* Three impact families: grains, ordinary impacts, heavy crashes. */
      var roll = Math.random();
      var power = roll < 0.25 ? 0.6 : (roll < 0.85 ? 1 : 1.6);
      var count = Math.round((lowEnd ? 4 : 6) + power * (lowEnd ? 4 : 8));
      var sparks = [];
      for (var i = 0; i < count; i += 1) {
        var a = Math.random() * Math.PI * 2;
        var v = random(40, 180 + power * 120);
        sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, warm: Math.random() > 0.35 });
      }
      bursts.push({ x: x, y: y, life: 0, ttl: 420 + power * 320, power: power, sparks: sparks });
      cracks.push({ x: x, y: y, seed: (Math.random() * 1e9) | 0, power: power });
      if (cracks.length > maxCracks) cracks.shift();
      rebuildGlass();
      if (el) flashAstre(el);
    }

    /* Sometimes the meteor hits a body of the system itself. */
    function pickTarget() {
      if (Math.random() < 0.45) {
        var bodies = document.querySelectorAll('.ring__satellite');
        if (bodies.length) {
          var el = bodies[Math.floor(Math.random() * bodies.length)];
          var box = el.getBoundingClientRect();
          if (box.width > 0 && box.bottom > 0 && box.top < h && box.right > 0 && box.left < w) {
            return { x: box.left + box.width / 2, y: box.top + box.height / 2, el: el };
          }
        }
      }
      return { x: random(w * 0.15, w * 0.85), y: random(h * 0.2, h * 0.75), el: null };
    }

    function flashAstre(el) {
      el.classList.remove('is-hit');
      /* Restart the animation when the same body is hit twice in a row. */
      void el.offsetWidth;
      el.classList.add('is-hit');
      window.setTimeout(function () { el.classList.remove('is-hit'); }, 900);
    }

    function schedule() {
      window.clearTimeout(spawnTimer);
      if (paused()) return;
      spawnTimer = window.setTimeout(function () {
        if (!paused()) {
          var target = pickTarget();
          spawn(target.x, target.y, target.el);
        }
        schedule();
      }, random(9000, 18000));
    }

    function draw(dt) {
      var step = dt > 0 ? Math.min(dt, 50) / 16.67 : 0;
      ctx.clearRect(0, 0, w, h);
      if (cracks.length) ctx.drawImage(glass, 0, 0, w, h);

      for (var i = debris.length - 1; i >= 0; i -= 1) {
        var d = debris[i];
        var dx = d.tx - d.x;
        var dy = d.ty - d.y;
        var remaining = Math.sqrt(dx * dx + dy * dy);
        var moveLen = Math.sqrt(d.vx * d.vx + d.vy * d.vy) * step;
        /* Crossed the target this frame (long frame, short distance)? Impact. */
        if (remaining <= moveLen || remaining < 2) {
          debris.splice(i, 1);
          impact(d.tx, d.ty, d.el);
          continue;
        }
        d.x += d.vx * step;
        d.y += d.vy * step;
        /* Perspective: the streak grows and brightens as it nears the glass. */
        var progress = clamp(1 - (remaining - moveLen) / d.total, 0, 1);
        var trail = 1 + progress * 8;
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(227, 168, 63, ' + (0.12 + progress * 0.65).toFixed(3) + ')';
        ctx.lineWidth = 0.3 + progress * 1.3;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.vx * trail, d.y - d.vy * trail);
        ctx.stroke();
        ctx.beginPath();
        ctx.fillStyle = 'rgba(244, 238, 224, ' + (0.2 + progress * 0.7).toFixed(3) + ')';
        ctx.arc(d.x, d.y, 0.4 + progress * 1.2, 0, Math.PI * 2);
        ctx.fill();
      }

      for (var j = bursts.length - 1; j >= 0; j -= 1) {
        var b = bursts[j];
        b.life += dt > 0 ? dt : 16.67;
        var t = clamp(b.life / b.ttl, 0, 1);
        var bp = b.power || 1;
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(244, 238, 224, ' + ((1 - t) * 0.35).toFixed(3) + ')';
        ctx.lineWidth = (1.2 * (1 - t) + 0.2) * bp;
        ctx.arc(b.x, b.y, 4 + t * (28 + bp * 18), 0, Math.PI * 2);
        ctx.stroke();
        if (bp > 1.2) {
          ctx.beginPath();
          ctx.strokeStyle = 'rgba(227, 168, 63, ' + ((1 - t) * 0.25).toFixed(3) + ')';
          ctx.lineWidth = 0.8 * (1 - t) + 0.15;
          ctx.arc(b.x, b.y, (4 + t * 46) * 0.6, 0, Math.PI * 2);
          ctx.stroke();
        }

        var flashRadius = 22 + bp * 10;
        var flash = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, flashRadius);
        flash.addColorStop(0, 'rgba(227, 168, 63, ' + ((1 - t) * 0.5).toFixed(3) + ')');
        flash.addColorStop(1, 'rgba(227, 168, 63, 0)');
        ctx.fillStyle = flash;
        ctx.beginPath();
        ctx.arc(b.x, b.y, flashRadius, 0, Math.PI * 2);
        ctx.fill();

        for (var k = 0; k < b.sparks.length; k += 1) {
          var sp = b.sparks[k];
          sp.x += sp.vx * step * 0.16;
          sp.y += sp.vy * step * 0.16;
          sp.vy += 0.9 * step * 0.16;
          ctx.beginPath();
          ctx.fillStyle = sp.warm
            ? 'rgba(227, 168, 63, ' + ((1 - t) * 0.85).toFixed(3) + ')'
            : 'rgba(244, 238, 224, ' + ((1 - t) * 0.8).toFixed(3) + ')';
          ctx.arc(sp.x, sp.y, (1.1 * (1 - t) + 0.2) * bp, 0, Math.PI * 2);
          ctx.fill();
        }
        if (t >= 1) bursts.splice(j, 1);
      }
    }

    function tick(time) {
      if (paused()) {
        frame = 0;
        return;
      }
      frame = raf(tick);
      var dt = lastDraw ? clamp(time - lastDraw, 0, 50) : 16.67;
      lastDraw = time;
      draw(dt);
      /* No permanent loop: stop as soon as nothing moves any more. */
      if (!debris.length && !bursts.length) {
        caf(frame);
        frame = 0;
        lastDraw = 0;
      }
    }

    function wake() {
      if (paused() || frame) return;
      lastDraw = 0;
      frame = raf(tick);
    }

    window.addEventListener('pointerdown', function (event) {
      var target = event.target;
      if (target && target.closest && target.closest('a, button, input, select, textarea, label')) return;
      var astre = target && target.closest ? target.closest('.ring__satellite') : null;
      spawn(event.clientX, event.clientY, astre);
    }, { passive: true });

    var resizeFrame = 0;
    window.addEventListener('resize', function () {
      caf(resizeFrame);
      resizeFrame = raf(function () { resizeFrame = 0; resize(); });
    }, { passive: true });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        window.clearTimeout(spawnTimer);
        if (frame) caf(frame);
        frame = 0;
      } else {
        schedule();
      }
    });

    onMotionChange(function () {
      if (reduceMotion.matches) {
        window.clearTimeout(spawnTimer);
        if (frame) caf(frame);
        frame = 0;
        debris.length = 0;
        bursts.length = 0;
        ctx.clearRect(0, 0, w, h);
      } else {
        schedule();
      }
    });

    resize();
    schedule();
  })();

  /* ------------------------------------------------------------------
     10. Ambient soundscape: a slow, sparse space melody generated with
         the Web Audio API. Off by default and always behind a click:
         browsers forbid autoplay, and the visitor stays in control.
     ------------------------------------------------------------------ */
  (function ambientSound() {
    var toggle = document.querySelector('[data-sound-toggle]');
    if (!toggle) return;
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      toggle.hidden = true;
      return;
    }

    var ctx = null;
    var master = null;
    var timer = 0;
    var nextNote = 0;
    var step = 0;
    var playing = false;
    /* A minor pentatonic over two octaves: calm, no leading tone. */
    var scale = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33];

    function build() {
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = 0.05;

      /* Dry signal plus a filtered echo: wide and distant. */
      var delay = ctx.createDelay(2);
      delay.delayTime.value = 0.42;
      var feedback = ctx.createGain();
      feedback.gain.value = 0.32;
      var filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1800;

      master.connect(ctx.destination);
      master.connect(filter);
      filter.connect(delay);
      delay.connect(feedback);
      feedback.connect(delay);
      delay.connect(ctx.destination);

      /* Low drone under the melody. */
      [55, 110].forEach(function (freq, i) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.value = i ? 0.012 : 0.02;
        osc.connect(gain);
        gain.connect(master);
        osc.start();
      });
    }

    function playNote(time) {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = step % 3 === 0 ? 'triangle' : 'sine';
      var freq = scale[step % scale.length];
      if (step % 8 === 5) freq *= 2;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(0.5, time + 0.3);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 3);
      osc.connect(gain);
      gain.connect(master);
      osc.start(time);
      osc.stop(time + 3.2);
      step += 1;
    }

    function schedule() {
      if (!playing) return;
      if (ctx.state === 'running') {
        while (nextNote < ctx.currentTime + 0.7) {
          if (Math.random() > 0.2) playNote(nextNote);
          nextNote += 0.9 + Math.random() * 1.7;
        }
      }
      timer = window.setTimeout(schedule, 250);
    }

    function start() {
      if (!ctx) build();
      if (ctx.state === 'suspended') ctx.resume();
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(0.05, ctx.currentTime);
      playing = true;
      nextNote = ctx.currentTime + 0.1;
      schedule();
      toggle.setAttribute('aria-pressed', 'true');
      toggle.setAttribute('title', 'Couper l’ambiance sonore');
    }

    function stop() {
      playing = false;
      window.clearTimeout(timer);
      if (ctx && master) {
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4);
        window.setTimeout(function () {
          if (!playing) ctx.suspend();
        }, 1800);
      }
      toggle.setAttribute('aria-pressed', 'false');
      toggle.setAttribute('title', 'Activer l’ambiance sonore');
    }

    toggle.addEventListener('click', function () {
      if (playing) stop();
      else start();
    });

    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.hidden) ctx.suspend();
      else if (playing) ctx.resume();
    });
  })();
})();
