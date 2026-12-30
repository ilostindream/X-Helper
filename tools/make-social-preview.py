# -*- coding: utf-8 -*-
"""生成社交预览图与 README 横幅，图标统一取自 assets/icon-master.png。

旧版脚本用程序化渐变方块 + 深色 X 画图标，与 v1.9.45 起启用的
「火星橙红纹理 + 白色 X」定稿图标不一致；2026-11-08 起改为直接贴主图。

用法：python tools/make-social-preview.py
输出：assets/social-preview.png (1280x640, GitHub 社交预览)
      assets/banner.png       (1280x420, README 顶图)
两个尺寸共用同一套绘制代码，只换布局参数。依赖 Pillow。
"""
from PIL import Image, ImageDraw, ImageFont
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))
ASSETS = os.path.join(ROOT, "assets")
MASTER = os.path.join(ASSETS, "icon-master.png")

CHIPS = [
    ("活跃统计", (247, 181, 0)), ("互关标记", (0, 186, 124)),
    ("爆帖灵感", (29, 155, 240)), ("AI 助手", (244, 33, 46)),
    ("推文归档", (147, 161, 176))
]
SUB = {
    "banner": "X-Helper · Chrome / Edge 浏览器扩展 · 数据全部本地，不上传任何信息",
    "social": "X-Helper · 浏览器扩展 · 数据全部本地"
}
FOOT = "原创 · @lostindream · 仅供个人学习与自用"


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def F(name, size):
    import os
    win = "C:/Windows/Fonts/" + name
    if os.path.exists(win):
        return ImageFont.truetype(win, size)
    # Linux 回退：Noto Sans CJK（粗细按文件名里是否带 bd 区分）
    noto = "/usr/share/fonts/opentype/noto/NotoSansCJK-%s.ttc" % ("Bold" if "bd" in name else "Regular")
    return ImageFont.truetype(noto, size, index=2)  # index 2 = 简体中文面


def render(cfg):
    W, H = cfg["size"]
    img = Image.new("RGB", (W, H))
    px = img.load()
    c00, c11 = (10, 14, 19), (24, 31, 41)
    for y in range(H):
        for x in range(0, W, 4):
            c = lerp(c00, c11, x / W * 0.6 + y / H * 0.4)
            for dx in range(4):
                if x + dx < W:
                    px[x + dx, y] = c

    # 暖橙辉光，与橙红图标同色系
    glow = Image.new("L", (W, H), 0)
    ImageDraw.Draw(glow).ellipse([W - 620, -340, W + 240, 320], fill=cfg["glow"])
    img = Image.composite(Image.new("RGB", (W, H), (238, 96, 40)), img, glow)
    d = ImageDraw.Draw(img, "RGBA")

    for gx in range(0, W + 1, 213):
        d.line([(gx, 0), (gx, H)], fill=(255, 255, 255, 10), width=1)
    for gy in range(0, H + 1, 160):
        d.line([(0, gy), (W, gy)], fill=(255, 255, 255, 10), width=1)

    # 唯一图标源：主图四角已透明，用自身 alpha 作蒙版贴入
    S, SX, SY = cfg["icon"]
    icon = Image.open(MASTER).convert("RGBA").resize((S, S), Image.LANCZOS)
    img.paste(icon, (SX, SY), icon)
    d = ImageDraw.Draw(img, "RGBA")

    f_title = F("msyhbd.ttc", cfg["title_size"])
    f_sub = F("msyh.ttc", cfg["sub_size"])
    f_chip = F("msyhbd.ttc", cfg["chip_font"])
    f_foot = F("msyh.ttc", cfg["foot_size"])
    d.text(cfg["title_pos"], "X-Helper", font=f_title, fill=(245, 247, 250))
    d.text(cfg["sub_pos"], SUB[cfg["kind"]], font=f_sub, fill=(147, 161, 176))

    cxp, cyp, ch = cfg["chip_x"], cfg["chip_y"], cfg["chip_h"]
    for i, (label, color) in enumerate(CHIPS):
        w = cfg["chip_width"][i] if cfg.get("chip_width") else int(d.textlength(label, font=f_chip) + 56)
        d.rounded_rectangle([cxp, cyp, cxp + w, cyp + ch], radius=ch // 2,
                            outline=color + (230,), width=3)
        tc = tuple(min(255, int(c * 1.35)) for c in color)
        d.text((cxp + 28, cyp + (ch - cfg["chip_font"]) // 2 - 3), label, font=f_chip, fill=tc)
        cxp += w + 22

    d.text(cfg["foot_pos"], FOOT, font=f_foot, fill=(93, 107, 122))
    out = os.path.join(ASSETS, cfg["out"])
    img.save(out, optimize=True)
    print("saved", out, os.path.getsize(out) // 1024, "KB")


SOCIAL = {
    "kind": "social", "out": "social-preview.png", "size": (1280, 640), "glow": 42,
    "icon": (300, 96, 110),
    "title_pos": (470, 150), "title_size": 108,
    "sub_pos": (474, 288), "sub_size": 34,
    "chip_x": 96, "chip_y": 448, "chip_h": 64, "chip_font": 30,
    "foot_pos": (470, 556), "foot_size": 24
}
BANNER = {
    # 420 高：标题/副标题/徽标必须分层，徽标用自适应宽度避免第 5 个溢出画布
    "kind": "banner", "out": "banner.png", "size": (1280, 420), "glow": 20,
    "icon": (210, 92, 105),
    "title_pos": (356, 138), "title_size": 84,
    "sub_pos": (360, 248), "sub_size": 26,
    "chip_x": 358, "chip_y": 306, "chip_h": 50, "chip_font": 22,
    "foot_pos": (358, 378), "foot_size": 20
}

if __name__ == "__main__":
    render(SOCIAL)
    render(BANNER)
