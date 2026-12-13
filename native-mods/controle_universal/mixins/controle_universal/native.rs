// Horizon Universal's adapter to the game: what the rules in `crate::game::controle`
// (runtime.rs) decide, done in the game that simulates the world (single player's server
// thread, a LAN host's, in-frame single player). Injected as `crate::game::controle_native`.
// A window joined to a server does nothing: the server's world is not its own.
use super::controle::{self as cu, Ctx};
use super::{Game, GuestUse};
use horizon_client::first_person::Hand;
use horizon_client::text::Text;
use horizon_protocol::packets::play::{self, Clientbound as C};

/// The world as the disasters see it: ground heights read from the level, and the console's
/// command runner.
struct GameCtx<'g, 'a> {
    game: &'g mut Game<'a>,
}

impl Ctx for GameCtx<'_, '_> {
    fn ground(&mut self, x: i32, z: i32, near_y: i32) -> Option<i32> {
        self.game.cu_ground(x, z, near_y)
    }
    fn run(&mut self, line: &str) -> bool {
        ::mod_api::Commands::run_command(&mut *self.game, line)
    }
}

/// A right click less than this after the last one is the same click (a click on a block
/// reaches the game twice: on the block, then as a use of the item).
const SAME_CLICK: std::time::Duration = std::time::Duration::from_millis(300);
static LAST_CLICK: std::sync::Mutex<Option<(i64, std::time::Instant)>> = std::sync::Mutex::new(None);

