from datetime import datetime
from pathlib import Path
import math
import shutil
from PIL import Image, ImageDraw, ImageOps

ROOT = Path("android/app/src/main/res")
MARK_OUT = Path("assets/nagrikai-logo-mark.png")
BADGE_OUT = Path("public/nagrikai-logo.png")
BG = (8, 13, 18, 255)


def lerp_color(c1, c2, t):
    return tuple(round(a + (b - a) * t) for a, b in zip(c1, c2))


def draw_thick_segment(draw, p1, p2, width, color):
    draw.line([p1, p2], fill=color, width=width)
    r = width / 2
    for x, y in (p1, p2):
        draw.ellipse((x - r, y - r, x + r, y + r), fill=color)


def draw_gradient_segment(draw, p1, p2, width, c_start, c_end, steps=160):
    x1, y1 = p1
    x2, y2 = p2
    r = width / 2
    for i in range(steps + 1):
        t = i / steps
        x = x1 + (x2 - x1) * t
        y = y1 + (y2 - y1) * t
        col = lerp_color(c_start, c_end, t)
        draw.ellipse((x - r, y - r, x + r, y + r), fill=col)


def draw_arc_polyline(draw, cx, cy, radius, start_deg, end_deg, width, color, steps=96):
    r_dot = width / 2
    for i in range(steps + 1):
        ang = math.radians(start_deg + (end_deg - start_deg) * (i / steps))
        x = cx + radius * math.cos(ang)
        y = cy + radius * math.sin(ang)
        draw.ellipse((x - r_dot, y - r_dot, x + r_dot, y + r_dot), fill=color)


