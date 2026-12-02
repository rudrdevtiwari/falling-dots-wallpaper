import importlib.util
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

ROOT_DIR = Path(__file__).resolve().parent.parent


def load_studio_module():
    spec = importlib.util.spec_from_file_location("wallpaper_changer", ROOT_DIR / "wallpaper_changer.pyw")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class TestStippleAndPhysicsEngine(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.studio = load_studio_module()

    def test_solid_background_removal_isolates_foreground(self):
        # Synthetic dark circle subject on pure white studio backdrop
        w, h = 320, 320
        yy, xx = np.mgrid[0:h, 0:w]
        rgb = np.full((h, w, 3), 255, dtype=np.uint8)
        subject_mask = np.hypot(xx - 160, yy - 160) <= 75
        rgb[subject_mask] = [70, 95, 160]

        pil_in = Image.fromarray(rgb, mode="RGB")
        out_rgba = self.studio.prepare_subject_luminance(pil_in, capture_mode="solid_bg")
        arr = np.array(out_rgba)

        # Top-left corner must be completely transparent (alpha == 0)
        self.assertEqual(int(arr[5, 5, 3]), 0)
        # Center of foreground circle must remain opaque
        self.assertGreater(int(arr[160, 160, 3]), 240)

    def test_serpentine_floyd_steinberg_bounds_and_black_silence(self):
        # Pitch-black input must produce strictly zero white dots
        black_img = Image.new("RGBA", (200, 200), (0, 0, 0, 255))
        tx_empty, ty_empty = self.studio.compute_stipple_targets(black_img, 640, 360, spacing=4.0)
        self.assertEqual(len(tx_empty), 0)
        self.assertEqual(len(ty_empty), 0)

        # Bright central disc must generate in-bounds coordinates
        disc = np.zeros((200, 200, 4), dtype=np.uint8)
        yy, xx = np.mgrid[0:200, 0:200]
        inside = np.hypot(xx - 100, yy - 100) <= 50
        disc[inside] = [210, 210, 210, 255]
        tx, ty = self.studio.compute_stipple_targets(Image.fromarray(disc, mode="RGBA"), 640, 360, spacing=4.0)

        self.assertGreater(len(tx), 200)
        self.assertTrue(np.all((tx >= 0) & (tx <= 640)))
        self.assertTrue(np.all((ty >= 0) & (ty <= 360)))

    def test_subpixel_stamps_and_fast_frame_renderer(self):
        stamps, k, half_k = self.studio.build_subpixel_stamps(ball_r=1.5, sub=4)
        self.assertEqual(len(stamps), 16)
        # Centered (0, 0) subpixel stamp must peak at 255 in the center pixel
        self.assertEqual(int(stamps[(0, 0)][half_k, half_k]), 255)

        px = np.array([100.25, 200.5, 300.75], dtype=np.float32)
        py = np.array([80.0, 120.5, 160.25], dtype=np.float32)
        frame = self.studio.render_frame_fast(px, py, 400, 240, 1.5, stamps, k, half_k)
        self.assertEqual(frame.shape, (240, 400, 3))
        self.assertEqual(frame.dtype, np.uint8)
        self.assertEqual(int(frame[80, 100, 0]), 255)
        self.assertEqual(int(frame[0, 0, 0]), 0)


if __name__ == "__main__":
    unittest.main()
