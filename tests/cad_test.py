"""Tests for the trial model. Needs cad/requirements.txt (Python 3.11 to 3.14).

    python tests/cad_test.py
"""

import json
import struct
import sys
import tempfile
from dataclasses import replace
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))

from build123d import Axis, import_step  # noqa: E402
from build_cad import main as build_cad  # noqa: E402

from cad.dimensions import Dimensions  # noqa: E402
from cad.model import PARTS, assembly, build_parts  # noqa: E402
from cad.variants import VARIANTS  # noqa: E402


def overlap(a, b) -> float:
    """Volume shared by two parts, in cubic millimetres."""
    total = 0.0
    for x in a.solids():
        for y in b.solids():
            shared = x & y
            if shared is not None:
                total += sum(s.volume for s in shared.solids())
    return total


def test_parts(parts):
    assert tuple(parts) == PARTS
    for name, part in parts.items():
        assert part.label == name
        assert len(part.solids()) >= 1 and part.volume > 0, name
        assert all(s.is_valid for s in part.solids()), name


def test_shade_turns_freely(parts):
    assert overlap(parts["globe"], parts["globe"]) > 1, "the overlap check finds nothing at all"
    for angle in (0, 45, 90, 135, 180, 270, 333):
        turned = parts["shade"].rotate(Axis.Z, angle) if angle else parts["shade"]
        for other in ("globe", "led", "case"):
            shared = overlap(turned, parts[other])
            assert shared < 0.01, f"shade hits {other} at {angle} degrees ({shared:.2f} mm3)"
    for a, b in (("shaft", "globe"), ("shaft", "led"), ("shaft", "case"), ("globe", "case")):
        assert overlap(parts[a], parts[b]) < 0.01, f"{a} overlaps {b}"


def test_hand_and_marks_turn_freely(parts, d=None):
    d = d or Dimensions()
    pivot = Axis((0, 0, d.dial_centre_z), (0, 1, 0))
    for angle in (0, 37, 90, 180, 270):
        for name in ("hand", "sunrise_mark", "sunset_mark"):
            turned = parts[name].rotate(pivot, angle) if angle else parts[name]
            for other in ("dial", "case", "globe"):
                shared = overlap(turned, parts[other])
                assert shared < 0.01, f"{name} hits {other} at {angle} ({shared:.2f} mm3)"
    # The marks run in one plane and the hand passes in front of them.
    assert parts["hand"].bounding_box().max.Y < parts["sunrise_mark"].bounding_box().min.Y
    # Drawn where REST says: sunrise on the left, sunset on the right, hand upward.
    assert parts["sunrise_mark"].center().X < -100 and parts["sunset_mark"].center().X > 100
    assert parts["hand"].center().Z > d.dial_centre_z


def test_shade_is_the_viewers_half_at_new_moon(parts, d=None):
    box = parts["shade"].bounding_box()
    d = d or Dimensions()
    assert abs(box.min.Y + d.shade_outer) < 0.01, box.min.Y  # reaches the front (-y)
    assert box.max.Y < 16, box.max.Y  # only the collar crosses to the back


def test_a_dimension_changes_the_model(parts):
    small = build_parts(replace(Dimensions(), moon_diameter=150.0))
    for name in ("globe", "shade"):
        assert small[name].volume < parts[name].volume, name
    assert abs(small["globe"].bounding_box().size.X - 150.0) < 0.01


def test_impossible_sizes_are_refused():
    for change in ({"post_diameter": 9.0}, {"moon_to_dial": 5.0}, {"shade_gap": -1.0},
                   {"globe_sink": 200.0}, {"globe_sink": 105.0, "case_depth": 60.0},
                   {"globe_sink": 108.0, "case_depth": 120.0}):
        try:
            replace(Dimensions(), **change).check()
        except ValueError:
            continue
        raise AssertionError(f"accepted {change}")


def test_exports(parts):
    with tempfile.TemporaryDirectory() as tmp:
        build_cad(tmp)
        data = Path(tmp, "model.glb").read_bytes()
        assert data[:4] == b"glTF"
        length = struct.unpack("<I", data[12:16])[0]
        gltf = json.loads(data[20 : 20 + length])
        nodes = {n.get("name"): n for n in gltf["nodes"]}
        for name in PARTS:
            assert name in nodes, f"GLB has no node {name}: {sorted(nodes, key=str)}"
        # The page turns the shade about its own origin, so it must not be offset.
        assert not {"translation", "rotation", "scale", "matrix"} & set(nodes["shade"])

        back = import_step(str(Path(tmp, "model.step")))
        assert [c.label for c in back.children] == list(PARTS), [c.label for c in back.children]
        volume = sum(s.volume for s in back.solids())
        assert abs(volume - sum(p.volume for p in parts.values())) < 1.0, volume

        listed = json.loads(Path(tmp, "variants.json").read_text())
        assert [v["id"] for v in listed] == list(VARIANTS)
        for v in listed:
            assert Path(tmp, v["file"]).read_bytes()[:4] == b"glTF", v["file"]
        assert json.loads(Path(tmp, "model.json").read_text())["dial"] == listed[0]["dial"]


def test_variants():
    sizes = {}
    for key, (_label, d) in VARIANTS.items():
        print("variant", key)
        d.check()
        parts = build_parts(d)
        test_parts(parts)
        test_shade_turns_freely(parts)  # includes: the globe never touches the case
        test_hand_and_marks_turn_freely(parts, d)
        test_shade_is_the_viewers_half_at_new_moon(parts, d)
        box = assembly(parts).bounding_box()
        sizes[key] = (box.size.X, box.size.Z, box.size.Y)
    # The current design is unchanged by the variants work.
    assert [round(v) for v in sizes["current"]] == [340, 588, 275], sizes["current"]
    assert sizes["small"][2] < sizes["sunk"][2] < sizes["current"][2], sizes
    sunk = VARIANTS["sunk"][1]
    assert sunk.opening_radius > sunk.moon_radius * 0.9  # the globe shows through the front
    assert VARIANTS["current"][1].opening_radius == 0


def main():
    parts = build_parts()
    for test in (test_parts, test_shade_turns_freely, test_hand_and_marks_turn_freely,
                 test_shade_is_the_viewers_half_at_new_moon,
                 test_a_dimension_changes_the_model, test_exports):
        print("test", test.__name__)
        test(parts)
    test_impossible_sizes_are_refused()
    test_variants()
    print("cad tests passed")


main()