def render_emblem_mark(size=1024):
    """Render the transparent-background NagrikAI Civic Beacon N mark."""
    ss = 2
    w = size * ss
    img = Image.new("RGBA", (w, w), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    s = w / 100.0
    stroke_w = round(10.5 * s)

    p_bottom_left = (27 * s, 73 * s)
    p_top_left = (27 * s, 29 * s)
    p_bottom_right = (69 * s, 73 * s)
    p_right_stem_top = (69 * s, 47 * s)

    c_deep = (24, 185, 136, 255)
    c_mid = (43, 217, 162, 255)
    c_bright = (92, 243, 196, 255)
    c_mint_hi = (216, 255, 242, 255)

    draw_gradient_segment(draw, p_bottom_left, p_top_left, stroke_w, c_deep, c_mid)
    draw_gradient_segment(draw, p_top_left, p_bottom_right, stroke_w, c_mid, c_deep)
    draw_gradient_segment(draw, p_bottom_right, p_right_stem_top, stroke_w, c_deep, c_bright)

    # Beacon node
    nx, ny = 69 * s, 29 * s
    nr = 6.2 * s
    for i in range(40, 0, -1):
        t = i / 40
        rr = nr * t
        col = lerp_color(c_mint_hi, c_mid, t)
        draw.ellipse((nx - rr, ny - rr, nx + rr, ny + rr), fill=col)

    # Signal arc
    draw_arc_polyline(
        draw,
        nx,
        ny,
        12.5 * s,
        start_deg=-80,
        end_deg=-10,
        width=round(3.4 * s),
        color=(92, 243, 196, 230),
    )

    return img.resize((size, size), Image.Resampling.LANCZOS)


def render_badged_logo(size=1024):
    """Render the full rounded-square dark-slate & emerald-rimmed badge logo."""
    ss = 2
    w = size * ss
    badge = Image.new("RGBA", (w, w), (0, 0, 0, 0))
    draw = ImageDraw.Draw(badge)

    s = w / 100.0
    pad = round(2 * s)
    radius = round(24 * s)

    # Diagonal gradient background inside rounded rect
    grad = Image.new("RGBA", (w, w), (0, 0, 0, 0))
    g_draw = ImageDraw.Draw(grad)
    c1 = (17, 32, 43, 255)
    c2 = (7, 13, 18, 255)
    for y in range(w):
        t = y / max(1, w - 1)
        col = lerp_color(c1, c2, t)
        g_draw.line([(0, y), (w, y)], fill=col)

    # Subtle radial glow behind top-right node
    glow = Image.new("RGBA", (w, w), (0, 0, 0, 0))
    gl_draw = ImageDraw.Draw(glow)
    gx, gy = 68 * s, 30 * s
    max_r = 55 * s
    for step in range(60, 0, -1):
        t = step / 60
        r = max_r * t
        alpha = round(56 * ((1 - t) ** 2))
        gl_draw.ellipse((gx - r, gy - r, gx + r, gy + r), fill=(43, 217, 162, alpha))

    mask = Image.new("L", (w, w), 0)
    m_draw = ImageDraw.Draw(mask)
    m_draw.rounded_rectangle((pad, pad, w - pad, w - pad), radius=radius, fill=255)

    composed = Image.alpha_composite(grad, glow)
    badge.paste(composed, (0, 0), mask)

    # Crisp emerald rim composited onto the opaque dark badge
    rim_layer = Image.new("RGBA", (w, w), (0, 0, 0, 0))
    rim_draw = ImageDraw.Draw(rim_layer)
    rim_draw.rounded_rectangle(
        (pad + s, pad + s, w - pad - s, w - pad - s),
        radius=radius - round(s),
        outline=(43, 217, 162, 88),
        width=max(2, round(1.8 * s)),
    )
    badge = Image.alpha_composite(badge, rim_layer)

    emblem = render_emblem_mark(size).resize((w, w), Image.Resampling.LANCZOS)
    badge = Image.alpha_composite(badge, emblem)
    return badge.resize((size, size), Image.Resampling.LANCZOS)


def main():
    mark = render_emblem_mark(1024)
    MARK_OUT.parent.mkdir(parents=True, exist_ok=True)
    mark.save(MARK_OUT, "PNG", optimize=True)
    print("Created:", MARK_OUT)

    badged = render_badged_logo(1024)
    BADGE_OUT.parent.mkdir(parents=True, exist_ok=True)
    badged.save(BADGE_OUT, "PNG", optimize=True)
    print("Created:", BADGE_OUT)

    bbox = mark.getchannel("A").getbbox()
    cropped_mark = mark.crop(bbox) if bbox else mark

    backup = Path("android") / f"launcher-icon-backup-{datetime.now():%Y%m%d-%H%M%S}"

    densities = {
        "mdpi": 1,
        "hdpi": 1.5,
        "xhdpi": 2,
        "xxhdpi": 3,
        "xxxhdpi": 4,
    }

    def save_image(path, image):
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists():
            backup_path = backup / path.relative_to(Path("android"))
            backup_path.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(path, backup_path)
        image.save(path, "PNG", optimize=True)
        print("Created:", path)

    for density, scale in densities.items():
        size = round(48 * scale)
        canvas = Image.new("RGBA", (size, size), BG)
        icon_tile = ImageOps.contain(
            badged,
            (round(size * 0.88), round(size * 0.88)),
            method=Image.Resampling.LANCZOS,
        )
        canvas.alpha_composite(
            icon_tile,
            ((size - icon_tile.width) // 2, (size - icon_tile.height) // 2),
        )
        save_image(ROOT / f"mipmap-{density}/ic_launcher.png", canvas)

        round_canvas = Image.new("RGBA", (size, size), BG)
        round_mark = ImageOps.contain(
            cropped_mark,
            (round(size * 0.62), round(size * 0.62)),
            method=Image.Resampling.LANCZOS,
        )
        round_canvas.alpha_composite(
            round_mark,
            ((size - round_mark.width) // 2, (size - round_mark.height) // 2),
        )
        save_image(ROOT / f"mipmap-{density}/ic_launcher_round.png", round_canvas)

        adaptive_size = round(108 * scale)
        foreground = Image.new("RGBA", (adaptive_size, adaptive_size), (0, 0, 0, 0))
        fg_mark = ImageOps.contain(
            cropped_mark,
            (round(adaptive_size * 0.54), round(adaptive_size * 0.54)),
            method=Image.Resampling.LANCZOS,
        )
        foreground.alpha_composite(
            fg_mark,
            (
                (adaptive_size - fg_mark.width) // 2,
                (adaptive_size - fg_mark.height) // 2,
            ),
        )
        save_image(ROOT / f"mipmap-{density}/ic_launcher_foreground.png", foreground)

    # Update Android splash screens preserving existing dimensions
    for splash_path in sorted(ROOT.glob("drawable*/splash.png")):
        with Image.open(splash_path) as existing:
            sw, sh = existing.size
        splash_canvas = Image.new("RGB", (sw, sh), BG[:3])
        logo_dim = max(64, round(min(sw, sh) * 0.24))
        splash_badge = ImageOps.contain(
            badged, (logo_dim, logo_dim), method=Image.Resampling.LANCZOS
        )
        splash_rgba = splash_canvas.convert("RGBA")
        splash_rgba.alpha_composite(
            splash_badge,
            ((sw - splash_badge.width) // 2, (sh - splash_badge.height) // 2),
        )
        save_image(splash_path, splash_rgba.convert("RGB"))

    color_file = ROOT / "values/ic_launcher_background.xml"
    color_file.parent.mkdir(parents=True, exist_ok=True)
    if color_file.exists():
        backup_path = backup / color_file.relative_to(Path("android"))
        backup_path.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(color_file, backup_path)

    color_file.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<resources>\n'
        '    <color name="ic_launcher_background">#080D12</color>\n'
        '</resources>\n',
        encoding="utf-8",
    )

    print("\nNagrikAI launcher icons and splash screens generated successfully!")
    print("Backup location:", backup)


if __name__ == "__main__":
    main()
