"""把 assets/img 里的大图压到网页够用的尺寸，原图先备份到 assets/_orig/。"""
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
IMG = ROOT / "assets" / "img"
BAK = ROOT / "assets" / "_orig"

# 文件名 -> (最大宽度, 质量)
PLAN = {
    "hero-bg.jpg": (2400, 80),
    "projects-bg.jpg": (2200, 80),
    "contact.jpg": (1600, 80),
    "manchester-city.jpg": (1000, 80),
    "messi.jpg": (800, 80),
    "zhaolei.jpg": (900, 80),
    "taozhe.jpg": (800, 80),
    "entry-gate.jpg": (1800, 82),
}

BAK.mkdir(exist_ok=True)
before_total = after_total = 0

for name, (max_w, q) in PLAN.items():
    src = IMG / name
    if not src.exists():
        print("missing", name)
        continue
    before = src.stat().st_size
    before_total += before

    bak = BAK / name
    if not bak.exists():
        shutil.copy2(src, bak)

    im = Image.open(bak).convert("RGB")
    w, h = im.size
    if w > max_w:
        im = im.resize((max_w, round(h * max_w / w)), Image.LANCZOS)
    im.save(src, "JPEG", quality=q, optimize=True, progressive=True, subsampling=2)

    after = src.stat().st_size
    after_total += after
    print(f"{name:<22} {w}x{h}  {before/1024:7.0f} KB -> {after/1024:6.0f} KB  ({im.size[0]}x{im.size[1]})")

print(f"\n合计 {before_total/1048576:.1f} MB -> {after_total/1048576:.2f} MB")
print("原图备份在 assets/_orig/")
