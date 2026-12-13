// Horizon Universal's rules, with nothing of the game in them: the remote's powers and the
// disasters they start, each a little state machine that runs the game's own commands
// (fill, setblock, summon, particle, tp, damage...) tick after tick. Injected as
// `crate::game::controle`; native.rs gives it the world (ground heights, a command runner)
// and calls it from a right click and from every level's tick.

use super::controle_fisica as fis;
use std::collections::{HashMap, VecDeque};
use std::fmt::Write as _;
use std::sync::Mutex;

pub const ID: &str = "controle_universal";
pub const VERSION: &str = "1.0.0";
pub const DESCRIPTION: &str = "Controle Universal: buraco negro, tsunami, vulcão, tornado, chuva de meteoros, \
     tempestade, terremoto e a Quarta Dimensão. Botão direito usa o poder onde você mira, agachado + botão \
     direito troca de poder. Física em Rust.";

/// The setting naming the remote (an item id).
pub const ITEM_SETTING: &str = "item";
/// The items the settings page cycles through; any other id can be written in the setting's file.
pub const ITEMS: [&str; 4] = [
    "minecraft:recovery_compass",
    "minecraft:nether_star",
    "minecraft:echo_shard",
    "minecraft:blaze_rod",
];
/// How far the remote reaches.
pub const REACH: f64 = 160.0;
/// No more disasters than this at once.
pub const MAX_EFFECTS: usize = 10;

/// Where the Quarta Dimensão's pocket floats: the empty ring of the End, between the main
/// island and the outer islands.
pub const POCKET: [i32; 3] = [520, 150, 520];
pub const POCKET_DIM: &str = "minecraft:the_end";

pub fn remote_item(setting: Option<&str>) -> String {
    match setting.map(str::trim) {
        Some(id) if !id.is_empty() && id.contains(':') => id.to_owned(),
        Some(id) if !id.is_empty() => format!("minecraft:{id}"),
        _ => ITEMS[0].to_owned(),
    }
}
pub fn next_item(item: &str) -> &'static str {
    let at = ITEMS.iter().position(|i| *i == item);
    ITEMS[at.map_or(0, |i| (i + 1) % ITEMS.len())]
}
pub fn item_label(item: &str) -> String {
    item.strip_prefix("minecraft:")
        .unwrap_or(item)
        .split('_')
        .map(|w| {
            let mut c = w.chars();
            c.next()
                .map(|f| f.to_uppercase().chain(c).collect::<String>())
                .unwrap_or_default()
        })
        .collect::<Vec<_>>()
        .join(" ")
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Mode {
    BuracoNegro,
    Tsunami,
    Vulcao,
    Tornado,
    Meteoros,
    Tempestade,
    Terremoto,
    QuartaDimensao,
}

impl Mode {
    pub const ALL: [Mode; 8] = [
        Mode::BuracoNegro,
        Mode::Tsunami,
        Mode::Vulcao,
        Mode::Tornado,
        Mode::Meteoros,
        Mode::Tempestade,
        Mode::Terremoto,
        Mode::QuartaDimensao,
    ];
    pub fn next(self) -> Mode {
        let i = Self::ALL.iter().position(|m| *m == self).unwrap_or(0);
        Self::ALL[(i + 1) % Self::ALL.len()]
    }
    pub fn title(self) -> &'static str {
        match self {
            Mode::BuracoNegro => "Buraco Negro",
            Mode::Tsunami => "Tsunami",
            Mode::Vulcao => "Vulcão",
            Mode::Tornado => "Tornado",
            Mode::Meteoros => "Chuva de Meteoros",
            Mode::Tempestade => "Tempestade",
            Mode::Terremoto => "Terremoto",
            Mode::QuartaDimensao => "Quarta Dimensão",
        }
    }
    pub fn description(self) -> &'static str {
        match self {
            Mode::BuracoNegro => "suga tudo e devora os blocos",
            Mode::Tsunami => "onda gigante na direção que você olha",
            Mode::Vulcao => "ergue um vulcão que entra em erupção",
            Mode::Tornado => "funil que lança mobs pelos ares",
            Mode::Meteoros => "bolas de fogo caem do céu",
            Mode::Tempestade => "anéis de raios e trovoada",
            Mode::Terremoto => "abre fendas no chão e tudo treme",
            Mode::QuartaDimensao => "atravessa para a 4ª dimensão e volta",
        }
    }
    /// The line the action bar shows when the mode is picked.
    pub fn label(self) -> String {
        format!("✦ {} — {}", self.title(), self.description())
    }
}

/// What a disaster needs from the game.
pub trait Ctx {
    /// The y of the first free block above solid ground at x, z, looking around `near_y`
    /// (water and leaves are not ground). None where the chunk is not loaded.
    fn ground(&mut self, x: i32, z: i32, near_y: i32) -> Option<i32>;
    /// Runs a command line (no slash) as the server's console. Whether it worked.
    fn run(&mut self, line: &str) -> bool;
}

/// A position as a command writes it.
fn p(v: f64) -> String {
    let mut s = format!("{v:.3}");
    while s.ends_with('0') {
        s.pop();
    }
    if s.ends_with('.') {
        s.push('0');
    }
    s
}

/// Who disasters move: every entity but spectators, creative players and the remote's items.
const MOBS: &str = "type=!player,type=!item_frame,type=!glow_item_frame,type=!painting,type=!marker";
const PLAYERS: &str = "gamemode=!creative,gamemode=!spectator";

