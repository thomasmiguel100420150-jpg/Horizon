// native_hooks::Game::native_mods (a hook point): the remote's row in Options > Mods.
fn controle_listed(mods: &mut Vec<crate::game::native_hooks::NativeMod>) {
    use crate::game::controle as cu;
    mods.push(crate::game::native_hooks::NativeMod {
        id: cu::ID.into(),
        title: format!("Controle Universal {}", cu::VERSION),
        description: cu::DESCRIPTION.into(),
        keys: Vec::new(),
    });
}
