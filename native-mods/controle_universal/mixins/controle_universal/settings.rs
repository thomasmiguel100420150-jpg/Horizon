// native_hooks::Game::native_settings (a hook point): the remote's settings page.
fn controle_page(game: &mut crate::game::Game<'_>, mod_id: &str, buttons: &mut Vec<String>) {
    if mod_id == crate::game::controle::ID {
        buttons.extend(game.controle_settings());
    }
}
