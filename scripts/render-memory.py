"""Render Founder Prism's poster and seamless ASCII brain loop.

Requires NumPy, Pillow, FFmpeg, a monospace font, and Nilearn's fsaverage5
pial_left, pial_right, sulc_left and sulc_right GIFTI files. See README.
"""

import argparse
import base64
import gzip
import math
from pathlib import Path
import subprocess
import xml.etree.ElementTree as ET
import zlib

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

WIDTH, HEIGHT = 920, 610
CELL_WIDTH, CELL_HEIGHT = 6, 8
COLUMNS, ROWS = WIDTH // CELL_WIDTH, HEIGHT // CELL_HEIGHT
FRAMES, FPS = 216, 18
CHARACTERS = " .:;=+*ox%#@"
GRID_Y, GRID_X = np.mgrid[:ROWS, :COLUMNS]
ORBITS = [(364, 109, -0.23), (348, 146, 0.45), (305, 178, -0.63)]


def gifti_arrays(path):
    with gzip.open(path) as file:
        root = ET.parse(file).getroot()
    arrays = []
    for element in root.findall("DataArray"):
        data = zlib.decompress(base64.b64decode(element.findtext("Data")))
        dtype = {"NIFTI_TYPE_INT32": "<i4", "NIFTI_TYPE_FLOAT32": "<f4"}[
            element.attrib["DataType"]
        ]
        arrays.append(
            np.frombuffer(data, dtype=dtype).reshape(int(element.attrib["Dim0"]), -1)
        )
    return arrays


def read_cortex(directory):
    vertices, faces, folds = [], [], []
    for side in ["left", "right"]:
        points, triangles = gifti_arrays(directory / f"pial_{side}.gii.gz")
        faces.append(triangles + sum(map(len, vertices)))
        vertices.append(points)
        folds.append(gifti_arrays(directory / f"sulc_{side}.gii.gz")[0].ravel())
    points = np.vstack(vertices)
    points -= np.array([0, -17, 15])
    triangles = np.vstack(faces)
    corners = points[triangles]
    normals = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 0.0001)
    return points, triangles, normals, np.concatenate(folds)[triangles].mean(axis=1)


def glyph_tiles(font):
    tiles = []
    for index, char in enumerate(CHARACTERS):
        tile = Image.new("L", (CELL_WIDTH, CELL_HEIGHT))
        ImageDraw.Draw(tile).text(
            (0, -2), char, font=font, fill=min(255, 58 + index * 19)
        )
        tiles.append(np.asarray(tile))
    return np.stack(tiles)


def project_cortex(cortex, phase):
    points, triangles, normals, folds = cortex
    yaw = 0.58 + 0.19 * math.sin(phase)
    lift = 0.60 + 0.055 * math.cos(phase)
    right = np.array([math.cos(yaw), -math.sin(yaw), 0])
    forward = np.array(
        [math.sin(yaw) * math.cos(lift), math.cos(yaw) * math.cos(lift), math.sin(lift)]
    )
    up = np.cross(right, forward)
    x, y, depth = points @ right, points @ up, points @ forward
    roll = -0.14
    rotated_x = x * math.cos(roll) - y * math.sin(roll)
    rotated_y = x * math.sin(roll) + y * math.cos(roll)
    screen = np.stack(
        [
            WIDTH * 0.51 + rotated_x * 3.64,
            HEIGHT * 0.455 - rotated_y * 3.64 + 4 * math.cos(phase),
        ],
        axis=1,
    )
    raster = (screen / np.array([CELL_WIDTH, CELL_HEIGHT]) * 2)[triangles].astype(int)
    light = forward * 0.54 + up * 0.7 - right * 0.38
    highlight = np.clip(normals @ light, 0, 1)
    rim = (1 - np.clip(normals @ forward, 0, 1)) ** 3
    brightness = np.clip(86 + 120 * highlight + 28 * rim - 66 * folds, 21, 255)
    surface = Image.new("L", (COLUMNS * 2, ROWS * 2))
    draw = ImageDraw.Draw(surface)
    for index in np.argsort(depth[triangles].mean(axis=1)):
        draw.polygon(
            tuple(map(tuple, raster[index].tolist())), fill=int(brightness[index])
        )
    return (
        np.asarray(
            surface.resize((COLUMNS, ROWS), Image.Resampling.LANCZOS), dtype=float
        )
        / 255
    )


