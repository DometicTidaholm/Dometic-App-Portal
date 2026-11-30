"""Export preview PDFs for the Office originals in the published catalog."""

from hashlib import sha256
import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
FORMATS = {"DOC", "DOCX", "PPT", "PPTX"}


def file_hash(path):
    return sha256(path.read_bytes()).hexdigest()


def build():
    catalog_path = ROOT / "catalog.json"
    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    changed = 0
    with TemporaryDirectory(prefix="personalhandbok-") as temporary:
        work = Path(temporary)
        profile = (work / "libreoffice").as_uri()
        for document in catalog["documents"]:
            if document["kind"] != "document" or document["format"] not in FORMATS:
                continue
            source = ROOT / document["path"]
            source_hash = file_hash(source)
            if document.get("sha256") not in (None, source_hash):
                raise ValueError(f"Uppdatera originalets katalogpost först: {document['path']}")

            relative = Path("forhandsvisningar") / document["id"] / source.with_suffix(".pdf").name
            destination = ROOT / relative
            previous = document.get("preview", {})
            if (
                previous.get("sourceSha256") == source_hash
                and previous.get("path") == relative.as_posix()
                and destination.is_file()
                and previous.get("sha256") == file_hash(destination)
            ):
                continue

            soffice = shutil.which("soffice") or shutil.which("libreoffice")
            if not soffice:
                raise RuntimeError("Installera LibreOffice för att skapa PDF-förhandsvisningar.")
            output = work / source.with_suffix(".pdf").name
            subprocess.run(
                [soffice, f"-env:UserInstallation={profile}", "--headless",
                 "--convert-to", "pdf", "--outdir", str(work), str(source)],
                check=True,
            )
            with output.open("rb") as pdf:
                if pdf.read(5) != b"%PDF-":
                    raise ValueError(f"Ogiltig PDF för {document['path']}")
            document["sha256"] = source_hash
            document["preview"] = {
                "path": relative.as_posix(),
                "sha256": file_hash(output),
                "sourceSha256": source_hash,
            }
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(output, destination)
            changed += 1

    if changed:
        catalog_path.write_text(
            json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
    print(f"{changed} PDF-förhandsvisningar uppdaterade.")


if __name__ == "__main__":
    build()
