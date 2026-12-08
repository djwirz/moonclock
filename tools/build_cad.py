"""Build the trial model and export it for the page and for CAD programs.

    python tools/build_cad.py dist

writes dist/model.glb, dist/model.step and dist/model.json (where the page
turns the moving parts, in the model's own axes and metres).

Needs Python 3.11 to 3.14 with cad/requirements.txt installed.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from build123d import export_gltf, export_step  # noqa: E402

from cad.dimensions import Dimensions  # noqa: E402
from cad.model import REST, assembly, build_parts  # noqa: E402


def main(out: str) -> None:
    folder = Path(out)
    folder.mkdir(parents=True, exist_ok=True)
    model = assembly(build_parts())
    glb, step = folder / "model.glb", folder / "model.step"
    # Tolerances are in millimetres and radians: fine enough for a round globe on screen.
    if not export_gltf(model, str(glb), binary=True, linear_deflection=0.4, angular_deflection=0.2):
        raise SystemExit("glTF export failed")
    if not export_step(model, str(step)):
        raise SystemExit("STEP export failed")
    d = Dimensions()
    pivots = {
        "dial": [0.0, d.dial_face_y / 1000, d.dial_centre_z / 1000],
        "rest": REST,
    }
    (folder / "model.json").write_text(json.dumps(pivots) + "\n")
    for f in (glb, step):
        print(f"wrote {f} ({f.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "dist")
