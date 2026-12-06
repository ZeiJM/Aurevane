"""Import a pair of painted nine-panel character masters into the V7 catalogue."""

from argparse import ArgumentParser
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image, ImageOps
from scipy.ndimage import binary_propagation, label, map_coordinates

from authored_character_catalogue import ART_ROOT, EXPRESSION_NAMES, PORTRAIT_SIZE, VARIANTS
from import_authored_character import FRAME_HEIGHT, FRAME_WIDTH, frame, separators


HEIGHT = FRAME_HEIGHT
WIDTH = FRAME_WIDTH
Y, X = np.mgrid[:HEIGHT, :WIDTH]
CENTRE = WIDTH / 2
TAU = np.pi * 2


def panel(sheet, index, inset=4):
    column, row = index % 3, index // 3
    return sheet.crop((
        round(column * sheet.width / 3) + inset,
        round(row * sheet.height / 3) + inset,
        round((column + 1) * sheet.width / 3) - inset,
        round((row + 1) * sheet.height / 3) - inset,
    ))


def transparent_figure(cell, name):
    pixels = np.array(cell.convert("RGBA"))
    alpha = pixels[:, :, 3]
    rgb = pixels[:, :, :3].astype(np.int16)
    light_matte = (rgb.min(axis=2) > 218) & (np.ptp(rgb, axis=2) < 25)
    color_matte = light_matte & ((alpha < 253) | (rgb.min(axis=2) > 241))
    passable = color_matte | (alpha < 48)
    seed = np.zeros(alpha.shape, bool)
    seed[[0, -1], :] = passable[[0, -1], :]
    seed[:, [0, -1]] = passable[:, [0, -1]]
    alpha[binary_propagation(seed, mask=passable)] = 0

    core = alpha > 110
    components, _ = label(core, structure=np.ones((3, 3), dtype=int))
    areas = np.bincount(components.ravel())
    areas[0] = 0
    if not areas.any():
        raise ValueError(f"{name}: empty body slot")
    main = components == areas.argmax()
    if not 0.04 < np.mean(main) < 0.60:
        raise ValueError(f"{name}: unexpected sprite figure coverage {np.mean(main):.2f}")
    # The cell may contain a thin fragment of the sheet gutter. Retain the
    # main figure and its antialiasing, while dropping detached matte fragments.
    padding = np.zeros(main.shape, bool)
    box = Image.fromarray(main).getbbox()
    x0, y0, x1, y1 = box
    padding[max(0, y0 - 3):min(alpha.shape[0], y1 + 3),
            max(0, x0 - 3):min(alpha.shape[1], x1 + 3)] = True
    alpha[~padding] = 0
    alpha[(components != 0) & ~main] = 0
    figure = Image.fromarray(pixels, "RGBA")
    return figure.crop(figure.getbbox())


