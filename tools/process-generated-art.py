"""Post-process generated art: strip bottom watermark strip, restore aspect, resize, compress."""
from pathlib import Path
from PIL import Image

SRC = Path(".tmp-art-gen")
DST = Path("public/assets")

# name -> (target_w, target_h)
OPAQUE = {
    "hero-workbench": (960, 540),
    "sugar-spire": (960, 540),
    "night-shift": (960, 540),
    "platform-realtime": (960, 540),
    "portal-console": (960, 540),
    "orbital": (960, 540),
    "og": (1200, 630),
}

BOTTOM_CROP = 120  # remove "AI生成" watermark strip

for name, (tw, th) in OPAQUE.items():
    img = Image.open(SRC / f"{name}.png").convert("RGB")
    w, h = img.size
    img = img.crop((0, 0, w, h - BOTTOM_CROP))
    w, h = img.size
    target_ratio = tw / th
    cur_ratio = w / h
    if cur_ratio > target_ratio:  # too wide -> crop sides
        new_w = round(h * target_ratio)
        x0 = (w - new_w) // 2
        img = img.crop((x0, 0, x0 + new_w, h))
    else:  # too tall -> crop top/bottom
        new_h = round(w / target_ratio)
        y0 = (h - new_h) // 2
        img = img.crop((0, y0, w, y0 + new_h))
    img = img.resize((tw, th), Image.LANCZOS)
    out = DST / f"{name}.jpg"
    img.save(out, "JPEG", quality=82, optimize=True, progressive=True)
    kb = out.stat().st_size // 1024
    print(f"{out}  {tw}x{th}  {kb}KB  {'OK' if kb <= 300 else 'OVER BUDGET'}")

# Sprite: transparent PNG, crop watermark + tighten, resize to 256
sp = Image.open(SRC / "sprite.png")
print("sprite mode:", sp.mode, "size:", sp.size)
if sp.mode != "RGBA":
    sp = sp.convert("RGBA")
# alpha sanity: how many fully transparent pixels?
alpha = sp.getchannel("A")
hist = alpha.histogram()
transparent = sum(hist[:16])
print(f"sprite transparent px: {transparent / (sp.width * sp.height):.1%}")
w, h = sp.size
sp = sp.crop((0, 0, w, h - 110))          # remove watermark strip
w, h = sp.size
side = min(w, h)
x0 = (w - side) // 2
sp = sp.crop((x0, 0, x0 + side, side))    # back to square
# tighten to content bounding box + 8% padding
bbox = sp.getchannel("A").getbbox()
if bbox:
    pad = round(max(bbox[2] - bbox[0], bbox[3] - bbox[1]) * 0.08)
    l = max(0, bbox[0] - pad); t = max(0, bbox[1] - pad)
    r = min(sp.width, bbox[2] + pad); b = min(sp.height, bbox[3] + pad)
    side = max(r - l, b - t)
    cx, cy = (l + r) // 2, (t + b) // 2
    l = max(0, cx - side // 2); t = max(0, cy - side // 2)
    r = min(sp.width, l + side); b = min(sp.height, t + side)
    sp = sp.crop((l, t, r, b))
sp = sp.resize((256, 256), Image.LANCZOS)
out = DST / "sprite.png"
sp.save(out, "PNG", optimize=True)
kb = out.stat().st_size // 1024
print(f"{out}  256x256  {kb}KB")
