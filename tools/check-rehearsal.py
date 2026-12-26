"""Exercise production commands, optionally including the running presenter and its build job."""
import argparse
import json
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
DECK = ROOT / "decks/inertia"


def invoke(mode, *args, status=0, stdin=None, deck=DECK):
    p = subprocess.run([ROOT/"stage", mode, deck, *args], input=stdin, capture_output=True, text=True,
                       timeout=90, cwd=ROOT)
    assert p.returncode == status, (p.args, p.stderr, p.stdout[-1000:])
    results = [json.loads(line) for line in p.stdout.splitlines()]
    assert results and results[-1]["ok"] == (status == 0), results
    return results


def rehearsal(temp):
    trace = temp/"braking.json"
    replies = invoke("run", "go stop, until visible.brake == true, inspect frame, use brake, "
                     "until stop.duck.off == true, inspect stop.duck, until stop.phase == 2, "
                     "expect stop.duck.y < 0.03", "--record", trace, "--limit", "1000")
    frame = replies[2]["data"]
    assert frame["controls"]["brake"]["label"] == "Brake"
    assert any("duck" in x["name"] and x["on_screen"] for x in frame["objects"])
    assert replies[5]["data"]["off"]
    result = invoke("replay", trace)[0]
    assert result["same"] and result["tick"] == replies[-1]["tick"]
    data = json.loads(trace.read_text())
    # Move the brake by a frame. Everything before it must still match.
    press = next(i for i, c in enumerate(data["commands"]) if c["action"] == "use brake")
    tick = data["commands"][press]["tick"]
    data["commands"].insert(press, dict(action="step", tick=tick))
    late = temp/"late.json"
    late.write_text(json.dumps(data))
    result = invoke("replay", late, status=1)[0]
    assert result["tick"] == tick and "diverged" in result["error"], result
    assert "absent" in invoke("run", "use breaks", status=2)[0]["error"]
    assert "Unknown field" in invoke("run", "inspect stop.oops", status=2)[0]["error"]
    assert invoke("run", "until stop.phase == 2 --max 5", status=1)[0]["tick"] == 6
    assert invoke("start", stdin="go stop\nstep 120\nexpect slide.key == stop\nstop\n")[-1]["tick"] == 122
    assert invoke("run", "tap right, tap right, expect slide.key == guess, wait 0.025")[-1]["tick"] == 5
    assert "nonnegative" in invoke("run", "wait -0.001", status=2)[0]["error"]
    assert invoke("run", "go stop, step 120, expect frame.cameras[0].viewport[2] > 0, "
                  "expect frame.controls.brake.bounds[2] == 300")[-1]["data"]["met"]
    diagram = invoke("inspect", "go equation, wait 3", "--limit", "2", deck=ROOT/"decks/respiration")[-1]["data"]
    assert diagram["shape_count"] > 2 and diagram["shapes_truncated"] and len(diagram["shapes"]) == 2
    assert all(len(s["bounds"]) == 4 for s in diagram["shapes"])
    forge = ROOT/"decks/calculus_forge"
    preview = invoke("inspect", "go challenge", "--preview", deck=forge)[-1]["data"]
    assert not preview["controls"] and any("15 m" in item["text"] for item in preview["text"])
    live = invoke("inspect", "go challenge, wait 1", "--width", "1440", deck=forge)[-1]["data"]
    assert live["canvas"][2] == 1440 and "fifteen" in live["controls"]
    checks = temp/"checks.json"
    checks.write_text(json.dumps(["use brake", "until stop.duck.off == true", "expect stop.phase == 1"]))
    assert invoke("validate", "stop", "--checks", checks)[0]["data"]["checks"] == 3
    slides = invoke("validate", "--all")
    assert [r["data"]["slide"] for r in slides] == ["hook", "stop", "guess", "above", "push", "space", "game", "belt"]
    for slide in slides:
        data = slide["data"]
        if data["slide"] in ("above", "push"):
            assert not data["warnings"], data
    print(f"Rehearsal matched all {result['tick']-1} frames before a delayed brake. "
          f"Unchanged replay matched {replies[-1]['tick']} frames.")


def shaders(temp):
    from renderer.check import swatch
    deck = temp/"shader-test"
    shutil.copytree(ROOT/"tools/renderer", deck)
    (deck/"map.glb").write_bytes(swatch())
    layer = deck/"gpu/marker.wgsl"
    code = layer.read_text()
    assert invoke("validate", "probe", deck=deck)[0]["ok"]
    layer.write_text(code + "\nfn sceneHaze() {}\n")
    assert "Duplicate WGSL function 'sceneHaze'" in invoke("validate", "probe", deck=deck, status=1)[0]["error"]
    layer.write_text(code.replace("fn fs4(", "fn fs404("))
    assert "Missing WGSL function 'fs4'" in invoke("validate", "probe", deck=deck, status=1)[0]["error"]
    print("Proposal validation rejected a shader collision and a missing fragment entry point.")


def live(temp):
    deck = temp/("probe-" + temp.name[-8:])
    shutil.copytree(DECK, deck)
    addr = ROOT/".stage"/deck.name/"agent.sock"
    if addr.parent.exists():
        raise RuntimeError("Temporary presenter name already in use")
    order = (deck/"order.blood").read_text()
    with (temp/"live.log").open("w") as log:
        p = subprocess.Popen([ROOT/"stage", "present", deck, "--background"], cwd=ROOT, stderr=log)
        try:
            with socket.socket(socket.AF_UNIX) as sock:
                sock.settimeout(60)
                for _ in range(600):
                    if p.poll() is not None:
                        raise RuntimeError((temp/"live.log").read_text())
                    if addr.exists():
                        break
                    time.sleep(.1)
                sock.connect(str(addr))
                reader = sock.makefile()
                def propose(**extra):
                    msg = dict(type="propose", id="probe", title="Test", after=["hook"], **extra)
                    sock.sendall(json.dumps(msg).encode()+b"\n")
                    for line in reader:
                        reply = json.loads(line)
                        if reply["type"] not in ("hello", "slide"):
                            return reply
                    raise RuntimeError("Presenter disconnected")
                base = dict(recipe="braking", args=dict(speed=9, grip=14))
                bad = propose(**base, checks=["expect stop.phase == 2"])
                assert bad["type"] == "build_failed" and "Expected stop.phase" in bad["log"], bad
                slide = (deck/"slides/stop.blood").read_text()
                bad = propose(slide="stop", files=[dict(path="slides/stop.blood", text=slide.replace(
                    'fn stop_words(mut st: State, mut g: stage.Gfx) {',
                    'fn stop_words(mut st: State, mut g: stage.Gfx) {\n'
                    '    if g.t > 1.5 && g.t < 1.6 { g.image(g.full(), "does-not-exist.png") }'))])
                assert bad["type"] == "build_failed" and "Missing image" in bad["log"], bad
                good = propose(**base, checks=["use brake", "until stop.duck.off == true"])
                assert good["type"] == "built", good
                assert not (deck/"slides/probe.blood").exists()
                assert (deck/"order.blood").read_text() == order
                sock.sendall(b'{"type":"withdraw","id":"probe"}\n')
                print("Presenter rejected a failed check and a transient missing asset, then offered the corrected slide.")
        finally:
            if p.poll() is None:
                p.terminate()
                p.wait(timeout=10)
            if addr.parent.exists():
                shutil.rmtree(addr.parent)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as d:
        rehearsal(Path(d))
        shaders(Path(d))
        if args.live:
            live(Path(d))
