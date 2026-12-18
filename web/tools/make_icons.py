from PIL import Image, ImageDraw, ImageFont
import os

RES = "android/app/src/main/res"
SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
FG_SIZES = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}
GREEN = (11, 107, 67)
GREEN_DARK = (6, 66, 42)
LIME = (216, 243, 107)


def font(size):
    for path in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
                 "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"]:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def gradient(size):
    img = Image.new("RGB", (size, size), GREEN)
    d = ImageDraw.Draw(img)
    for i in range(size):
        t = i / max(size - 1, 1)
        col = tuple(int(GREEN[c] * (1 - t) + GREEN_DARK[c] * t) for c in range(3))
        d.line([(0, i), (size, i)], fill=col)
    return img


def draw_mark(img, size, scale=1.0, color=(255, 255, 255)):
    d = ImageDraw.Draw(img)
    f = font(int(size * 0.42 * scale))
    text = "R3"
    box = d.textbbox((0, 0), text, font=f)
    w, h = box[2] - box[0], box[3] - box[1]
    d.text(((size - w) / 2 - box[0], (size - h) / 2 - box[1] - size * 0.04 * scale), text, font=f, fill=color)
    r = size * 0.06 * scale
    cx, cy = size * 0.5, size * 0.5 + size * 0.22 * scale
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=LIME)
    return img


for dpi, s in SIZES.items():
    base = gradient(s)
    icon = draw_mark(base.copy(), s)
    out = f"{RES}/mipmap-{dpi}"
    icon.save(f"{out}/ic_launcher.png")
    mask = Image.new("L", (s, s), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, s, s], fill=255)
    round_icon = icon.convert("RGBA")
    round_icon.putalpha(mask)
    round_icon.save(f"{out}/ic_launcher_round.png")

for dpi, s in FG_SIZES.items():
    fg = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    draw_mark(fg, s, scale=0.72)
    fg.save(f"{RES}/mipmap-{dpi}/ic_launcher_foreground.png")

with open(f"{RES}/values/ic_launcher_background.xml", "w") as fh:
    fh.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0B6B43</color>\n</resources>\n')

splash = gradient(1024)
draw_mark(splash, 1024, scale=0.8)
splash.save(f"{RES}/drawable/splash.png")
print("icons written")