pub struct Effect {
    /// The level it happens in (`minecraft:overworld`): it ticks with that level.
    pub dim: String,
    age: u32,
    kind: Kind,
}

enum Kind {
    BlackHole { c: [f64; 3], seed: u64 },
    Tsunami(Tsunami),
    Volcano(Volcano),
    Tornado { c: [f64; 3], seed: u64 },
    Meteors { target: [f64; 3], seed: u64 },
    Storm { target: [f64; 3], ring: Vec<f64> },
    Quake { at: [i32; 3], cracks: Vec<i32>, opened: usize },
    /// The trip into or out of the Quarta Dimensão, in the level the player leaves.
    Travel { from: [f64; 3], to_dim: String, to: [f64; 3] },
    /// The pocket of the Quarta Dimensão: its floor and the spinning tesseract.
    Pocket { built: bool, last: Vec<[i32; 3]> },
}

pub struct Tsunami {
    origin: [i32; 3],
    dir: [f64; 2],
    seed: u64,
    step: i32,
    ground: HashMap<(i32, i32), i32>,
    placed: VecDeque<Vec<(i32, i32, i32, i32)>>,
}

pub struct Volcano {
    base: [i32; 3],
    seed: u64,
    build: Vec<String>,
    cursor: usize,
    erupting_since: Option<u32>,
}

/// Everything the remote keeps between ticks: the running disasters, each player's mode and
/// where a player came from before the Quarta Dimensão.
#[derive(Default)]
pub struct State {
    pub effects: Vec<Effect>,
    pub modes: HashMap<i64, Mode>,
    pub returns: HashMap<i64, (String, [f64; 3])>,
    pub seed: u64,
}

pub static STATE: Mutex<Option<State>> = Mutex::new(None);

pub fn with_state<T>(f: impl FnOnce(&mut State) -> T) -> T {
    let mut guard = STATE.lock().unwrap_or_else(|e| e.into_inner());
    f(guard.get_or_insert_with(State::default))
}

impl State {
    pub fn mode(&self, player: i64) -> Mode {
        self.modes.get(&player).copied().unwrap_or(Mode::BuracoNegro)
    }
    pub fn cycle(&mut self, player: i64) -> Mode {
        let m = self.mode(player).next();
        self.modes.insert(player, m);
        m
    }
    fn next_seed(&mut self) -> u64 {
        self.seed = self.seed.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut r = fis::Rng::new(self.seed);
        r.next_u64()
    }

    /// A right click with the remote. `dim` is the player's level, `eye` and `look` their view,
    /// `hit` where the view meets a block (None: the sky). Returns the action bar line.
    pub fn activate(&mut self, player: i64, dim: &str, eye: [f64; 3], look: [f64; 3], hit: Option<[i32; 3]>) -> String {
        let mode = self.mode(player);
        if mode == Mode::QuartaDimensao {
            return self.travel(player, dim, eye);
        }
        if self.effects.len() >= MAX_EFFECTS {
            return "Calma! Muitos desastres ao mesmo tempo.".into();
        }
        let target_block = hit.unwrap_or_else(|| {
            let d = 40.0;
            [
                (eye[0] + look[0] * d).floor() as i32,
                (eye[1] + look[1] * d).floor() as i32,
                (eye[2] + look[2] * d).floor() as i32,
            ]
        });
        let target = [target_block[0] as f64 + 0.5, target_block[1] as f64 + 1.0, target_block[2] as f64 + 0.5];
        let seed = self.next_seed();
        let kind = match mode {
            Mode::BuracoNegro => Kind::BlackHole { c: [target[0], target[1] + 6.0, target[2]], seed },
            Mode::Tsunami => {
                let len = (look[0] * look[0] + look[2] * look[2]).sqrt();
                let dir = if len < 1e-3 { [1.0, 0.0] } else { [look[0] / len, look[2] / len] };
                Kind::Tsunami(Tsunami {
                    origin: target_block,
                    dir,
                    seed,
                    step: 0,
                    ground: HashMap::new(),
                    placed: VecDeque::new(),
                })
            }
            Mode::Vulcao => Kind::Volcano(Volcano { base: target_block, seed, build: Vec::new(), cursor: 0, erupting_since: None }),
            Mode::Tornado => Kind::Tornado { c: target, seed },
            Mode::Meteoros => Kind::Meteors { target, seed },
            Mode::Tempestade => Kind::Storm { target, ring: fis::lightning_ring(30, 24.0, seed) },
            Mode::Terremoto => Kind::Quake { at: target_block, cracks: fis::quake_fissures(6, 28, seed), opened: 0 },
            Mode::QuartaDimensao => unreachable!(),
        };
        self.effects.push(Effect { dim: dim.to_owned(), age: 0, kind });
        format!("✦ {}!", mode.title())
    }

