# Copied from Emmenwood Designer, scripts/make-icons.py at 9e81b76, and changed.
"""Draw the app icons (a gabled house on navy). Run: python3 -I scripts/make-icons.py"""

from pathlib import Path

from PIL import Image, ImageDraw

NAVY = (27, 42, 65, 255)
WOOD = (214, 170, 120, 255)
WOOD_DARK = (150, 105, 62, 255)
WHITE = (255, 255, 255, 255)
OUT = Path(__file__).resolve().parent.parent / "public" / "icons"


def draw(size: int, maskable: bool) -> Image.Image:
    s = size * 4  # supersample for smooth edges
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if maskable:
        d.rectangle([0, 0, s, s], fill=NAVY)
    else:
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=s * 0.18, fill=NAVY)
    # The favicon's 100-unit drawing, shrunk into the safe zone when maskable.
    k = 0.8 if maskable else 1.0

    def p(x, y):
        return ((50 + (x - 50) * k) * s / 100, (50 + (y - 50) * k) * s / 100)

    d.rectangle([p(66, 18), p(75, 38)], fill=WOOD_DARK)
    d.polygon([p(50, 16), p(86, 47), p(14, 47)], fill=WOOD)
    d.rectangle([p(23, 47), p(77, 84)], fill=WHITE)
    d.rectangle([p(43, 58), p(57, 84)], fill=WOOD_DARK)
    return img.resize((size, size), Image.LANCZOS)


OUT.mkdir(parents=True, exist_ok=True)
draw(192, False).save(OUT / "icon-192.png")
draw(512, False).save(OUT / "icon-512.png")
draw(512, True).save(OUT / "icon-maskable-512.png")
draw(180, True).convert("RGB").save(OUT / "apple-touch-icon.png")
print("icons written to", OUT)
