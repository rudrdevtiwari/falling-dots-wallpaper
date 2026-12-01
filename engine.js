// Core Stippling & Falling White Balls Physics Engine

class FallingDotsEngine {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.callbacks = callbacks;

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;

    // Default user-customizable settings (tuned for crisp fine white-ball portrait stippling)
    this.settings = {
      ballRadius: 1.5,        // Equal radius (px) for all white balls
      spacing: 3.8,           // Grid spacing (px) — lower = more balls / finer detail
      mode: 'stipple',        // 'stipple' (Floyd-Steinberg dither) | 'threshold' (silhouette)
      threshold: 0.45,        // Used in threshold mode (0.05..0.95)
      contrast: 1.0,          // Image contrast multiplier (0.5..2.5)
      brightness: 0.0,        // Image brightness offset (-0.5..0.5)
      invert: false,          // Invert dark-on-light images so dark shapes become white balls
      jitter: 0.28,           // Slight organic offset so stipple doesn't show harsh grid lines
      fitMode: 'contain',     // 'contain' | 'cover'
      imageScale: 0.88,       // Scale within screen in 'contain' mode (0.4..1.0)
      dropStyle: 'rain',      // 'rain' | 'fill' | 'wave'
      fallSpeed: 1.0,         // Speed multiplier (0.4..2.5)
      bounce: 0.18,           // Subtle bead settle bounce (0..0.45)
      holdDuration: 5.0,      // Seconds to display completed image (default 5s)
      blackPause: 0.65        // Seconds screen stays pure black between loops
    };

    this.sourceImage = null;
    this.particles = [];
    this.ballSprite = null;
    this.spriteHalf = 0;

    // Phases: 'BLACK_INTRO' -> 'FALLING_IN' -> 'HOLDING' -> 'DROPPING_OUT' -> 'BLACK_PAUSE'
    this.phase = 'BLACK_INTRO';
    this.phaseTime = 0;
    this.paused = false;
    this.rafId = null;
    this.lastTimestamp = 0;

    // Video export hook (deterministic or locked resolution override)
    this.fixedSize = null;

