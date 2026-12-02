<div align="center">

# Falling White Dots — Live Wallpaper & AI Studio

**A 60 FPS particle-physics live wallpaper and AI human-matting desktop studio that reconstructs any portrait or artwork out of thousands of equal-sized `#FFFFFF` spheres on pitch-black `#000000`.**

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-ffffff?style=flat&logo=github)](https://rudrdevtiwari.github.io/falling-dots-wallpaper/)
[![Engine](https://img.shields.io/badge/Engine-HTML5_Canvas_60_FPS-f97316?style=flat&logo=html5&logoColor=white)](index.html)
[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat&logo=python&logoColor=white)](https://www.python.org/)
[![ONNX Runtime](https://img.shields.io/badge/AI_Matting-MODNet_ONNX-005CED?style=flat)](https://onnxruntime.ai/)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](LICENSE)

<br />

<img src="assets/demo-animation.gif" alt="Falling White Dots Live Animation Loop" width="760" />

<p>
  <a href="https://rudrdevtiwari.github.io/falling-dots-wallpaper/"><strong>🚀 Launch Interactive Web Demo</strong></a> •
  <a href="#architecture--algorithms"><strong>Architecture</strong></a> •
  <a href="#getting-started"><strong>Getting Started</strong></a> •
  <a href="#desktop-wallpaper-integration"><strong>Lively & Wallpaper Engine</strong></a>
</p>

</div>

---

## Overview

**Falling White Dots** transforms arbitrary photographs, portraits, and silhouettes into a continuous 4-stage kinetic particle loop on a pure `#000000` OLED-friendly canvas:

1. **Top-Down Rain Cascade** — Up to `15,000+` identical, subpixel anti-aliased white spheres (`#FFFFFF`) accelerate under time-scaled gravity and settle into stippled target coordinates with dampened bead restitution.
2. **Crisp Stipple Hold** — Holds the reconstructed image still (configurable `1s – 20s`, default `5.0s`) with preserved facial features, eyes, and tonal gradients using **zero** grayscale or size cheats—every dot has the exact same radius and pure white luminance.
3. **360° Radial Shatter Blast & Floor Bounce** — A radial shockwave erupts from the subject's centroid, shattering particles across all directions; spheres rebound off viewport boundaries, smack and bounce across the bottom floor, and pour off-screen.
4. **Pitch-Black Reset / Playlist Rotation** — Clears to `100%` `#000000` before cycling the same image or advancing to the next image in the user's gallery.

The project ships with **two complementary runtimes**:
- **Zero-Dependency HTML5 Canvas Engine (`index.html`)** — Runs natively in any modern browser, **Wallpaper Engine**, or **Lively Wallpaper**, complete with drag-and-drop image switching, `IndexedDB` persistence, real-time physics sliders, and an in-browser `MediaRecorder` (`MP4` / `WebM`) loop exporter.
- **Python AI Desktop Studio (`wallpaper_changer.pyw`)** — A dark-themed desktop application powered by **`MODNet` (`ONNX Runtime`)** that isolates *only human subjects* from cluttered indoor/outdoor photographs in `~0.2s` on CPU, auto-crops around detected people, hardware-encodes a `1920×1080 @ 60 FPS` H.264 `.mp4` via Windows Media Foundation, and hot-applies it to **Lively Wallpaper** in one click.

---

## Key Features

- **🧍 AI Human-Only Segmentation (`MODNet` ONNX)** — Automatically strips away complex rooms, streets, foliage, and crowds while preserving fine hair matting and auto-centering off-center subjects.
- **🎯 Serpentine Floyd–Steinberg Stippling** — Diffuses quantization error along alternating scanlines with deterministic 2D spatial hashing (`_hash2D`), eliminating directional worms and Moiré grid artifacts while keeping dark backgrounds (`lum < 0.05`) strictly dot-free.
- **⚡ 60–144 FPS Subpixel Sprite Blitting** — Pre-rasterizes supersampled circle kernels (`OffscreenCanvas` in JS; `4×4` subpixel stamp LUT in NumPy), rendering `15,000` moving spheres in `< 1.5 ms/frame`.
- **🎛️ Full Real-Time Customization** — Adjust **Falling Balls Speed (`0.2x` slow-motion – `3.0x` rapid)**, **Ball Size**, **Dot Spacing**, **Hold Duration**, **Contrast**, **Drop Pattern** (*Rain*, *Sand Fill*, *Wave*), and **Subject Capture Mode**.
- **🎬 Built-in Loop Video Exporter** — Export frame-clean single-cycle video loops at `1080p`, `1440p (2K)`, `2160p (4K)`, or `1080×1920` (vertical mobile lockscreen).

---

## Architecture & Algorithms

```mermaid
flowchart LR
    A["Input Photo / Preset"] --> B{"Subject Segmentation"}
    B -->|"AI Humans Mode"| C["MODNet ONNX Alpha Matte + Auto-Crop"]
    B -->|"Solid BG Mode"| D["Border Connected-Components Cutout"]
    C --> E["CLAHE Local Contrast + Unsharp Detail + Rim Lift"]
    D --> E
    E --> F["Serpentine Floyd–Steinberg Error Diffusion"]
    F --> G["Particle State Machine (60 FPS)"]
    G --> H["1. Fall In -> 2. Hold (5s) -> 3. 360° Blast & Floor Bounce -> 4. Black Loop"]
    H --> I["Live Canvas / Hardware H.264 MP4 / Lively IPC"]
```

### Engineering Highlights

| Subsystem | Implementation Detail |
| :--- | :--- |
| **Tonal Preservation** | Converts decontaminated foreground RGB to perceptual `CIE L*a*b*` lightness, blends `CLAHE` (`8×8` tiles) with an S-curve, unsharp-mask edge boost, and an inward distance-transform rim highlight so dark hair and clothing remain distinct against `#000000`. |
| **Time-Scaled Ballistics** | Scaling release delay by $1/s$, initial velocity by $s$, and gravitational acceleration by $s^2$ ensures invariant parabolic trajectories and bounce heights across all speed settings ($0.2\times \to 3.0\times$). |
| **Deterministic Jitter** | Integer bit-mixing hash (`Math.imul` / `PCG64`) anchors per-cell organic jitter so resizing viewports never causes dot-layout shimmer. |
| **Auto-Hiding Desktop HUD** | All floating controls fade to `opacity: 0; pointer-events: none` after `3.8s` of pointer inactivity so desktop wallpaper hosts remain completely unobstructed. |

---

## Getting Started

### 1. Instant Browser / Web Mode (No Installation Required)

Try the **[Live GitHub Pages Demo](https://rudrdevtiwari.github.io/falling-dots-wallpaper/)**, or clone the repository and open `index.html` directly (`file://` compatible—no local web server required):

```bash
git clone https://github.com/rudrdevtiwari/falling-dots-wallpaper.git
cd falling-dots-wallpaper
```

- Drag & drop **any image(s)** (`PNG`, `JPG`, `WebP`, `SVG`) anywhere onto the canvas, or click **+ Choose Image(s)**.
- Enable **Cycle All Images Each Loop** to rotate across your uploaded gallery on every black transition.

### 2. Windows AI Desktop Studio (Human-Only Cutout + 1-Click Apply)

Requires **Python 3.10+** on Windows:

```bash
pip install -r requirements.txt
python wallpaper_changer.pyw
```
*(Or simply double-click **`Choose Wallpaper Picture.bat`** on Windows. On first launch, the ~25 MB `MODNet` ONNX model downloads automatically into `models/`.)*

1. Click **📂 Choose Any Picture...** and select any portrait, group shot, or full-body photo.
2. Choose your **Subject Capture Mode**:
   - `🧍 Capture Humans Only (AI Cutout)` *(Default — isolates people & removes indoor/outdoor clutter)*
   - `🎨 Remove Solid/White BG` *(Best for logos, cars, icons, or studio illustrations)*
   - `🖼️ Keep Full Picture`
3. Tune **Falling Balls Speed (`0.2x – 3.0x`)**, **White Ball Size**, **Dot Spacing**, and **Hold Duration**.
4. Click **✨ Set as Live Desktop Wallpaper** — encodes a hardware-accelerated `1080p 60 FPS` H.264 `.mp4` and applies it directly to **Lively Wallpaper** over CLI IPC.

---

## Desktop Wallpaper Integration

### Wallpaper Engine
1. Open **Wallpaper Engine** → **Open Wallpaper** → **Open Offline Wallpaper**.
2. Select [`project.json`](project.json).
3. Customize **Custom Image**, **Falling Balls Speed**, **White Ball Size**, **Dot Spacing**, and **Hold Duration** directly inside Wallpaper Engine's right-hand properties drawer.

### Lively Wallpaper (Free & Open-Source on Windows)
- **Automatic (via Studio)**: Run `Choose Wallpaper Picture.bat` and click **Set as Live Desktop Wallpaper**.
- **Interactive Web Package**: Zip the repository files (or export a loop video) and drag into **Lively Wallpaper**. Native sliders and `folderDropdown` image selection are pre-wired via [`LivelyInfo.json`](LivelyInfo.json) and [`LivelyProperties.json`](LivelyProperties.json).

---

## Controls & Keyboard Shortcuts

| Key / Action | Behavior |
| :--- | :--- |
| `Drag & Drop Image` | Immediately stipples & starts loop with dropped image(s) |
| `H` | Toggle HUD & Customize drawer visibility |
| `R` / `Space` | Replay top-down drop animation immediately |
| `F` | Toggle fullscreen mode |
| `Mouse Idle (3.8s)` | Automatically hides all UI overlays for a pure black desktop |

---

## Project Structure

```text
falling-dots-wallpaper/
├── assets/
│   ├── demo-animation.gif         # Animated full-cycle physics showcase
│   └── demo-preview.png           # High-contrast stippled preview banner
├── tests/
│   └── test_stipple_engine.py     # Unit tests for background isolation, stippling & kernels
├── index.html                     # Entry point for Web, Lively & Wallpaper Engine
├── styles.css                     # Glassmorphic auto-hiding monochrome HUD styles
├── engine.js                      # Stippling & 4-stage particle physics state machine
├── presets.js                     # Procedural high-contrast vector/canvas artworks
├── storage.js                     # IndexedDB + localStorage persistence layer
├── exporter.js                    # 60 FPS MediaRecorder (MP4 / WebM) single-loop capture
├── app.js                         # UI controller, drag-and-drop & desktop host listeners
├── wallpaper_changer.pyw          # Desktop AI Studio (MODNet ONNX + H.264 encoder + Lively IPC)
├── Choose Wallpaper Picture.bat   # One-click Windows launcher for Desktop AI Studio
├── project.json                   # Wallpaper Engine manifest & user property schema
├── LivelyInfo.json                # Lively Wallpaper metadata manifest
├── LivelyProperties.json          # Lively Wallpaper native customization controls
├── requirements.txt               # Python runtime dependencies
├── CONTRIBUTING.md                # Development & testing guide
└── LICENSE                        # MIT License
```

---

## Running Tests Locally

```bash
# Run Python unit test suite
python -m unittest discover -s tests -v

# Validate JavaScript modules (requires Node.js)
node --check engine.js && node --check app.js && node --check presets.js
```

---

## License

Released under the [MIT License](LICENSE). Copyright © 2026 [Rudr Dev Tiwari](https://github.com/rudrdevtiwari).
