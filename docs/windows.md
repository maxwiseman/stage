# Stage on Windows

The x64 player uses WinUI 3 for both windows. The presenter has a Mica backdrop, speaker notes, navigation and a next-slide preview. The audience view combines Win2D artwork, Acrylic panels and native buttons, sliders, switches and tabs. Stage runs the deck locally in Wasmtime and uses the shared Blood physics solver and wgpu-native renderer.

## Present a saved talk

1. Extract all of `stage-windows-x86_64.zip` to a local directory. Keep the DLLs, program files and subfolders together. The build targets x64 Windows 10 version 2004 and later. For the full Windows material effects use Windows 11.
2. Run **StagePlayer.exe**. Under **Try an example**, choose **Inertia** for the braking experiment or **Controls** for the native control gallery. Both run offline. For your own presentation, choose **Open** and select the whole `.stage` folder. A compiled presentation needs no Blood installation, browser or server. Use only presentations you trust.
3. Use **Space**, **Return**, **Page Down** or the right arrow to advance. Use **Page Up** or the left arrow to go back. When a native control has focus, it can take keyboard input. Click the picture to return focus to the slide.
4. Use **Full screen**, **F5** or **F11** to toggle full screen. **Esc** leaves full screen. The audience window starts on a second display when one is available. Close the audience window to return to the picker.

```powershell
.\StagePlayer.exe "C:\Talks\My talk.stage"
.\stage.exe check "C:\Talks\My talk.stage"
```

The archive is a [self-contained Windows App SDK deployment](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/self-contained-deploy/deploy-self-contained-apps). The release build includes the .NET runtime and WinUI libraries. Windows selects a solid fallback when [Acrylic effects](https://learn.microsoft.com/en-us/windows/apps/design/style/acrylic) are unavailable. Check the actual machine and projector before a talk.

In the presenter window, press **Ctrl+O** to open a folder, **Ctrl+N** to create a deck or **Ctrl+S** to save a compiled copy of an editable deck. On narrow displays the toolbar switches to icons. Hover over an icon for its command. Control and panel fades follow the Windows animation setting.

## Edit a deck

Install [Blood 0.0.22 and its Windows prerequisites](https://github.com/anomalyco/blood/blob/v0.0.22/docs/windows-bootstrap.md), Git and LLVM with `clang` and `wasm-ld` on PATH. Use a writable copy of the extracted archive. The first source build fetches the pinned packages. In the presenter choose **New** to create a folder or **Open** to choose an existing deck. Changes to Blood files and assets rebuild in the background. **Save presentation** writes a new compiled copy outside the source folder.

```powershell
.\stage.exe new C:\Talks\Tides
.\stage.exe check C:\Talks\Tides
.\stage.exe present C:\Talks\Tides
.\stage.exe build C:\Talks\Tides --out C:\Talks\Tides.stage
.\stage.exe export C:\Talks\Tides.stage --web --out C:\Talks\Website
```

The Windows CLI also supports `web` for browser previews. Headless rehearsal, `shot` and live agent suggestions are currently available on the macOS and Linux players. Common SF Symbols use Windows glyphs. The [2D effect adapter](../host/windows/Effects.cs) translates a subset of Metal-style functions to HLSL. Check custom effects, fonts and image formats in the Windows player. The latest player error is recorded in `%LOCALAPPDATA%\Stage\last-error.txt`.

## Build the archive

Use an x64 Windows development machine with the authoring tools, Visual Studio C++ build tools and Windows SDK, LLVM including `lld-link`, Python 3, .NET 10 SDK, Git Bash and vcpkg. The [project](../host/windows/StagePlayer.csproj) pins Windows App SDK, Win2D and Wasmtime. Run from the repository root in a developer PowerShell session. Substitute the local vcpkg root if needed.

```powershell
vcpkg install zlib:x64-windows-static-md
$env:STAGE_ZLIB = "$env:VCPKG_INSTALLATION_ROOT\installed\x64-windows-static-md"
bash tools/package.sh windows-x86_64
Expand-Archive .stage\dist\stage-windows-x86_64.zip -DestinationPath .stage\windows-test
```

The packaging script builds the Blood worker as `stage.exe`, the engine as `engine.dll` and the renderer as `renderer.dll`. It publishes the WinUI player alongside them. The [Windows packager](../tools/windows/package.py) takes the [application-local C runtime](https://learn.microsoft.com/en-us/cpp/windows/choosing-a-deployment-method) from Visual Studio’s x64 redistributable directory. Update this runtime when rebuilding the archive. Windows resource generation and final packaging require a Windows runner. Building just the managed assembly on another OS is insufficient.

## Verification

```powershell
python tools/windows/check.py .stage\windows-test
python tools/windows/check.py .stage\windows-test --gpu
```

The [release test](../tools/windows/check.py) creates a new project and compiles it alongside Inertia and the control gallery. It checks Wasmtime navigation, preview isolation, physics timing and state transfer. With compiler tools removed from PATH, it verifies a saved talk and starts WinUI. It changes a slider and switch and checks that another row reflects the changes. The optional GPU pass adds native 3D readback and opens Inertia in WinUI.

The standard check also opens Calculus Forge and Moths to exercise custom 2D shaders with and without a source layer. If the player asks for a shader model 4 pixel shader, update the Windows player. It compiles these effects at playback time, so existing `.stage` packages can be reused.

For an interactive check, drag a slider in `tools/controls`, test both panel colors, change the background with **1**, **2** and **3**, and press **H** to hide the panels. Check the preview, screen placement, full screen, focus, scaling and recovery from an invalid source edit. Test Inertia’s braking experiment and two-camera replay on a Windows GPU before distributing a build.
