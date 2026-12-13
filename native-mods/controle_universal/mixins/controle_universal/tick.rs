// native_hooks::Game::native_level_tick_post_old (a hook point): after each level's tick on
// the server, the disasters in that level take their next step.
fn controle_tick(game: &mut crate::game::Game<'_>, dimension: &str) {
    game.controle_tick(dimension);
}
