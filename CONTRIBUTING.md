# Contributing

Contributions, bug reports, and feature enhancements are welcome!

## Local Development Setup

### Web Engine (`HTML5 Canvas` + Vanilla JS)
No bundler or build step is required so the wallpaper remains directly loadable over `file://` inside **Wallpaper Engine** and **Lively Wallpaper**:
1. Open `index.html` in any modern Chromium/Firefox/Safari browser (or serve locally via `python -m http.server 8000`).
2. Keep all browser scripts compatible with `file://` (avoid ES module imports that trigger CORS errors in embedded desktop WebViews).

### Python AI Desktop Studio
```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python wallpaper_changer.pyw
```

## Verification Checklist Before Submitting a PR
1. **Run Python Unit Tests**:
   ```bash
   python -m unittest discover -s tests -v
   ```
2. **Check JS Syntax & Manifest JSON**:
   ```bash
   node --check engine.js
   node --check app.js
   node --check presets.js
   node --check exporter.js
   node --check storage.js
   ```
3. **Privacy & Repo Hygiene**:
   - Never commit personal photos, `.onnx` model weights, or `.mp4` / `.webm` video renders (covered by `.gitignore`).