def sheet_art(sheet, name):
    try:
        figures = [
            transparent_figure(panel(sheet, 5 + facing), f"{name} view {facing}")
            for facing in range(4)
        ]
        portraits = [panel(sheet, expression, inset=7) for expression in range(5)]
    except ValueError:
        # Some masters arrange all four facings along the bottom. Locate
        # where the portrait backgrounds end before reading that sprite band.
        pixels = np.asarray(sheet.convert("RGBA"), dtype=np.int16)
        colors = pixels[:, :, :3]
        pale_matte = (colors.min(axis=2) > 218) & (np.ptp(colors, axis=2) < 25)
        foreground = (pixels[:, :, 3] > 190) & ~pale_matte
        density = foreground.mean(axis=1)
        window = max(8, sheet.height // 40)
        start = next((
            y for y in range(round(sheet.height * 0.53), round(sheet.height * 0.76))
            if density[y:y + window].mean() < 0.41
            and density[y - window:y].mean() > 0.51
        ), round(sheet.height * 2 / 3))
        columns = separators(foreground[start:].mean(axis=0), 4)
        figures = []
        for facing in range(4):
            left, right = columns[facing:facing + 2]
            cell = sheet.crop((left + 2, start, right - 2, sheet.height - 1))
            figures.append(transparent_figure(cell, f"{name} four-column view {facing}"))

        middle = round(start / 2)
        portraits = [
            sheet.crop((round(i * sheet.width / 3) + 5, 5,
                        round((i + 1) * sheet.width / 3) - 5, middle - 4))
            for i in range(3)
        ]
        occupied = np.flatnonzero(
            (pixels[middle + 6:start - 6, :, 3] > 240).mean(axis=0) > 0.82
        )
        left, right = 0, sheet.width
        if occupied.size:
            left, right = int(occupied[0]), int(occupied[-1]) + 1
        slots = 2 if right - left < sheet.width * 0.81 else 3
        portraits.extend(
            sheet.crop((round(left + i * (right - left) / slots) + 5, middle + 4,
                        round(left + (i + 1) * (right - left) / slots) - 5, start - 4))
            for i in range(2)
        )
    return portraits, figures

def warp(source, dx, dy):
    coordinates = (Y - dy, X - dx)
    warped = np.stack([
        map_coordinates(source[:, :, channel], coordinates, order=1, mode="constant")
        for channel in range(4)
    ], axis=2)
    alpha = warped[:, :, 3:4]
    warped[:, :, :3] /= np.maximum(alpha, 1e-6)
    return Image.fromarray(np.round(np.clip(warped, 0, 1) * 255).astype(np.uint8), "RGBA")


def rig(standing, facing):
    raw = np.asarray(standing).astype(np.float32) / 255
    raw[:, :, :3] *= raw[:, :, 3:4]
    side = facing in (1, 3)
    direction = -1 if facing == 3 else 1
    leg = np.clip((Y - 71) / 41, 0, 1)
    hips = np.clip((Y - 49) / 29, 0, 1) * (1 - 0.54 * leg)
    arm = np.clip((Y - 47) / 15, 0, 1) * np.clip((96 - Y) / 13, 0, 1)
    lane = np.tanh((X - CENTRE) / 8)
    coat = np.maximum(0, 1 - np.abs(Y - 88) / 20)

    walk = []
    for tick in range(8):
        phase = tick * TAU / 8
        swing = np.sin(phase)
        reaching = np.cos(phase) * leg * lane
        lift = np.maximum(0, swing * lane) * (6 if side else 8) * leg
        stride = reaching * (5.8 * direction if side else 1.5)
        hands = np.sin(phase - 0.8) * arm * lane
        x = stride + swing * coat * lane * 1.4 - hands * (3.2 if side else 1.4)
        y = -lift - hips * swing ** 2 + (0 if side else reaching * (2.1 if facing == 0 else -2.1))
        walk.append(warp(raw, x, y))

    grounded = np.clip((113 - Y) / 75, 0, 1)
    attack, cast, strike = [], [], []
    for t in (0, 0.45, 1, 0.55, 0.20, 0, 0, 0):
        attack.append(warp(
            raw,
            t * direction * (6 * grounded + 3 * arm) if side else t * arm * lane * 4,
            t * (-arm * 3 + (0 if side else grounded * (3 if facing == 0 else -3))),
        ))
        cast.append(warp(raw, t * lane * arm * 9, -t * (arm * 12 + grounded * 2)))
        strike.append(warp(
            raw, -t * direction * grounded * (6 if side else 2), t * grounded * 4
        ))
    collapse = frame(standing.crop(standing.getbbox()).rotate(
        80 * direction, expand=True, resample=Image.Resampling.BICUBIC
    ), width=92, height=47, footline=112)
    tipping = frame(standing.crop(standing.getbbox()).rotate(
        38 * direction, expand=True, resample=Image.Resampling.BICUBIC
    ), width=92, height=98, footline=112)
    return [[standing] * 8, walk, attack, cast, strike, [standing, tipping, *([collapse] * 6)]]


def write_variant(master, folder):
    folder.mkdir()
    with Image.open(master) as source:
        if min(source.size) < 900 or not 0.85 < source.width / source.height < 1.18:
            raise ValueError(f"{master}: expected a near-square high-resolution 3×3 sheet")
        portraits, figures = sheet_art(source, master)
        for expression, cell in zip(EXPRESSION_NAMES, portraits, strict=True):
            portrait = ImageOps.fit(cell.convert("RGB"), PORTRAIT_SIZE)
            portrait.save(folder / f"{expression}.webp", quality=90, method=5)
            if expression == "neutral":
                icon = portrait.crop((57, 27, 391, 361)).resize((128, 128), Image.Resampling.LANCZOS)
                icon.save(folder / "icon.webp", quality=90, method=5)
        atlas = Image.new("RGBA", (32 * WIDTH, 6 * HEIGHT))
        for facing, figure in enumerate(figures):
            standing = frame(figure)
            for row, animation in enumerate(rig(standing, facing)):
                for tick, picture in enumerate(animation):
                    atlas.alpha_composite(picture, ((facing * 8 + tick) * WIDTH, row * HEIGHT))
        atlas.save(folder / "sprites.webp", quality=87, method=5)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("key")
    parser.add_argument("masters", type=Path, nargs=2)
    parser.add_argument("--art-root", type=Path, default=ART_ROOT)
    args = parser.parse_args()
    output = args.art_root / args.key
    if output.exists():
        raise FileExistsError(f"Character already exists at {output}")
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output.parent) as work:
        build = Path(work) / args.key
        build.mkdir()
        for variant, master in zip(VARIANTS, args.masters, strict=True):
            write_variant(master, build / variant)
        build.rename(output)
    print(f"Packed {args.key} with two portrait and motion sets.")


if __name__ == "__main__":
    main()
