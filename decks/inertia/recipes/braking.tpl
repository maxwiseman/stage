namespace inertia

fn {{fn}}_slide() -> stage.Slide<State> { braking("{{key}}", {{fn}}_run, {{speed}}, {{grip}}) }
fn {{fn}}_run(mut s: State, in: stage.Input, begin: bool) {
    run_braking(mut s, in, begin, {{speed}}.0, {{grip}}.0 / 100.0)
}
