"""Test an extracted Stage.app as a new offline user, outside the checkout."""
import argparse
import hashlib
import json
from pathlib import Path
import plistlib
import re
import select
import shutil
import subprocess
import tempfile
import time


def files(folder):
    return {p.relative_to(folder): hashlib.sha256(p.read_bytes()).digest()
            for p in folder.rglob("*") if p.is_file()}


def check_dependencies(contents):
    # A Mac with Homebrew and Xcode can mask accidental external links or
    # binaries built for a newer OS than the app advertises.
    info = plistlib.loads((contents / "Info.plist").read_bytes())
    minimum = info["LSMinimumSystemVersion"]
    assert info["CFBundleIconName"] == "Stage"
    assert (contents / "Resources/Assets.car").stat().st_size > 0
    fallback = Path(info["CFBundleIconFile"]).with_suffix(".icns")
    assert (contents / "Resources" / fallback).read_bytes()[:4] == b"icns"

    def version(text):
        return tuple(int(part) for part in (text + ".0.0").split(".")[:3])

    count = 0
    for path in contents.rglob("*"):
        if (path.suffix.lower() in {".py", ".pyc", ".pyo", ".pyz"}
                or re.match(r"^(?:lib)?python(?:\d|\.|$)|^_internal$|^pyinstaller", path.name, re.I)):
            raise RuntimeError(f"Unexpected Python runtime or source in Stage.app: {path}")
        if path.is_symlink() or not path.is_file():
            continue
        with path.open("rb") as f:
            if f.read(4) not in (b"\xcf\xfa\xed\xfe", b"\xca\xfe\xba\xbe", b"\xca\xfe\xba\xbf"):
                continue
        count += 1
        commands = subprocess.check_output(["otool", "-arch", "arm64", "-l", path], text=True)
        target = re.search(r"\bminos ([\d.]+)", commands)
        if not target or version(target[1]) > version(minimum):
            raise RuntimeError(f"{path} must support macOS {minimum} on arm64. Check the deployment target.")
        for dep in re.findall(r"\bname (.+?) \(offset \d+\)", commands):
            if not dep.startswith(("@", "/usr/lib/", "/System/Library/")):
                raise RuntimeError(f"{path} depends on {dep} outside the app")
    print(f"Checked {count} Mach-O files for macOS {minimum} and external dependencies.")


def live_edit(player, temp, env):
    """Connect during startup and make sure the next slide event is the live edit."""
    deck = temp / "Live edit"
    subprocess.run([player, "new", deck], env=env, cwd=temp, check=True, stdout=subprocess.DEVNULL)
    title = deck / "slides/title.blood"
    with (temp / "present.log").open("w+") as log:
        presenter = subprocess.Popen([player, "present", deck, "--background"], env=env, cwd=temp,
                                     stdout=log, stderr=log)
        try:
            for _ in range(600):
                if presenter.poll() is not None:
                    log.seek(0)
                    raise RuntimeError(log.read())
                if list(Path(env["HOME"]).glob("Library/Caches/Stage/*/agent.sock")):
                    break
                time.sleep(.05)
            else:
                raise RuntimeError("Live presentation did not start")
            agent = subprocess.Popen([player, "agent", deck], env=env, cwd=temp, stdin=subprocess.PIPE,
                                     stdout=subprocess.PIPE, bufsize=0)
            try:
                def receive():
                    if not select.select([agent.stdout], [], [], 45)[0]:
                        raise RuntimeError("Agent event timed out")
                    return json.loads(agent.stdout.readline())

                assert receive()["protocol"] == 2
                assert receive()["title"] == "Untitled"
                current = title.read_text().replace("Untitled", "Live change")
                title.write_text(current)
                event = receive()
                assert (event["key"], event["title"]) == ("title", "Live change"), event
                edit = dict(path="slides/title.blood", text=current.replace("Live change", "Candidate"))
                offer = dict(type="propose", id="test", slide="title", title="Candidate", files=[edit],
                             checks=["expect slide.title == Candidate"])
                agent.stdin.write((json.dumps(offer) + "\n").encode())
                reply = receive()
                assert reply["type"] == "built", reply
                assert title.read_text() == current
                agent.stdin.write(b'{"type":"withdraw","id":"test"}\n')
            finally:
                agent.terminate()
                agent.wait(timeout=10)
        finally:
            presenter.terminate()
            presenter.wait(timeout=10)
    print("Live title update and unaccepted suggestion passed.")


