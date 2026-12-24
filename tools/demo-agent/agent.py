"""Plays the part of a live agent, so both ways of suggesting a slide can be tried without a microphone.

At the braking slide it requests a variant if the deck supports it, or sends a custom slide.
At "Two ways to see it" it pretends a student asked something, and offers to answer with a slide it has not made yet.

    agent.py SOCKET
"""
import json, os, socket, sys, threading, time

HERE = os.path.dirname(os.path.abspath(__file__))
STEPS = ["Find a road with bends", "Glue Duck to the roof", "Draw the push from the glue", "Check that it runs"]
STEP_TIME = 4.0

sock = socket.socket(socket.AF_UNIX)
for _ in range(300):
    try:
        sock.connect(sys.argv[1])
        break
    except OSError:
        time.sleep(0.2)
else:
    sys.exit("the presentation never opened")

lock = threading.Lock()
wanted = threading.Event()
started, deck, now = set(), "", ""


def send(**message):
    with lock:
        sock.sendall((json.dumps(message) + "\n").encode())


def files(name, kind):
    """The slide's own file, and the deck's state with room for it at the end."""
    state = open(f"{deck}/deck.blood").read()
    field = f"    pub {name}: {kind} = {kind} {{}}\n"
    if field not in state:
        end = state.index("\n}\n") + 1
        state = state[:end] + field + state[end:]
    slide = open(f"{HERE}/{name}.blood").read()
    return [{"path": f"slides/{name}.blood", "text": slide}, {"path": "deck.blood", "text": state}]


def quietly():
    time.sleep(2)
    send(type="propose", id="start", slide="start", title="What if the truck starts too fast?",
         why="Braking threw Duck forward. This shows the opposite: the truck drives off and Duck stays behind.",
         after=["stop", "above", "push"], files=files("start", "Start"))


def on_request():
    time.sleep(4)
    send(type="offer", id="glue", title="What if Duck was glued down?",
         why="A student just asked this. I can show the truck with Duck glued to the roof.",
         tasks=STEPS, eta=STEP_TIME * len(STEPS))
    wanted.wait()
    for done in range(1, len(STEPS) + 1):
        time.sleep(STEP_TIME)
        if done < len(STEPS):
            send(type="progress", id="glue", done=done, eta=STEP_TIME * (len(STEPS) - done))
    send(type="propose", id="glue", slide="glue", title="What if Duck was glued down?",
         why="The slide you asked for is ready.", files=files("glue", "Glue"))


for line in sock.makefile():
    m = json.loads(line)
    print(m["type"], m.get("id", m.get("key", "")), m.get("log", m.get("message", "")), flush=True)
    if m["type"] == "slide":
        deck, now = m["deck"], m["key"]
        recipes = {r["name"] for r in m.get("sdk", {}).get("recipes", [])}
        if now == "stop" and now not in started and "braking" in recipes:
            started.add(now)
            send(type="propose", id="grippy-roof", title="Can friction keep Duck on the roof?",
                 why="Try the same stop with a rubber mat.", after=["stop"],
                 recipe="braking", args={"speed": 9, "grip": 100})
        if now == "push" and now not in started and "masses" in recipes:
            started.add(now)
            send(type="propose", id="twice", title="What if the gold duck weighs only twice as much?",
                 why="Repeat the push with a smaller mass difference.", after=["push"],
                 recipe="masses", args={"kg": 2})
        for key, work in (("stop", quietly), ("above", on_request)):
            if now == key and key not in started:
                started.add(key)
                threading.Thread(target=work, daemon=True).start()
    elif m["type"] == "wanted":
        wanted.set()