    fn travel(&mut self, player: i64, dim: &str, eye: [f64; 3]) -> String {
        let feet = [eye[0], eye[1] - 1.62, eye[2]];
        let in_pocket = dim == POCKET_DIM
            && (feet[0] - POCKET[0] as f64).abs() < 200.0
            && (feet[2] - POCKET[2] as f64).abs() < 200.0;
        if in_pocket {
            let (to_dim, to) = self
                .returns
                .remove(&player)
                .unwrap_or_else(|| ("minecraft:overworld".to_owned(), [0.5, 120.0, 0.5]));
            self.effects.push(Effect { dim: dim.to_owned(), age: 0, kind: Kind::Travel { from: feet, to_dim, to } });
            "✦ De volta às 3 dimensões.".into()
        } else {
            self.returns.insert(player, (dim.to_owned(), feet));
            let to = [POCKET[0] as f64 + 0.5, POCKET[1] as f64 + 1.0, POCKET[2] as f64 + 0.5];
            self.effects.push(Effect {
                dim: dim.to_owned(),
                age: 0,
                kind: Kind::Travel { from: feet, to_dim: POCKET_DIM.to_owned(), to },
            });
            if !self.effects.iter().any(|e| matches!(e.kind, Kind::Pocket { .. })) {
                self.effects.push(Effect {
                    dim: POCKET_DIM.to_owned(),
                    age: 0,
                    kind: Kind::Pocket { built: false, last: Vec::new() },
                });
            }
            "✦ Bem-vindo à Quarta Dimensão!".into()
        }
    }

    /// One tick of every disaster in level `dim`.
    pub fn tick(&mut self, dim: &str, ctx: &mut dyn Ctx) {
        let mut i = 0;
        while i < self.effects.len() {
            if self.effects[i].dim != dim {
                i += 1;
                continue;
            }
            let effect = &mut self.effects[i];
            effect.age += 1;
            let mut scoped = Scoped { dim, ctx: &mut *ctx, line: String::new() };
            let done = effect.step(&mut scoped);
            if done {
                self.effects.swap_remove(i);
            } else {
                i += 1;
            }
        }
    }

    /// Stops every disaster (`Mods > Controle Universal > Parar tudo`).
    pub fn stop_all(&mut self) -> usize {
        let n = self.effects.iter().filter(|e| !matches!(e.kind, Kind::Pocket { .. })).count();
        self.effects.retain(|e| matches!(e.kind, Kind::Pocket { .. }));
        n
    }
}

/// Runs every line in the effect's level (`execute in <dim> run ...`).
struct Scoped<'a> {
    dim: &'a str,
    ctx: &'a mut dyn Ctx,
    line: String,
}

impl Scoped<'_> {
    fn run(&mut self, cmd: &str) -> bool {
        self.line.clear();
        let _ = write!(self.line, "execute in {} run {}", self.dim, cmd);
        let line = std::mem::take(&mut self.line);
        let ok = self.ctx.run(&line);
        self.line = line;
        ok
    }
    fn ground(&mut self, x: i32, z: i32, near_y: i32) -> Option<i32> {
        self.ctx.ground(x, z, near_y)
    }
    fn sound(&mut self, sound: &str, at: [f64; 3], volume: f32, pitch: f32) {
        self.run(&format!("playsound minecraft:{sound} master @a {} {} {} {volume} {pitch}", p(at[0]), p(at[1]), p(at[2])));
    }
    fn particle(&mut self, particle: &str, at: [f64; 3], spread: f64, speed: f64, count: u32) {
        self.run(&format!(
            "particle minecraft:{particle} {} {} {} {s} {s} {s} {speed} {count} force",
            p(at[0]),
            p(at[1]),
            p(at[2]),
            s = p(spread)
        ));
    }
}

impl Effect {
    fn step(&mut self, w: &mut Scoped<'_>) -> bool {
        let age = self.age;
        match &mut self.kind {
            Kind::BlackHole { c, seed } => black_hole(w, age, *c, *seed),
            Kind::Tsunami(t) => tsunami(w, age, t),
            Kind::Volcano(v) => volcano(w, age, v),
            Kind::Tornado { c, seed } => tornado(w, age, c, *seed),
            Kind::Meteors { target, seed } => meteors(w, age, *target, *seed),
            Kind::Storm { target, ring } => storm(w, age, *target, ring),
            Kind::Quake { at, cracks, opened } => quake(w, age, *at, cracks, opened),
            Kind::Travel { from, to_dim, to } => travel(w, from, to_dim, to),
            Kind::Pocket { built, last } => pocket(w, age, built, last),
        }
    }
}

// ---------------------------------------------------------------------------------------------
// The disasters. Each returns true when it is over.
// ---------------------------------------------------------------------------------------------

const BLACK_HOLE_TICKS: u32 = 600;

