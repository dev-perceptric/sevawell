"""Draws every Sevawell logo file from one set of numbers: a voice inside a heart.

Run: pip install pillow && python scripts/make_brand_icons.py
The same shapes are drawn in app/renderer/src/components/SevawellMark.tsx.
"""
import base64
import re
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
GREEN, PEACH, INK, WHITE, ORANGE = "#1f7a68", "#ffc9a3", "#10261f", "#ffffff", "#f0935a"
# The heart in a 64 by 64 box: a start point, then cubic curves (two handles and an end point each).
HEART = (32, 57.5), [
    (30.8, 57.5, 29.7, 57, 28.7, 56.2), (17.5, 47.5, 3.5, 37, 3.5, 22.8), (3.5, 13.2, 10.7, 6.5, 19.2, 6.5),
    (24.4, 6.5, 29, 9, 32, 13.2), (35, 9, 39.6, 6.5, 44.8, 6.5), (53.3, 6.5, 60.5, 13.2, 60.5, 22.8),
    (60.5, 37, 46.5, 47.5, 35.3, 56.2), (34.3, 57, 33.2, 57.5, 32, 57.5)]
# The voice inside: bar width, (x, top, bottom) of each bar's middle line, and which bar has the accent color.
MARK = 4.4, [(16, 26.5, 31.5), (24, 21, 37), (32, 24.5, 33.5), (40, 19, 39), (48, 25.5, 32.5)], 3
# Three wider bars for places under 24 pixels, where five would blur together.
SMALL = 6, [(21, 26, 32), (32, 24, 36), (43, 19, 37)], 2
# At 16 pixels only the heart itself stays clear.
PLAIN = 0, [], 0


def svg(mark, heart=GREEN, bar=WHITE, accent=PEACH, size=""):
    width, bars, special = mark
    (x0, y0), curves = HEART
    outline = f"M{x0:g} {y0:g}" + "".join("C" + " ".join(f"{n:g}" for n in curve) for curve in curves) + "Z"
    path = "".join(f"M{x:g} {t:g}V{b:g}" for i, (x, t, b) in enumerate(bars) if i != special)
    x, t, b = bars[special]
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"{size} fill="none" stroke-width="{width}" '
            f'stroke-linecap="round"><path d="{outline}" fill="{heart}"/><path d="{path}" stroke="{bar}"/>'
            f'<path d="M{x:g} {t:g}V{b:g}" stroke="{accent}"/></svg>\n')


def draw(image, mark, heart, bar, accent, left, top, size):
    pen, scale = ImageDraw.Draw(image), size / 64
    (x0, y0), curves = HEART
    points = [(x0, y0)]
    for x1, y1, x2, y2, x3, y3 in curves:
        for step in range(1, 41):
            t = step / 40
            u = 1 - t
            points.append((u**3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t**3 * x3,
                           u**3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t**3 * y3))
        x0, y0 = x3, y3
    pen.polygon([(left + x * scale, top + y * scale) for x, y in points], fill=heart)
    width, bars, special = mark
    half = width / 2
    for i, (x, t, b) in enumerate(bars):
        box = [left + (x - half) * scale, top + (t - half) * scale, left + (x + half) * scale, top + (b + half) * scale]
        pen.rounded_rectangle(box, half * scale, fill=accent if i == special else bar)


def app_icon(size, margin=0.0, mark=MARK):
    """A dark rounded tile. macOS wants clear space around it, the others don't."""
    big = max(size * 4, 1024)
    image = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    edge, tile = big * margin, big * (1 - 2 * margin)
    ImageDraw.Draw(image).rounded_rectangle([edge, edge, big - edge - 1, big - edge - 1], tile * 0.225, fill=INK)
    inner = tile * (0.64 if mark is MARK else 0.78)
    draw(image, mark, WHITE, INK, ORANGE, edge + (tile - inner) / 2, edge + (tile - inner) / 2, inner)
    return image.resize((size, size), Image.Resampling.LANCZOS)


def tray_icon(size, recording, linux):
    big = size * 16
    shape = Image.new("L", (big, big), 0)
    unit = big / 22
    draw(shape, SMALL, 255, 0, 0, 1.6 * unit, 1.8 * unit, 18.8 * unit)
    if recording:
        dot = ImageDraw.Draw(shape)
        dot.ellipse([14.2 * unit, 14.2 * unit, 22 * unit, 22 * unit], fill=0)
        dot.ellipse([15.8 * unit, 15.8 * unit, 20.8 * unit, 20.8 * unit], fill=255)
    image = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    if linux:  # white with a dark edge, so it shows on dark and light panels
        edge = shape.filter(ImageFilter.GaussianBlur(unit * 0.5)).point(lambda v: min(255, v * 3))
        image.paste((0, 0, 0, 150), mask=edge.point(lambda v: v * 150 // 255))
        image.putalpha(edge.point(lambda v: v * 150 // 255))
        image.paste((255, 255, 255, 255), mask=shape)
    else:
        image.putalpha(shape)
    return image.resize((size, size), Image.Resampling.LANCZOS)


def main():
    public, app = ROOT / "web/site/public", ROOT / "app"
    (public / "icon.svg").write_text(svg(MARK))
    (public / "favicon.svg").write_text(svg(SMALL))
    assets = app / "renderer/src/lib/brandAssets.ts"
    logo = base64.b64encode(svg(MARK, size=' width="32" height="32"').encode()).decode()
    assets.write_text(re.sub(r"(STENO_LOGO_SVG_BASE64 =\n  ')[^']*", rf"\g<1>{logo}", assets.read_text()))

    app_icon(512).save(app / "build/icon.png")
    app_icon(512).save(app / "renderer/src/assets/app-icon.png")
    sizes = [16, 32, 48, 64, 128, 256]
    tiles = [app_icon(s, mark=PLAIN if s < 24 else SMALL if s < 48 else MARK) for s in sizes]
    tiles[-1].save(app / "build/icon.ico", sizes=[(s, s) for s in sizes], append_images=tiles[:-1])
    mac = [app_icon(s, 0.098, SMALL if s < 64 else MARK) for s in (32, 64, 128, 256, 512, 1024)]
    mac[-1].save(app / "build/icon.icns", append_images=mac[:-1])

    for linux in (False, True):
        for recording in (False, True):
            name = f"trayIcon{'Recording' if recording else ''}{'Linux' if linux else 'Template'}"
            tray_icon(22, recording, linux).save(app / f"assets/{name}.png")
            tray_icon(44, recording, linux).save(app / f"assets/{name}@2x.png")


if __name__ == "__main__":
    main()
