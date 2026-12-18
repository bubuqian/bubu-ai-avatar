"""Static portrait compositing; the matting network supplies alpha, never RGB."""

import argparse
import base64
import json
import os
from pathlib import Path
import sys
import time

import numpy as np
from PIL import Image, ImageOps


SIZE = (1536, 1152)
PLATE_SIZES = {"4:3": SIZE, "16:9": (1536, 864), "9:16": (864, 1536)}
MATTE_SIZE = 2048
STAGES = {"green": (6, 191, 8), "plain": (235, 234, 230)}
SHOT = {"half": .82, "wide": .60, "medium": .70, "close": .84}
POSITION = {"left": .38, "center": .50, "right": .62}


def phase(name):
    print(f"AVATAR_MATTE_PHASE:{name}", flush=True)


def load_rgba(path):
    with Image.open(path) as im:
        return ImageOps.exif_transpose(im).convert("RGBA")


def local_matte(rgb, model_dir, device):
    from native_integrity import check_managed_model

    check_managed_model("matte", model_dir)
    os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1")
    import torch
    from transformers import AutoModelForImageSegmentation
    from torchvision import transforms

    model, report = AutoModelForImageSegmentation.from_pretrained(
        str(model_dir), trust_remote_code=True, local_files_only=True,
        use_safetensors=True, output_loading_info=True,
    )
    if report.get("missing_keys"):
        raise ValueError("BiRefNet HR 权重与独立运行组件不兼容，缺少模型参数。")
    prep = transforms.Compose([
        transforms.Resize((MATTE_SIZE, MATTE_SIZE), interpolation=transforms.InterpolationMode.BILINEAR),
        transforms.ToTensor(),
        transforms.Normalize((.485, .456, .406), (.229, .224, .225)),
    ])
    model = model.eval().to(device)
    with torch.inference_mode():
        alpha = model(prep(rgb).unsqueeze(0).to(device))[-1].sigmoid()
        return torch.nn.functional.interpolate(alpha, size=(rgb.height, rgb.width), mode="bilinear", align_corners=False)[0, 0].float().cpu().numpy()


def predict_alpha(rgb, comfy, weights, device):
    standalone = os.environ.get("AVATAR_MATTE_STANDALONE", "")
    if not standalone and (not (comfy / "comfy" / "bg_removal_model.py").is_file() or not weights.is_file()):
        raise ValueError("未找到 BiRefNet HR 抠图环境或权重；也可以上传带透明通道的原图。")
    import torch

    if device == "auto":
        # CUDA allocations belong to this process. Never flush another app's models.
        device = "cpu"
        if torch.cuda.is_available() and torch.cuda.mem_get_info()[0] >= 4 * 1024**3:
            device = "cuda"
    if device == "cpu":
        phase("cpu")
        torch.set_num_threads(min(8, os.cpu_count() or 1))
    if standalone:
        model_dir = Path(standalone)
        if not (model_dir / "model.safetensors").is_file():
            raise ValueError("缺少独立 BiRefNet HR 文件；请运行首次配置。")
        matte = local_matte(rgb, model_dir, device)
    else:
        matte = comfy_matte(rgb, comfy, weights, device)
    if not np.isfinite(matte).all():
        raise ValueError("抠图模型返回无效透明度，请检查模型环境。")
    # Snap only very high/low confidence pixels. Keep semi-transparent hair.
    matte = np.where(matte >= .985, 1, np.where(matte <= .015, 0, matte))
    return Image.fromarray(np.rint(np.clip(matte, 0, 1) * 255).astype(np.uint8)), device


def comfy_matte(rgb, comfy, weights, device):
    sys.path.insert(0, str(comfy))
    import torch
    sys.argv = [sys.argv[0], "--cpu" if device == "cpu" else "--gpu-only"]
    import comfy.options

    comfy.options.enable_args_parsing()
    import comfy.bg_removal_model as backend
    from comfy.utils import load_torch_file

    sd = load_torch_file(str(weights), safe_load=True)
    config = Path(backend.__file__).parent / "background_removal" / "birefnet.json"
    model = backend.BackgroundRemovalModel(str(config))
    missing, unexpected = model.load_sd(sd)
    if missing:
        raise ValueError(f"BiRefNet HR 模型不兼容：缺少 {len(missing)} 个参数（{missing[:3]}）。")
    del sd
    model.image_size = MATTE_SIZE
    image = torch.from_numpy(np.asarray(rgb, dtype=np.float32) / 255).unsqueeze(0)
    with torch.inference_mode():
        return model.encode_image(image)[0].float().cpu().numpy()