fn black_hole(w: &mut Scoped<'_>, age: u32, c: [f64; 3], seed: u64) -> bool {
    let mass = (2.0 + age as f64 * 0.04).min(26.0);
    let horizon = 0.8 + mass * 0.06;
    let eat = 2.0 + mass * 0.32;
    let reach = 10.0 + mass * 1.6;
    let (x, y, z) = (p(c[0]), p(c[1]), p(c[2]));

    if age == 1 {
        w.sound("entity.warden.sonic_boom", c, 4.0, 0.5);
    }
    // Gravity: each ring steps its entities toward the centre and sideways (the swirl).
    for (from, to, forward, side) in fis::pull_rings(mass, horizon, reach) {
        let (a, b, f, s) = (p(from), p(to), p(forward), p(side));
        w.run(&format!("execute positioned {x} {y} {z} as @e[{MOBS},distance={a}..{b}] at @s facing {x} {y} {z} run tp @s ^{s} ^ ^{f}"));
        if age % 2 == 0 {
            w.run(&format!("execute positioned {x} {y} {z} as @a[{PLAYERS},distance={a}..{b}] at @s facing {x} {y} {z} run tp @s ^{s} ^ ^{f}"));
        }
    }
    // The event horizon.
    let h = p(horizon);
    w.run(&format!("execute positioned {x} {y} {z} run kill @e[{MOBS},distance=..{h}]"));
    w.run(&format!("execute positioned {x} {y} {z} run kill @e[type=item,distance=..{h}]"));
    w.run(&format!("execute positioned {x} {y} {z} run damage @a[{PLAYERS},distance=..{h}] 1000 minecraft:out_of_world"));
    // Devour blocks; what breaks drops as items that fall in too. Never bedrock & co.
    let blocks = fis::black_hole_blocks(eat, 18 + mass as usize, seed.wrapping_add(age as u64));
    for b in blocks.chunks_exact(3) {
        let bx = (c[0].floor() as i32) + b[0];
        let by = (c[1].floor() as i32) + b[1];
        let bz = (c[2].floor() as i32) + b[2];
        w.run(&format!("execute unless block {bx} {by} {bz} #minecraft:wither_immune run setblock {bx} {by} {bz} minecraft:air destroy"));
    }
    // Dark core, spinning disk, light falling in.
    w.particle("squid_ink", c, horizon * 0.4, 0.0, 12);
    let disk = fis::accretion_disk(horizon * 1.6, eat + 3.0, 16, age as u64, seed);
    for (k, d) in disk.chunks_exact(3).enumerate() {
        let kind = if k % 2 == 0 { "flame" } else { "soul_fire_flame" };
        w.particle(kind, [c[0] + d[0], c[1] + d[1], c[2] + d[2]], 0.0, 0.0, 1);
    }
    w.particle("reverse_portal", c, reach * 0.3, 0.2, 20);
    if age % 60 == 0 {
        w.sound("block.portal.trigger", c, 3.0, 0.4);
    }
    if age >= BLACK_HOLE_TICKS {
        // Collapse.
        for _ in 0..3 {
            w.run(&format!("summon minecraft:tnt {x} {y} {z} {{fuse:0}}"));
        }
        w.particle("explosion_emitter", c, 1.0, 0.0, 3);
        w.particle("end_rod", c, 1.0, 0.8, 300);
        return true;
    }
    false
}

const TSUNAMI_STEPS: i32 = 110;
const TSUNAMI_HALF_WIDTH: i32 = 20;
const TSUNAMI_HEIGHT: i32 = 14;
const TSUNAMI_DRAIN_AFTER: usize = 6;

fn tsunami(w: &mut Scoped<'_>, age: u32, t: &mut Tsunami) -> bool {
    if age % 2 != 0 {
        return false;
    }
    t.step += 1;
    let (dx, dz) = (t.dir[0], t.dir[1]);
    if t.step <= TSUNAMI_STEPS {
        // Columns of the front: (forward, lateral) -> highest up.
        let front = fis::tsunami_front(t.step, TSUNAMI_HALF_WIDTH, TSUNAMI_HEIGHT, t.seed);
        let mut columns: HashMap<(i32, i32), i32> = HashMap::new();
        for c in front.chunks_exact(3) {
            let e = columns.entry((c[0], c[1])).or_insert(0);
            *e = (*e).max(c[2] + 1);
        }
        let mut placed = Vec::with_capacity(columns.len());
        let mut crest = 0;
        let mut keys: Vec<_> = columns.into_iter().collect();
        keys.sort_unstable();
        for ((forward, lateral), height) in keys {
            let x = (t.origin[0] as f64 + forward as f64 * dx - lateral as f64 * dz).round() as i32;
            let z = (t.origin[2] as f64 + forward as f64 * dz + lateral as f64 * dx).round() as i32;
            let near = t.origin[1];
            let ground = match t.ground.get(&(x, z)) {
                Some(g) => *g,
                None => match w.ground(x, z, near) {
                    Some(g) => {
                        t.ground.insert((x, z), g);
                        g
                    }
                    None => continue,
                },
            };
            let top = ground + height - 1;
            if w.run(&format!("fill {x} {ground} {z} {x} {top} {z} minecraft:water replace air")) {
                placed.push((x, z, ground, top));
            }
            crest = crest.max(height);
            if lateral % 6 == 0 {
                w.particle("splash", [x as f64 + 0.5, top as f64 + 1.2, z as f64 + 0.5], 0.5, 0.1, 8);
            }
        }
        t.placed.push_back(placed);
        // Sweep what stands in front of the wave forward and up.
        let push = fis::tsunami_push(crest as f64);
        let (fx, fz) = (p(dx * push[0]), p(dz * push[0]));
        let up = p(push[1]);
        for lateral in (-TSUNAMI_HALF_WIDTH..=TSUNAMI_HALF_WIDTH).step_by(5) {
            let f = (t.step + 1) as f64;
            let x = t.origin[0] as f64 + 0.5 + f * dx - lateral as f64 * dz;
            let z = t.origin[2] as f64 + 0.5 + f * dz + lateral as f64 * dx;
            let y = t.ground.get(&(x.floor() as i32, z.floor() as i32)).copied().unwrap_or(t.origin[1]) as f64;
            w.run(&format!(
                "execute positioned {} {} {} as @e[{MOBS},distance=..4] at @s run tp @s ~{fx} ~{up} ~{fz}",
                p(x),
                p(y + 1.0),
                p(z)
            ));
            w.run(&format!(
                "execute positioned {} {} {} as @a[{PLAYERS},distance=..4] at @s run tp @s ~{fx} ~{up} ~{fz}",
                p(x),
                p(y + 1.0),
                p(z)
            ));
        }
        if t.step % 8 == 1 {
            let at = [t.origin[0] as f64 + t.step as f64 * dx, t.origin[1] as f64 + 4.0, t.origin[2] as f64 + t.step as f64 * dz];
            w.sound("entity.player.splash.high_speed", at, 4.0, 0.5);
        }
    }
    // The water drains behind the front, so there is no endless flood.
    if t.placed.len() > TSUNAMI_DRAIN_AFTER || (t.step > TSUNAMI_STEPS && !t.placed.is_empty()) {
        if let Some(cols) = t.placed.pop_front() {
            for (x, z, y0, y1) in cols {
                w.run(&format!("fill {x} {y0} {z} {x} {y1} {z} minecraft:air replace minecraft:water"));
            }
        }
    }
    t.step > TSUNAMI_STEPS && t.placed.is_empty()
}

