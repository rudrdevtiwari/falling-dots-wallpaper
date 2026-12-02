import base64
import glob
import os
import subprocess
import threading
import time
import tkinter as tk
from pathlib import Path
from tkinter import filedialog, messagebox, ttk

import cv2
import numpy as np
from PIL import Image, ImageOps, ImageTk

try:
    import onnxruntime as ort
except ImportError:
    ort = None

APP_DIR = Path(__file__).resolve().parent
MODNET_PATH = APP_DIR / "models" / "human_matting_modnet.onnx"
MODNET_URL = "https://huggingface.co/Xenova/modnet/resolve/main/onnx/model.onnx"
_ORT_SESSION = None


def get_human_seg_session():
    global _ORT_SESSION
    if _ORT_SESSION is not None:
        return _ORT_SESSION
    if ort is None:
        return None
    if not MODNET_PATH.exists():
        try:
            import urllib.request
            MODNET_PATH.parent.mkdir(parents=True, exist_ok=True)
            urllib.request.urlretrieve(MODNET_URL, str(MODNET_PATH))
        except Exception:
            return None
    if MODNET_PATH.exists():
        _ORT_SESSION = ort.InferenceSession(str(MODNET_PATH), providers=["CPUExecutionProvider"])
    return _ORT_SESSION


def segment_humans_only_matte(img_rgb):
    """Returns float32 [0..1] matte isolating ONLY human(s) in img_rgb using MODNet ONNX."""
    sess = get_human_seg_session()
    if sess is None:
        return None

    im_h, im_w = img_rgb.shape[:2]
    ref_size = 512
    if max(im_h, im_w) < ref_size or min(im_h, im_w) > ref_size:
        if im_w >= im_h:
            im_rh = ref_size
            im_rw = int(im_w / im_h * ref_size)
        else:
            im_rw = ref_size
            im_rh = int(im_h / im_w * ref_size)
    else:
        im_rh, im_rw = im_h, im_w

    im_rw = max(32, im_rw - (im_rw % 32))
    im_rh = max(32, im_rh - (im_rh % 32))

    im_resized = cv2.resize(img_rgb, (im_rw, im_rh), interpolation=cv2.INTER_AREA)
    im_norm = (im_resized.astype(np.float32) - 127.5) / 127.5
    inp_tensor = np.transpose(im_norm, (2, 0, 1))[None, :, :, :]

    matte = sess.run(None, {sess.get_inputs()[0].name: inp_tensor})[0][0, 0]
    matte_full = cv2.resize(matte, (im_w, im_h), interpolation=cv2.INTER_LINEAR)

    # Suppress tiny background ghosts (<0.12) and crisp up core (>0.88) while keeping soft hair transitions
    matte_clean = np.clip((matte_full - 0.12) / 0.78, 0.0, 1.0)

    # Keep only significant connected human regions (>0.4% of image area) to drop any stray background speck
    bin_mask = (matte_clean > 0.25).astype(np.uint8)
    num_l, labels, stats, _ = cv2.connectedComponentsWithStats(bin_mask, connectivity=8)
    min_area = max(64, int(im_h * im_w * 0.004))
    keep = np.zeros_like(bin_mask, dtype=np.float32)
    for lbl in range(1, num_l):
        if stats[lbl, cv2.CC_STAT_AREA] >= min_area:
            keep[labels == lbl] = 1.0
    if np.any(keep > 0):
        keep_dilated = cv2.dilate(keep, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)), iterations=1)
        matte_clean = matte_clean * keep_dilated

    return matte_clean


def find_lively_exe():
    try:
        out = subprocess.check_output(
            ['powershell', '-NoProfile', '-Command', '(Get-Process -Name "Lively" -ErrorAction SilentlyContinue | Select-Object -First 1).Path'],
            creationflags=subprocess.CREATE_NO_WINDOW,
            text=True,
            timeout=5
        ).strip()
        if out and os.path.exists(out):
            return out
    except Exception:
        pass

    candidates = [
        Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "Lively Wallpaper" / "Lively.exe",
        Path(os.environ.get("PROGRAMFILES", "")) / "Lively Wallpaper" / "Lively.exe",
    ]
    for c in candidates:
        if c.exists():
            return str(c)

    try:
        out = subprocess.check_output(
            [
                'powershell', '-NoProfile', '-Command',
                '$p = Get-AppxPackage -Name "*LivelyWallpaper*" | Select-Object -First 1; if ($p) { Join-Path $p.InstallLocation "Build\\Lively.exe" }'
            ],
            creationflags=subprocess.CREATE_NO_WINDOW,
            text=True,
            timeout=5
        ).strip()
        if out and os.path.exists(out):
            return out
    except Exception:
        pass

    return None