    this.resize();
    this._buildSprite();
  }

  resize(customWidth = null, customHeight = null, customDpr = null) {
    if (customWidth && customHeight) {
      this.fixedSize = { width: customWidth, height: customHeight, dpr: customDpr || 1 };
    }
    if (this.fixedSize) {
      this.width = this.fixedSize.width;
      this.height = this.fixedSize.height;
      this.dpr = this.fixedSize.dpr;
    } else {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    }

    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this._buildSprite();

    if (this.sourceImage) {
      this.rebuildParticles(false);
    }
  }

  releaseFixedSize() {
    this.fixedSize = null;
    this.resize();
  }

  _buildSprite() {
    const r = this.settings.ballRadius * this.dpr;
    const pad = 2;
    const half = Math.ceil(r + pad);
    const size = half * 2;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const sctx = c.getContext('2d');
    sctx.clearRect(0, 0, size, size);
    sctx.fillStyle = '#ffffff';
    sctx.beginPath();
    sctx.arc(half, half, Math.max(0.6, r), 0, Math.PI * 2);
    sctx.fill();

    this.ballSprite = c;
    this.spriteHalf = half;
  }

  updateSettings(partial, shouldRebuild = true) {
    const radiusChanged = partial.ballRadius !== undefined && partial.ballRadius !== this.settings.ballRadius;
    Object.assign(this.settings, partial);
    if (radiusChanged) {
      this._buildSprite();
    }
    if (shouldRebuild && this.sourceImage) {
      this.rebuildParticles(true);
    }
  }

  setImageFromDataUrl(dataUrl, resetCycle = true) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        this.sourceImage = img;
        this.rebuildParticles(resetCycle);
        resolve(img);
      };
      img.onerror = (err) => reject(err);
      img.src = dataUrl;
    });
  }

  // Deterministic hash in [0, 1) for stable organic stipple placement
  _hash2D(col, row, salt = 0) {
    let n = Math.imul(col + 374761393, 668265263) ^ Math.imul(row + 1274126177, 2246822519) ^ Math.imul(salt + 1, 3266489917);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  rebuildParticles(resetCycle = true) {
    if (!this.sourceImage) return;

    const w = this.width;
    const h = this.height;
    const s = this.settings;
    const step = Math.max(s.ballRadius * 1.95, s.spacing);

    const cols = Math.max(10, Math.floor(w / step));
    const rows = Math.max(10, Math.floor(h / step));
    const offsetX = (w - cols * step) * 0.5;
    const offsetY = (h - rows * step) * 0.5;

    // Sample source image directly at grid resolution for fast, crisp luminance extraction
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = cols;
    sampleCanvas.height = rows;
    const sctx = sampleCanvas.getContext('2d', { willReadFrequently: true });

    // Background is black (unless inverted, fill with white before invert so outer margins stay empty!)
    sctx.fillStyle = s.invert ? '#ffffff' : '#000000';
    sctx.fillRect(0, 0, cols, rows);

    const imgW = this.sourceImage.naturalWidth || this.sourceImage.width;
    const imgH = this.sourceImage.naturalHeight || this.sourceImage.height;
    const imgAspect = imgW / imgH;
    const gridAspect = w / h;

    let drawW, drawH;
    if (s.fitMode === 'cover') {
      if (imgAspect > gridAspect) {
        drawH = rows;
        drawW = rows * (imgAspect / gridAspect) * (cols / rows);
      } else {
        drawW = cols;
        drawH = cols * (gridAspect / imgAspect) * (rows / cols);
      }
      // Simpler exact cover math in grid units:
      const scale = Math.max(w / imgW, h / imgH);
      drawW = (imgW * scale) / step;
      drawH = (imgH * scale) / step;
    } else {
      const scale = Math.min((w * s.imageScale) / imgW, (h * s.imageScale) / imgH);
      drawW = (imgW * scale) / step;
      drawH = (imgH * scale) / step;
    }

    const drawX = (cols - drawW) * 0.5;
    const drawY = (rows - drawH) * 0.5;

    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(this.sourceImage, drawX, drawY, drawW, drawH);

    const imgData = sctx.getImageData(0, 0, cols, rows).data;
    const lum = new Float32Array(cols * rows);

    for (let i = 0; i < cols * rows; i++) {
      const idx = i * 4;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const a = imgData[idx + 3] / 255;

      let v = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (s.invert) {
        // Transparent pixels stay empty (0), opaque dark pixels become bright (1)
        v = (1.0 - v) * a;
      } else {
        v = v * a;
      }

      // Apply contrast & brightness
      v = (v - 0.5) * s.contrast + 0.5 + s.brightness;
      v = Math.max(0, Math.min(1, v));

      // Pitch-black floor so empty backgrounds remain 100% dot-free
      if (v < 0.05) v = 0;
      lum[i] = v;
    }

    const targets = [];

    if (s.mode === 'threshold') {
      for (let r = 0; r < rows; r++) {
        const hexShift = (r % 2) * 0.35 * step;
        for (let c = 0; c < cols; c++) {
          const v = lum[r * cols + c];
          if (v >= s.threshold) {
            const jx = (this._hash2D(c, r, 1) - 0.5) * step * s.jitter;
            const jy = (this._hash2D(c, r, 2) - 0.5) * step * s.jitter;
            targets.push({
              tx: offsetX + (c + 0.5) * step + hexShift + jx,
              ty: offsetY + (r + 0.5) * step + jy,
              col: c,
              row: r
            });
          }
        }
      }
    } else {
      // Serpentine Floyd-Steinberg Error Diffusion for ultra-crisp equal-sized dot stippling
      const work = new Float32Array(lum);
      for (let r = 0; r < rows; r++) {
        const leftToRight = r % 2 === 0;
        const cStart = leftToRight ? 0 : cols - 1;
        const cEnd = leftToRight ? cols : -1;
        const cStep = leftToRight ? 1 : -1;

        for (let c = cStart; c !== cEnd; c += cStep) {
          const idx = r * cols + c;
          const oldVal = work[idx];

          // Strict silence in pure dark areas prevents stray edge dots
          if (lum[idx] === 0) {
            work[idx] = 0;
            continue;
          }

          const newVal = oldVal >= 0.5 ? 1.0 : 0.0;
          work[idx] = newVal;
          const err = oldVal - newVal;

          if (newVal === 1.0) {
            const jx = (this._hash2D(c, r, 3) - 0.5) * step * s.jitter;
            const jy = (this._hash2D(c, r, 4) - 0.5) * step * s.jitter;
            targets.push({
              tx: offsetX + (c + 0.5) * step + jx,
              ty: offsetY + (r + 0.5) * step + jy,
              col: c,
              row: r
            });
          }

          // Distribute quantization error to neighbors
          const cNext = c + cStep;
          const cPrev = c - cStep;
          if (cNext >= 0 && cNext < cols && lum[r * cols + cNext] > 0) {
            work[r * cols + cNext] += err * (7 / 16);
          }
          if (r + 1 < rows) {
            if (cPrev >= 0 && cPrev < cols && lum[(r + 1) * cols + cPrev] > 0) {
              work[(r + 1) * cols + cPrev] += err * (3 / 16);
            }
            if (lum[(r + 1) * cols + c] > 0) {
              work[(r + 1) * cols + c] += err * (5 / 16);
            }
            if (cNext >= 0 && cNext < cols && lum[(r + 1) * cols + cNext] > 0) {
              work[(r + 1) * cols + cNext] += err * (1 / 16);
            }
          }
        }
      }
    }

      // Build particle objects
    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < targets.length; i++) {
      sumX += targets[i].tx;
      sumY += targets[i].ty;
    }
    this.blastCenterX = targets.length > 0 ? sumX / targets.length : w * 0.5;
    this.blastCenterY = targets.length > 0 ? sumY / targets.length : h * 0.5;

    let maxDist = 1;
    for (let i = 0; i < targets.length; i++) {
      const d = Math.hypot(targets[i].tx - this.blastCenterX, targets[i].ty - this.blastCenterY);
      if (d > maxDist) maxDist = d;
    }
    this.blastMaxDist = maxDist;

    this.particles = targets.map((t) => {
      const randA = this._hash2D(t.col, t.row, 11);
      const randB = this._hash2D(t.col, t.row, 23);
      const randC = this._hash2D(t.col, t.row, 37);
      return {
        tx: t.tx,
        ty: t.ty,
        x: t.tx,
        y: -20,
        vx: 0,
        vy: 0,
        inDelay: 0,
        blastDelay: 0,
        bounces: 0,
        hitBottom: false,
        settled: false,
        blasted: false,
        exited: false,
        randA,
        randB,
        randC
      };
    });

    if (this.callbacks.onParticleCount) {
      this.callbacks.onParticleCount(this.particles.length);
    }

    if (resetCycle) {
      this.restartCycle(false);
    } else {
      // Keep current visual state reasonable on resize
      this._prepareFallInTimings();
      if (this.phase === 'HOLDING') {
        for (const p of this.particles) {
          p.x = p.tx;
          p.y = p.ty;
          p.settled = true;
        }
      }
    }
  }

  _prepareFallInTimings() {
    const h = Math.max(1, this.height);
    const w = Math.max(1, this.width);
    const speed = this.settings.fallSpeed;
    const inSpread = 1.85 / speed;
    const outSpread = 1.25 / speed;
    const style = this.settings.dropStyle;
    const startMargin = this.settings.ballRadius * 4 + 10;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const normY = Math.max(0, Math.min(1, p.ty / h));
      const normX = Math.max(0, Math.min(1, p.tx / w));

      let inFactor;
      if (style === 'fill') {
        // Bottom-up sand accumulation
        inFactor = (1 - normY) * 0.84 + p.randA * 0.16;
      } else if (style === 'wave') {
        // Sweeping diagonal cascade
        inFactor = normX * 0.65 + (1 - normY) * 0.2 + p.randA * 0.15;
      } else {
        // 'rain': natural white rain shower across top, lower targets slightly earlier
        inFactor = (1 - normY) * 0.36 + p.randA * 0.64;
      }

      p.inDelay = inFactor * inSpread;
      const dist = Math.hypot(p.tx - this.blastCenterX, p.ty - this.blastCenterY);
      p.blastDelay = (dist / Math.max(1, this.blastMaxDist)) * 0.055;

      p.x = p.tx;
      p.y = -startMargin - p.randB * 36;
      p.vx = 0;
      p.vy = (120 + p.randA * 90) * speed;
      p.bounces = 0;
      p.hitBottom = false;
      p.settled = false;
      p.blasted = false;
      p.exited = false;
    }
  }

  _initShatterBlast() {
    const heightScale = Math.max(0.6, this.height / 900);
    const speed = this.settings.fallSpeed;
    const cx = this.blastCenterX;
    const cy = this.blastCenterY;
    const maxD = Math.max(1, this.blastMaxDist);

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.x = p.tx;
      p.y = p.ty;
      p.hitBottom = false;
      p.exited = false;

      const dx = p.tx - cx;
      const dy = p.ty - cy;
      const dist = Math.hypot(dx, dy);

      // Base radial angle from center + organic shatter scatter
      let angle = dist > 2 ? Math.atan2(dy, dx) : (p.randC * Math.PI * 2);
      angle += (p.randC - 0.5) * 0.42;

      // Explosive speed radiating in all 360° directions across the full widescreen
      const distFactor = 0.45 + 0.55 * (dist / maxD);
      const blastMag = (760 + p.randA * 1300) * distFactor * heightScale * speed;

      p.vx = Math.cos(angle) * blastMag;
      // Add upward explosive lift so balls shatter dramatically outward & upward before raining onto the floor
      p.vy = Math.sin(angle) * blastMag - (220 + p.randB * 320) * heightScale * speed;
    }
  }

  restartCycle(withBlackIntro = false) {
    this._prepareFallInTimings();
    this.phaseTime = 0;
    this.phase = withBlackIntro ? 'BLACK_INTRO' : 'FALLING_IN';
    this._notifyPhase();
  }

  _notifyPhase() {
    if (this.callbacks.onPhaseChange) {
      this.callbacks.onPhaseChange(this.phase, this.phaseTime);
    }
  }

  step(dt) {
    // Clamp dt to avoid giant jumps if browser tab was hidden
    const clampedDt = Math.min(dt, 0.05);
    this.phaseTime += clampedDt;

    const s = this.settings;
    const speed = s.fallSpeed;
    // Scale gravity with viewport height so large 4K monitors & 1080p feel identical
    const heightScale = Math.max(0.6, this.height / 900);
    const gravityIn = 1480 * heightScale * speed * speed;
    const gravityOut = 1580 * heightScale * speed * speed;

    if (this.phase === 'BLACK_INTRO') {
      if (this.phaseTime >= 0.35) {
        this.phase = 'FALLING_IN';
        this.phaseTime = 0;
        this._notifyPhase();
      }
      return;
    }

    if (this.phase === 'FALLING_IN') {
      if (this.particles.length === 0) {
        this.phase = 'HOLDING';
        this.phaseTime = 0;
        this._notifyPhase();
        return;
      }

      let allSettled = true;
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (p.settled) continue;

        if (this.phaseTime < p.inDelay) {
          allSettled = false;
          continue;
        }

        p.vy += gravityIn * clampedDt;
        p.y += p.vy * clampedDt;

        if (p.y >= p.ty) {
          if (s.bounce > 0.01 && p.bounces === 0 && p.vy > 160 * speed) {
            p.y = p.ty;
            p.vy = -p.vy * s.bounce;
            p.bounces = 1;
            allSettled = false;
          } else {
            p.y = p.ty;
            p.vy = 0;
            p.settled = true;
          }
        } else {
          allSettled = false;
        }
      }

      if (allSettled) {
        this.phase = 'HOLDING';
        this.phaseTime = 0;
        this._notifyPhase();
      }
      return;
    }

    if (this.phase === 'HOLDING') {
      if (this.callbacks.onHoldProgress) {
        this.callbacks.onHoldProgress(Math.min(1, this.phaseTime / Math.max(0.1, s.holdDuration)), Math.max(0, s.holdDuration - this.phaseTime));
      }
      if (this.phaseTime >= s.holdDuration) {
        this._initShatterBlast();
        this.phase = 'DROPPING_OUT';
        this.phaseTime = 0;
        this._notifyPhase();
      }
      return;
    }

    if (this.phase === 'DROPPING_OUT') {
      const bottomLimit = this.height + s.ballRadius * 4 + 20;
      const floorY = this.height - s.ballRadius * 2;
      const wallMargin = s.ballRadius * 2;
      const drag = Math.pow(0.86, clampedDt);
      const gravityBlast = 1720 * heightScale * speed * speed;
      let allExited = true;

      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (p.exited) continue;

        if (this.phaseTime < p.blastDelay) {
          allExited = false;
          continue;
        }

        p.vx *= drag;
        p.vy += gravityBlast * clampedDt;
        p.x += p.vx * clampedDt;
        p.y += p.vy * clampedDt;

        // Keep shattered balls inside left/right screen bounds so they bounce inward and rain down
        if (p.x < wallMargin) {
          p.x = wallMargin;
          p.vx = Math.abs(p.vx) * 0.58;
        } else if (p.x > this.width - wallMargin) {
          p.x = this.width - wallMargin;
          p.vx = -Math.abs(p.vx) * 0.58;
        }

        // Bounce off top ceiling if blasted super high
        if (p.y < wallMargin && p.vy < 0) {
          p.y = wallMargin;
          p.vy = Math.abs(p.vy) * 0.45;
        }

        // First impact with the bottom edge: hit the bottom & bounce, then fall down through!
        if (!p.hitBottom && p.y >= floorY && p.vy > 0) {
          p.y = floorY;
          p.vy = -Math.max(150 * heightScale, Math.abs(p.vy) * (0.28 + p.randB * 0.18));
          p.vx *= 0.78;
          p.hitBottom = true;
          allExited = false;
          continue;
        }

        if (p.hitBottom && p.y > bottomLimit) {
          p.exited = true;
        } else {
          allExited = false;
        }
      }

      if (allExited) {
        this.phase = 'BLACK_PAUSE';
        this.phaseTime = 0;
        this._notifyPhase();
      }
      return;
    }

    if (this.phase === 'BLACK_PAUSE') {
      if (this.phaseTime >= s.blackPause) {
        if (this.callbacks.onCycleComplete) {
          // Callback may swap to next image in playlist; if it doesn't rebuild, restart cycle
          const handled = this.callbacks.onCycleComplete();
          if (!handled) {
            this.restartCycle(false);
          }
        } else {
          this.restartCycle(false);
        }
      }
    }
  }

  render() {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;

    // Pure #000000 black background
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, cw, ch);

    if (this.phase === 'BLACK_INTRO' || this.phase === 'BLACK_PAUSE') {
      return;
    }

    const sprite = this.ballSprite;
    const half = this.spriteHalf;
    const dpr = this.dpr;
    const topClip = -half * 2;
    const botClip = ch + half * 2;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.exited) continue;
      const py = p.y * dpr;
      if (py < topClip || py > botClip) continue;
      const px = p.x * dpr;
      ctx.drawImage(sprite, px - half, py - half);
    }
  }

  start() {
    if (this.rafId) return;
    this.lastTimestamp = performance.now();
    const tick = (now) => {
      const dt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      if (!this.paused) {
        this.step(dt);
        this.render();
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}

window.FallingDotsEngine = FallingDotsEngine;