impl Game<'_> {
    /// `Game::use_item`'s HEAD: Some (the hand) when the remote took the click, None to let
    /// the game use the item as usual.
    pub(super) fn controle_use(&mut self) -> Option<Option<Hand>> {
        if self.remote.is_some() || self.player.is_none() || self.spectator() || !self.native_on(cu::ID) {
            return None;
        }
        // A server's own (console) use is nobody's.
        if self.lan_acting.is_none() && !self.native_window() {
            return None;
        }
        match self.guest_use {
            Some(GuestUse::OnBlock(Hand::Main)) | Some(GuestUse::Item(Hand::Main)) => {}
            None if !self.entity_targeted() => {}
            _ => return None,
        }
        let remote = cu::remote_item(self.native_setting(cu::ID, cu::ITEM_SETTING).as_deref());
        let held = self.inventory.get(self.selected).and_then(Option::as_ref)?;
        if *held.item != *remote {
            return None;
        }
        let player = i64::from(self.lan_acting_entity.map_or_else(|| self.own_entity_id(), |id| id as i32));
        {
            let mut last = LAST_CLICK.lock().unwrap_or_else(|e| e.into_inner());
            let now = std::time::Instant::now();
            if let Some((who, at)) = *last
                && who == player
                && now.duration_since(at) < SAME_CLICK
            {
                return Some(Some(Hand::Main));
            }
            *last = Some((player, now));
        }
        let (eye, look) = self.aim()?;
        let sneaking = self.keys.contains(&winit::keyboard::KeyCode::ShiftLeft)
            || self.player.as_ref().is_some_and(|p| p.shift_key_down);
        let line = if sneaking {
            cu::with_state(|s| s.cycle(player).label())
        } else {
            let hit = self.cu_raycast(eye, look, cu::REACH);
            let dim = self.dim.id().to_owned();
            cu::with_state(|s| s.activate(player, &dim, eye, look, hit))
        };
        self.cu_tell(&line);
        self.swing_arm();
        Some(Some(Hand::Main))
    }

    /// After a level's tick: the disasters happening in it take their next step.
    pub(super) fn controle_tick(&mut self, dimension: &str) {
        if self.remote.is_some() || !self.native_on(cu::ID) {
            return;
        }
        // Out of the lock while the commands run: nothing they do can wait on it.
        let taken = {
            let mut guard = cu::STATE.lock().unwrap_or_else(|e| e.into_inner());
            match guard.as_ref() {
                Some(s) if s.effects.iter().any(|e| e.dim == dimension) => guard.take(),
                _ => None,
            }
        };
        let Some(mut state) = taken else { return };
        state.tick(dimension, &mut GameCtx { game: self });
        let mut guard = cu::STATE.lock().unwrap_or_else(|e| e.into_inner());
        match guard.as_mut() {
            // A click while the lock was free started a state of its own: keep both.
            Some(newer) => {
                newer.effects.append(&mut state.effects);
                for (k, v) in state.modes {
                    newer.modes.entry(k).or_insert(v);
                }
                for (k, v) in state.returns {
                    newer.returns.entry(k).or_insert(v);
                }
            }
            None => *guard = Some(state),
        }
    }

    /// The first block along the view, up to `reach` blocks away; None for the sky or an
    /// unloaded chunk.
    fn cu_raycast(&self, eye: [f64; 3], dir: [f64; 3], reach: f64) -> Option<[i32; 3]> {
        let layout = self.world.layout();
        let mut t = 0.5;
        let mut last = [i32::MIN; 3];
        while t < reach {
            let b = [
                (eye[0] + dir[0] * t).floor() as i32,
                (eye[1] + dir[1] * t).floor() as i32,
                (eye[2] + dir[2] * t).floor() as i32,
            ];
            t += 0.25;
            if b == last {
                continue;
            }
            last = b;
            if b[1] < layout.min_y() || b[1] >= layout.max_y() {
                continue;
            }
            if !self.world.loaded(b[0], b[2]) {
                return None;
            }
            if !self.world.is_air(self.world.block(b[0], b[1], b[2])) {
                return Some(b);
            }
        }
        None
    }

    /// The y of the first free block over solid ground at x, z (water, lava, leaves and plants
    /// are not ground), searched from a little above `near_y` down.
    fn cu_ground(&self, x: i32, z: i32, near_y: i32) -> Option<i32> {
        if !self.world.loaded(x, z) {
            return None;
        }
        let layout = self.world.layout();
        let top = (near_y + 40).min(layout.max_y() - 1);
        let bottom = (near_y - 48).max(layout.min_y());
        let registry = self.pack.assets.registry;
        let mut y = top;
        while y >= bottom {
            let state = self.world.block(x, y, z);
            if !self.world.is_air(state) {
                let name = registry.state(state).map(|s| s.name.to_string()).unwrap_or_default();
                let short = name.strip_prefix("minecraft:").unwrap_or(&name);
                let soft = matches!(
                    short,
                    "water" | "lava" | "bubble_column" | "short_grass" | "tall_grass" | "fern" | "large_fern"
                        | "seagrass" | "tall_seagrass" | "kelp" | "kelp_plant" | "snow" | "vine" | "dead_bush"
                ) || short.ends_with("_leaves")
                    || short.ends_with("_flower")
                    || short.ends_with("_sapling");
                if !soft {
                    return Some(y + 1);
                }
            }
            y -= 1;
        }
        Some(near_y)
    }

    /// A line in the acting player's action bar: a guest gets it at the end of their turn.
    fn cu_tell(&mut self, text: &str) {
        let line = Text::literal(text.to_owned());
        if self.lan_acting.is_some() {
            self.guest_packets.push(C::SystemChat(play::SystemChat {
                content: horizon_client::lan::data::component_nbt(&line.component()),
                overlay: true,
            }));
        } else {
            self.titles.set_overlay(line, false);
        }
    }

    /// Options > Mods' buttons for the remote's page.
    pub(super) fn controle_settings(&self) -> Vec<String> {
        let item = cu::remote_item(self.native_setting(cu::ID, cu::ITEM_SETTING).as_deref());
        let running = cu::with_state(|s| s.effects.len());
        vec![
            format!("Controle: {}", cu::item_label(&item)),
            format!("Parar tudo ({running} em andamento)"),
        ]
    }
    /// A click on the page: the next remote item, or stop every disaster.
    pub(super) fn controle_settings_click(&self, button: usize) {
        match button {
            0 => {
                let item = cu::remote_item(self.native_setting(cu::ID, cu::ITEM_SETTING).as_deref());
                self.native_set_setting(cu::ID, cu::ITEM_SETTING, cu::next_item(&item));
            }
            1 => {
                cu::with_state(|s| s.stop_all());
            }
            _ => {}
        }
    }
}
