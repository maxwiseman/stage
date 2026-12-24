namespace inertia

fn {{fn}}_slide() -> stage.Slide<State> { masses("{{key}}", {{fn}}_run, {{kg}}) }
fn {{fn}}_run(mut s: State, in: stage.Input, begin: bool) {
    run_masses(mut s, in, begin, {{kg}}.0)
}
