"""Keep signatures/leave decisions on paper and repair the glasses form.

Run from any directory with Python and PyMuPDF installed. Both catalog-linked
PDFs and legacy PDF aliases are updated. Existing page artwork is retained.
"""

from pathlib import Path
import hashlib
import json
import re

import fitz


ROOT = Path(__file__).resolve().parents[1]
SIGNATURE = re.compile(r"underskrift|namnteckning|signature|signatur|\bsign\.", re.I)
ATTESTATION = re.compile(r"\battest", re.I)
MANUAL_FIELDS = {
    "Beslut_Beviljas",
    "Beslut_Beviljas_ej",
    # This cell belongs to the rehabilitation plan's signature section.
    "Ev_Facklig_representant",
}
GLASSES_CHECKS = [
    ("Synundersokning", "Synundersökning", (111, 234, 120, 243)),
    ("Skyddsglasogon", "Skyddsglasögon med fasta sidoskydd", (111, 261, 120, 270)),
    ("Terminalglasogon", "Terminalglasögon", (294, 261, 303, 270)),
    ("Terminalglasogon_sidoskydd", "Terminalglasögon med fasta sidoskydd", (404, 234, 413, 243)),
    ("Lagning", "Lagning av glasögon", (111, 288, 120, 297)),
]
GLASSES_TEXT = [
    ("Anstnr", "Anställningsnummer", (111, 359, 280, 372)),
    ("Namn", "Namn", (310, 359, 535, 372)),
    ("Avdelning", "Avdelning", (361, 416, 535, 429)),
    ("Datum", "Datum", (111, 472, 277, 485)),
    ("Ansvarig_chef", "Ansvarig chef, namnförtydligande", (111, 543, 340, 556)),
]


def paper_only(widget):
    # Prefer the actual label: Datum_underskrift is a date, not a signature.
    label = (widget.field_label or widget.field_name or "").replace("_", " ")
    return bool(
        widget.field_type == fitz.PDF_WIDGET_TYPE_SIGNATURE
        or widget.field_name in MANUAL_FIELDS
        or SIGNATURE.search(label)
        or ATTESTATION.search(label)
    )


def repair_pdf(path, glasses=False):
    pdf = fitz.open(path)
    removed = []
    added = []
    for page in pdf:
        for widget in list(page.widgets() or []):
            if paper_only(widget):
                removed.append(widget.field_name)
                # Delete the control, not the printed line, box, or label.
                page.delete_widget(widget)

    if glasses:
        page = pdf[0]
        existing = {w.field_name for w in page.widgets() or []}
        if "Terminalglasogon" not in existing:
            # Make space for a checkbox without covering the preceding option.
            page.draw_rect(fitz.Rect(290, 258, 394, 273), color=None, fill=(1, 1, 1))
            page.insert_text((308, 269), "Terminalglasögon", fontname="helv", fontsize=9.5)
        for name, label, rect in GLASSES_CHECKS + GLASSES_TEXT:
            if name in existing:
                continue
            check = name in {field[0] for field in GLASSES_CHECKS}
            widget = fitz.Widget()
            widget.field_type = fitz.PDF_WIDGET_TYPE_CHECKBOX if check else fitz.PDF_WIDGET_TYPE_TEXT
            widget.field_name, widget.field_label, widget.rect = name, label, fitz.Rect(rect)
            widget.field_value = "Off" if check else ""
            widget.field_flags = 0
            widget.text_color = (0, 0, 0)
            widget.text_font = "ZaDb" if check else "Helv"
            widget.text_fontsize = 0 if check else 10
            widget.border_width = 0.7 if check else 0
            widget.border_color = (0, 0, 0) if check else None
            page.add_widget(widget)
            added.append(name)

    if removed or added:
        path.write_bytes(pdf.tobytes(garbage=4, deflate=True))
    pdf.close()
    return removed, added


def main():
    catalog_path = ROOT / "catalog.json"
    catalog = json.loads(catalog_path.read_text())
    glasses = next(d for d in catalog["documents"] if d["id"] == "pers015-blankett")
    glasses_paths = {ROOT / glasses["path"], ROOT / "blanketter/PERS_015_Rekvisitation_glasogon.pdf"}
    changed = set()
    for path in sorted(ROOT.rglob("*.pdf")):
        removed, added = repair_pdf(path, glasses=path in glasses_paths)
        if removed or added:
            changed.add(path)
            print(f"{path.relative_to(ROOT)}: removed {removed}; added {added}")

    for document in catalog["documents"]:
        path = ROOT / document["path"]
        if path not in changed:
            continue
        with fitz.open(path) as pdf:
            fields = [w for page in pdf for w in page.widgets() or []]
            assert not any(paper_only(w) for w in fields), path
            document.update(fillable=bool(fields), fieldCount=len(fields), pages=len(pdf))
        document.update(
            size=path.stat().st_size,
            sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
            updated="2026-11-30",
        )
    if changed:
        glasses["text"] = glasses["title"] + " Ifyllbar blankett Synundersökning Skyddsglasögon Terminalglasögon Lagning"
        catalog_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n")
    print(f"Updated {len(changed)} PDFs.")


if __name__ == "__main__":
    main()
