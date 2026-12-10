"""Build the trial model and export it for the page and for CAD programs.

    python tools/build_cad.py dist

writes dist/model.glb, dist/model.step and dist/model.json (where the page
turns the moving parts, in the model's own axes and metres) for the current
design, a model-<id>.glb for each other design in cad/variants.py, and
dist/variants.json listing them all with their overall sizes.

Needs Python 3.11 to 3.14 with cad/requirements.txt installed.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from build123d import export_gltf, export_step  # noqa: E402

from cad.dimensions import Dimensions  # noqa: E402
from cad.model import REST, assembly, build_parts  # noqa: E402
from cad.variants import VARIANTS  # noqa: E402


def _pivots(d: Dimensions) -> dict:
    return {"dial": [0.0, d.dial_face_y / 1000, d.dial_centre_z / 1000], "rest": REST}


def _export_glb(model, path: Path) -> None:
    # Tolerances are in millimetres and radians: fine enough for a round globe on screen.
    ok = export_gltf(model, str(path), binary=True, linear_deflection=0.4, angular_deflection=0.2)
    if not ok:
        raise SystemExit(f"glTF export failed: {path}")


def main(out: str) -> None:
    folder = Path(out)
    folder.mkdir(parents=True, exist_ok=True)
    listed = []
    for key, (label, d) in VARIANTS.items():
        model = assembly(build_parts(d))
        # The current design keeps the names the page and downloads have always used.
        glb = folder / ("model.glb" if key == "current" else f"model-{key}.glb")
        _export_glb(model, glb)
        size = model.bounding_box().size
        listed.append({
            "id": key,
            "label": label,
            "file": glb.name,
            "size_mm": [round(size.X), round(size.Z), round(size.Y)],  # wide, tall, deep
            **_pivots(d),
        })
        print(f"wrote {glb} ({glb.stat().st_size // 1024} KB)")
        if key == "current":
            step = folder / "model.step"
            if not export_step(model, str(step)):
                raise SystemExit("STEP export failed")
            (folder / "model.json").write_text(json.dumps(_pivots(d)) + "\n")
            print(f"wrote {step} ({step.stat().st_size // 1024} KB)")
    (folder / "variants.json").write_text(json.dumps(listed, indent=1) + "\n")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "dist")
