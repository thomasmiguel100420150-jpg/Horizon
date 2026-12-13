// native_hooks::Game::native_settings_click (a hook point): a click on the remote's page.
fn controle_click(game: &mut crate::game::Game<'_>, mod_id: &str, button: usize) {
    if mod_id == crate::game::controle::ID {
        game.controle_settings_click(button);
    }
}
