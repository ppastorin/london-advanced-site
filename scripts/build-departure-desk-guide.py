"""Generate the printable device guides and original install icons from the shared guide.

Run manually when setup-guide.json changes; the normal site build copies the reviewed
binary outputs so that production builds do not need Python, ReportLab, or Pillow.
"""
import json
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import Image, ImageDraw
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "departure-desk"
GUIDE = json.loads((ASSETS / "setup-guide.json").read_text(encoding="utf-8"))
W, H = A4
M = 38
COL = W - 2 * M
INK = colors.HexColor("#24362b")
GREEN = colors.HexColor("#315943")
AMBER = colors.HexColor("#e4a626")
MUTED = colors.HexColor("#516357")
PALE = colors.HexColor("#f0f3ef")
WHITE = colors.white
BODY = ParagraphStyle("body", fontName="Helvetica", fontSize=11.2, leading=14.7, textColor=INK, alignment=TA_LEFT)
SMALL = ParagraphStyle("small", parent=BODY, fontSize=10.1, leading=13.1, textColor=MUTED)
TITLE = ParagraphStyle("title", parent=BODY, fontName="Helvetica-Bold", fontSize=24, leading=27, textColor=INK)
HEAD = ParagraphStyle("head", parent=BODY, fontName="Helvetica-Bold", fontSize=14.2, leading=17.4, textColor=GREEN)

def clean(text):
    return escape(text.replace("→", " > ").replace("–", "-").replace("—", "-"))


def draw_par(c, text, x, top, width, style=BODY, markup=False):
    p = Paragraph(text if markup else clean(text), style)
    _, height = p.wrap(width, H)
    p.drawOn(c, x, top - height)
    return top - height


def draw_step(c, step, idx, y, compact=False):
    c.setFillColor(AMBER)
    c.roundRect(M, y - 15, 17, 15, 3, fill=1, stroke=0)
    c.setFont("Helvetica-Bold", 9.5)
    c.setFillColor(INK)
    c.drawCentredString(M + 8.5, y - 11, str(idx))
    body = f"<b>{clean(step['title'])}.</b> {clean(step['body'])}"
    y = draw_par(c, body, M + 25, y, COL - 25, BODY, markup=True)
    return y - (7 if compact else 9)


def generate_pdf(locale, data):
    dest = ASSETS / data["pdfName"]
    c = canvas.Canvas(str(dest), pagesize=A4, pageCompression=1, invariant=1)
    c.setTitle(data["title"])
    c.setAuthor("London Advanced")
    for page, platform in enumerate(data["platforms"], start=1):
        # A self-contained sheet for each operating system.
        c.setFillColor(INK)
        c.rect(0, H - 56, W, 56, fill=1, stroke=0)
        c.setFillColor(AMBER)
        c.rect(M, H - 42, 4, 25, fill=1, stroke=0)
        c.setFont("Helvetica-Bold", 14)
        c.setFillColor(WHITE)
        c.drawString(M + 12, H - 24, "LONDON ADVANCED")
        c.setFont("Helvetica", 9.5)
        c.drawString(M + 12, H - 39, "DEPARTURE DESK" if locale == "en" else "TABELLONI DELLE PARTENZE")
        y = H - 68
        y = draw_par(c, platform["title"], M, y, COL, TITLE) - 3
        y = draw_par(c, data["intro"], M, y, COL, SMALL) - 9
        for i, step in enumerate(platform["steps"], start=1):
            y = draw_step(c, step, i, y)
        # Platform-specific optional section.
        y = draw_par(c, platform["optionalTitle"], M, y, COL, HEAD) - 3
        y = draw_par(c, platform["optional"], M, y, COL, SMALL) - 8
        c.setStrokeColor(colors.HexColor("#d5ddd3"))
        c.line(M, y, W - M, y)
        y -= 13
        y = draw_par(c, data["dailyTitle"], M, y, COL, HEAD) - 6
        for i, step in enumerate(data["daily"], start=1):
            y = draw_step(c, step, i, y, compact=True)
        y = draw_par(c, data["careTitle"], M, y, COL, HEAD) - 3
        y = draw_par(c, data["care"], M, y, COL, SMALL) - 6
        # Short human-readable clickable source labels, not raw long URLs.
        sources = platform["sources"] + [data["careSource"]]
        links = "  |  ".join(
            f'<link href="{escape(s["url"], {chr(34): "&quot;"})}" color="#315943"><u>{clean(s["label"])}</u></link>'
            for s in sources
        )
        y = draw_par(c, f"<b>{clean(data['sourcesTitle'])}:</b> {links}", M, y, COL, SMALL, markup=True)
        if y < 36:
            raise RuntimeError(f"Page {page} {locale} too long: footer clearance {y:.1f}")
        c.setStrokeColor(colors.HexColor("#d5ddd3"))
        c.line(M, 28, W - M, 28)
        c.setFillColor(MUTED)
        c.setFont("Helvetica", 8.4)
        c.drawString(M, 16, data["pdfFooter"])
        c.drawRightString(W - M, 16, f"{page} / 2")
        c.showPage()
        print(f"{locale} page {page}: bottom {y:.1f} pt")
    c.save()


def generate_icon(size):
    # Original stylised dot-matrix departures on a dark square, drawn at 512px
    # then scaled for each OS's launcher requirements.
    image = Image.new("RGB", (512, 512), "#101511")
    d = ImageDraw.Draw(image)
    d.rounded_rectangle((56, 103, 456, 409), radius=25, fill="#080906", outline="#414942", width=6)
    for row in range(3):
        for col in range(12):
            x, y = 93 + col * 29, 161 + row * 84
            color = "#ffbf32" if col < (8-row) or col >= 10 else "#3d3520"
            d.ellipse((x-8, y-8, x+8, y+8), fill=color)
    image = image.resize((size, size), Image.Resampling.LANCZOS)
    image.save(ASSETS / f"icon-{size}.png", optimize=True)

if __name__ == "__main__":
    for locale, guide in GUIDE.items():
        generate_pdf(locale, guide)
    for size in (180, 192, 512):
        generate_icon(size)