const VOLCANO_RADIUS: i32 = 22;
const VOLCANO_HEIGHT: i32 = 30;
const VOLCANO_FILLS_PER_TICK: usize = 140;
const ERUPTION_TICKS: u32 = 500;
const MATERIALS: [&str; 6] = [
    "minecraft:basalt",
    "minecraft:blackstone",
    "minecraft:magma_block",
    "minecraft:lava",
    "minecraft:obsidian",
    "minecraft:air",
];

/// The volcano as fill commands, layer by layer from the ground up: each run of equal blocks
/// along x in a layer is one fill.
pub fn volcano_fills(base: [i32; 3], radius: i32, height: i32, seed: u64) -> Vec<String> {
    let quads = fis::volcano(radius, height, seed);
    let solid: std::collections::HashSet<(i32, i32, i32)> = quads
        .chunks_exact(4)
        .filter(|q| q[3] != 5)
        .map(|q| (q[0], q[1], q[2]))
        .collect();
    let mut layers: std::collections::BTreeMap<(i32, i32), Vec<(i32, i32)>> = Default::default();
    for q in quads.chunks_exact(4) {
        // Inside the mountain nobody sees the mix: plain basalt, so a row is one fill.
        let covered = solid.contains(&(q[0], q[1] + 1, q[2]))
            && solid.contains(&(q[0] + 1, q[1], q[2]))
            && solid.contains(&(q[0] - 1, q[1], q[2]))
            && solid.contains(&(q[0], q[1], q[2] + 1))
            && solid.contains(&(q[0], q[1], q[2] - 1));
        let m = if covered && (q[3] == 1 || q[3] == 2) { 0 } else { q[3] };
        layers.entry((q[1], q[2])).or_default().push((q[0], m));
    }
    let mut out = Vec::new();
    for ((dy, dz), mut row) in layers {
        row.sort_unstable();
        let mut i = 0;
        while i < row.len() {
            let (x0, m) = row[i];
            let mut j = i;
            while j + 1 < row.len() && row[j + 1].0 == row[j].0 + 1 && row[j + 1].1 == m {
                j += 1;
            }
            let x1 = row[j].0;
            let material = MATERIALS.get(m as usize).copied().unwrap_or("minecraft:basalt");
            let (y, z) = (base[1] + dy, base[2] + dz);
            out.push(format!("fill {} {y} {z} {} {y} {z} {material}", base[0] + x0, base[0] + x1));
            i = j + 1;
        }
    }
    out
}

fn volcano(w: &mut Scoped<'_>, age: u32, v: &mut Volcano) -> bool {
    let c = [v.base[0] as f64 + 0.5, v.base[1] as f64, v.base[2] as f64 + 0.5];
    if age == 1 {
        let ground = w.ground(v.base[0], v.base[2], v.base[1]).unwrap_or(v.base[1]);
        v.base[1] = ground - 1;
        v.build = volcano_fills(v.base, VOLCANO_RADIUS, VOLCANO_HEIGHT, v.seed);
        w.sound("entity.ender_dragon.growl", c, 4.0, 0.4);
    }
    if v.cursor < v.build.len() {
        let end = (v.cursor + VOLCANO_FILLS_PER_TICK).min(v.build.len());
        for k in v.cursor..end {
            let line = std::mem::take(&mut v.build[k]);
            w.run(&line);
        }
        v.cursor = end;
        // The ground shakes while it rises.
        let s = if age % 2 == 0 { "0.12" } else { "-0.12" };
        w.run(&format!(
            "execute positioned {} {} {} as @e[{MOBS},distance=..34] at @s run tp @s ~{s} ~ ~{s}",
            p(c[0]),
            p(c[1]),
            p(c[2])
        ));
        w.particle("large_smoke", [c[0], c[1] + 2.0, c[2]], VOLCANO_RADIUS as f64 * 0.5, 0.02, 30);
        return false;
    }
    let since = *v.erupting_since.get_or_insert(age);
    let t = age - since;
    let crater = [c[0], v.base[1] as f64 + (VOLCANO_HEIGHT as f64 * 0.7).round() + 2.0, c[2]];
    w.particle("campfire_signal_smoke", [crater[0], crater[1] + 1.0, crater[2]], 2.0, 0.08, 8);
    w.particle("lava", crater, 2.0, 0.0, 10);
    w.particle("flame", [crater[0], crater[1] + 2.0, crater[2]], 1.5, 0.1, 20);
    if t % 6 == 0 {
        let bombs = fis::eruption_bombs(2, 1.0, v.seed.wrapping_add(t as u64));
        for (k, b) in bombs.chunks_exact(3).enumerate() {
            let block = if k % 2 == 0 { "magma_block" } else { "blackstone" };
            w.run(&format!(
                "summon minecraft:falling_block {} {} {} {{BlockState:{{Name:\"minecraft:{block}\"}},Time:1,DropItem:0b,Motion:[{}d,{}d,{}d]}}",
                p(crater[0]),
                p(crater[1] + 3.0),
                p(crater[2]),
                p(b[0]),
                p(b[1]),
                p(b[2])
            ));
        }
    }
    if t % 80 == 40 {
        w.particle("explosion_emitter", crater, 1.0, 0.0, 1);
        w.sound("entity.generic.explode", crater, 4.0, 0.6);
    }
    if t % 30 == 0 {
        w.sound("block.lava.pop", crater, 4.0, 0.5);
    }
    if t % 10 == 0 {
        w.run(&format!(
            "execute positioned {} {} {} run damage @e[{MOBS},distance=..6] 3 minecraft:lava",
            p(crater[0]),
            p(crater[1]),
            p(crater[2])
        ));
    }
    t >= ERUPTION_TICKS
}

