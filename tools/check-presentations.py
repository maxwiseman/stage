"""Check the portable presentation format, default entry and compiler-free playback."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]

# Fit a label on a scene. Extra measurement passes must roll back the tick,
# the UI event and the physics callback together.
SCENE = """namespace talk

fn orbit_slide() -> stage.Slide<State> {
    stage.Slide { key: "orbit", title: "Orbit", draw: label, ui: .Some(controls),
        scene: .Some(stage.Scene { tick: advance, shot: camera, set: objects, physics: .Some(step) }) }
}

fn advance(mut s: State, in: stage.Input, start: bool) {
    s.ticks += 1
    if start { s.starts += 1 }
}
fn camera(s: State, g: stage.Gfx) -> stage.Shot {
    stage.Shot { cam: stage.Camera { eye: stage.v3(0.0, 2.0, 6.0), at: stage.v3(0.0, 1.0, 0.0) },
        focus: stage.v3(0.0, 1.0, 0.0) }
}
fn objects(s: State, mut world: stage.Space) {
    world.ball(stage.v3(0.0, 1.0, 0.0), 0.6, stage.Mat { color: stage.rgb(0x1778ff) })
}
fn label(mut s: State, mut g: stage.Gfx) {
    g.fit_text(70.0, 70.0, 210.0, "A measured label", size: 72.0)
}
fn controls(mut s: State, mut g: stage.Gfx) {
    if g.button("turn", stage.rect(70.0, 888.0, 280.0, 88.0), "Revolve") { s.clicks += 1 }
}
fn step(mut s: State, mut g: stage.Gfx, start: bool) { s.steps += 1 }
"""


def snapshot(folder):
    return {p.relative_to(folder).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in folder.rglob("*") if p.is_file()}


def test(stage, work):
    # An extracted CLI must work with no compiler. A development checkout
    # builds its host on demand, so prepare that before hiding the compiler.
    def run(*args, offline=False, fails=False):
        env = dict(os.environ)
        if offline:
            env.update(PATH="/usr/bin:/bin", BLOOD_OFFLINE="1")
            assert not shutil.which("blood", path=env["PATH"])
        p = subprocess.run([stage, *args], cwd=work, env=env, capture_output=True, text=True, timeout=180)
        if bool(p.returncode) != fails or p.returncode < 0 or "slide trapped" in p.stderr:
            raise RuntimeError(f"{args} returned {p.returncode}\n{p.stdout}\n{p.stderr}")
        return p.stdout if not fails else p.stderr + p.stdout

    source = work / "First talk"
    run("new", source)
    deck = source / "deck.blood"
    assert "@export" not in deck.read_text()
    fields = "".join(f"    pub {name}: u32 = 0\n" for name in ("ticks", "starts", "clicks", "steps"))
    deck.write_text(deck.read_text().rstrip()[:-1] + fields + "}\n")
    order = source / "order.blood"
    order.write_text(order.read_text().replace("title_slide()", "title_slide(),\n        orbit_slide()"))
    (source / "slides/orbit.blood").write_text(SCENE)
    original = snapshot(source)
    run("check", source)
    run("build", source, "--out", source / "nested.stage", fails=True)
    alias = work / "symlink"
    alias.symlink_to(source, target_is_directory=True)
    run("build", source, "--out", alias / "nested.stage", fails=True)
    run("build", source, "--out", work / "wrong.extension", fails=True)
    run("build", source)
    talk = source.with_suffix(".stage")
    run("build", source, fails=True)
    run("new", source, fails=True)
    assert snapshot(source) == original
    assert set(snapshot(talk)) == {"manifest.json", "deck.layout", "deck.wasm"}
    actions = ("tap right, expect slide.key == orbit, expect ticks == 1, expect starts == 1, "
               "use turn, expect clicks == 1, expect ticks == 2, expect steps == 2, "
               "tap left, tap right, expect starts == 2, expect ticks == 3, expect steps == 3")
    run("run", source, actions)
    run("export", source, "--web", "--out", work / "Starter site")
    shutil.rmtree(source)
    run("run", talk, actions, offline=True)
    run("validate", talk, "--all", offline=True)
    print("Default 3D director, layout retries, control input and navigation passed.")

    dest = work / "Inertia – compiled.stage"
    run("build", ROOT / "decks/inertia", "--out", dest)
    saved = snapshot(dest)
    manifest = json.loads((dest / "manifest.json").read_text())
    indexed = {f["path"]: f["sha256"] for f in manifest["files"]}
    assert indexed == {k: v for k, v in saved.items() if k != "manifest.json"}
    assert "models.sgm" in indexed and manifest["models"]
    assert not any(p.endswith((".glb", ".blood", ".h")) for p in saved)
    assert (dest / "deck.wasm").read_bytes()[:4] == b"\0asm"
    run("check", dest, offline=True)
    trace = work / "Flight.json"
    braking = ("go stop, until visible.brake == true, use brake, until stop.duck.off == true, "
               "until stop.phase == 2, expect stop.duck.y < 0.03")
    lines = run("run", dest, braking, "--record", trace, offline=True).splitlines()
    assert [json.loads(line)["tick"] for line in lines[:6]] == [2, 87, 88, 172, 404, 404], lines
    assert json.loads(run("replay", dest, trace, offline=True).splitlines()[-1])["same"]
    site = work / "Offline export"
    run("export", dest, "--web", "--out", site, offline=True)
    web = json.loads((site / "deck.json").read_text())
    assert web["abi"] == manifest["abi"] and web["layout"] == manifest["layout"]
    assert (site / web["wasm"]).read_bytes() == (dest / "deck.wasm").read_bytes()
    assert any(name.endswith(".sgm") and (site / name).read_bytes() == (dest / "models.sgm").read_bytes()
               for name in web["assets"].values())
    run("export", dest, "--web", "--out", dest / "website", fails=True, offline=True)
    run("agent", dest, fails=True, offline=True)
    assert snapshot(dest) == saved
    print("Compiler-free verification, native physics, replay and browser export passed.")

    def broken(message):
        error = run("check", talk, fails=True, offline=True)
        assert message.lower() in error.lower(), error

    module = talk / "deck.wasm"
    data = module.read_bytes()
    module.write_bytes(data + b"x")
    broken("damaged")
    module.unlink()
    broken("missing")
    module.symlink_to(dest / "deck.wasm")
    broken("link")
    module.unlink()
    module.write_bytes(data)
    extra = talk / "extra.png"
    extra.write_bytes(b"extra")
    broken("unexpected")
    extra.unlink()
    link = talk / "linked"
    link.symlink_to(dest, target_is_directory=True)
    broken("link")
    link.unlink()
    metadata = talk / "manifest.json"
    info = json.loads(metadata.read_text())
    metadata.write_text(json.dumps(dict(info, abi="unsupported")))
    broken("incompatible")
    metadata.write_text(json.dumps(dict(info, layout=[])))
    broken("inconsistent")
    info["files"][0]["path"] = "../deck.wasm"
    metadata.write_text(json.dumps(info))
    broken("invalid")
    print("Rejected damaged, missing, linked, unlisted and incompatible files.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage", type=Path, default=ROOT / "stage")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="Stage test ") as work:
        test(args.stage.resolve(), Path(work))
