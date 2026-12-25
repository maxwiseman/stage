"""Check headless rendering and the native GTK controls on an isolated display."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
CONVERT = shutil.which("magick") or shutil.which("convert")


class Frame:
    def __init__(self, png, width=1920, height=1080):
        assert struct.unpack_from(">II", png, 16) == (width, height), "Wrong PNG dimensions"
        self.w = width
        self.rgb = subprocess.check_output([CONVERT, "png:-", "-depth", "8", "rgb:-"], input=png)
        assert len(self.rgb) == width * height * 3

    def region(self, x, y, w=1, h=1):
        # Both the offscreen frame and the test window have a 16:9 canvas.
        x, y, w, h = (round(n * self.w / 1920) for n in (x, y, w, h))
        return b"".join(self.rgb[(i*self.w+x)*3:(i*self.w+x+w)*3] for i in range(y, y+h))


def edited(before, after):
    # Edit the first row. Check the count and the other two rows to prove the
    # changes reached the Blood state, beyond each widget's own interaction.
    assert before.region(176, 290, 550, 60) != after.region(176, 290, 550, 60), "button"
    for y in (405, 760):
        for x, dy, w, name in [(940, 26, 640, "slider"), (1630, 26, 120, "switch"),
                               (168, 112, 760, "segments"), (970, 112, 780, "tabs")]:
            assert before.region(x, y+dy, w, 60) != after.region(x, y+dy, w, 60), name


def shots(cli, temp):
    env = dict(os.environ, STAGE_SHOT_SAMPLES="2")
    for name in ("DISPLAY", "WAYLAND_DISPLAY"):
        env.pop(name, None)

    def shot(deck, actions):
        path = temp / "shot.png"
        run = subprocess.run([cli, "shot", deck, path, actions], env=env, text=True,
                             stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=180)
        print(run.stdout, end="", flush=True)
        assert run.returncode == 0 and "slide trapped" not in run.stdout, deck
        return Frame(path.read_bytes())

    before = temp / "start.png"
    after = shot("tools/controls", f"snap {before}, use dark-main, use dark-slider 0.8, "
                 "use dark-toggle 0, use dark-pick 1, use dark-view 2, wait 0.1")
    edited(Frame(before.read_bytes()), after)
    disk = shot("decks/lensing", "go disk, wait 2")
    assert disk.region(1280, 235)[2] > 150, "missing blue arc from the custom shader"
    brake = temp / "brake.png"
    choices = shot("decks/inertia", f"go stop, wait 2, use brake, wait 1, snap {brake}, go guess, wait 2.5")
    road = Frame(brake.read_bytes())
    assert road.region(1400, 100)[2] > 150 and road.region(1350, 1000)[1] > 90, "missing 3D scene"
    # The last choice spans grass and asphalt. It used to show dark text on
    # dark pavement and looked selected next to the other two answers.
    tones = []
    for x in (602, 960, 1318):
        green = sorted(choices.region(x-76, 938, 152, 32)[1::3])
        assert green[-len(green)//10] - green[len(green)//10] > 120, "low contrast answer"
        tones.append(green[len(green)//2] > 128)
    assert len(set(tones)) == 1, "answer choices should share a background tone"


def xdo(*commands):
    subprocess.run(["xdotool", *commands], check=True, timeout=5)


def inspect_desk(desk):
    # A slow WebGPU frame can starve the GTK paint queue. Read the actual
    # X11 pixels as well as the offscreen widget capture to catch that.
    command = ["import"] if shutil.which("import") else [CONVERT, "import"]
    xdo("windowraise", desk, "windowfocus", desk)
    for _ in range(30):
        time.sleep(.2)
        data = subprocess.check_output([*command, "-window", desk, "png:-"], timeout=10)
        blue = Frame(data, 1280, 800).rgb[2::48]
        if min(blue) < 60 and max(blue) > 190:
            return
    raise AssertionError("No visible presenter view")


def window(cli, temp, deck):
    png = temp / "window.png"
    log = temp / "present.log"
    env = dict(os.environ, STAGE_WINDOW_PNG=str(png), GDK_BACKEND="x11", GDK_SCALE="1",
               GSETTINGS_BACKEND="memory", GTK_THEME="Adwaita")
    with log.open("w") as stderr:
        app = subprocess.Popen([cli, "present", deck, "--background"],
                               env=env, stderr=stderr)

    def grab():
        # Allow the control fade/animation to finish. Stage updates the file
        # once a second. Only read a complete capture since the last input.
        after = time.time() + .4
        while app.poll() is None and time.time() < after + 45:
            if png.is_file() and png.stat().st_mtime > after:
                data = png.read_bytes()
                if data[-8:-4] == b"IEND":
                    return Frame(data, 1280, 720)
            time.sleep(.05)
        raise AssertionError("No new GTK window capture")

    def controls(audience, first):
        xdo("windowfocus", audience)
        for x, y in [(296, 99), (296, 154), (1080, 154), (1125, 98)]:
            xdo("mousemove", "--window", audience, str(x), str(y), "click", "1")
        xdo("mousemove", "--window", audience, "788", "98", "mousedown", "1",
            "mousemove", "--window", audience, "972", "98", "mouseup", "1")
        second = grab()
        edited(first, second)
        xdo("mousemove", "--window", audience, "540", "98", "click", "1")
        assert grab().region(176, 290, 550, 60) == second.region(176, 290, 550, 60), "disabled button"
        xdo("key", "2")
        third = grab()
        assert second.region(10, 10) != third.region(10, 10), "background key"
        xdo("key", "h")
        hidden = grab()
        assert third.region(450, 146) != hidden.region(450, 146), "hide controls"
        assert third.region(450, 816) == hidden.region(450, 816), "bare controls should remain"
        lines = subprocess.check_output([cli, "agent", "tools/controls"], input=b"", timeout=15)
        hello, slide = map(json.loads, lines.splitlines()[:2])
        assert hello["protocol"] == 2 and slide["key"] == "controls"
        empty = temp / "edits"
        empty.mkdir()
        refused = subprocess.run([cli, "propose", "tools/controls", "test", empty],
                                 capture_output=True, timeout=15)
        assert refused.returncode == 1 and b'"type":"refused","id":"test"' in refused.stderr

    try:
        first = grab()
        audience, desk = re.search(r"stage: windows (\d+) (\d+)", log.read_text()).groups()
        assert int(desk) and int(audience) and desk != audience, "expected two X11 windows"
        if deck == "tools/controls":
            controls(audience, first)
        else:
            inspect_desk(desk)
        xdo("key", "ctrl+q")
        assert app.wait(timeout=10) == 0
        assert not re.search("CRITICAL|slide trapped|draw failed", log.read_text())
    finally:
        if app.poll() is None:
            app.terminate()
            app.wait(timeout=10)
        print(log.read_text(), end="")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage", type=Path, default=ROOT / "stage")
    parser.add_argument("--headless", action="store_true", help="only run the offscreen tests")
    parser.add_argument("--private-display", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    cli = args.stage.resolve()
    os.chdir(ROOT)
    if not CONVERT:
        raise SystemExit("Install ImageMagick to check Linux pixels")
    with tempfile.TemporaryDirectory() as tmp:
        if args.private_display:
            window(cli, Path(tmp), "tools/controls")
            window(cli, Path(tmp), "decks/inertia")
        else:
            shots(cli, Path(tmp))
            if not args.headless:
                subprocess.run(["xvfb-run", "-a", "-s", "-screen 0 1920x1080x24", sys.executable,
                                __file__, "--stage", cli, "--private-display"], check=True)
            print("Linux player checks passed.")