const TORNADO_TICKS: u32 = 500;
const TORNADO_TOP: f64 = 34.0;

fn tornado(w: &mut Scoped<'_>, age: u32, c: &mut [f64; 3], seed: u64) -> bool {
    let drift = fis::tornado_wander(age as u64, seed);
    c[0] += drift[0];
    c[2] += drift[1];
    if age % 5 == 1 {
        if let Some(g) = w.ground(c[0].floor() as i32, c[2].floor() as i32, c[1].floor() as i32) {
            c[1] = g as f64;
        }
    }
    let (x, y, z) = (p(c[0]), p(c[1]), p(c[2]));
    // Spin around the core while rising and falling in a little.
    w.run(&format!("execute positioned {x} {y} {z} as @e[{MOBS},distance=..14] at @s facing {x} ~ {z} run tp @s ^0.55 ^0.4 ^0.18"));
    if age % 2 == 0 {
        w.run(&format!("execute positioned {x} {y} {z} as @a[{PLAYERS},distance=..10] at @s facing {x} ~ {z} run tp @s ^0.5 ^0.35 ^0.15"));
    }
    // Strip leaves and plants on its path.
    let (bx, by, bz) = (c[0].floor() as i32, c[1].floor() as i32, c[2].floor() as i32);
    if age % 3 == 0 {
        w.run(&format!("fill {} {} {} {} {} {} minecraft:air replace #minecraft:leaves", bx - 3, by, bz - 3, bx + 3, by + 8, bz + 3));
        w.run(&format!("fill {} {} {} {} {} {} minecraft:air replace #minecraft:replaceable", bx - 3, by, bz - 3, bx + 3, by + 2, bz + 3));
    }
    // The funnel.
    let funnel = fis::tornado_funnel(age as u64, TORNADO_TOP, 18, seed);
    for (k, f) in funnel.chunks_exact(3).enumerate() {
        let particle = if k % 4 == 0 { "large_smoke" } else { "cloud" };
        w.particle(particle, [c[0] + f[0], c[1] + f[1], c[2] + f[2]], 0.3, 0.02, 3);
    }
    if age % 40 == 0 {
        w.sound("entity.ender_dragon.flap", *c, 4.0, 0.3);
    }
    age >= TORNADO_TICKS
}

const METEORS: usize = 14;
const METEOR_STAGGER: u32 = 7;

fn meteors(w: &mut Scoped<'_>, age: u32, target: [f64; 3], seed: u64) -> bool {
    let shower = fis::meteor_shower(METEORS, 20.0, seed);
    let i = (age / METEOR_STAGGER) as usize;
    if age % METEOR_STAGGER == 1 && i < METEORS {
        let m = &shower[i * 6..i * 6 + 6];
        let start = [target[0] + m[0], (target[1] + m[1]).min(310.0), target[2] + m[2]];
        // A big fireball: it flies on, smoking, and explodes where it hits.
        w.run(&format!(
            "summon minecraft:fireball {} {} {} {{ExplosionPower:4b,acceleration_power:0.05d,Motion:[{}d,{}d,{}d]}}",
            p(start[0]),
            p(start[1]),
            p(start[2]),
            p(m[3] * 2.0),
            p(m[4] * 2.0),
            p(m[5] * 2.0)
        ));
        w.sound("entity.ghast.shoot", start, 4.0, 0.4);
    }
    age > METEOR_STAGGER * METEORS as u32 + 20
}

const STRIKE_EVERY: u32 = 4;

fn storm(w: &mut Scoped<'_>, age: u32, target: [f64; 3], ring: &[f64]) -> bool {
    if age == 1 {
        w.run("weather thunder 1800");
    }
    if age % STRIKE_EVERY != 0 {
        return false;
    }
    let i = (age / STRIKE_EVERY - 1) as usize;
    if i * 2 + 1 >= ring.len() {
        return true;
    }
    let x = target[0] + ring[i * 2];
    let z = target[2] + ring[i * 2 + 1];
    let y = w.ground(x.floor() as i32, z.floor() as i32, target[1].floor() as i32).unwrap_or(target[1] as i32);
    w.run(&format!("summon minecraft:lightning_bolt {} {y} {}", p(x), p(z)));
    false
}

