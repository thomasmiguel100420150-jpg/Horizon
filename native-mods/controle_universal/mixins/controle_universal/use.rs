// Game::use_item HEAD (not a hook point): a right click with the remote unleashes the power
// picked (sneaking: picks the next one). Anything else is used as usual.
fn controle_use(game: &mut crate::game::Game<'_>) -> core::ops::ControlFlow<Result<Option<Hand>>> {
    match game.controle_use() {
        Some(hand) => core::ops::ControlFlow::Break(Ok(hand)),
        None => core::ops::ControlFlow::Continue(()),
    }
}
