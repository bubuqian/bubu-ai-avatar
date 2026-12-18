"""No-GPU checks for static compositing and the original-alpha path."""

import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image, ImageChops, ImageDraw, ImageOps, ImageStat
from matte import SIZE, compose, load_rgba
from desk_foreground import (_desk_mask, _detector, _face, _source_framing,
                             composite, fit_scene, SCENE_FOCUS)


def synthetic():
    im = Image.new("RGBA", (800, 1100), (9, 8, 7, 0))
    draw = ImageDraw.Draw(im)
    draw.rectangle((150, 125, 649, 1099), fill=(64, 96, 120, 255))
    draw.line((151, 125, 648, 125), fill=(12, 15, 20, 64))
    return im


def rim_portrait():
    # A narrow head with a white-contaminated, translucent fringe. Wider
    # shoulders leave some of the original white matte on either side.
    im = Image.new("RGBA", (200, 224), (255, 255, 255, 0))
    draw = ImageDraw.Draw(im)
    draw.rectangle((55, 16, 144, 105), fill=(182, 182, 182, 112))
    draw.rectangle((56, 16, 143, 105), fill=(88, 88, 88, 255))
    draw.rectangle((36, 106, 163, 223), fill=(88, 88, 88, 255))
    draw.ellipse((81, 38, 118, 79), fill=(202, 141, 106, 255))
    draw.line((89, 52, 93, 52), fill=(33, 26, 25, 255))
    return im