def prepare_subject_luminance(img_path_or_pil, capture_mode="humans", invert_tones=False):
    """
    capture_mode:
      - 'humans': AI Human-Only Segmentation (MODNet) + auto-crop around detected humans
      - 'solid_bg': Remove uniform white/solid background (great for logos/objects/cars)
      - 'full': Keep entire image
    """
    if isinstance(img_path_or_pil, (str, Path)):
        pil_src = ImageOps.exif_transpose(Image.open(img_path_or_pil)).convert("RGBA")
    else:
        pil_src = img_path_or_pil.convert("RGBA")

    max_side = 1280
    w, h = pil_src.size
    if w > max_side or h > max_side:
        scale = min(max_side / w, max_side / h)
        w, h = max(16, int(round(w * scale))), max(16, int(round(h * scale)))
        pil_src = pil_src.resize((w, h), Image.Resampling.LANCZOS)

    rgba_in = np.array(pil_src)
    img_rgb = rgba_in[:, :, :3]
    src_alpha = rgba_in[:, :, 3].astype(np.float32) / 255.0

    img_bgr = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2BGR)
    gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)

    alpha_f = src_alpha.copy()
    did_cutout = False

    if capture_mode == "humans":
        # If image already has transparent cutout (like portrait_cutout.png), combine with human seg or keep transparency
        if np.mean(src_alpha) < 0.85:
            alpha_f = src_alpha
            did_cutout = True
        else:
            human_matte = segment_humans_only_matte(img_rgb)
            if human_matte is not None and np.max(human_matte) > 0.35:
                alpha_f = human_matte * src_alpha
                did_cutout = True

                # Auto-crop around the detected human(s) so off-center or distant people frame nicely!
                ys, xs = np.where(alpha_f > 0.18)
                if len(xs) > 50 and len(ys) > 50:
                    x0, x1 = int(xs.min()), int(xs.max())
                    y0, y1 = int(ys.min()), int(ys.max())
                    bw, bh = x1 - x0 + 1, y1 - y0 + 1
                    pad_x = int(bw * 0.06)
                    pad_y_top = int(bh * 0.06)
                    # If human extends right to the bottom of the original photo, don't add bottom gap
                    pad_y_bot = 0 if y1 >= h - 4 else int(bh * 0.04)

                    cx0 = max(0, x0 - pad_x)
                    cx1 = min(w, x1 + pad_x)
                    cy0 = max(0, y0 - pad_y_top)
                    cy1 = min(h, y1 + pad_y_bot)

                    img_rgb = img_rgb[cy0:cy1, cx0:cx1]
                    alpha_f = alpha_f[cy0:cy1, cx0:cx1]
                    h, w = img_rgb.shape[:2]

    elif capture_mode == "solid_bg" and np.mean(src_alpha) > 0.96:
        patch_tl = img_rgb[:max(4, h // 40), :max(4, w // 40)].reshape(-1, 3).astype(np.float32)
        patch_tr = img_rgb[:max(4, h // 40), -max(4, w // 40):].reshape(-1, 3).astype(np.float32)
        corners = np.vstack([patch_tl, patch_tr])
        bg_color = np.median(corners, axis=0)
        corner_std = np.mean(np.std(corners, axis=0))

        if corner_std < 26.0:
            diff = np.linalg.norm(img_rgb.astype(np.float32) - bg_color[None, None, :], axis=2)
            max_ch = np.max(img_rgb, axis=2).astype(np.int16)
            min_ch = np.min(img_rgb, axis=2).astype(np.int16)
            is_white_bg = (np.mean(bg_color) > 228) & (gray >= 236) & ((max_ch - min_ch) <= 20)
            bg_cand = ((diff <= 28.0) | is_white_bg).astype(np.uint8)

            num_labels, labels = cv2.connectedComponents(bg_cand, connectivity=8)
            border_labels = set()
            border_labels.update(np.unique(labels[0, :]))
            border_labels.update(np.unique(labels[:int(h * 0.78), 0]))
            border_labels.update(np.unique(labels[:int(h * 0.78), w - 1]))
            border_labels.discard(0)

            bg_mask = np.isin(labels, list(border_labels)).astype(np.uint8) * 255
            if 0.03 < (np.count_nonzero(bg_mask) / float(w * h)) < 0.92:
                kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
                bg_mask_dilated = cv2.dilate(bg_mask, kernel, iterations=1)
                fg_alpha = cv2.GaussianBlur(255 - bg_mask_dilated, (3, 3), 0.8)
                alpha_f = fg_alpha.astype(np.float32) / 255.0
                did_cutout = True

    fg_alpha_u8 = np.clip(np.round(alpha_f * 255.0), 0, 255).astype(np.uint8)

    # Color decontamination on semi-transparent edges against bright backgrounds
    clean_rgb = img_rgb.astype(np.float32).copy()
    if did_cutout:
        # Estimate median outer background brightness around boundary to decontaminate light halos
        bg_zone = alpha_f < 0.05
        if np.any(bg_zone):
            bg_med = np.median(clean_rgb[bg_zone], axis=0)
            if np.mean(bg_med) > 170:
                edge_zone = (alpha_f > 0.08) & (alpha_f < 0.94)
                for c in range(3):
                    est = (clean_rgb[:, :, c] - (1.0 - alpha_f) * bg_med[c]) / np.maximum(alpha_f, 0.25)
                    clean_rgb[:, :, c] = np.where(edge_zone, np.clip(est, 0, 255), clean_rgb[:, :, c])

    # Perceptual lightness + CLAHE local contrast so facial details & clothing folds look sharp in white dots
    lab = cv2.cvtColor(clean_rgb.astype(np.uint8), cv2.COLOR_RGB2LAB)
    l_ch, _, _ = cv2.split(lab)
    if invert_tones:
        l_ch = 255 - l_ch

    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    l_clahe = clahe.apply(l_ch)
    l_blend = cv2.addWeighted(l_ch, 0.55, l_clahe, 0.45, 0).astype(np.float32) / 255.0

    l_scurve = np.clip((l_blend - 0.42) * 1.22 + 0.46, 0.0, 1.0)
    l_toned = 0.065 + np.power(l_scurve, 1.05) * 0.80

    blur_l = cv2.GaussianBlur(l_toned, (0, 0), 2.0)
    detail = (l_toned - blur_l) * 0.80

    # Delicate silhouette rim light so dark hair/shoulders stand out crisply on black
    rim = 0.0
    if did_cutout or np.mean(alpha_f) < 0.95:
        dist_in = cv2.distanceTransform((fg_alpha_u8 > 128).astype(np.uint8), cv2.DIST_L2, 5)
        rim = np.exp(-((dist_in - 1.6) ** 2) / 2.8) * (fg_alpha_u8 > 90).astype(np.float32) * 0.24

    final_lum = np.clip(l_toned + detail + rim, 0.0, 0.90)

    # Soft bottom fade if human torso is cut off at the bottom border
    if np.mean(alpha_f[-3:, int(w * 0.25):int(w * 0.75)]) > 0.45:
        y_coords = np.linspace(0, 1, h)[:, None]
        bottom_fade = np.clip((1.0 - y_coords) / 0.045, 0.0, 1.0)
        bottom_fade = bottom_fade * bottom_fade * (3 - 2 * bottom_fade)
        final_alpha = np.clip(alpha_f * bottom_fade, 0.0, 1.0)
    else:
        final_alpha = alpha_f

    lum_u8 = np.clip(np.round(final_lum * 255.0), 0, 255).astype(np.uint8)
    rgba_out = np.dstack([lum_u8, lum_u8, lum_u8, (final_alpha * 255.0).astype(np.uint8)])
    return Image.fromarray(rgba_out, mode="RGBA")


def compute_stipple_targets(pil_rgba, W, H, spacing, scale_ratio=0.88):
    cols = max(16, int(W // spacing))
    rows = max(16, int(H // spacing))
    offset_x = (W - cols * spacing) * 0.5
    offset_y = (H - rows * spacing) * 0.5

    iw, ih = pil_rgba.size
    fit = min((cols * scale_ratio) / iw, (rows * scale_ratio) / ih)
    p_w = max(8, int(round(iw * fit)))
    p_h = max(8, int(round(ih * fit)))
    resized = pil_rgba.resize((p_w, p_h), Image.Resampling.LANCZOS)

    bg_black = Image.new("RGBA", (cols, rows), (0, 0, 0, 255))
    paste_x = (cols - p_w) // 2
    paste_y = (rows - p_h) // 2 + int(rows * 0.02)
    bg_black.alpha_composite(resized, (paste_x, paste_y))

    arr = np.array(bg_black).astype(np.float32) / 255.0
    lum = np.where(arr[:, :, 0] < 0.05, 0.0, arr[:, :, 0])

    work = lum.copy()
    tx_list, ty_list = [], []
    rng = np.random.default_rng(42)

    for r in range(rows):
        c_iter = range(cols) if r % 2 == 0 else range(cols - 1, -1, -1)
        step_dir = 1 if r % 2 == 0 else -1
        for c in c_iter:
            if lum[r, c] == 0:
                work[r, c] = 0
                continue
            old_v = work[r, c]
            new_v = 1.0 if old_v >= 0.5 else 0.0
            work[r, c] = new_v
            err = old_v - new_v
            if new_v == 1.0:
                jx = (rng.random() - 0.5) * spacing * 0.28
                jy = (rng.random() - 0.5) * spacing * 0.28
                tx_list.append(offset_x + (c + 0.5) * spacing + jx)
                ty_list.append(offset_y + (r + 0.5) * spacing + jy)
            cn = c + step_dir
            cp = c - step_dir
            if 0 <= cn < cols and lum[r, cn] > 0:
                work[r, cn] += err * (7 / 16)
            if r + 1 < rows:
                if 0 <= cp < cols and lum[r + 1, cp] > 0:
                    work[r + 1, cp] += err * (3 / 16)
                if lum[r + 1, c] > 0:
                    work[r + 1, c] += err * (5 / 16)
                if 0 <= cn < cols and lum[r + 1, cn] > 0:
                    work[r + 1, cn] += err * (1 / 16)

    return np.array(tx_list, dtype=np.float32), np.array(ty_list, dtype=np.float32)


def build_subpixel_stamps(ball_r, sub=4):
    k = max(5, int(np.ceil(ball_r * 2 + 3)) | 1)
    half_k = k // 2
    stamps = {}
    yy, xx = np.mgrid[0:k, 0:k]
    for sy in range(sub):
        for sx in range(sub):
            cx_s = half_k + sx / sub
            cy_s = half_k + sy / sub
            cov = np.zeros((k, k), dtype=np.float32)
            for oy in np.linspace(-0.375, 0.375, 4):
                for ox in np.linspace(-0.375, 0.375, 4):
                    dist2 = (xx + ox - cx_s) ** 2 + (yy + oy - cy_s) ** 2
                    cov += (dist2 <= ball_r ** 2).astype(np.float32)
            stamps[(sx, sy)] = np.clip(np.round((cov / 16.0) * 255.0), 0, 255).astype(np.uint8)
    return stamps, k, half_k


def render_frame_fast(px, py, W, H, ball_r, stamps, k, half_k, sub=4, active_mask=None):
    pad = k
    buf = np.zeros((H + pad * 2, W + pad * 2), dtype=np.uint8)
    valid = (py >= -ball_r * 2) & (py <= H + ball_r * 2) & (px >= -ball_r * 2) & (px <= W + ball_r * 2)
    if active_mask is not None:
        valid = valid & active_mask
    vx_p = px[valid]
    vy_p = py[valid]

    ix = np.floor(vx_p).astype(np.int32)
    iy = np.floor(vy_p).astype(np.int32)
    fx = np.clip(((vx_p - ix) * sub).astype(np.int32), 0, sub - 1)
    fy = np.clip(((vy_p - iy) * sub).astype(np.int32), 0, sub - 1)

    for sy in range(sub):
        for sx in range(sub):
            mask = (fx == sx) & (fy == sy)
            if not np.any(mask):
                continue
            bx = ix[mask] + pad - half_k
            by = iy[mask] + pad - half_k
            st = stamps[(sx, sy)]
            for ky in range(k):
                for kx in range(k):
                    val = st[ky, kx]
                    if val == 0:
                        continue
                    np.maximum.at(buf, (by + ky, bx + kx), val)

    return cv2.cvtColor(buf[pad:pad + H, pad:pad + W], cv2.COLOR_GRAY2BGR)


def render_wallpaper_video_and_update(pil_processed, ball_r, spacing, hold_seconds, fall_speed=1.0, progress_cb=None):
    W, H = 1920, 1080
    FPS = 60
    DT = 1.0 / FPS
    fall_speed = max(0.2, min(3.5, float(fall_speed)))

    if progress_cb:
        progress_cb(12, "Mapping isolated human(s) into equal-sized white balls...")

    cutout_file = APP_DIR / "portrait_cutout.png"
    pil_processed.save(cutout_file, optimize=True)
    b64 = base64.b64encode(cutout_file.read_bytes()).decode("ascii")
    (APP_DIR / "user_image.js").write_text(
        f'// Updated by Wallpaper Studio\nwindow.DefaultUserPortrait = "data:image/png;base64,{b64}";\n',
        encoding="utf-8"
    )

    tx, ty = compute_stipple_targets(pil_processed, W, H, spacing)
    N = len(tx)
    if N == 0:
        raise RuntimeError("No human/foreground subject detected. Try switching Subject Mode to 'Full Picture' or 'Solid BG'.")

    stamps, k, half_k = build_subpixel_stamps(ball_r)
    rng = np.random.default_rng(42)
    rand_a = rng.random(N, dtype=np.float32)
    rand_b = rng.random(N, dtype=np.float32)
    rand_c = rng.random(N, dtype=np.float32)

    norm_y = np.clip(ty / H, 0.0, 1.0)
    in_delay = ((1.0 - norm_y) * 0.36 + rand_a * 0.64) * (1.85 / fall_speed)
    height_scale = H / 900.0
    gravity_in = 1480.0 * height_scale * (fall_speed ** 2)
    gravity_blast = 1720.0 * height_scale

    for old_f in glob.glob(str(APP_DIR / "custom-wallpaper-*.mp4")):
        try:
            os.remove(old_f)
        except OSError:
            pass

    stamp_id = int(time.time())
    out_mp4 = APP_DIR / f"custom-wallpaper-{stamp_id}.mp4"

    fourcc = cv2.VideoWriter_fourcc(*"H264")
    writer = cv2.VideoWriter(str(out_mp4), cv2.CAP_MSMF, fourcc, FPS, (W, H))
    if not writer.isOpened():
        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
        writer = cv2.VideoWriter(str(out_mp4), fourcc, FPS, (W, H))

    black_frame = np.zeros((H, W, 3), dtype=np.uint8)

    for _ in range(21):
        writer.write(black_frame)

    y = -(ball_r * 4 + 10) - rand_b * 36.0
    vy = (120.0 + rand_a * 90.0) * fall_speed
    bounces = np.zeros(N, dtype=np.int32)
    settled = np.zeros(N, dtype=bool)
    t = 0.0
    step_i = 0

    while not np.all(settled):
        t += DT
        step_i += 1
        active = (~settled) & (t >= in_delay)
        vy[active] += gravity_in * DT
        y[active] += vy[active] * DT

        hit = active & (y >= ty)
        can_bounce = hit & (bounces == 0) & (vy > 160.0 * fall_speed)
        y[can_bounce] = ty[can_bounce]
        vy[can_bounce] = -vy[can_bounce] * 0.18
        bounces[can_bounce] = 1

        lock = hit & (~can_bounce)
        y[lock] = ty[lock]
        vy[lock] = 0.0
        settled[lock] = True

        writer.write(render_frame_fast(tx, y, W, H, ball_r, stamps, k, half_k))
        if progress_cb and step_i % 15 == 0:
            pct = 15 + min(35, int((np.count_nonzero(settled) / N) * 35))
            progress_cb(pct, f"Rendering white balls dropping from top ({N:,} balls)...")

    if progress_cb:
        progress_cb(54, f"Encoding {hold_seconds:.1f}s image hold...")
    hold_frame = render_frame_fast(tx, ty, W, H, ball_r, stamps, k, half_k)
    cv2.imwrite(str(APP_DIR / "thumbnail.png"), hold_frame)
    for _ in range(int(round(hold_seconds * FPS))):
        writer.write(hold_frame)

    cx, cy = float(np.mean(tx)), float(np.mean(ty))
    dx, dy = tx - cx, ty - cy
    dist = np.hypot(dx, dy)
    max_d = max(1.0, float(np.max(dist)))

    blast_delay = (dist / max_d) * 0.055
    angles = np.where(dist > 2.0, np.arctan2(dy, dx), rand_c * (2.0 * np.pi)) + (rand_c - 0.5) * 0.42
    blast_mag = (760.0 + rand_a * 1300.0) * (0.45 + 0.55 * (dist / max_d)) * height_scale

    x = tx.copy()
    y = ty.copy()
    vx = np.cos(angles) * blast_mag
    vy = np.sin(angles) * blast_mag - (220.0 + rand_b * 320.0) * height_scale

    hit_bottom = np.zeros(N, dtype=bool)
    exited = np.zeros(N, dtype=bool)
    floor_y = H - ball_r * 2.0
    wall_margin = ball_r * 2.0
    bottom_limit = H + ball_r * 4.0 + 20.0
    drag_step = 0.86 ** DT
    t = 0.0
    step_b = 0

    while not np.all(exited):
        t += DT
        step_b += 1
        active = (~exited) & (t >= blast_delay)

        vx[active] *= drag_step
        vy[active] += gravity_blast * DT
        x[active] += vx[active] * DT
        y[active] += vy[active] * DT

        left_hit = active & (x < wall_margin)
        x[left_hit] = wall_margin
        vx[left_hit] = np.abs(vx[left_hit]) * 0.58

        right_hit = active & (x > W - wall_margin)
        x[right_hit] = W - wall_margin
        vx[right_hit] = -np.abs(vx[right_hit]) * 0.58

        top_hit = active & (y < wall_margin) & (vy < 0)
        y[top_hit] = wall_margin
        vy[top_hit] = np.abs(vy[top_hit]) * 0.45

        floor_hit = active & (~hit_bottom) & (y >= floor_y) & (vy > 0)
        y[floor_hit] = floor_y
        vy[floor_hit] = -np.maximum(150.0 * height_scale, np.abs(vy[floor_hit]) * (0.28 + rand_b[floor_hit] * 0.18))
        vx[floor_hit] *= 0.78
        hit_bottom[floor_hit] = True

        now_exited = active & hit_bottom & (~floor_hit) & (y > bottom_limit)
        exited[now_exited] = True

        writer.write(render_frame_fast(x, y, W, H, ball_r, stamps, k, half_k, active_mask=~exited))
        if progress_cb and step_b % 15 == 0:
            pct = 60 + min(30, int((np.count_nonzero(exited) / N) * 30))
            progress_cb(pct, "Rendering center blast & bottom bounce...")

    for _ in range(39):
        writer.write(black_frame)

    writer.release()

    try:
        idx_p = APP_DIR / "index.html"
        css_p = APP_DIR / "styles.css"
        if idx_p.exists() and css_p.exists():
            html = idx_p.read_text(encoding="utf-8")
            html = html.replace('<link rel="stylesheet" href="styles.css" />', f"<style>\n{css_p.read_text(encoding='utf-8')}\n</style>")
            for jn in ['user_image.js', 'presets.js', 'storage.js', 'engine.js', 'exporter.js', 'app.js']:
                jp = APP_DIR / jn
                if jp.exists():
                    html = html.replace(f'<script src="{jn}"></script>', f"<script>\n{jp.read_text(encoding='utf-8')}\n</script>")
            (APP_DIR / "wallpaper-standalone.html").write_text(html, encoding="utf-8")
    except Exception:
        pass

    if progress_cb:
        progress_cb(94, "Applying live wallpaper to Windows Desktop...")

    lively_exe = find_lively_exe()
    applied_live = False
    if lively_exe:
        try:
            subprocess.Popen([lively_exe, "setwp", "--file", str(out_mp4)], creationflags=subprocess.CREATE_NO_WINDOW)
            time.sleep(2.5)
            applied_live = True
        except Exception:
            pass

    if progress_cb:
        progress_cb(100, "Done! New human cutout is live on your desktop!")

    return out_mp4, applied_live


class WallpaperPictureSelectorApp:
    def __init__(self, root):
        self.root = root
        self.root.title("Falling White Balls Wallpaper — Choose Picture")
        self.root.geometry("880x660")
        self.root.minsize(820, 620)
        self.root.configure(bg="#09090b")

        self.selected_path = None
        self.processed_pil = None
        self.tk_preview = None
        self.is_rendering = False

        self.capture_mode_var = tk.StringVar(value="humans")
        self.invert_var = tk.BooleanVar(value=False)
        self.ball_r_var = tk.DoubleVar(value=1.45)
        self.spacing_var = tk.DoubleVar(value=3.8)
        self.fall_speed_var = tk.DoubleVar(value=1.0)
        self.hold_var = tk.DoubleVar(value=5.0)

        self._build_ui()
        default_cutout = APP_DIR / "portrait_cutout.png"
        if default_cutout.exists():
            self.selected_path = str(default_cutout)
            self._refresh_preview()

    def _build_ui(self):
        left = tk.Frame(self.root, bg="#000000", highlightbackground="#27272a", highlightthickness=1)
        left.pack(side=tk.LEFT, fill=tk.BOTH, expand=True, padx=(18, 10), pady=18)

        self.preview_label = tk.Label(
            left,
            bg="#000000",
            fg="#71717a",
            text="Choose any picture — AI captures\nonly the human(s) on pure black",
            font=("Segoe UI", 11)
        )
        self.preview_label.pack(fill=tk.BOTH, expand=True, padx=6, pady=6)

        right = tk.Frame(self.root, bg="#09090b", width=325)
        right.pack(side=tk.RIGHT, fill=tk.Y, padx=(8, 18), pady=16)
        right.pack_propagate(False)

        # Pack bottom action bar first so it is never clipped on high-DPI screens
        bottom_box = tk.Frame(right, bg="#09090b")
        bottom_box.pack(side=tk.BOTTOM, fill=tk.X, pady=(6, 0))

        self.status_lbl = tk.Label(
            bottom_box, text="Ready", bg="#09090b", fg="#a1a1aa",
            font=("Segoe UI", 8), anchor="w", wraplength=310, justify="left"
        )
        self.status_lbl.pack(fill=tk.X, pady=(0, 4))

        style = ttk.Style()
        style.theme_use("default")
        style.configure("White.Horizontal.TProgressbar", troughcolor="#18181b", background="#ffffff", bordercolor="#18181b", lightcolor="#ffffff", darkcolor="#ffffff")
        self.progress = ttk.Progressbar(bottom_box, style="White.Horizontal.TProgressbar", orient=tk.HORIZONTAL, mode="determinate")
        self.progress.pack(fill=tk.X, pady=(0, 8))

        self.apply_btn = tk.Button(
            bottom_box,
            text="✨  Set as Live Desktop Wallpaper",
            command=self.apply_wallpaper,
            bg="#2563eb",
            fg="#ffffff",
            activebackground="#1d4ed8",
            activeforeground="#ffffff",
            font=("Segoe UI Semibold", 11),
            relief=tk.FLAT,
            pady=10,
            cursor="hand2"
        )
        self.apply_btn.pack(fill=tk.X)

        tk.Label(
            right, text="Wallpaper Studio", bg="#09090b", fg="#ffffff",
            font=("Segoe UI Semibold", 16), anchor="w"
        ).pack(fill=tk.X, pady=(0, 2))

        tk.Label(
            right, text="AI automatically isolates ONLY humans from any indoor or outdoor photo!",
            bg="#09090b", fg="#a1a1aa", font=("Segoe UI", 9), wraplength=310, justify="left", anchor="w"
        ).pack(fill=tk.X, pady=(0, 10))

        self.choose_btn = tk.Button(
            right,
            text="📂  Choose Any Picture...",
            command=self.choose_picture,
            bg="#ffffff",
            fg="#000000",
            activebackground="#e4e4e7",
            activeforeground="#000000",
            font=("Segoe UI Semibold", 11),
            relief=tk.FLAT,
            pady=8,
            cursor="hand2"
        )
        self.choose_btn.pack(fill=tk.X, pady=(0, 4))

        self.file_name_lbl = tk.Label(
            right, text="Current: Active Wallpaper Portrait", bg="#09090b", fg="#71717a",
            font=("Segoe UI", 8), anchor="w"
        )
        self.file_name_lbl.pack(fill=tk.X, pady=(0, 8))

        # Subject Capture Mode Radio Group
        tk.Label(
            right, text="SUBJECT CAPTURE MODE", bg="#09090b", fg="#a1a1aa",
            font=("Segoe UI Semibold", 8), anchor="w"
        ).pack(fill=tk.X, pady=(0, 2))

        rb_style = dict(
            bg="#09090b", fg="#e4e4e7", selectcolor="#18181b",
            activebackground="#09090b", activeforeground="#ffffff",
            font=("Segoe UI", 9), anchor="w", cursor="hand2"
        )
        tk.Radiobutton(
            right, text="🧍 Capture Humans Only (AI Cutout)",
            variable=self.capture_mode_var, value="humans", command=self._refresh_preview, **rb_style
        ).pack(fill=tk.X)
        tk.Radiobutton(
            right, text="🎨 Remove Solid/White BG (Logos/Objects)",
            variable=self.capture_mode_var, value="solid_bg", command=self._refresh_preview, **rb_style
        ).pack(fill=tk.X)
        tk.Radiobutton(
            right, text="🖼️ Keep Full Picture",
            variable=self.capture_mode_var, value="full", command=self._refresh_preview, **rb_style
        ).pack(fill=tk.X, pady=(0, 4))

        tk.Checkbutton(
            right, text="Invert tones (negative)",
            variable=self.invert_var, command=self._refresh_preview,
            bg="#09090b", fg="#a1a1aa", selectcolor="#18181b",
            activebackground="#09090b", activeforeground="#ffffff",
            font=("Segoe UI", 8), anchor="w", cursor="hand2"
        ).pack(fill=tk.X, pady=(0, 6))

        self._make_slider(right, "Falling Balls Speed (0.2x slow – 3.0x fast)", self.fall_speed_var, 0.2, 3.0, 0.1, redraw=False)
        self._make_slider(right, "White Ball Size (px)", self.ball_r_var, 1.0, 3.2, 0.1)
        self._make_slider(right, "Dot Spacing (lower = more detail)", self.spacing_var, 2.8, 9.0, 0.2)
        self._make_slider(right, "Hold Completed Image (seconds)", self.hold_var, 1.0, 15.0, 0.5, redraw=False)

    def _make_slider(self, parent, title, var, mn, mx, res, redraw=True):
        row = tk.Frame(parent, bg="#09090b")
        row.pack(fill=tk.X, pady=(0, 5))
        tk.Label(row, text=title, bg="#09090b", fg="#d4d4d8", font=("Segoe UI", 8), anchor="w").pack(fill=tk.X)
        s = tk.Scale(
            row, variable=var, from_=mn, to=mx, resolution=res,
            orient=tk.HORIZONTAL, bg="#09090b", fg="#ffffff",
            highlightthickness=0, troughcolor="#27272a", activebackground="#ffffff",
            font=("Segoe UI", 8),
            command=(lambda _v: self._schedule_preview()) if redraw else None
        )
        s.pack(fill=tk.X)

    def _schedule_preview(self):
        if hasattr(self, "_after_id") and self._after_id:
            self.root.after_cancel(self._after_id)
        self._after_id = self.root.after(180, self._refresh_preview)

    def choose_picture(self):
        if self.is_rendering:
            return
        path = filedialog.askopenfilename(
            title="Select Picture for Falling White Balls Wallpaper",
            filetypes=[("Image Files", "*.png *.jpg *.jpeg *.webp *.bmp"), ("All Files", "*.*")]
        )
        if not path:
            return
        self.selected_path = path
        name = os.path.basename(path)
        self.file_name_lbl.config(text=f"Selected: {name[:38]}")
        self._refresh_preview()

    def _refresh_preview(self):
        if not self.selected_path or not os.path.exists(self.selected_path):
            return
        try:
            self.status_lbl.config(text="Isolating human(s) & building preview...")
            self.root.update_idletasks()
            self.processed_pil = prepare_subject_luminance(
                self.selected_path,
                capture_mode=self.capture_mode_var.get(),
                invert_tones=self.invert_var.get()
            )
            pw, ph = 960, 540
            scale_f = ph / 1080.0
            r_prev = max(0.7, self.ball_r_var.get() * scale_f)
            sp_prev = max(1.6, self.spacing_var.get() * scale_f)
            tx, ty = compute_stipple_targets(self.processed_pil, pw, ph, sp_prev)
            stamps, k, hk = build_subpixel_stamps(r_prev)
            bgr = render_frame_fast(tx, ty, pw, ph, r_prev, stamps, k, hk)
            rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
            pil_prev = Image.fromarray(rgb)

            lw = max(440, self.preview_label.winfo_width() - 12)
            lh = max(280, self.preview_label.winfo_height() - 12)
            fit = min(lw / pw, lh / ph)
            disp = pil_prev.resize((int(pw * fit), int(ph * fit)), Image.Resampling.LANCZOS)
            self.tk_preview = ImageTk.PhotoImage(disp)
            self.preview_label.config(image=self.tk_preview, text="")
            self.status_lbl.config(text=f"Human cutout ready — ~{len(tx)*4:,} white balls at 1080p")
        except Exception as e:
            self.status_lbl.config(text=f"Preview error: {e}")

    def apply_wallpaper(self):
        if self.is_rendering or not self.processed_pil:
            return
        self.is_rendering = True
        self.apply_btn.config(state=tk.DISABLED, text="⏳  Generating & Applying...")
        self.choose_btn.config(state=tk.DISABLED)
        self.progress["value"] = 5

        ball_r = float(self.ball_r_var.get())
        spacing = float(self.spacing_var.get())
        fall_spd = float(self.fall_speed_var.get())
        hold_s = float(self.hold_var.get())
        pil_copy = self.processed_pil.copy()

        def update_prog(pct, msg):
            self.root.after(0, lambda: (self.progress.configure(value=pct), self.status_lbl.configure(text=msg)))

        def worker():
            try:
                out_mp4, applied = render_wallpaper_video_and_update(
                    pil_copy, ball_r, spacing, hold_s, fall_speed=fall_spd, progress_cb=update_prog
                )
                def on_done():
                    self.is_rendering = False
                    self.apply_btn.config(state=tk.NORMAL, text="✨  Set as Live Desktop Wallpaper")
                    self.choose_btn.config(state=tk.NORMAL)
                    if applied:
                        messagebox.showinfo(
                            "Wallpaper Updated!",
                            "Your new human-cutout wallpaper is now live on your desktop!\n\nPress Win + D to watch it!"
                        )
                    else:
                        messagebox.showinfo(
                            "Video Saved!",
                            f"Saved new wallpaper video to:\n{out_mp4}"
                        )
                self.root.after(0, on_done)
            except Exception as err:
                def on_err():
                    self.is_rendering = False
                    self.apply_btn.config(state=tk.NORMAL, text="✨  Set as Live Desktop Wallpaper")
                    self.choose_btn.config(state=tk.NORMAL)
                    self.status_lbl.config(text=f"Error: {err}")
                    messagebox.showerror("Error", str(err))
                self.root.after(0, on_err)

        threading.Thread(target=worker, daemon=True).start()


if __name__ == "__main__":
    root = tk.Tk()
    app = WallpaperPictureSelectorApp(root)
    root.mainloop()
