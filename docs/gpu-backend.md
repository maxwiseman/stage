# Native GPU backend

Keep [wgpu-native v27.0.4.1](../tools/gpu/build.py) for now. The Blood implementation, [bgpu v0.1.1](https://github.com/Joseluk/bgpu/tree/v0.1.1), passed a Metal compatibility trial. Its median advantage on a small 1080p workload was 0.048 ms per frame. The two timing distributions overlapped and the trial skipped some of Stage's work on the bgpu side. A full presenter migration needs stronger evidence.

## What ran on the Apple M3 Pro

With Blood 0.0.22 and bgpu commit `276f63c6`, the shader translator accepted the combined Stage and Coast WGSL modules with Metal 2.4 selected. On the device, bgpu returned a Metal queue and texture and created Stage pipelines 48, 51, 57, 59, 70, 75, 80, 34 and 55. That covers representative opaque, physical, shadow, sky, postprocessing and display pipelines. Pipeline creation does not establish that a complete deck renders correctly.

Both backends then ran the same [three-pass probe](../engine/shaders/probe.wgsl). It uploads changing uniforms, computes a field, draws overlapping instances into a depth-tested HDR target and converts the result to BGRA. The final readbacks matched byte for byte at both sizes in all ten pairs of runs.

| Output | wgpu-native median (middle 50%) | bgpu median (middle 50%) |
| --- | ---: | ---: |
| 256 × 144 | 150 µs (131–180) | 126 µs (103–156) |
| 1920 × 1080 | 444 µs (384–543) | 396 µs (352–453) |

Run order alternated between pairs. Each run used ten batches of 60 submissions per size, waiting for the GPU after each batch. The table summarizes 90 warmed batch averages per size and backend, excluding each run's first batch and the final pixel readback. The wgpu path called `stage_gpu_probe` through the normal [C renderer](../engine/native/gpu.c). The bgpu prototype directly encoded the three passes with cached bindings, bypassing the general planner and target management. These are throughput measurements for the probe. They do not predict live frame pacing.

After merging the photoreal Respiration renderer, bgpu also created the six glass and lens pipelines 81–86. A second ten-pair run of the same probe again matched every final readback. At 1920 × 1080, wgpu-native took 392 µs per frame (middle 50% of batches 356–420 µs) and bgpu took 359 µs (341–419 µs). The 33 µs gap still includes the difference in work done by the two adapters.

The [upstream core benchmarks](https://github.com/Joseluk/bgpu/tree/v0.1.1#performance) measure CPU overhead with an inactive GPU backend. Neither that benchmark nor the probe measures drawing a forest, transferring browser canvases, compositing native controls or showing multiple presenter views.

## What would justify a switch

An integration would have to preserve buffer and texture lifetimes, error handling, hot reload and the [Mac compositor's shared queue](../engine/native/bridge.c). bgpu exposes [borrowed Metal objects](https://github.com/Joseluk/bgpu/blob/v0.1.1/pkg/bgpu-hal/metal/interop.blood). Ownership and synchronization would need testing across real frames. Linux also needs the [Vulkan readback path](../host/linux/scene.c). bgpu's [workspace setup](https://github.com/Joseluk/bgpu/tree/v0.1.1#in-your-own-project) calls for vendoring the driver packages. Stage's [browser adapter](../web/gpu.js) already uses WebGPU directly and would remain separate.

Revisit if native submission or shader setup becomes a measured bottleneck. Replay matched inputs at fixed quality and resolution in Inertia, Inertia Real, Circular's five-camera view and Coast. Compare median and 95th-percentile end-to-end frame times, cold start, memory use and images on both Mac and Linux, including a hot reload and preview. Require a repeatable benefit under real presentation load and matching output before changing the default.