def test(app, temp, render):
    contents = app / "Contents"
    resources = contents / "Resources"
    player = contents / "MacOS/Stage"
    helper = contents / "Helpers/stage-build"
    home = temp / "Empty Home"
    home.mkdir()
    clean = dict(HOME=str(home), CFFIXED_USER_HOME=str(home), PATH="/nonexistent",
                 DEVELOPER_DIR="/nonexistent", SDKROOT="/", BLOOD_OFFLINE="1")

    def run(*args, fails=False, **env):
        proc = subprocess.run(args, cwd=temp, env=dict(clean, **env), timeout=120, text=True,
                              stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        if bool(proc.returncode) != fails:
            raise RuntimeError(f"{args[0]} returned {proc.returncode}\n{proc.stdout}")
        return proc.stdout

    def rehearse(*args, actions=None, fails=False):
        # stdout is the agent interface. Compiler diagnostics belong on stderr.
        proc = subprocess.run([player, *args], cwd=temp, env=clean, timeout=120, input=actions,
                              text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        if bool(proc.returncode) != fails or not proc.stdout:
            raise RuntimeError(f"{args} returned {proc.returncode}\n{proc.stderr}\n{proc.stdout}")
        replies = [json.loads(line) for line in proc.stdout.splitlines()]
        assert replies[-1]["ok"] != fails, replies
        return replies

    def verify():
        subprocess.run(["codesign", "--verify", "--strict", "--deep", app], check=True)
        for host in (player, helper):
            entitlements = subprocess.check_output(["codesign", "-d", "--entitlements", "-", "--xml", host],
                                                    stderr=subprocess.DEVNULL)
            if not entitlements or not plistlib.loads(entitlements).get("com.apple.security.cs.allow-jit"):
                raise RuntimeError(f"{host} needs the JavaScriptCore JIT entitlement for WebAssembly playback")

    verify()
    check_dependencies(contents)
    # The example prebuild must never mask a missing compiler, SDK or package.
    deck = temp / "Class notes – test"
    shutil.copytree(resources / "Inertia", deck)
    entry = deck / "deck.blood"
    entry.write_text(entry.read_text() + "\n// Force a real first build.\n")
    original = files(deck)
    result = run(player, "check", deck)
    assert "built inertia -> deck.wasm" in result and "using cached" not in result, result
    cache = home / "Library/Caches/Stage"
    wasm, = cache.glob("*/lib/check-0.wasm")
    assert wasm.read_bytes()[:4] == b"\0asm"
    assert Path(Path(str(wasm) + ".models").read_text()).is_file()
    assert "using cached" in run(player, "check", deck)
    assert "using cached" in run(player, "check", resources / "Inertia")
    print("Fresh compile, model baking, warm reopen and bundled example passed.")

    compiled = temp / "Inertia – talk.stage"
    run(player, "build", deck, "--out", compiled)
    presentation = files(compiled)
    assert not list(compiled.rglob("*.blood"))
    assert (compiled / "deck.wasm").read_bytes() == wasm.read_bytes()
    run(player, "check", compiled)
    run(player, "build", deck, "--out", compiled, fails=True)
    rehearse("run", compiled, "go stop, until visible.brake == true, use brake, until stop.duck.off == true")
    run(player, "agent", compiled, fails=True)
    print("Saved presentation, native playback module and read-only handoff passed.")

    site = temp / "Web export"
    assert "using cached" in run(player, "export", deck, "--web", "--out", site)
    manifest = json.loads((site / "deck.json").read_bytes())
    assert not manifest["live"] and (site / manifest["wasm"]).read_bytes() == wasm.read_bytes()
    assert (site / "engine.wasm").read_bytes() == (resources / "engine.wasm").read_bytes()
    assert (site / "index.html").is_file() and (site / manifest["shader"]).is_file()
    assert any(name.endswith(".sgm") for name in manifest["assets"].values())
    (site / "keep.txt").write_text("unrelated")
    run(player, "export", deck, "--web", "--out", site)
    assert (site / "keep.txt").read_text() == "unrelated"
    run(player, "export", deck, "--web", "--out", deck / "web", fails=True)
    snapshot = files(site)
    code = entry.read_text()
    entry.write_text(code + "\nfn broken(\n")
    run(player, "export", deck, "--web", "--out", site, fails=True)
    assert files(site) == snapshot
    print("Offline web export, source protection and failed re-export passed.")
    assert "using cached" not in run(player, "check", deck, fails=True)
    assert "compile" in rehearse("validate", deck, "--all", fails=True)[0]["error"]
    entry.write_text(code)
    assert "using cached" in run(player, "check", deck)
    print("An invalid edit failed and left the last good build intact.")

    # A proposal is checked by the same Blood worker and WebAssembly bridge.
    # This covers the player ABI on CI runners without a Metal device.
    proposal = temp / "suggestion"
    (proposal / "files/slides").mkdir(parents=True)
    # The author removed a leading comment after the agent started. Keep
    # this edit when the proposed change appends a different comment.
    (proposal / "base/slides").mkdir(parents=True)
    live = (deck / "slides/stop.blood").read_text()
    before = "// original\n" + live
    (proposal / "base/slides/stop.blood").write_text(before)
    suggestion = proposal / "files/slides/stop.blood"
    suggestion.write_text(before + "\n// proposed\n")
    (proposal / "slide").write_text("stop")
    checks = proposal / "checks.json"
    args = (helper, resources, deck, wasm.parents[1] / "work-check", temp / "try.wasm", proposal)
    checks.write_text('["expect stop.phase == 2"]')
    gpu = str(contents / "Frameworks")
    failure = run(*args, fails=True, STAGE_GPU_DIR=gpu)
    assert "Expected stop.phase" in failure, failure
    checks.write_text('["use brake","until stop.duck.off == true"]')
    result = run(*args, STAGE_GPU_DIR=gpu)
    assert '"ok":true' in result and '"checks":2' in result, result
    merged = wasm.parents[1] / "work-check/deck/slides/stop.blood"
    assert merged.read_text() == live + "\n// proposed\n"
    suggestion.write_text("// conflicting change\n" + live)
    assert "Conflicting edits" in run(*args, fails=True, STAGE_GPU_DIR=gpu)
    assert "using cached" in run(player, "check", deck)
    print("WebAssembly, rehearsal, proposal validation and native physics passed.")

    if render:
        image = temp / "braking.png"
        log = run(player, "shot", deck, image, "go stop, wait 2, use brake, wait 1")
        assert "WebGPU rendered" in log and "slide 2 of 8" in log and image.stat().st_size > 10000, log
        assert not any(term in log for term in ("slide trapped", "missing model", "GPU error", "render failed")), log
        copy = temp / "compiled.png"
        report = run(player, "shot", compiled, copy, "go stop, wait 2, use brake, wait 1")
        assert "slide trapped" not in report and image.read_bytes() == copy.read_bytes(), report
        print("Metal playback matched the saved presentation.")
    assert files(compiled) == presentation, "Playback modified the saved presentation"
    assert files(deck) == original, "Opening or testing a proposal changed the source deck"

    assert "new FOLDER" in run(player, "--help")
    assert str(resources) in run(player, "guide")
    assert (resources / "blood/SKILL.md").is_file()
    assert (resources / "sdk/deck.blood").is_file()
    run(player, "new", fails=True)
    empty = temp / "Existing folder"
    empty.mkdir()
    run(player, "new", empty, fails=True)
    assert not list(empty.iterdir())
    talk = temp / "First talk"
    run(player, "new", talk.name)
    assert (talk / "AGENTS.md").is_file()
    assert "using cached" in run(player, "check", talk)
    # Act like an agent. Add a new file and change the running order, starting
    # with only the material the app created outside the checkout.
    title = (talk / "slides/title.blood").read_text()
    second = title.replace("title_slide", "end_slide").replace('key: "title"', 'key: "end"')
    second = second.replace("TITLE", "ENDING").replace("Untitled", "Questions?").replace("draw_title", "draw_end")
    (talk / "slides/end.blood").write_text(second)
    order = talk / "order.blood"
    order.write_text(order.read_text().replace("title_slide()", "title_slide()\n        end_slide()"))
    edited = files(talk)
    run(player, "new", talk, fails=True)
    results = rehearse("validate", talk.name, "--all")
    assert [item["data"]["slide"] for item in results] == ["title", "end"], results
    assert "using cached" in run(player, "check", talk), "The agent and app should share a build"
    assert rehearse("inspect", talk, "tap right", "--path", "slide.title")[-1]["data"] == "Questions?"
    assert rehearse("start", talk, actions="tap right\ninspect slide.key\nstop\n")[-1]["data"] == "end"
    rehearse("run", talk, "expect slide.key == end", fails=True)
    trace = temp / "trace.json"
    rehearse("run", talk, "tap right, expect slide.key == end", "--record", trace.name)
    assert rehearse("replay", talk, trace.name)[-1]["same"]
    saved = trace.read_bytes()
    rehearse("run", talk, "step", "--record", trace, fails=True)
    assert trace.read_bytes() == saved
    if render:
        log = run(player, "shot", talk, temp / "end.png", "go end")
        assert "slide 2 of 2, Questions?" in log and "slide trapped" not in log, log
        live_edit(player, temp, clean)
    assert files(talk) == edited, "Creating over an existing deck or rehearsing modified the source"
    print("New deck, offline authoring, validation, inspection, interactive rehearsal and replay passed.")
    verify()
    print("The app and deck stayed unchanged.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("app", type=Path)
    parser.add_argument("--render", action="store_true", help="also draw a frame on a Mac with a GPU")
    opts = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="stage.", dir="/private/tmp") as temp:
        test(opts.app.resolve(), Path(temp), opts.render)
