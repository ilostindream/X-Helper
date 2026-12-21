# -*- coding: utf-8 -*-
"""从截图提取扩展图标，并生成 Chrome 扩展所需的三档 PNG。

背景：2026-11-07 用户提供一张 247x221 的截图（蓝色渐变桌面背景 + 一张
橙红火星纹理、白色 X 的圆角方形 App 图标，底部还露出一截白色应用名）。
本脚本把图标从背景里抠出来，四角做成透明，作为扩展的新图标。

用法：
    # 第一步：从原始截图提取主图（只在换新素材时需要跑一次）
    python tools/make_icons_from_photo.py --extract /path/to/source.jpg

    # 第二步：从主图生成 icons/icon16|48|128.png 和 tools/icon-preview.png
    python tools/make_icons_from_photo.py

主图 assets/icon-master.png 是提取结果（512x512 RGBA，四角透明），已入库，
所以日常重生成图标不需要原始截图。

依赖 Pillow；与 tools/make_social_preview.py 一致。
旧脚本 tools/make_icons.py 是上一代纯标准库程序化图标，已停用，切勿再跑，
否则会把图标覆盖回琥珀橙方块。
"""

import argparse
import os
from collections import deque

from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))
ASSETS = os.path.join(ROOT, "assets")
ICONS = os.path.join(ROOT, "icons")
MASTER = os.path.join(ASSETS, "icon-master.png")
PREVIEW = os.path.join(HERE, "icon-preview.png")

# 247x221 截图里橙红圆角方形的外接框（左, 上, 右, 下），右/下为开区间。
# 由逐像素扫描暖色区域得出：x 35..213、y 18..196，正好 179x179 正方形。
SOURCE_SIZE = (247, 221)
SOURCE_BOX = (35, 18, 214, 197)
MASTER_SIZE = 512
SIZES = (16, 32, 48, 128) # round8 补 32 档，manifest icons/action 依赖 icon32


def _scaled_box(size):
    """源图若被缩放过，按比例换算裁切框。"""
    sx, sy = size[0] / SOURCE_SIZE[0], size[1] / SOURCE_SIZE[1]
    return tuple(int(round(v * (sx if i % 2 == 0 else sy)))
                 for i, v in enumerate(SOURCE_BOX))


def extract(src_path):
    src = Image.open(src_path).convert("RGB")
    box = SOURCE_BOX if src.size == SOURCE_SIZE else _scaled_box(src.size)
    crop = src.crop(box)
    w, h = crop.size
    px = crop.load()

    # 图标是暖色（R >= B），蓝色背景 B 明显大于 R。用 B-R 的差值做 alpha，
    # 过渡带线性渐隐，比几何圆角矩形更贴合原图的 squircle 轮廓。
    raw = bytearray(w * h)
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            d = b - r
            if d <= 2:
                a = 255
            elif d >= 14:
                a = 0
            else:
                a = int(255 * (14 - d) / 12)
            raw[y * w + x] = a
            # 边缘抗锯齿像素混进了蓝色，压回中性，避免放大后出现蓝边
            if b > r + 2:
                px[x, y] = (r, g, r + 2)

    # 白色 X / 高光里偶有偏蓝的 JPEG 噪声，会被上面判成半透明。
    # 从画布四边 flood fill 出「外部区域」，只有外部才允许透明；
    # 被图标包在内部的低 alpha 像素一律补回 255，防止 X 上出现孔洞。
    exterior = bytearray(w * h)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            i = y * w + x
            if raw[i] < 200 and not exterior[i]:
                exterior[i] = 1
                q.append(i)
    for y in range(h):
        for x in (0, w - 1):
            i = y * w + x
            if raw[i] < 200 and not exterior[i]:
                exterior[i] = 1
                q.append(i)
    while q:
        i = q.popleft()
        y, x = divmod(i, w)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                j = ny * w + nx
                if not exterior[j] and raw[j] < 200:
                    exterior[j] = 1
                    q.append(j)

    alpha = Image.new("L", (w, h))
    ap = alpha.load()
    for y in range(h):
        for x in range(w):
            i = y * w + x
            ap[x, y] = raw[i] if exterior[i] else 255

    # 轻微羽化，抵消 179px 原始分辨率带来的阶梯
    alpha = alpha.filter(ImageFilter.GaussianBlur(0.6))
    rgba = crop.convert("RGBA")
    rgba.putalpha(alpha)
    master = rgba.resize((MASTER_SIZE, MASTER_SIZE), _resample())
    os.makedirs(ASSETS, exist_ok=True)
    master.save(MASTER)
    print("提取完成:", MASTER, master.size, "外接框", box)
    return master


def _resample():
    return getattr(getattr(Image, "Resampling", Image), "LANCZOS")


def _sharpen_small(im, size):
    """16px 下白色 X 笔画只剩 1~2 像素，做一次温和锐化保住辨识度。
    只锐化 RGB，alpha 原样保留，避免圆角边缘出现过冲白边。"""
    if size > 32:
        return im
    r, g, b, a = im.split()
    rgb = Image.merge("RGB", (r, g, b)).filter(
        ImageFilter.UnsharpMask(radius=0.6, percent=65, threshold=2))
    out = rgb.convert("RGBA")
    out.putalpha(a)
    return out


def build(master=None):
    master = master or Image.open(MASTER).convert("RGBA")
    os.makedirs(ICONS, exist_ok=True)
    made = {}
    for size in SIZES:
        im = _sharpen_small(master.resize((size, size), _resample()), size)
        path = os.path.join(ICONS, "icon%d.png" % size)
        im.save(path)
        made[size] = im
        print("生成:", path, im.size, os.path.getsize(path), "bytes")
    _preview(made)
    return made


def _preview(made):
    """深/浅两种工具栏底色下的三档实际尺寸对照，方便肉眼验收。"""
    W, H = 660, 300
    img = Image.new("RGB", (W, H), (18, 22, 28))
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W, H // 2), fill=(238, 240, 243))
    rows = ((H // 4, (238, 240, 243)), (H * 3 // 4, (18, 22, 28)))
    x = 60
    for size in (128, 48, 16):
        for cy, _ in rows:
            img.paste(made[size], (x, cy - size // 2), made[size])
        label = "%d px" % size
        d.text((x, 8), label, fill=(60, 70, 80))
        d.text((x, H // 2 + 8), label, fill=(190, 198, 208))
        x += 190
    d.text((60, H - 26), "icon-master.png -> 128 / 48 / 16", fill=(150, 160, 172))
    img.convert("RGB").save(PREVIEW)
    print("生成预览:", PREVIEW)


def main():
    ap = argparse.ArgumentParser(description="从截图提取并生成扩展图标")
    ap.add_argument("--extract", metavar="IMAGE",
                    help="原始截图路径；提供时先重新提取 assets/icon-master.png")
    args = ap.parse_args()
    master = extract(args.extract) if args.extract else None
    if master is None and not os.path.exists(MASTER):
        raise SystemExit("缺少 %s，请先用 --extract 提供原始截图" % MASTER)
    build(master)


if __name__ == "__main__":
    main()
