// Main Application Controller: Image Gallery, Controls, Auto-Hide HUD, Video Export & Desktop Wallpaper Hooks

(function () {
  const canvas = document.getElementById('wallpaperCanvas');
  const hudRoot = document.getElementById('hudRoot');
  const controlPanel = document.getElementById('controlPanel');
  const togglePanelBtn = document.getElementById('togglePanelBtn');
  const dropOverlay = document.getElementById('dropOverlay');

  const phaseLabel = document.getElementById('phaseLabel');
  const dotCountLabel = document.getElementById('dotCountLabel');
  const imageNameLabel = document.getElementById('imageNameLabel');
  const imageGrid = document.getElementById('imageGrid');

  const uploadBtn = document.getElementById('uploadBtn');
  const replayBtn = document.getElementById('replayBtn');
  const fileInput = document.getElementById('fileInput');
  const removeBgToggle = document.getElementById('removeBgToggle');
  const invertToggle = document.getElementById('invertToggle');
  const playlistToggle = document.getElementById('playlistToggle');

  const modeSegmented = document.getElementById('modeSegmented');
  const fitSegmented = document.getElementById('fitSegmented');
  const dropStyleSegmented = document.getElementById('dropStyleSegmented');

  const ballRadiusSlider = document.getElementById('ballRadiusSlider');
  const ballRadiusVal = document.getElementById('ballRadiusVal');
  const spacingSlider = document.getElementById('spacingSlider');
  const spacingVal = document.getElementById('spacingVal');
  const thresholdRow = document.getElementById('thresholdRow');
  const thresholdSlider = document.getElementById('thresholdSlider');
  const thresholdVal = document.getElementById('thresholdVal');
  const contrastSlider = document.getElementById('contrastSlider');
  const contrastVal = document.getElementById('contrastVal');
  const scaleSlider = document.getElementById('scaleSlider');
  const scaleVal = document.getElementById('scaleVal');
  const holdSlider = document.getElementById('holdSlider');
  const holdVal = document.getElementById('holdVal');
  const speedSlider = document.getElementById('speedSlider');
  const speedVal = document.getElementById('speedVal');

  const exportResSelect = document.getElementById('exportResSelect');
  const exportBtn = document.getElementById('exportBtn');
  const exportProgressWrap = document.getElementById('exportProgressWrap');
  const exportProgressFill = document.getElementById('exportProgressFill');
  const exportStatusText = document.getElementById('exportStatusText');

  // Gallery state: built-in presets + custom uploaded images
  const builtInPresets = window.WallpaperPresets.getPresets();
  let customImages = [];
  let gallery = [...builtInPresets];
  let activeImageId = builtInPresets[0].id;
  let playlistMode = false;
  let forceHideHud = false;
  let cancelExportFn = null;

  const engine = new window.FallingDotsEngine(canvas, {
    onParticleCount: (count) => {
      dotCountLabel.textContent = `${count.toLocaleString()} white balls`;
    },
    onPhaseChange: (phase) => {
      if (phase === 'FALLING_IN') {
        phaseLabel.textContent = 'Dropping from Top';
      } else if (phase === 'HOLDING') {
        phaseLabel.textContent = `Holding Image (${engine.settings.holdDuration.toFixed(1)}s)`;
      } else if (phase === 'DROPPING_OUT') {
        phaseLabel.textContent = 'Center Blast & Drop';
      } else {
        phaseLabel.textContent = 'Black Screen Loop';
      }
    },
    onHoldProgress: (_progress, remaining) => {
      phaseLabel.textContent = `Holding Image (${remaining.toFixed(1)}s)`;
    },
    onCycleComplete: () => {
      if (playlistMode && gallery.length > 1) {
        const idx = gallery.findIndex((g) => g.id === activeImageId);
        const next = gallery[(idx + 1) % gallery.length];
        selectImage(next.id, true);
        return true; // selectImage triggers rebuild & restartCycle
      }
      return false;
    }
  });

  function persistAppState() {
    window.WallpaperStorage.saveSettings({
      engineSettings: engine.settings,
      activeImageId,
      playlistMode,
      panelCollapsed: controlPanel.classList.contains('collapsed')
    });
  }

  function syncUIFromSettings() {
    const s = engine.settings;
    ballRadiusSlider.value = s.ballRadius;
    ballRadiusVal.textContent = `${s.ballRadius.toFixed(1)} px`;

    spacingSlider.value = s.spacing;
    spacingVal.textContent = `${s.spacing.toFixed(1)} px`;

    thresholdSlider.value = s.threshold;
    thresholdVal.textContent = `${Math.round(s.threshold * 100)}%`;
    thresholdRow.style.display = s.mode === 'threshold' ? 'flex' : 'none';

    contrastSlider.value = s.contrast;
    contrastVal.textContent = `${s.contrast.toFixed(1)}x`;

    scaleSlider.value = s.imageScale;
    scaleVal.textContent = `${Math.round(s.imageScale * 100)}%`;

    holdSlider.value = s.holdDuration;
    holdVal.textContent = `${s.holdDuration.toFixed(1)} s`;

    speedSlider.value = s.fallSpeed;
    speedVal.textContent = `${s.fallSpeed.toFixed(1)}x`;

    invertToggle.checked = !!s.invert;
    playlistToggle.checked = !!playlistMode;

    modeSegmented.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === s.mode);
    });
    fitSegmented.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.fit === s.fitMode);
    });
    dropStyleSegmented.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.drop === s.dropStyle);
    });
  }

  function renderGallery() {
    gallery = [...customImages, ...builtInPresets];
    imageGrid.innerHTML = '';

    gallery.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'img-card' + (item.id === activeImageId ? ' active' : '');
      card.title = item.name;

      const img = document.createElement('img');
      img.src = item.dataUrl;
      img.alt = item.name;
      card.appendChild(img);

      if (!item.builtIn) {
        const del = document.createElement('button');
        del.className = 'delete-img';
        del.textContent = '×';
        del.title = 'Remove image';
        del.addEventListener('click', async (e) => {
          e.stopPropagation();
          customImages = customImages.filter((ci) => ci.id !== item.id);
          await window.WallpaperStorage.deleteCustomImage(item.id);
          if (activeImageId === item.id) {
            const fallback = (customImages[0] || builtInPresets[0]).id;
            await selectImage(fallback, true);
          } else {
            renderGallery();
          }
        });
        card.appendChild(del);
      }

      card.addEventListener('click', () => {
        selectImage(item.id, true);
      });

      imageGrid.appendChild(card);
    });
  }

  async function selectImage(id, resetCycle = true) {
    gallery = [...customImages, ...builtInPresets];
    const target = gallery.find((g) => g.id === id) || gallery[0];
    if (!target) return;

    activeImageId = target.id;
    imageNameLabel.textContent = target.name.length > 20 ? target.name.slice(0, 19) + '…' : target.name;

    // Apply per-image saved invert flag if present
    if (typeof target.recommendedInvert === 'boolean' && target.recommendedInvert !== engine.settings.invert) {
      // Only auto-apply if user hasn't manually changed, or keep user's current toggle
    }

    renderGallery();
    await engine.setImageFromDataUrl(target.dataUrl, resetCycle);
    persistAppState();
  }

  // Downscale huge 8K uploads to 1200px max side & optionally flood-fill remove white studio backgrounds
  function normalizeUploadedFile(file, autoRemoveWhiteBg = true) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxSide = 1200;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxSide || h > maxSide) {
            const ratio = Math.min(maxSide / w, maxSide / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);

          if (autoRemoveWhiteBg) {
            const imgData = ctx.getImageData(0, 0, w, h);
            const d = imgData.data;

            const isWhiteBgPx = (idx) => {
              const r = d[idx], g = d[idx + 1], b = d[idx + 2], a = d[idx + 3];
              if (a < 30) return true;
              const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
              const lum = 0.299 * r + 0.587 * g + 0.114 * b;
              return lum >= 236 && (mx - mn) <= 22;
            };

            // Check if top-left & top-right corners are bright white studio backdrop
            if (isWhiteBgPx(0) && isWhiteBgPx((w - 1) * 4)) {
              const visited = new Uint8Array(w * h);
              const queue = new Int32Array(w * h);
              let head = 0, tail = 0;

              const trySeed = (x, y) => {
                const p = y * w + x;
                if (!visited[p] && isWhiteBgPx(p * 4)) {
                  visited[p] = 1;
                  queue[tail++] = p;
                }
              };

              for (let x = 0; x < w; x++) trySeed(x, 0);
              const sideLimit = Math.floor(h * 0.78);
              for (let y = 0; y < sideLimit; y++) {
                trySeed(0, y);
                trySeed(w - 1, y);
              }

              while (head < tail) {
                const p = queue[head++];
                const x = p % w;
                const y = (p - x) / w;
                if (x > 0) trySeed(x - 1, y);
                if (x + 1 < w) trySeed(x + 1, y);
                if (y > 0) trySeed(x, y - 1);
                if (y + 1 < h) trySeed(x, y + 1);
              }

              for (let p = 0; p < w * h; p++) {
                if (visited[p]) {
                  d[p * 4 + 3] = 0;
                } else if (d[p * 4 + 3] > 0) {
                  // Gentle shadow lift so dark hair/suits stay visible against black
                  for (let ch = 0; ch < 3; ch++) {
                    const v = d[p * 4 + ch] / 255;
                    d[p * 4 + ch] = Math.min(240, Math.round((0.07 + Math.pow(v, 0.92) * 0.86) * 255));
                  }
                }
              }
              ctx.putImageData(imgData, 0, 0);
            }
          }

          resolve({
            dataUrl: c.toDataURL('image/png')
          });
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;

    let newestId = null;
    const stripWhite = removeBgToggle ? removeBgToggle.checked : true;

    for (const file of files) {
      try {
        const { dataUrl } = await normalizeUploadedFile(file, stripWhite);
        const cleanName = file.name.replace(/\.[^.]+$/, '');
        const item = {
          id: 'custom-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
          name: cleanName || 'Custom Image',
          dataUrl,
          builtIn: false,
          createdAt: Date.now()
        };
        customImages.unshift(item);
        await window.WallpaperStorage.saveCustomImage(item);
        newestId = item.id;
      } catch (err) {
        console.error('Failed to load image:', err);
      }
    }

    if (newestId) {
      if (files.length > 1) {
        playlistMode = true;
        playlistToggle.checked = true;
      }
      await selectImage(newestId, true);
    }
  }

  // Event Listeners: Image Upload & Drag-and-Drop
  uploadBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (e) => {
    handleFiles(e.target.files);
    fileInput.value = '';
  });

  replayBtn.addEventListener('click', () => {
    engine.restartCycle(false);
  });

  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragDepth++;
    dropOverlay.classList.add('active');
  });
  window.addEventListener('dragover', (e) => {
    e.preventDefault();
  });
  window.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropOverlay.classList.remove('active');
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    dropOverlay.classList.remove('active');
    if (e.dataTransfer && e.dataTransfer.files) {
      handleFiles(e.dataTransfer.files);
    }
  });

  // Control Listeners
  invertToggle.addEventListener('change', () => {
    engine.updateSettings({ invert: invertToggle.checked }, true);
    persistAppState();
  });

  playlistToggle.addEventListener('change', () => {
    playlistMode = playlistToggle.checked;
    persistAppState();
  });

  modeSegmented.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-mode]');
    if (!btn) return;
    engine.updateSettings({ mode: btn.dataset.mode }, true);
    syncUIFromSettings();
    persistAppState();
  });

  fitSegmented.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-fit]');
    if (!btn) return;
    engine.updateSettings({ fitMode: btn.dataset.fit }, true);
    syncUIFromSettings();
    persistAppState();
  });

  dropStyleSegmented.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-drop]');
    if (!btn) return;
    engine.updateSettings({ dropStyle: btn.dataset.drop }, true);
    syncUIFromSettings();
    persistAppState();
  });

  ballRadiusSlider.addEventListener('input', () => {
    const v = parseFloat(ballRadiusSlider.value);
    ballRadiusVal.textContent = `${v.toFixed(1)} px`;
    engine.updateSettings({ ballRadius: v }, true);
    persistAppState();
  });

  spacingSlider.addEventListener('input', () => {
    const v = parseFloat(spacingSlider.value);
    spacingVal.textContent = `${v.toFixed(1)} px`;
    engine.updateSettings({ spacing: v }, true);
    persistAppState();
  });

  thresholdSlider.addEventListener('input', () => {
    const v = parseFloat(thresholdSlider.value);
    thresholdVal.textContent = `${Math.round(v * 100)}%`;
    engine.updateSettings({ threshold: v }, true);
    persistAppState();
  });

  contrastSlider.addEventListener('input', () => {
    const v = parseFloat(contrastSlider.value);
    contrastVal.textContent = `${v.toFixed(1)}x`;
    engine.updateSettings({ contrast: v }, true);
    persistAppState();
  });

  scaleSlider.addEventListener('input', () => {
    const v = parseFloat(scaleSlider.value);
    scaleVal.textContent = `${Math.round(v * 100)}%`;
    engine.updateSettings({ imageScale: v }, true);
    persistAppState();
  });

  holdSlider.addEventListener('input', () => {
    const v = parseFloat(holdSlider.value);
    holdVal.textContent = `${v.toFixed(1)} s`;
    engine.updateSettings({ holdDuration: v }, false);
    persistAppState();
  });

  speedSlider.addEventListener('input', () => {
    const v = parseFloat(speedSlider.value);
    speedVal.textContent = `${v.toFixed(1)}x`;
    engine.updateSettings({ fallSpeed: v }, false);
    persistAppState();
  });

  speedSlider.addEventListener('change', () => {
    engine.restartCycle(false);
  });

  // Panel Collapse & Auto-Hide Idle Logic
  togglePanelBtn.addEventListener('click', () => {
    controlPanel.classList.toggle('collapsed');
    persistAppState();
  });

  let idleTimer = null;
  let isHoveringHud = false;
  let isExporting = false;

  controlPanel.addEventListener('mouseenter', () => { isHoveringHud = true; });
  controlPanel.addEventListener('mouseleave', () => { isHoveringHud = false; scheduleIdleHide(); });
  togglePanelBtn.addEventListener('mouseenter', () => { isHoveringHud = true; });
  togglePanelBtn.addEventListener('mouseleave', () => { isHoveringHud = false; scheduleIdleHide(); });

  function scheduleIdleHide() {
    clearTimeout(idleTimer);
    if (forceHideHud) {
      hudRoot.classList.add('idle-hidden');
      return;
    }
    hudRoot.classList.remove('idle-hidden');
    idleTimer = setTimeout(() => {
      if (!isHoveringHud && !isExporting) {
        hudRoot.classList.add('idle-hidden');
      }
    }, 3800);
  }

  window.addEventListener('mousemove', scheduleIdleHide, { passive: true });
  window.addEventListener('mousedown', scheduleIdleHide, { passive: true });
  window.addEventListener('touchstart', scheduleIdleHide, { passive: true });

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    const key = e.key.toLowerCase();
    if (key === 'h') {
      forceHideHud = !forceHideHud;
      if (forceHideHud) {
        hudRoot.classList.add('idle-hidden');
      } else {
        hudRoot.classList.remove('idle-hidden');
        scheduleIdleHide();
      }
    } else if (key === 'r' || key === ' ') {
      e.preventDefault();
      engine.restartCycle(false);
    } else if (key === 'f') {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    }
  });

  window.addEventListener('resize', () => {
    engine.resize();
  });

  // Video Loop Exporter
  exportBtn.addEventListener('click', async () => {
    if (isExporting && cancelExportFn) {
      cancelExportFn();
      return;
    }

    const currentItem = gallery.find((g) => g.id === activeImageId) || gallery[0];
    if (!currentItem) return;

    const [wStr, hStr] = exportResSelect.value.split('x');
    const width = parseInt(wStr, 10);
    const height = parseInt(hStr, 10);

    isExporting = true;
    exportBtn.textContent = '✕ Cancel Recording';
    exportProgressWrap.style.display = 'block';
    exportProgressFill.style.width = '0%';
    exportStatusText.style.display = 'block';
    exportStatusText.textContent = 'Starting 60fps loop capture…';

    try {
      const result = await window.WallpaperExporter.exportLoop({
        dataUrl: currentItem.dataUrl,
        settings: engine.settings,
        width,
        height,
        onCancelSignal: (fn) => { cancelExportFn = fn; },
        onProgress: (pct, phase) => {
          exportProgressFill.style.width = `${pct}%`;
          const nicePhase =
            phase === 'FALLING_IN' ? 'Balls falling from top' :
            phase === 'HOLDING' ? 'Holding completed image' :
            phase === 'DROPPING_OUT' ? 'Balls dropping out bottom' : 'Black loop frame';
          exportStatusText.textContent = `Recording ${pct}% — ${nicePhase}`;
        }
      });
      exportStatusText.textContent = `Saved ${result.width}×${result.height} .${result.ext} video loop!`;
    } catch (err) {
      if (err && err.message === 'Cancelled') {
        exportStatusText.textContent = 'Export cancelled.';
      } else {
        exportStatusText.textContent = err ? err.message : 'Export failed.';
      }
    } finally {
      isExporting = false;
      cancelExportFn = null;
      exportBtn.textContent = '⬇ Export 1 Full Loop Video';
      setTimeout(() => {
        if (!isExporting) {
          exportProgressWrap.style.display = 'none';
        }
      }, 3500);
      scheduleIdleHide();
    }
  });

  // Lively Wallpaper Native Property Listener
  window.livelyPropertyListener = function (name, val) {
    if (name === 'ballRadius') {
      engine.updateSettings({ ballRadius: parseFloat(val) }, true);
      syncUIFromSettings();
    } else if (name === 'spacing') {
      engine.updateSettings({ spacing: parseFloat(val) }, true);
      syncUIFromSettings();
    } else if (name === 'holdDuration') {
      engine.updateSettings({ holdDuration: parseFloat(val) }, false);
      syncUIFromSettings();
    } else if (name === 'fallSpeed') {
      engine.updateSettings({ fallSpeed: parseFloat(val) }, false);
      engine._prepareFallInTimings();
      syncUIFromSettings();
    } else if (name === 'invertImage') {
      engine.updateSettings({ invert: Boolean(val) }, true);
      syncUIFromSettings();
    } else if (name === 'presetIndex') {
      const idx = parseInt(val, 10) || 0;
      if (gallery[idx]) selectImage(gallery[idx].id, true);
    } else if (name === 'hideOverlay') {
      forceHideHud = Boolean(val);
      if (forceHideHud) hudRoot.classList.add('idle-hidden');
      else scheduleIdleHide();
    } else if (name === 'customImagePath' && val) {
      let normalized = val.replace(/\\/g, '/');
      if (!normalized.includes('/') && !normalized.startsWith('data:')) {
        normalized = 'images/' + normalized;
      }
      const url = normalized.match(/^[a-zA-Z]:\//) ? 'file:///' + normalized : normalized;
      engine.setImageFromDataUrl(url, true).catch(() => {});
    }
  };

  // Wallpaper Engine Native Property Listener
  window.wallpaperPropertyListener = {
    applyUserProperties: function (properties) {
      if (properties.hideui) {
        forceHideHud = Boolean(properties.hideui.value);
        if (forceHideHud) hudRoot.classList.add('idle-hidden');
        else scheduleIdleHide();
      }
      if (properties.ballradius) {
        engine.updateSettings({ ballRadius: parseFloat(properties.ballradius.value) }, true);
      }
      if (properties.spacing) {
        engine.updateSettings({ spacing: parseFloat(properties.spacing.value) }, true);
      }
      if (properties.holdduration) {
        engine.updateSettings({ holdDuration: parseFloat(properties.holdduration.value) }, false);
      }
      if (properties.fallspeed) {
        engine.updateSettings({ fallSpeed: parseFloat(properties.fallspeed.value) }, false);
        engine._prepareFallInTimings();
      }
      if (properties.invertimage) {
        engine.updateSettings({ invert: Boolean(properties.invertimage.value) }, true);
      }
      if (properties.customimage) {
        if (properties.customimage.value) {
          const fileUrl = 'file:///' + properties.customimage.value.replace(/\\/g, '/');
          engine.setImageFromDataUrl(fileUrl, true).catch(() => {});
        } else {
          selectImage(activeImageId, true);
        }
      }
      syncUIFromSettings();
    }
  };

  // Boot Application
  async function init() {
    customImages = await window.WallpaperStorage.getCustomImages();
    const saved = window.WallpaperStorage.loadSettings();

    if (saved) {
      if (saved.engineSettings) {
        engine.updateSettings(saved.engineSettings, false);
      }
      if (typeof saved.playlistMode === 'boolean') {
        playlistMode = saved.playlistMode;
      }
      if (saved.activeImageId) {
        activeImageId = saved.activeImageId;
      }
      if (saved.panelCollapsed) {
        controlPanel.classList.add('collapsed');
      }
    }

    syncUIFromSettings();
    renderGallery();
    await selectImage(activeImageId, true);
    engine.start();
    scheduleIdleHide();
  }

  init();
})();