const QUAKE_OPEN_TICKS: u32 = 80;
const QUAKE_TICKS: u32 = 160;

fn quake(w: &mut Scoped<'_>, age: u32, at: [i32; 3], cracks: &[i32], opened: &mut usize) -> bool {
    let points = cracks.len() / 3;
    let target = points.min(((points as f64) * (age as f64 / QUAKE_OPEN_TICKS as f64)).ceil() as usize);
    while *opened < target {
        let k = *opened * 3;
        let (x, z, depth) = (at[0] + cracks[k], at[2] + cracks[k + 1], cracks[k + 2]);
        *opened += 1;
        let Some(top) = w.ground(x, z, at[1]) else { continue };
        let bottom = top - depth;
        w.run(&format!("fill {x} {bottom} {z} {x} {} {z} minecraft:air", top - 1));
        if depth >= 8 && (x ^ z) % 3 == 0 {
            w.run(&format!("setblock {x} {bottom} {z} minecraft:lava"));
        }
        if *opened % 4 == 0 {
            w.particle("campfire_cosmic_smoke", [x as f64 + 0.5, top as f64 + 0.5, z as f64 + 0.5], 0.4, 0.02, 4);
        }
    }
    if age < QUAKE_TICKS && age % 2 == 0 {
        let s = if age % 4 == 0 { "0.15" } else { "-0.15" };
        let c = [at[0] as f64 + 0.5, at[1] as f64 + 1.0, at[2] as f64 + 0.5];
        w.run(&format!("execute positioned {} {} {} as @e[{MOBS},distance=..40] at @s run tp @s ~{s} ~ ~{s}", p(c[0]), p(c[1]), p(c[2])));
        w.run(&format!("execute positioned {} {} {} as @a[{PLAYERS},distance=..40] at @s run tp @s ~{s} ~ ~{s}", p(c[0]), p(c[1]), p(c[2])));
    }
    if age % 20 == 1 {
        w.sound("entity.warden.emerge", [at[0] as f64, at[1] as f64, at[2] as f64], 4.0, 0.5);
    }
    age >= QUAKE_TICKS
}

fn travel(w: &mut Scoped<'_>, from: &[f64; 3], to_dim: &str, to: &[f64; 3]) -> bool {
    let (x, y, z) = (p(from[0]), p(from[1]), p(from[2]));
    tesseract_burst(w, [from[0], from[1] + 1.0, from[2]]);
    w.run(&format!("execute positioned {x} {y} {z} run effect give @p[distance=..3] minecraft:slow_falling 15 0 true"));
    w.run(&format!(
        "execute positioned {x} {y} {z} as @p[distance=..3] in {to_dim} run tp @s {} {} {}",
        p(to[0]),
        p(to[1]),
        p(to[2])
    ));
    w.sound("block.portal.travel", *from, 0.6, 1.6);
    true
}

/// A tesseract of particles where someone crosses.
fn tesseract_burst(w: &mut Scoped<'_>, at: [f64; 3]) {
    let pts = fis::tesseract(0.6, 0.3, 2.5, 6);
    for q in pts.chunks_exact(3) {
        w.particle("end_rod", [at[0] + q[0], at[1] + q[1], at[2] + q[2]], 0.0, 0.0, 1);
    }
    w.particle("reverse_portal", at, 1.5, 0.4, 120);
}

/// How long the pocket's tesseract keeps spinning after the last trip in.
const POCKET_TICKS: u32 = 20 * 60 * 10;
const TESSERACT_EVERY: u32 = 10;

