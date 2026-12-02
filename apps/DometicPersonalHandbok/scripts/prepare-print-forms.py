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
LEAVE_EMPLOYER_FIELDS = {
    "Mottagningsdatum_dag_0",
    "Sista_svarsdag_dag_10",
    "Mottagarens_namn",
    "Mottagarens_underskrift",
    "Motivering_vid_avslag_delbeslut",
    "Beslutsdatum",
    "Ansvarig_chef_underskrift",
    "Datum_da_skriftligt_besked_lamnats",
}
GLASSES_CHECKS = [
    ("Synundersokning", "Synundersökning", (111, 234, 120, 243)),
    ("Skyddsglasogon", "Skyddsglasögon med fasta sidoskydd", (111, 249, 120, 258)),
    ("Terminalglasogon", "Terminalglasögon", (111, 264, 120, 273)),
    ("Terminalglasogon_sidoskydd", "Terminalglasögon med fasta sidoskydd", (111, 279, 120, 288)),
    ("Lagning", "Lagning av glasögon", (111, 294, 120, 303)),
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


def repair_pdf(path, glasses=False, leave=False):
    pdf = fitz.open(path)
    removed = []
    added = []
    adjusted = []
    for page in pdf:
        for widget in list(page.widgets() or []):
            if paper_only(widget) or (leave and widget.field_name in LEAVE_EMPLOYER_FIELDS):
                removed.append(widget.field_name)
                # Delete the control, not the printed line, box, or label.
                page.delete_widget(widget)

    if glasses:
        page = pdf[0]
        existing = {w.field_name: w for w in page.widgets() or []}
        layout_needed = any(
            name not in existing
            or any(abs(a - b) > 0.01 for a, b in zip(existing[name].rect, rect))
            for name, _, rect in GLASSES_CHECKS
        )
        if layout_needed:
            # One vertical list, with matching spacing, alignment and typeface.
            page.draw_rect(fitz.Rect(109, 231, 536, 307), color=None, fill=(1, 1, 1))
            for name, label, rect in GLASSES_CHECKS:
                page.insert_text((125, rect[3] - 1), label, fontname="helv", fontsize=9.5)
                if name in existing:
                    existing[name].rect = fitz.Rect(rect)
                    existing[name].update()
            adjusted.append("glasses_choice_layout")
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

    if leave:
        page = pdf[0]
        existing = {w.field_name: w for w in page.widgets() or []}
        if "Ev_skidresa" in existing:
            page.delete_widget(existing["Ev_skidresa"])
            removed.append("Ev_skidresa")
            # The source artwork contains the printed example. Clear the inner
            # area without touching the box border or the heading above it.
            page.draw_rect(fitz.Rect(84, 327, 541, 352.5), color=None, fill=(1, 1, 1))
            notes = existing["Ovrig_komplettering"]
            notes.rect = fitz.Rect(85.2, 327.5, 539.5, 351.5)
            notes.field_flags |= fitz.PDF_TX_FIELD_IS_MULTILINE
            notes.update()
            adjusted.append("Ovrig_komplettering")

    if removed or added or adjusted:
        path.write_bytes(pdf.tobytes(garbage=4, deflate=True))
    pdf.close()
    return removed, added, adjusted


def main():
    catalog_path = ROOT / "catalog.json"
    catalog = json.loads(catalog_path.read_text())
    glasses = next(d for d in catalog["documents"] if d["id"] == "pers015-blankett")
    glasses_paths = {ROOT / glasses["path"], ROOT / "blanketter/PERS_015_Rekvisitation_glasogon.pdf"}
    leave = next(d for d in catalog["documents"] if d["id"] == "pers021-ledighetsansokan")
    leave_paths = {ROOT / leave["path"]}
    changed = set()
    for path in sorted(ROOT.rglob("*.pdf")):
        removed, added, adjusted = repair_pdf(path, glasses=path in glasses_paths, leave=path in leave_paths)
        if removed or added or adjusted:
            changed.add(path)
            print(f"{path.relative_to(ROOT)}: removed {removed}; added {added}; adjusted {adjusted}")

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
