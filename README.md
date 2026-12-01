# Falling White Dots Live Wallpaper

An interactive **HTML5 Canvas Live Wallpaper** + **Python AI Desktop Studio** where thousands of equal-sized solid white balls drop from the top onto a pure `#000000` black screen to recreate any person or image, hold for **5 seconds**, and then **shatter outward in a 360° center blast**, bounce off the bottom floor, and drop out to black in a seamless loop.

![Demo Preview](assets/demo-preview.png)

## Highlights
- **🧍 AI Human-Only Cutout (`MODNet` ONNX)**: Pick *any* indoor, outdoor, or crowded photo in **Wallpaper Studio** — AI automatically isolates **only the human(s)** (including fine hair details), strips the background to pure black, and auto-centers them!
- **💥 4-Stage Physics Loop**:
  1. **Drop from Top**: Thousands of tiny equal-sized `#ffffff` white balls rain down and settle with a subtle bead bounce.
  2. **5-Second Hold**: Displays the crisp stippled portrait/artwork (Floyd–Steinberg error diffusion).
  3. **360° Center Shatter Blast & Floor Bounce**: An explosive radial shockwave shatters all balls outward across the screen; gravity pulls them down to smack & bounce off the bottom edge before dropping off-screen.
  4. **Pure Black Loop**: Resets cleanly on pitch black (or cycles through multiple uploaded images).
- **🖥️ Works Everywhere on Windows**:
  - **One-Click Desktop Picture Selector (`Choose Wallpaper Picture.bat`)**: Pick any image, preview the white-ball stippling live, render a hardware-encoded `1080p 60 FPS` H.264 `.mp4`, and auto-apply directly to **Lively Wallpaper**.
  - **Interactive Web Mode (`index.html`)**: Drag-and-drop images in any browser, tweak ball size/density/speed live, export `.mp4`/`.webm` video loops (`1080p`, `2K`, `4K`, or `1080×1920` phone lockscreen), or load directly in **Wallpaper Engine** (`project.json`) & **Lively Wallpaper** (`LivelyInfo.json`).

---

## Quick Start

### Option A: Interactive Web Wallpaper (Zero Install)
Open `index.html` in Chrome, Edge, **Wallpaper Engine** (*Open Offline Wallpaper → `project.json`*), or **Lively Wallpaper**:
- Click **+ Choose Image(s)** or drag & drop any image onto the screen.
- Press `H` to toggle the UI, `R` / `Space` to replay, `F` for fullscreen.
- Use **⬇ Export 1 Full Loop Video** to download a ready-to-use video wallpaper.

### Option B: Desktop AI Studio (Human-Only Cutout + Auto-Apply to Lively)
1. Install Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
2. Run **`Choose Wallpaper Picture.bat`** (or `python wallpaper_changer.pyw`).
   *(On first run, the lightweight ~25 MB `MODNet` ONNX human-matting model downloads automatically into `models/`.)*
3. Click **📂 Choose Any Picture...**, adjust sliders if desired, and click **✨ Set as Live Desktop Wallpaper**.

---

## Project Structure
- `index.html`, `styles.css`, `engine.js`, `app.js`, `presets.js`, `storage.js`, `exporter.js` — Zero-dependency HTML5 Canvas physics & stippling live wallpaper + browser video recorder
- `wallpaper_changer.pyw` & `Choose Wallpaper Picture.bat` — Desktop GUI studio with AI human-only segmentation (`MODNet`) & 60 FPS H.264 renderer
- `project.json` — Native **Wallpaper Engine** configuration
- `LivelyInfo.json` & `LivelyProperties.json` — Native **Lively Wallpaper** configuration