fn pocket(w: &mut Scoped<'_>, age: u32, built: &mut bool, last: &mut Vec<[i32; 3]>) -> bool {
    let [px, py, pz] = POCKET;
    if !*built {
        // The chunks load as the player arrives: try until the fill works.
        *built = w.run(&format!("fill {} {} {} {} {} {} minecraft:purpur_block", px - 10, py - 1, pz - 10, px + 10, py - 1, pz + 10))
            && w.run(&format!("fill {} {} {} {} {} {} minecraft:amethyst_block outline", px - 11, py - 1, pz - 11, px + 11, py - 1, pz + 11));
        if *built {
            w.run(&format!("setblock {px} {} {pz} minecraft:beacon", py - 1));
        }
        if !*built && age > 200 {
            return true;
        }
        return false;
    }
    // The tesseract: a 4D hypercube turning, drawn in glass 12 blocks above the floor.
    let centre = [px as f64 + 0.5, py as f64 + 12.0, pz as f64 + 0.5];
    if age % TESSERACT_EVERY == 0 {
        let t = age as f64 / TESSERACT_EVERY as f64;
        let pts = fis::tesseract(t * 0.12, t * 0.07, 4.5, 8);
        let mut now: Vec<[i32; 3]> = pts
            .chunks_exact(3)
            .map(|q| [(centre[0] + q[0]).floor() as i32, (centre[1] + q[1]).floor() as i32, (centre[2] + q[2]).floor() as i32])
            .collect();
        now.sort_unstable();
        now.dedup();
        for b in last.iter() {
            if now.binary_search(b).is_err() {
                w.run(&format!("setblock {} {} {} minecraft:air replace", b[0], b[1], b[2]));
            }
        }
        let half = now.len() / 2;
        for (k, b) in now.iter().enumerate() {
            let glass = if k < half { "cyan_stained_glass" } else { "magenta_stained_glass" };
            w.run(&format!("setblock {} {} {} minecraft:{glass}", b[0], b[1], b[2]));
        }
        *last = now;
    }
    if age % 4 == 0 {
        w.particle("end_rod", centre, 6.0, 0.01, 6);
        w.particle("portal", [centre[0], py as f64 + 1.0, centre[2]], 8.0, 0.5, 20);
    }
    if age >= POCKET_TICKS {
        for b in last.iter() {
            w.run(&format!("setblock {} {} {} minecraft:air", b[0], b[1], b[2]));
        }
        return true;
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Flat world at y = 64, records the commands.
    struct Flat(Vec<String>);
    impl Ctx for Flat {
        fn ground(&mut self, _: i32, _: i32, _: i32) -> Option<i32> {
            Some(64)
        }
        fn run(&mut self, line: &str) -> bool {
            self.0.push(line.to_owned());
            true
        }
    }

    fn run_all(mode: Mode, ticks: u32) -> (Vec<String>, bool) {
        let mut s = State::default();
        s.modes.insert(1, mode);
        let msg = s.activate(1, "minecraft:overworld", [0.5, 65.6, 0.5], [0.8, -0.3, 0.5], Some([10, 63, 6]));
        assert!(msg.starts_with('✦'), "{msg}");
        let mut w = Flat(Vec::new());
        for _ in 0..ticks {
            s.tick("minecraft:overworld", &mut w);
        }
        let done = s.effects.iter().all(|e| matches!(e.kind, Kind::Pocket { .. }));
        (w.0, done)
    }

    #[test]
    fn every_command_runs_in_its_level() {
        for mode in Mode::ALL {
            let (cmds, _) = run_all(mode, 40);
            assert!(!cmds.is_empty(), "{mode:?} ran nothing");
            assert!(cmds.iter().all(|c| c.starts_with("execute in minecraft:overworld run ")), "{mode:?}");
            assert!(cmds.iter().all(|c| !c.contains("NaN") && !c.contains("inf")), "{mode:?}");
        }
    }

    #[test]
    fn disasters_end() {
        for (mode, ticks) in [
            (Mode::BuracoNegro, 601),
            (Mode::Tsunami, 260),
            (Mode::Vulcao, 600),
            (Mode::Tornado, 501),
            (Mode::Meteoros, 140),
            (Mode::Tempestade, 130),
            (Mode::Terremoto, 161),
        ] {
            let (_, done) = run_all(mode, ticks);
            assert!(done, "{mode:?} still running after {ticks} ticks");
        }
    }

    #[test]
    fn tsunami_drains_all_it_placed() {
        let (cmds, _) = run_all(Mode::Tsunami, 260);
        let placed = cmds.iter().filter(|c| c.contains("minecraft:water replace air")).count();
        let drained = cmds.iter().filter(|c| c.contains("minecraft:air replace minecraft:water")).count();
        assert!(placed > 100);
        assert_eq!(placed, drained);
    }

    #[test]
    fn black_hole_spares_bedrock() {
        let (cmds, _) = run_all(Mode::BuracoNegro, 30);
        let breaks: Vec<_> = cmds.iter().filter(|c| c.contains("setblock") && c.contains("minecraft:air")).collect();
        assert!(!breaks.is_empty());
        assert!(breaks.iter().all(|c| c.contains("unless block") && c.contains("#minecraft:wither_immune")));
    }

    #[test]
    fn volcano_is_a_few_thousand_fills() {
        let fills = volcano_fills([0, 64, 0], VOLCANO_RADIUS, VOLCANO_HEIGHT, 5);
        assert!(fills.len() > 500 && fills.len() < 6000, "{}", fills.len());
        assert!(fills.iter().any(|f| f.ends_with("minecraft:lava")));
    }

    #[test]
    fn modes_cycle_per_player_and_pocket_round_trip() {
        let mut s = State::default();
        assert_eq!(s.cycle(7), Mode::Tsunami);
        assert_eq!(s.mode(8), Mode::BuracoNegro);
        s.modes.insert(7, Mode::QuartaDimensao);
        let msg = s.activate(7, "minecraft:overworld", [100.0, 71.62, -40.0], [0.0, 0.0, 1.0], None);
        assert!(msg.contains("Quarta"));
        assert!(s.effects.iter().any(|e| e.dim == POCKET_DIM));
        let back = s.activate(7, POCKET_DIM, [520.5, 152.62, 520.5], [0.0, 0.0, 1.0], None);
        assert!(back.contains("volta"));
        let mut w = Flat(Vec::new());
        s.tick(POCKET_DIM, &mut w);
        assert!(w.0.iter().any(|c| c.contains("in minecraft:overworld run tp @s 100.0 70.0 -40.0")), "{:?}", w.0);
    }

    #[test]
    fn numbers_are_written_plainly() {
        assert_eq!(p(1.0), "1.0");
        assert_eq!(p(-0.25), "-0.25");
        assert_eq!(p(3.14159), "3.142");
    }
}
