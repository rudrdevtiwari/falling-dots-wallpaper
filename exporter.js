// Seamless 1-Cycle Video Loop Exporter (MP4 / WebM at 60 FPS)

window.WallpaperExporter = (function () {
  function pickMimeType() {
    const candidates = [
      { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
      { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
      { mime: 'video/mp4', ext: 'mp4' },
      { mime: 'video/webm;codecs=vp9', ext: 'webm' },
      { mime: 'video/webm;codecs=vp8', ext: 'webm' },
      { mime: 'video/webm', ext: 'webm' }
    ];
    for (const c of candidates) {
      if (window.MediaRecorder && MediaRecorder.isTypeSupported(c.mime)) {
        return c;
      }
    }
    return { mime: '', ext: 'webm' };
  }

  function exportLoop({ dataUrl, settings, width = 1920, height = 1080, onProgress, onCancelSignal }) {
    return new Promise(async (resolve, reject) => {
      if (!window.MediaRecorder) {
        reject(new Error('Video recording (MediaRecorder) is not supported in this browser. Open index.html in Chrome or Edge to export video.'));
        return;
      }

      const offCanvas = document.createElement('canvas');
      let finished = false;
      let rafId = null;

      const exportEngine = new window.FallingDotsEngine(offCanvas, {
        onCycleComplete: () => {
          // Stop recording right at the end of BLACK_PAUSE so the video starts & ends on pure black!
          finished = true;
          return true;
        }
      });

      // Scale ballRadius & spacing proportionally relative to current window height so 4K/1080p matches visual density
      const scaleFactor = height / Math.max(400, window.innerHeight);
      const scaledSettings = Object.assign({}, settings, {
        ballRadius: +(settings.ballRadius * scaleFactor).toFixed(2),
        spacing: +(settings.spacing * scaleFactor).toFixed(2)
      });

      exportEngine.resize(width, height, 1);
      exportEngine.updateSettings(scaledSettings, false);

      try {
        await exportEngine.setImageFromDataUrl(dataUrl, false);
      } catch (err) {
        reject(err);
        return;
      }

      exportEngine.restartCycle(true); // Start with pure BLACK_INTRO -> FALLING_IN -> HOLDING -> DROPPING_OUT -> BLACK_PAUSE
      exportEngine.render();

      const format = pickMimeType();
      const stream = offCanvas.captureStream(60);
      const bitrate = width >= 3840 ? 45_000_000 : width >= 2560 ? 28_000_000 : 18_000_000;

      let recorder;
      try {
        recorder = format.mime
          ? new MediaRecorder(stream, { mimeType: format.mime, videoBitsPerSecond: bitrate })
          : new MediaRecorder(stream, { videoBitsPerSecond: bitrate });
      } catch (e) {
        recorder = new MediaRecorder(stream);
      }

      const chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      recorder.onerror = (e) => {
        if (rafId) cancelAnimationFrame(rafId);
        reject(e.error || new Error('Recording failed'));
      };

      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: format.mime || 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `falling-dots-wallpaper-${width}x${height}.${format.ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 15000);
        resolve({ ext: format.ext, width, height });
      };

      if (onCancelSignal) {
        onCancelSignal(() => {
          finished = true;
          if (rafId) cancelAnimationFrame(rafId);
          if (recorder.state !== 'inactive') {
            recorder.onstop = null;
            recorder.stop();
          }
          reject(new Error('Cancelled'));
        });
      }

      recorder.start(200);

      let lastNow = performance.now();
      const approxTotal = 0.35 + (2.6 / settings.fallSpeed) + settings.holdDuration + (2.0 / settings.fallSpeed) + settings.blackPause;
      let totalElapsed = 0;

      const stepFrame = (now) => {
        if (finished) {
          if (recorder.state !== 'inactive') recorder.stop();
          return;
        }
        const dt = Math.min(0.033, Math.max(0.004, (now - lastNow) / 1000));
        lastNow = now;
        totalElapsed += dt;

        exportEngine.step(dt);
        exportEngine.render();

        if (onProgress) {
          const pct = Math.min(99, Math.round((totalElapsed / approxTotal) * 100));
          onProgress(pct, exportEngine.phase);
        }

        if (finished) {
          if (onProgress) onProgress(100, 'COMPLETE');
          if (recorder.state !== 'inactive') recorder.stop();
          return;
        }
        rafId = requestAnimationFrame(stepFrame);
      };

      rafId = requestAnimationFrame(stepFrame);
    });
  }

  return { exportLoop, pickMimeType };
})();