class MatteTests(unittest.TestCase):
    def test_native_plates_all_builtin_scenes_and_ratios(self):
        # A consistent face box across installations, even without OpenCV.
        person = Image.new("RGBA", (680, 1000), (12, 34, 56, 255))
        opts = dict(zoom=100, headroom=.082, maxHeadroom=.174, scaleTolerance=1.055,
                    headWidth={"native": .181}, nativeHeadWidth={"16:9": .145, "9:16": .38})
        assets = Path(__file__).parent / "dist" / "backdrops"
        self.assertEqual(set(SCENE_FOCUS), {"desk", "reading", "creator", "study", "tech", "news"})
        for name in SCENE_FOCUS:
            desk = name if name in ("desk", "reading", "creator") else None
            rig = dict(edge=.948 if name == "desk" else .897, micGap=.53, micDrop=.36)
            for aspect, size, target in [("16:9", (1536, 864), "lecture"),
                                         ("9:16", (864, 1536), "portrait"),
                                         ("4:3", (1536, 1152), "native")]:
                with self.subTest(name=name, aspect=aspect), patch("desk_foreground._detector",
                        return_value=([(215, 60, 250, 250)], "test")):
                    img, stats = compose(person, assets / (name+".webp"), "studio", "half",
                        "center", desk, rig, delivery=dict(opts, aspect=aspect, target=target, backdropId=name))
                    self.assertEqual(img.size, size)
                    self.assertEqual(stats["edgeBlend"], "natural-v1")
                    self.assertLessEqual(stats["scale"], 1.)
                    mx, my = stats["mouthEstimate"]
                    self.assertEqual(mx, size[0]//2)
                    self.assertEqual(img.getpixel((mx, my)), (12, 34, 56))
                    self.assertNotIn("propOmitted", stats)
                    if desk == "creator":
                        self.assertLess(stats["micTip"][0], mx-100)
                    if desk in ("desk", "reading"):
                        self.assertTrue(my < stats["deskLine"] < size[1])
                    if aspect == "16:9":
                        # No extra 4:3 lecture crop reserve above the head.
                        self.assertLess(stats["headTop"], .12)

    def test_desk_mask_tracks_background_crop(self):
        for name, rear in (("desk", .948), ("reading", .897)):
            scene = Image.new("RGB", (1448, 1086))
            original = _desk_mask(scene.size, name, rear)
            for canvas in ((1536, 864), (864, 1536)):
                with self.subTest(scene=name, canvas=canvas):
                    _, view = fit_scene(scene, canvas, name)
                    mask = _desk_mask(canvas, name, rear, view)
                    expected = ImageOps.fit(original, canvas, centering=SCENE_FOCUS[name],
                                            method=Image.Resampling.LANCZOS)
                    mismatch = ImageStat.Stat(ImageChops.difference(mask, expected)).mean[0]
                    self.assertLess(mismatch, .5)

    def test_mobile_does_not_crop_head_or_paste_mic_across_a_close_face(self):
        person = Image.new("RGBA", (1400, 1540), (43, 65, 87, 255))
        opts = dict(zoom=115, headroom=.082, maxHeadroom=.174, scaleTolerance=1.055,
                    nativeHeadWidth={"9:16": .38}, aspect="9:16", target="portrait")
        rig = dict(headWidth=.241, headroom=.062, minHeadroom=.043, maxHeadroom=.18,
                   zoom={"close":1.12}, micGap=.53, micDrop=.36)
        for shot in ("half", "close"):
            with self.subTest(shot=shot), patch("desk_foreground._detector",
                    return_value=([(40, 60, 748, 748)], "test")):
                base = Image.new("RGBA", (864, 1536))
                img, stats = composite(base, person, (0, 0, *person.size), "creator", rig,
                                       shot, .38, delivery=opts, blend_edges=False)
                self.assertEqual(stats["sourceFraming"], "head")
                self.assertEqual(stats["propOmitted"], "microphone")
                self.assertNotIn("micTip", stats)
                self.assertEqual(img.getpixel((0, 1500)), (0, 0, 0))
                self.assertEqual(img.getpixel((863, 1500)), (0, 0, 0))
                self.assertEqual(img.getpixel((432, 1535)), (43, 65, 87))

    def test_full_bleed_upload_and_legacy_parity(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "wide.png"
            scene = Image.new("RGB", (1536, 864), (39, 55, 66))
            scene.paste((220, 36, 51), (0, 0, 80, 864))
            scene.paste((18, 57, 230), (1456, 0, 1536, 864))
            scene.save(path)
            fg = synthetic()
            native, _ = compose(fg, path, "studio", "medium", "center",
                                delivery=dict(zoom=100, aspect="16:9"))
            for x in (0, 1535):
                self.assertEqual(native.getpixel((x, 432)), scene.getpixel((x, 432)))
            legacy, _ = compose(fg, path, "studio", "medium", "center")
            explicit, _ = compose(fg, path, "studio", "medium", "center",
                                  delivery=dict(zoom=100, aspect="4:3"))
            self.assertEqual(legacy.size, SIZE)
            self.assertEqual(legacy.tobytes(), explicit.tobytes())
            with self.assertRaisesRegex(ValueError, "Unsupported portrait"):
                compose(fg, path, "studio", "medium", "center", delivery={"aspect": "5:4"})

    def test_framing_is_a_hint_based_on_visible_source(self):
        bounds = (0, 0, 660, 1000)
        for method in ("face", "silhouette"):
            self.assertEqual(_source_framing(bounds, 670, 580, method), "head")
            self.assertEqual(_source_framing(bounds, 450, 395, method), "bust")
            self.assertEqual(_source_framing(bounds, 310, 240, method), "waist")
            self.assertEqual(_source_framing(bounds, 380, 321, method), "unknown")
        self.assertEqual(_source_framing(bounds, 200, 230, "bounds"), "unknown")

    def test_half_handles_close_and_tiny_crops_without_fabricating_torso(self):
        opts = dict(zoom=115, target="lecture", lectureRoom=.225, maxLectureRoom=.277,
                    headWidth={"lecture": .162}, scaleTolerance=1.055)
        rgb = (112, 128, 144)
        for width, side, detected, framing in [(1, 1, [], "unknown"), (136, 156, [], "unknown"),
                (740, 760, [(120, 125, 500, 500)], "head"), (245, 180, [], "unknown")]:
            fg = Image.new("RGBA", (width, side), rgb+(255,))
            for desk in (None, "creator", "desk", "reading"):
                with self.subTest(width=width, desk=desk), patch("desk_foreground._detector", return_value=(detected, "test")):
                    rig = dict(edge=.948 if desk == "desk" else .897, micGap=.53, micDrop=.36)
                    img, stats = composite(Image.new("RGBA", SIZE), fg, (0, 0, width, side),
                        desk, rig, "half", .5, delivery=opts, blend_edges=False)
                    self.assertEqual(stats["sourceFraming"], framing)
                    self.assertLessEqual(stats["scale"], 1)
                    self.assertEqual(img.getpixel((768, SIZE[1]-1)), rgb)
                    self.assertNotIn("micTip", stats)
                    if desk:
                        self.assertEqual(stats["propOmitted"], "microphone" if desk == "creator" else "desk")

    def test_bust_preserves_a_safe_mic_when_the_face_is_located(self):
        opts = dict(zoom=100, target="lecture", lectureRoom=.225, maxLectureRoom=.277,
                    headWidth={"lecture": .162}, scaleTolerance=1.055)
        fg = Image.new("RGBA", (700, 990), (40, 90, 130, 255))
        with patch("desk_foreground._detector", return_value=([(160, 120, 380, 380)], "test")):
            img, stats = composite(Image.new("RGBA", SIZE), fg, (0, 0, *fg.size),
                "creator", dict(micGap=.53, micDrop=.36), "half", .5, delivery=opts, blend_edges=False)
        self.assertEqual(stats["sourceFraming"], "bust")
        self.assertLess(stats["micTip"][0], stats["mouthEstimate"][0]-100)
        self.assertEqual(img.getpixel(tuple(stats["mouthEstimate"])), (40, 90, 130))
        self.assertEqual(img.getpixel((768, SIZE[1]-1)), (40, 90, 130))

    def test_face_falls_back_to_configured_qc_if_local_cascade_unavailable(self):
        fg = synthetic()
        gray = fg.convert("L")
        gray.thumbnail((840, 1000))
        with patch("desk_foreground.detect", side_effect=AttributeError("CascadeClassifier")):
            with patch("desk_foreground.subprocess.run") as call:
                self.assertEqual(_detector(gray, "relative/python.exe"), ([], "unavailable"))
                call.assert_not_called()
                with patch.object(sys, "executable", "another-runtime"):
                    call.return_value.stdout = b"[[220,170,210,210]]"
                    faces, method = _detector(gray, str(Path(__file__).absolute()))
                    if sys.platform == "win32":
                        # A script must not be accepted as a Windows executable.
                        self.assertEqual(method, "unavailable")
                        faces, method = _detector(gray, self.runtime)
                    self.assertEqual(method, "qc")
                    self.assertEqual(_face(fg, (150,125,650,1100), gray, faces)[-1], "face")
                    self.assertEqual(call.call_args.kwargs["input"], gray.tobytes())
                    self.assertNotIn("shell", call.call_args.kwargs)
                    call.return_value.stdout = b"[[1,2,-1,4]]"
                    self.assertEqual(_detector(gray, self.runtime), ([], "unavailable"))
                    call.side_effect = subprocess.TimeoutExpired("python", 12)
                    self.assertEqual(_detector(gray, self.runtime), ([], "unavailable"))
        with patch("desk_foreground.detect", return_value=[]), patch("desk_foreground.subprocess.run") as call:
            self.assertEqual(_detector(gray, self.runtime), ([], "matte"))
            call.assert_not_called()

    runtime = sys.executable

    def test_compose_places_people_and_preserves_bottom(self):
        source = synthetic()
        left, l = compose(source, None, "green", "medium", "left")
        right, r = compose(source, None, "green", "medium", "right")
        self.assertEqual(left.size, SIZE)
        self.assertEqual(l["centerXPct"], 38)
        self.assertEqual(r["centerXPct"], 62)
        self.assertEqual(r["personHeightPct"], 70)
        self.assertEqual(right.getpixel((0, 0)), (6, 191, 8))
        self.assertEqual(right.getpixel((952, SIZE[1] - 1)), (64, 96, 120))
        self.assertEqual(left.getpixel((952, SIZE[1] - 1)), (6, 191, 8))
        self.assertEqual(source.tobytes(), synthetic().tobytes())

    def test_studio_cleans_fringe_and_picks_up_local_light_only_at_rim(self):
        source = rim_portrait()
        warm, cool = (220, 32, 24), (24, 32, 220)
        plate = Image.new("RGB", SIZE, warm)
        plate.paste(cool, (SIZE[0] // 2, 0, *SIZE))
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "split.png"
            plate.save(path)
            for position, cx, color in (("left", 584, warm), ("right", 952, cool)):
                with self.subTest(position=position):
                    result, stats = compose(source, path, "studio", "medium", position)
                    self.assertEqual(stats["edgeBlend"], "natural-v1")
                    self.assertEqual(stats["scale"], 1)
                    x, y = cx - source.width // 2, SIZE[1] - source.height
                    raw = plate.convert("RGBA")
                    raw.alpha_composite(source, (x, y))
                    # Suppress white contamination without erasing the strand.
                    hair = (x + 55, y + 60)
                    green = result.getpixel(hair)[1]
                    self.assertGreater(green, color[1] + 5)
                    self.assertLess(green, raw.getpixel(hair)[1] - 5)
                    # Fully opaque pixels just inside the edge should take a
                    # subtle tint from the *placed* background, not the origin.
                    r, g, b = result.getpixel((x + 59, y + 60))
                    self.assertGreater((r - b) if position == "left" else (b - r), 0)
                    self.assertLess(max(abs(v - 88) for v in (r, g, b)), 24)
                    face = (x + 80, y + 38, x + 120, y + 82)
                    self.assertEqual(result.crop(face).tobytes(), raw.crop(face).convert("RGB").tobytes())
                    self.assertEqual(result.getpixel((x + 20, y + 60)), color)
                    self.assertEqual(source.tobytes(), rim_portrait().tobytes())

    def test_studio_handles_tiny_and_width_clamped_foregrounds(self):
        with tempfile.TemporaryDirectory() as tmp:
            plate = Path(tmp) / "plate.png"
            color = (25, 60, 114)
            Image.new("RGB", (640, 480), color).save(plate)
            for size in ((1, 1), (2400, 360)):
                with self.subTest(size=size):
                    source = Image.new("RGBA", size, (125, 110, 95, 255))
                    result, stats = compose(source, plate, "studio", "close", "right")
                    self.assertEqual(result.size, SIZE)
                    self.assertLessEqual(stats["scale"], 1)
                    self.assertEqual(result.getpixel((0, SIZE[1] - 1)), color)
                    self.assertEqual(result.getpixel((SIZE[0] - 1, SIZE[1] - 1)), color)
                    if size == (1, 1):
                        self.assertNotEqual(result.getpixel((952, SIZE[1] - 1)), color)
                    else:
                        self.assertLess(stats["scale"], 1)
                        self.assertEqual(result.getpixel((768, 1050)), (125, 110, 95))

    def test_flat_stages_are_exact_legacy_alpha_composites(self):
        source = rim_portrait()
        for stage, color in (("green", (6, 191, 8)), ("plain", (235, 234, 230))):
            with self.subTest(stage=stage):
                result, stats = compose(source, None, stage, "medium", "center")
                expected = Image.new("RGBA", SIZE, color)
                expected.alpha_composite(source, ((SIZE[0] - source.width) // 2, SIZE[1] - source.height))
                self.assertEqual(stats["edgeBlend"], "off")
                self.assertEqual(result.tobytes(), expected.convert("RGB").tobytes())

    def test_native_alpha_without_weights(self):
        with tempfile.TemporaryDirectory() as tmp:
            d = Path(tmp)
            src, out, cut = [d / name for name in ("input.png", "draft.png", "alpha.png")]
            original = synthetic()
            original.save(src)
            plate = d / "plate.png"
            Image.new("RGB", (640, 480), (42, 56, 70)).save(plate)
            r = subprocess.run(
                [sys.executable, "-B", str(Path(__file__).with_name("matte.py")), str(src),
                 str(out), str(cut), str(d / "no-comfy"), str(d / "no-weights"),
                 "studio", "medium", "center", "--background", str(plate)],
                check=True, capture_output=True, text=True,
            )
            stats = json.loads(r.stdout.splitlines()[-1])
            self.assertEqual(stats["maskMethod"], "source-alpha")
            self.assertEqual(stats["edgeBlend"], "natural-v1")
            self.assertIsNone(stats["maskSize"])
            self.assertEqual(load_rgba(cut).tobytes(), original.tobytes())
            self.assertEqual(load_rgba(out).size, SIZE)


if __name__ == "__main__":
    unittest.main()
