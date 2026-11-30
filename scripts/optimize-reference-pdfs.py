#!/usr/bin/env python3
"""Prepare email-sized PDF masters from the original designs using Ghostscript."""

import argparse
from pathlib import Path
import shutil
import subprocess
import tempfile


ROOT = Path(__file__).resolve().parents[1]
MASTERS = {
    "comparison-v3-ca.pdf": "CA_PLANTILLA_Domèstic_Simulació_Factura_Som Energia.pdf",
    "comparison-v3-es.pdf": "ES_PLANTILLA_Domèstic_Simulació_Factura_Som Energia.pdf",
    "comparison-v3-business-ca.pdf": "EiE_20_CA_PLANTILLA_Comparativa_Factura_Som_Energia.pdf",
    "comparison-v3-business-es.pdf": "EiE_20_ES_PLANTILLA_Comparativa_Factura_Som_Energia.pdf",
}
COLOR_SETTINGS = "<< /QFactor 0.5 /HSamples [1 1 1 1] /VSamples [1 1 1 1] >>"
DISTILLER_SETTINGS = (
    f"<< /ColorImageDict {COLOR_SETTINGS} /ColorACSImageDict {COLOR_SETTINGS} "
    "/GrayImageDict << /QFactor 0.5 >> >> setdistillerparams"
)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=ROOT / "assets" / "reference")
    args = parser.parse_args()
    gs = shutil.which("gs")
    if not gs:
        parser.error("Ghostscript is required locally (Debian/Ubuntu: sudo apt install ghostscript).")

    subprocess.run([gs, "--version"], check=True)
    args.output_dir.mkdir(parents=True, exist_ok=True)
    # Always read the originals: recompressing a JPEG-compressed master loses quality.
    with tempfile.TemporaryDirectory(prefix="reference-pdfs-") as temporary:
        for name, original in MASTERS.items():
            source = ROOT / "assets" / original
            output = Path(temporary) / name
            image_settings = ["-dDownsampleColorImages=false", "-dDownsampleGrayImages=false"]
            if "-business-" in name:
                # Reduce oversized artwork/screenshots, keeping low-resolution covers intact.
                image_settings = [
                    "-dDownsampleColorImages=true", "-dDownsampleGrayImages=true",
                    "-dColorImageResolution=200", "-dGrayImageResolution=200",
                    "-dColorImageDownsampleThreshold=1.5", "-dGrayImageDownsampleThreshold=1.5",
                    "-dColorImageDownsampleType=/Bicubic", "-dGrayImageDownsampleType=/Bicubic",
                ]
            subprocess.run([
                gs, "-q", "-sDEVICE=pdfwrite", "-dCompatibilityLevel=1.7",
                "-dNOPAUSE", "-dBATCH", "-dSAFER", "-dPreserveAnnots=true",
                "-dEmbedAllFonts=true", "-dSubsetFonts=true",
                *image_settings,
                "-dDownsampleMonoImages=false", "-dAutoFilterColorImages=true",
                "-dAutoFilterGrayImages=true", f"-sOutputFile={output}",
                "-c", DISTILLER_SETTINGS, "-f", str(source),
            ], check=True)
            shutil.copyfile(output, args.output_dir / name)
            print(f"{name}: {source.stat().st_size:,} -> {output.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