def compose(foreground, background, stage, shot, position, desk=None, rig=None, qc_python=None, delivery=None):
    aspect = (delivery or {}).get("aspect", "4:3")
    if not isinstance(aspect, str) or aspect not in PLATE_SIZES:
        raise ValueError("不支持的定妆照比例 / Unsupported portrait aspect ratio")
    canvas = w, h = PLATE_SIZES[aspect]
    alpha = foreground.getchannel("A")
    box = alpha.point(lambda x: 255 if x >= 128 else 0).getbbox()
    if not box:
        raise ValueError("没有检测到足够明确的前景；请更换清晰完整的原照。")
    l, t, r, b = box
    bw, bh = r - l, b - t
    if bh < foreground.height * .12 or bw < foreground.width * .05:
        raise ValueError("检测到的前景过小；请使用人物更清楚的原照。")
    # Bottom-cropped portraits join the canvas edge; avoid a floating torso.
    # Preserve soft pixels just outside the main silhouette.
    extent = alpha.getbbox()
    guard = max(8, round(max(bw, bh) * .04))
    crop = (
        max(extent[0], l - guard), max(extent[1], t - guard),
        min(extent[2], r + guard), min(extent[3], b + guard),
    )
    fg = foreground.crop(crop)
    # Fit the empty scene once, before sizing the subject or adding props.
    # Reuse the exact crop when transforming masks in the desk renderer.
    view = None
    if background:
        from desk_foreground import fit_scene
        scene = load_rgba(background)
        if not desk and not (delivery and shot == "half"):
            scene = scene.convert("RGB")
        base, view = fit_scene(scene, canvas, desk or (delivery or {}).get("backdropId"))
    else:
        base = Image.new("RGBA", canvas, STAGES[stage] + (255,))
    if desk or (delivery and shot == "half"):
        from desk_foreground import composite
        bounds = (l-crop[0], t-crop[1], r-crop[0], b-crop[1])
        return composite(base, fg, bounds, desk, rig, shot, POSITION[position], foreground, crop[:2],
                         qc_python, delivery, bool(background), view)
    zoom = delivery["zoom"] / 100 if delivery else 1
    scale = min(1., SHOT[shot] * h / bh * zoom, (w - 32) / fg.width, (h - 24) / fg.height)
    size = (max(1, round(fg.width * scale)), max(1, round(fg.height * scale)))
    extent = fg.size
    fg = fg.resize(size, Image.Resampling.LANCZOS)
    x = round(w * POSITION[position] - ((l + r) / 2 - crop[0]) * scale)
    x = max(16, min(w - 16 - fg.width, x))
    y = max(16, h - fg.height - (0 if crop[3] >= foreground.height - 3 else round(.04 * h)))
    if background:
        from portrait_edges import blend
        base = blend(base, fg, (x, y), source=foreground, origin=crop[:2], extent=extent)
    else:
        base.alpha_composite(fg, (x, y))
    return base.convert("RGB"), {
        "edgeBlend": "natural-v1" if background else "off",
        "personHeightPct": round(100 * bh * scale / h, 1),
        "centerXPct": round(100 * (x + ((l + r) / 2 - crop[0]) * scale) / w, 1),
        "scale": round(scale, 4),
    }


def main():
    p = argparse.ArgumentParser()
    p.add_argument("source", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("cutout", type=Path)
    p.add_argument("comfy", type=Path)
    p.add_argument("weights", type=Path)
    p.add_argument("stage", choices=["studio", *STAGES])
    p.add_argument("shot", choices=SHOT)
    p.add_argument("position", choices=POSITION)
    p.add_argument("--background", type=Path)
    p.add_argument("--desk", choices=("desk", "reading", "creator"))
    p.add_argument("--rig")
    p.add_argument("--delivery")
    p.add_argument("--qc-python")
    p.add_argument("--device", choices=["auto", "cpu", "cuda"], default="auto")
    args = p.parse_args()
    if args.stage == "studio" and not args.background:
        raise ValueError("实景合成需要上传或选定背景图。")
    start = time.perf_counter()
    src = load_rgba(args.source)
    alpha = src.getchannel("A")
    minimum, maximum = alpha.getextrema()
    if minimum == maximum == 0:
        raise ValueError("原图完全透明，请更换素材。")
    method, device = "source-alpha", None
    mask_start = time.perf_counter()
    if minimum == 255:
        phase("mask")
        alpha, device = predict_alpha(src.convert("RGB"), args.comfy, args.weights, args.device)
        if alpha.getextrema()[0] > 128:
            raise ValueError("模型未能分离人物与背景，请更换原照或上传处理好的透明 PNG。")
        src.putalpha(alpha)
        method = "birefnet-hr-matting"
    mask_seconds = time.perf_counter() - mask_start
    phase("compose")
    if args.desk and (not args.background or not args.rig):
        raise ValueError("缺少桌面背景配置 / Missing desk backdrop configuration")
    rig = json.loads(base64.b64decode(args.rig, validate=True)) if args.desk else None
    delivery = json.loads(base64.b64decode(args.delivery, validate=True)) if args.delivery else None
    result, stats = compose(src, args.background, args.stage, args.shot, args.position, args.desk, rig, args.qc_python, delivery)
    phase("save")
    for path, im in [(args.cutout, src), (args.output, result)]:
        with path.open("xb") as file:
            im.save(file, format="PNG")
    print(json.dumps({
        **stats, "maskMethod": method, "maskDevice": device,
        "maskSize": MATTE_SIZE if device else None, "maskSeconds": round(mask_seconds, 3),
        "seconds": round(time.perf_counter() - start, 3),
        "width": result.width, "height": result.height,
    }), flush=True)


if __name__ == "__main__":
    try:
        main()
    except ValueError as exc:
        sys.exit(str(exc))
