# Authoring a Stage presentation

Edit the Blood source files in this folder. Use the installed Stage player for builds and previews. On Mac, Stage.app includes Blood, the Stage SDK and the math, motion and noise packages. No setup, checkout or downloads are needed.

Use `stage check .` and `stage present .` from this folder with your Stage executable. On Windows use `stage.exe` or open this folder in `StagePlayer.exe`. Building editable source with the CLI archives needs Blood 0.0.22 and `wasm-ld`. The Mac and Linux players also provide shots, rehearsal and live agents.

For a saved read-only copy run `stage build . --out "../Talk.stage"`. Keep this editable folder for changes. The compiled copy includes presenter notes and supported assets. Always save outside the source tree.

On Mac, use the executable inside Stage.app. If the app is elsewhere, use its actual location.

```sh
STAGE="/Applications/Stage.app/Contents/MacOS/Stage"
"$STAGE" guide
"$STAGE" check .
"$STAGE" validate . --all
"$STAGE" shot . /tmp/slide.png "go title, wait 1"
```

For a live browser preview run `"$STAGE" web .` and open the printed localhost URL. To save a static website use `"$STAGE" export . --web --out "../Talk Web"` or **File → Export for Web…**. Choose a folder outside the deck. The website includes presenter notes and supported assets. Review it before sharing.

The guide prints the path to Stage resources. Read `blood/SKILL.md` there for Blood syntax and `sdk/*.blood` for the exact drawing and input APIs. The `Inertia` folder has a complete interactive example. Leave the app bundle unchanged.

- Start with `slides/title.blood`. Give each slide one clear idea. Put the explanation in presenter notes.
- Keep the package name and namespace consistent. Put each slide in its own file with a unique key and function, such as `orbit_slide()` for `orbit`. Add its call on a new line in `order.blood`.
- Keep `nav` in `State` in `deck.blood`. Stage supplies the three exports and director for you. Only write all three exports yourself for custom navigation. Append numeric fields, booleans or fixed arrays to `State` for live reload. Keep existing slide keys stable.
- Each frame starts with an empty canvas, 1080 units high and `g.w` wide. Use `g.dt` for motion. Draw native controls in `ui`. For 3D, use `stage.Scene` and the shared solver. Keep assets in this folder and use relative paths.
- Run the checks above with the actual slide key. Open the image and check the log for `slide trapped`. Try `--preview` and `--width 1440`. Rehearse actions with `"$STAGE" run . "tap right, wait 1, inspect slide"`.
- Source changes appear live in an open deck. During a talk, use the proposal protocol in `docs/agent-protocol.md` inside Stage resources for changes that need presenter approval. Use this same executable in place of `./stage`.