def draw_orbits(font, present, phase, particles):
    image = Image.new("L", (WIDTH, HEIGHT))
    draw = ImageDraw.Draw(image)
    for index, (radius_x, radius_y, tilt) in enumerate(ORBITS):
        for step in range(278):
            turn = math.tau * step / 278
            x, y = radius_x * math.cos(turn), radius_y * math.sin(turn)
            px = WIDTH * 0.51 + x * math.cos(tilt) - y * math.sin(tilt)
            py = HEIGHT * 0.47 + x * math.sin(tilt) + y * math.cos(tilt)
            col, row = int(px / CELL_WIDTH), int(py / CELL_HEIGHT)
            if not (0 <= row < ROWS and 0 <= col < COLUMNS):
                continue
            if present[row, col] and (math.sin(turn) < 0.5 or index != 0):
                continue
            direction = -1 if index == 1 else 1
            hot = (0.5 + 0.5 * math.cos(turn - phase * direction - index * 2)) ** 24
            intensity = int((37 + 144 * hot) * (1 if index == 0 else 0.8))
            draw.text(
                (int(px), int(py)), "." if step % 7 else "+", fill=intensity, font=font
            )
    for angle_seed, offset, strength, _, kind in particles:
        angle = angle_seed * math.tau
        travel = (offset + phase / math.tau) % 1
        radius = 1.22 - 0.31 * travel
        x = WIDTH * 0.51 + math.cos(angle) * WIDTH * 0.49 * radius
        y = HEIGHT * 0.47 + math.sin(angle) * HEIGHT * 0.47 * radius
        energy = math.sin(math.pi * travel) ** 2 * (0.25 + 0.75 * strength)
        draw.text(
            (int(x), int(y)),
            "+" if kind > 0.92 else ".",
            font=font,
            fill=int(90 * energy),
        )
    return image


def render_frame(cortex, font, tiles, particles, phase):
    surface = project_cortex(cortex, phase)
    present = surface > 0.038
    scan = (
        np.maximum(0, np.cos((GRID_X * 0.68 - GRID_Y * 0.43) * 0.076 - phase * 2)) ** 16
    )
    shade = np.clip((surface - 0.18) * 1.27, 0, 1)
    level = np.where(
        present, np.clip(shade * (0.83 + 0.17 * scan) + 0.09 * scan, 0, 1), 0
    )
    glyphs = tiles[np.floor(level * (len(CHARACTERS) - 1)).astype(int)]
    plane = glyphs.transpose(0, 2, 1, 3).reshape(
        ROWS * CELL_HEIGHT, COLUMNS * CELL_WIDTH
    )
    brain = Image.new("L", (WIDTH, HEIGHT))
    brain.paste(Image.fromarray(plane), (0, 0))
    orbits = draw_orbits(font, present, phase, particles)
    combined = np.maximum(np.asarray(orbits), np.asarray(brain))
    glow = np.asarray(
        Image.fromarray(combined).filter(ImageFilter.GaussianBlur(3)), dtype=float
    )
    return Image.fromarray(
        np.uint8(np.clip(combined.astype(float) * 1.13 + glow * 0.30, 0, 255))
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mesh-dir", type=Path, required=True)
    parser.add_argument("--font", required=True)
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "public/art",
    )
    parser.add_argument("--poster-only", action="store_true")
    args = parser.parse_args()
    args.output_dir.mkdir(parents=True, exist_ok=True)
    cortex = read_cortex(args.mesh_dir)
    font = ImageFont.truetype(args.font, 9)
    tiles = glyph_tiles(font)
    particles = np.random.default_rng(234).random((160, 5))
    poster = render_frame(cortex, font, tiles, particles, 0)
    poster.save(args.output_dir / "founder-memory.webp", quality=90, method=6)
    if args.poster_only:
        return
    command = [
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "gray",
        "-s",
        f"{WIDTH}x{HEIGHT}",
        "-r",
        str(FPS),
        "-i",
        "-",
        "-an",
        "-c:v",
        "libx264",
        "-crf",
        "20",
        "-preset",
        "slow",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        str(args.output_dir / "founder-memory.mp4"),
    ]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for index in range(FRAMES):
            frame = render_frame(
                cortex, font, tiles, particles, math.tau * index / FRAMES
            )
            encoder.stdin.write(frame.tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("FFmpeg failed to encode the animation")


if __name__ == "__main__":
    main()
