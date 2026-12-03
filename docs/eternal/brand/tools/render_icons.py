#!/usr/bin/env python3
"""Render Core's app and installer icons from the brand masters (Mark IV form).

Usage: render_icons.py <repo_root> [--write]
48 px and up: Core's family mark (marks/core/core-mark.svg) on a Night tile with rounded corners.
16 to 32 px: the plain reactor (marks/core/emblem/core-emblem-plain.svg), which stays legible that small.
Without --write it renders into <repo_root>/docs/eternal/brand/mockups/3.4.3/icons/ only; with --write it also
replaces the four ICO files the app, setup, agent and Gaming Mode shortcuts use and the title-bar PNG.
Needs rsvg-convert and Pillow.
"""
import io
import os
import subprocess
import sys

from PIL import Image

NIGHT = "#0B0710"
SIZES = [16, 24, 32, 48, 64, 128, 256]
TARGETS = [
    "Source/Playhub/Assets/Brand/Playhub.ico",
    "Source/PlayhubSetup/Assets/Playhub.ico",
    "Source/GamingModeAgent/app.ico",
    "Source/Playhub/Plugins/Gaming Mode/gaming-mode-win-x64/assets/logo.ico",
]
TITLE_PNG = "Source/Playhub/Assets/Brand/Playhub Cube Icon.png"


def svg_inner(path):
    text = open(path, encoding="utf-8").read().strip()
    start = text.index(">") + 1
    return text[start:text.rindex("</svg>")]


def tile_svg(root, size):
    brand = os.path.join(root, "docs", "eternal", "brand", "marks")
    if size <= 32:
        inner = svg_inner(os.path.join(brand, "core", "emblem", "core-emblem-plain.svg"))
        # The plain reactor fills the tile (its own Night background is the tile).
        return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="20 20 160 160"><rect x="20" y="20" width="160" height="160" rx="22" fill="{NIGHT}"/>{inner}</svg>'
    inner = svg_inner(os.path.join(brand, "core", "core-mark.svg"))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -8 212 212"><rect x="-6" y="-8" width="212" height="212" rx="40" fill="{NIGHT}"/>'
            f'<g transform="translate(100 98) scale(0.92) translate(-100 -98)">{inner}</g></svg>')


def render(root, size):
    result = subprocess.run(["rsvg-convert", "-w", str(size), "-h", str(size)], input=tile_svg(root, size).encode("utf-8"),
                            stdout=subprocess.PIPE, check=True)
    return Image.open(io.BytesIO(result.stdout)).convert("RGBA")


def main():
    root = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
    out = os.path.join(root, "docs", "eternal", "brand", "mockups", "3.4.3", "icons")
    os.makedirs(out, exist_ok=True)
    frames = {size: render(root, size) for size in SIZES}
    for size, image in frames.items():
        image.save(os.path.join(out, f"core-icon-{size}.png"))
    ico = os.path.join(out, "core.ico")
    frames[256].save(ico, format="ICO", sizes=[(s, s) for s in SIZES], append_images=[frames[s] for s in SIZES if s != 256])
    # Pillow rebuilds every size from the largest frame; write each size from its own render instead.
    write_ico(ico, [frames[s] for s in SIZES])
    if "--write" in sys.argv:
        data = open(ico, "rb").read()
        for target in TARGETS:
            with open(os.path.join(root, target), "wb") as handle:
                handle.write(data)
        render(root, 512).save(os.path.join(root, TITLE_PNG))
    print("Icons in " + out)


def write_ico(path, images):
    """A multi-size ICO with one PNG-compressed frame per size, each from its own render (crisp small sizes)."""
    blobs = []
    for image in images:
        buffer = io.BytesIO()
        image.save(buffer, format="PNG")
        blobs.append(buffer.getvalue())
    header = bytearray((0).to_bytes(2, "little") + (1).to_bytes(2, "little") + len(images).to_bytes(2, "little"))
    offset = 6 + 16 * len(images)
    entries = bytearray()
    for image, blob in zip(images, blobs):
        w, h = image.size
        entries += bytes([w % 256, h % 256, 0, 0]) + (1).to_bytes(2, "little") + (32).to_bytes(2, "little")
        entries += len(blob).to_bytes(4, "little") + offset.to_bytes(4, "little")
        offset += len(blob)
    with open(path, "wb") as handle:
        handle.write(header + entries + b"".join(blobs))


if __name__ == "__main__":
    main()
