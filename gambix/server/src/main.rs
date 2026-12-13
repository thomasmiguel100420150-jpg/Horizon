//! Gambix: servidor de chat em tempo real escrito em Rust.
//!
//! Serve a interface web (que o app Android abre) e um WebSocket em `/ws`.
//! Tudo fica salvo em `gambix-data.json` na pasta onde o servidor roda.
//!
//! Conceitos:
//! - **conta**: apelido único + senha (guardada com Argon2). O login devolve um token de sessão;
//!   o arquivo guarda só o SHA-256 dele.
//! - **servidor** (no código `Space`): um grupo com vários canais, um dono e moderadores.
//! - **admin**: a primeira conta criada. Manda em todos os servidores.
//! - **sala** (`room`): onde as mensagens ficam. Canal de servidor = `s:<servidor>/<canal>`,
//!   conversa direta = `dm:<conta1>|<conta2>` (contas em minúsculas, em ordem).

use std::{
    collections::{BTreeMap, HashMap, VecDeque},
    net::SocketAddr,
    path::PathBuf,
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc,
    },
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        State,
    },
    http::header,
    response::{Html, IntoResponse},
    routing::get,
    Router,
};
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use rand_core::{OsRng, RngCore};
use sha2::{Digest, Sha256};
use tokio::sync::{broadcast, Mutex};

const HISTORY_LIMIT: usize = 300;
const MAX_TEXT: usize = 2000;
const MIN_NAME: usize = 3;
const MAX_NAME: usize = 24;
const MIN_PASSWORD: usize = 6;
const MAX_PASSWORD: usize = 128;
const MAX_LOGIN_FAILS: u32 = 5;
const MAX_SPACES: usize = 30;
const MAX_CHANNELS: usize = 30;
const MAX_MODS: usize = 20;
const MAX_SESSIONS: usize = 20;
const MAX_REACTIONS: usize = 20;
const MAX_EMOJI_BYTES: usize = 32;
const REPLY_EXCERPT: usize = 120;
const DEFAULT_SPACE: &str = "gambix";
const DEFAULT_CHANNELS: [&str; 3] = ["geral", "jogos", "memes"];

const INDEX_HTML: &str = include_str!("../static/index.html");
const ICON_SVG: &str = include_str!("../static/icon.svg");

// ---------- dados ----------

#[derive(Clone, Serialize, Deserialize)]
struct ReplyRef {
    id: u64,
    author: String,
    text: String,
}

#[derive(Clone, Serialize, Deserialize)]
struct ChatMessage {
    id: u64,
    room: String,
    author: String,
    color: String,
    text: String,
    /// Milissegundos desde 1970 (UTC).
    ts: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    reply_to: Option<ReplyRef>,
    /// emoji -> quem reagiu
    #[serde(default)]
    reactions: BTreeMap<String, Vec<String>>,
}

#[derive(Clone, Serialize, Deserialize)]
struct Space {
    id: String,
    name: String,
    channels: Vec<String>,
    /// Conta (minúscula) de quem criou. O servidor padrão não tem dono: quem cuida é o admin.
    #[serde(default)]
    owner: Option<String>,
    /// Contas (minúsculas) dos moderadores.
    #[serde(default)]
    mods: Vec<String>,
}

#[derive(Clone, Serialize, Deserialize)]
struct Account {
    /// Do jeito que a pessoa escreveu.
    name: String,
    hash: String,
    color: String,
    created: u64,
}

/// Formato da versão 0.1 (só canais soltos), lido pra migrar.
#[derive(Deserialize)]
struct LegacyMessage {
    id: u64,
    author: String,
    color: String,
    text: String,
    ts: u64,
}

#[derive(Default, Serialize, Deserialize)]
struct Stored {
    #[serde(default)]
    spaces: BTreeMap<String, Space>,
    #[serde(default)]
    rooms: BTreeMap<String, VecDeque<ChatMessage>>,
    #[serde(default)]
    next_id: u64,
    /// conta (minúscula) -> dados
    #[serde(default)]
    accounts: BTreeMap<String, Account>,
    /// SHA-256 do token -> conta
    #[serde(default)]
    sessions: BTreeMap<String, String>,
    #[serde(default)]
    admin: Option<String>,
    /// Só existe em arquivos da 0.1.
    #[serde(default, skip_serializing)]
    channels: Option<BTreeMap<String, VecDeque<LegacyMessage>>>,
}

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
enum Role {
    Member,
    Mod,
    Owner,
    Admin,
}

impl Stored {
    fn migrate_and_seed(&mut self) {
        if let Some(old) = self.channels.take() {
            let space = self.spaces.entry(DEFAULT_SPACE.into()).or_insert_with(default_space);
            for (ch, msgs) in old {
                if !space.channels.contains(&ch) {
                    space.channels.push(ch.clone());
                }
                let room = channel_room(DEFAULT_SPACE, &ch);
                let list = self.rooms.entry(room.clone()).or_default();
                for m in msgs {
                    list.push_back(ChatMessage {
                        id: m.id,
                        room: room.clone(),
                        author: m.author,
                        color: m.color,
                        text: m.text,
                        ts: m.ts,
                        reply_to: None,
                        reactions: BTreeMap::new(),
                    });
                }
            }
        }
        self.spaces.entry(DEFAULT_SPACE.into()).or_insert_with(default_space);
    }

    fn role(&self, space: &str, user: &str) -> Role {
        if self.admin.as_deref() == Some(user) {
            return Role::Admin;
        }
        match self.spaces.get(space) {
            Some(s) if s.owner.as_deref() == Some(user) => Role::Owner,
            Some(s) if s.mods.iter().any(|m| m == user) => Role::Mod,
            _ => Role::Member,
        }
    }

    fn find_message_mut(&mut self, room: &str, id: u64) -> Option<&mut ChatMessage> {
        self.rooms.get_mut(room)?.iter_mut().find(|m| m.id == id)
    }

    /// Conversas diretas de que a conta `me` participa, mais recentes primeiro.
    fn dms_of(&self, me: &str) -> Vec<DmInfo> {
        let mut list: Vec<DmInfo> = self
            .rooms
            .iter()
            .filter_map(|(room, msgs)| {
                let (a, b) = room.strip_prefix("dm:")?.split_once('|')?;
                if a != me && b != me {
                    return None;
                }
                let other = if a == me { b } else { a };
                let with = self
                    .accounts
                    .get(other)
                    .map(|acc| acc.name.clone())
                    .unwrap_or_else(|| other.to_string());
                Some(DmInfo { room: room.clone(), with, last: msgs.back().map(|m| m.ts).unwrap_or(0) })
            })
            .collect();
        list.sort_by(|x, y| y.last.cmp(&x.last));
        list
    }

    /// Guarda uma sessão nova e devolve o token (que só o cliente conhece).
    fn new_session(&mut self, user: &str) -> String {
        let mut raw = [0u8; 32];
        OsRng.fill_bytes(&mut raw);
        let token = hex::encode(raw);
        // Limita quantos aparelhos ficam logados por conta: remove os mais antigos.
        let mine: Vec<String> = self
            .sessions
            .iter()
            .filter(|(_, u)| u.as_str() == user)
            .map(|(h, _)| h.clone())
            .collect();
        if mine.len() >= MAX_SESSIONS {
            for h in mine.iter().take(mine.len() + 1 - MAX_SESSIONS) {
                self.sessions.remove(h);
            }
        }
        self.sessions.insert(token_hash(&token), user.to_string());
        token
    }
}

fn token_hash(token: &str) -> String {
    hex::encode(Sha256::digest(token.as_bytes()))
}

fn default_space() -> Space {
    Space {
        id: DEFAULT_SPACE.into(),
        name: "Gambix".into(),
        channels: DEFAULT_CHANNELS.iter().map(|c| c.to_string()).collect(),
        owner: None,
        mods: Vec::new(),
    }
}

fn channel_room(space: &str, channel: &str) -> String {
    format!("s:{space}/{channel}")
}

fn split_channel_room(room: &str) -> Option<(&str, &str)> {
    room.strip_prefix("s:")?.split_once('/')
}

fn dm_room(a: &str, b: &str) -> String {
    let (a, b) = (a.to_lowercase(), b.to_lowercase());
    if a <= b {
        format!("dm:{a}|{b}")
    } else {
        format!("dm:{b}|{a}")
    }
}

/// Quem pode ver a sala: `None` = todo mundo, `Some` = só essas contas.
fn room_audience(room: &str) -> Option<Vec<String>> {
    let (a, b) = room.strip_prefix("dm:")?.split_once('|')?;
    Some(vec![a.to_string(), b.to_string()])
}

fn can_see(room: &str, user: &str) -> bool {
    match room_audience(room) {
        None => true,
        Some(people) => people.iter().any(|p| p == user),
    }
}

// ---------- protocolo ----------

/// O que o cliente manda.
#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum ClientEvent {
    Register { name: String, password: String, color: Option<String> },
    Login { name: String, password: String },
    Resume { token: String },
    /// Apaga a sessão deste aparelho.
    Logout { token: Option<String> },
    Join { room: String },
    Send { room: String, text: String, reply_to: Option<u64> },
    React { room: String, id: u64, emoji: String },
    DeleteMessage { room: String, id: u64 },
    CreateSpace { name: String },
    DeleteSpace { space: String },
    CreateChannel { space: String, name: String },
    DeleteChannel { space: String, channel: String },
    SetMod { space: String, user: String, on: bool },
    OpenDm { with: String },
    Typing { room: String },
}

#[derive(Clone, Serialize)]
struct DmInfo {
    room: String,
    with: String,
    last: u64,
}

/// O que o servidor manda.
#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum ServerEvent {
    AuthOk { name: String, key: String, color: String, token: String, admin: Option<String> },
    AuthError { text: String, forget_token: bool },
    LoggedOut,
    Spaces { list: Vec<Space>, admin: Option<String> },
    Dms { list: Vec<DmInfo> },
    History { room: String, messages: Vec<ChatMessage> },
    Message { message: ChatMessage },
    Deleted { room: String, id: u64 },
    Reaction { room: String, id: u64, reactions: BTreeMap<String, Vec<String>> },
    Presence { users: Vec<String> },
    Typing { room: String, name: String },
    Error { text: String },
}

/// Evento no broadcast, com quem pode receber.
#[derive(Clone)]
struct Outgoing {
    audience: Option<Vec<String>>,
    event: ServerEvent,
}

struct AppState {
    data: Mutex<Stored>,
    online: Mutex<HashMap<u64, String>>,
    next_conn: AtomicU64,
    tx: broadcast::Sender<Outgoing>,
    data_path: PathBuf,
}

/// Quem está logado nesta conexão.
#[derive(Clone)]
struct Me {
    key: String,
    name: String,
    color: String,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Nome de canal/servidor como id: minúsculas, números, hífen e sublinhado.
fn clean_slug(raw: &str) -> Option<String> {
    let name: String = raw
        .trim()
        .trim_start_matches('#')
        .to_lowercase()
        .chars()
        .map(|c| if c.is_whitespace() { '-' } else { c })
        .filter(|c| c.is_alphanumeric() || *c == '-' || *c == '_')
        .take(MAX_NAME)
        .collect();
    let name = name.trim_matches('-').to_string();
    (!name.is_empty()).then_some(name)
}

/// Nome de servidor pra mostrar.
fn clean_name(raw: &str) -> Option<String> {
    let name: String = raw
        .trim()
        .chars()
        .filter(|c| !c.is_control() && *c != '|')
        .take(MAX_NAME)
        .collect();
    let name = name.trim().to_string();
    (!name.is_empty()).then_some(name)
}

/// Apelido de conta: letras, números, `_`, `-` e `.`, de 3 a 24 caracteres.
fn valid_username(raw: &str) -> Result<String, &'static str> {
    let name = raw.trim();
    let len = name.chars().count();
    if len < MIN_NAME || len > MAX_NAME {
        return Err("o apelido precisa ter de 3 a 24 caracteres");
    }
    if !name.chars().all(|c| c.is_alphanumeric() || matches!(c, '_' | '-' | '.')) {
        return Err("use só letras, números, _ - e . no apelido");
    }
    Ok(name.to_string())
}

fn valid_password(pw: &str) -> Result<(), &'static str> {
    let len = pw.chars().count();
    if len < MIN_PASSWORD {
        return Err("a senha precisa ter pelo menos 6 caracteres");
    }
    if len > MAX_PASSWORD {
        return Err("senha comprida demais");
    }
    Ok(())
}

fn hash_password(pw: &str) -> Option<String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default().hash_password(pw.as_bytes(), &salt).ok().map(|h| h.to_string())
}

/// Hash de mentira, calculado uma vez, pra logins de contas que não existem.
fn dummy_hash() -> &'static str {
    static H: std::sync::OnceLock<String> = std::sync::OnceLock::new();
    H.get_or_init(|| hash_password("gambix-conta-inexistente").unwrap_or_default())
}

fn verify_password(pw: &str, hash: &str) -> bool {
    PasswordHash::new(hash)
        .map(|h| Argon2::default().verify_password(pw.as_bytes(), &h).is_ok())
        .unwrap_or(false)
}

fn clean_color(raw: Option<&str>) -> String {
    match raw {
        Some(c)
            if c.len() == 7 && c.starts_with('#') && c[1..].chars().all(|h| h.is_ascii_hexdigit()) =>
        {
            c.to_string()
        }
        _ => "#2ecc71".to_string(),
    }
}

fn clean_emoji(raw: &str) -> Option<String> {
    let e = raw.trim();
    (!e.is_empty() && e.len() <= MAX_EMOJI_BYTES && !e.chars().any(|c| c.is_control() || c.is_alphanumeric()))
        .then(|| e.to_string())
}

fn excerpt(text: &str) -> String {
    let mut s: String = text.chars().take(REPLY_EXCERPT).collect();
    if text.chars().count() > REPLY_EXCERPT {
        s.push('…');
    }
    s
}

impl AppState {
    fn emit(&self, audience: Option<Vec<String>>, event: ServerEvent) {
        let _ = self.tx.send(Outgoing { audience, event });
    }

    async fn save(&self) {
        let json = {
            let data = self.data.lock().await;
            match serde_json::to_vec(&*data) {
                Ok(j) => j,
                Err(e) => {
                    eprintln!("não deu pra serializar: {e}");
                    return;
                }
            }
        };
        let tmp = self.data_path.with_extension("json.tmp");
        if let Err(e) = tokio::fs::write(&tmp, json).await {
            eprintln!("não deu pra salvar: {e}");
            return;
        }
        if let Err(e) = tokio::fs::rename(&tmp, &self.data_path).await {
            eprintln!("não deu pra salvar: {e}");
        }
    }

    async fn emit_spaces(&self) {
        let data = self.data.lock().await;
        self.emit(
            None,
            ServerEvent::Spaces { list: data.spaces.values().cloned().collect(), admin: data.admin.clone() },
        );
    }

    async fn room_exists(&self, room: &str) -> bool {
        if room.starts_with("dm:") {
            return true;
        }
        let Some((space, channel)) = split_channel_room(room) else {
            return false;
        };
        self.data
            .lock()
            .await
            .spaces
            .get(space)
            .is_some_and(|s| s.channels.iter().any(|c| c == channel))
    }

    async fn broadcast_presence(&self) {
        let mut users: Vec<String> = self.online.lock().await.values().cloned().collect();
        users.sort_by_key(|u| u.to_lowercase());
        users.dedup_by_key(|u| u.to_lowercase());
        self.emit(None, ServerEvent::Presence { users });
    }
}

#[tokio::main]
async fn main() {
    let port: u16 = std::env::var("GAMBIX_PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(8787);
    let data_path = PathBuf::from(
        std::env::var("GAMBIX_DATA").unwrap_or_else(|_| "gambix-data.json".to_string()),
    );

    let mut stored: Stored = match std::fs::read(&data_path) {
        Ok(bytes) => serde_json::from_slice(&bytes).unwrap_or_else(|e| {
            // Não sobrescreve um arquivo que não deu pra ler: guarda uma cópia antes.
            let backup = data_path.with_extension("json.quebrado");
            let _ = std::fs::copy(&data_path, &backup);
            eprintln!(
                "arquivo {} com problema ({e}); cópia salva em {}, começando do zero",
                data_path.display(),
                backup.display()
            );
            Stored::default()
        }),
        Err(_) => Stored::default(),
    };
    stored.migrate_and_seed();

    let (tx, _) = broadcast::channel(512);
    let state = Arc::new(AppState {
        data: Mutex::new(stored),
        online: Mutex::new(HashMap::new()),
        next_conn: AtomicU64::new(1),
        tx,
        data_path,
    });
    state.save().await;

    let app = Router::new()
        .route("/", get(|| async { Html(INDEX_HTML) }))
        .route(
            "/icon.svg",
            get(|| async { ([(header::CONTENT_TYPE, "image/svg+xml")], ICON_SVG) }),
        )
        .route("/api/health", get(|| async { "gambix ok" }))
        .route("/ws", get(ws_handler))
        .with_state(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    println!("🟢 Gambix rodando em http://0.0.0.0:{port}");
    println!("   No celular, use o IP deste aparelho na mesma rede, ex: 192.168.0.10");
    println!("   A primeira conta criada vira admin.");
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("não deu pra abrir a porta");
    axum::serve(listener, app).await.expect("servidor caiu");
}

async fn ws_handler(ws: WebSocketUpgrade, State(state): State<Arc<AppState>>) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_socket(socket, state))
}

async fn handle_socket(socket: WebSocket, state: Arc<AppState>) {
    let conn_id = state.next_conn.fetch_add(1, Ordering::Relaxed);
    let (mut sink, mut stream) = socket.split();
    let (direct_tx, mut direct_rx) = tokio::sync::mpsc::unbounded_channel::<ServerEvent>();
    let mut rx = state.tx.subscribe();
    // Conta logada nesta conexão (minúscula). Sem login, a conexão não recebe nada do broadcast.
    let who: Arc<std::sync::Mutex<Option<String>>> = Arc::default();
    let who_writer = who.clone();

    let writer = tokio::spawn(async move {
        loop {
            let ev = tokio::select! {
                Some(ev) = direct_rx.recv() => ev,
                res = rx.recv() => match res {
                    Ok(out) => {
                        let me = who_writer.lock().unwrap().clone();
                        let Some(me) = me else { continue };
                        if let Some(people) = &out.audience {
                            if !people.contains(&me) {
                                continue;
                            }
                        }
                        out.event
                    }
                    Err(broadcast::error::RecvError::Lagged(_)) => continue,
                    Err(_) => break,
                },
                else => break,
            };
            let Ok(text) = serde_json::to_string(&ev) else { continue };
            if sink.send(Message::Text(text.into())).await.is_err() {
                break;
            }
        }
    });

    let send = |ev: ServerEvent| {
        let _ = direct_tx.send(ev);
    };
    let err = |t: &str| send(ServerEvent::Error { text: t.to_string() });
    let auth_err = |t: &str, forget_token: bool| {
        send(ServerEvent::AuthError { text: t.to_string(), forget_token })
    };

    let mut me: Option<Me> = None;
    let mut fails: u32 = 0;

    while let Some(Ok(msg)) = stream.next().await {
        let text = match msg {
            Message::Text(t) => t,
            Message::Close(_) => break,
            _ => continue,
        };
        let Ok(event) = serde_json::from_str::<ClientEvent>(&text) else {
            err("mensagem inválida");
            continue;
        };

        // ----- login -----
        let logged_in: Option<(Me, String)> = match event {
            ClientEvent::Register { name, password, color } => {
                let name = match valid_username(&name) {
                    Ok(n) => n,
                    Err(e) => {
                        auth_err(e, false);
                        continue;
                    }
                };
                if let Err(e) = valid_password(&password) {
                    auth_err(e, false);
                    continue;
                }
                let key = name.to_lowercase();
                if state.data.lock().await.accounts.contains_key(&key) {
                    auth_err("esse apelido já tem dono, escolha outro", false);
                    continue;
                }
                let Ok(Some(hash)) = tokio::task::spawn_blocking(move || hash_password(&password)).await else {
                    auth_err("erro ao guardar a senha", false);
                    continue;
                };
                let color = clean_color(color.as_deref());
                let mut data = state.data.lock().await;
                if data.accounts.contains_key(&key) {
                    auth_err("esse apelido já tem dono, escolha outro", false);
                    continue;
                }
                data.accounts.insert(
                    key.clone(),
                    Account { name: name.clone(), hash, color: color.clone(), created: now_ms() },
                );
                if data.admin.is_none() {
                    data.admin = Some(key.clone());
                }
                let token = data.new_session(&key);
                Some((Me { key, name, color }, token))
            }
            ClientEvent::Login { name, password } => {
                let key = name.trim().to_lowercase();
                let hash = state.data.lock().await.accounts.get(&key).map(|a| a.hash.clone());
                // Sem conta, verifica contra um hash qualquer pra demorar o mesmo tanto
                // (assim não dá pra descobrir quais apelidos existem pelo tempo).
                let hash = hash.unwrap_or_else(|| dummy_hash().to_string());
                let ok = tokio::task::spawn_blocking(move || verify_password(&password, &hash))
                    .await
                    .unwrap_or(false);
                let mut data = state.data.lock().await;
                match (ok, data.accounts.get(&key).cloned()) {
                    (true, Some(acc)) => {
                        let token = data.new_session(&key);
                        Some((Me { key, name: acc.name, color: acc.color }, token))
                    }
                    _ => {
                        drop(data);
                        fails += 1;
                        tokio::time::sleep(Duration::from_millis(600)).await;
                        auth_err("apelido ou senha errados", false);
                        if fails >= MAX_LOGIN_FAILS {
                            auth_err("muitas tentativas, tente de novo mais tarde", false);
                            break;
                        }
                        continue;
                    }
                }
            }
            ClientEvent::Resume { token } => {
                let data = state.data.lock().await;
                let found = data
                    .sessions
                    .get(&token_hash(&token))
                    .and_then(|k| data.accounts.get(k).map(|a| (k.clone(), a.clone())));
                match found {
                    Some((key, acc)) => Some((Me { key, name: acc.name, color: acc.color }, token)),
                    None => {
                        drop(data);
                        auth_err("sessão expirada, entre de novo", true);
                        continue;
                    }
                }
            }
            ClientEvent::Logout { token } => {
                if let Some(token) = token {
                    state.data.lock().await.sessions.remove(&token_hash(&token));
                    state.save().await;
                }
                me = None;
                *who.lock().unwrap() = None;
                state.online.lock().await.remove(&conn_id);
                state.broadcast_presence().await;
                send(ServerEvent::LoggedOut);
                continue;
            }
            other => {
                // Já logado: segue pro resto.
                let Some(m) = me.clone() else {
                    auth_err("entre na sua conta primeiro", false);
                    continue;
                };
                handle_event(&state, &m, other, &send, &err).await;
                continue;
            }
        };

        if let Some((m, token)) = logged_in {
            state.save().await;
            *who.lock().unwrap() = Some(m.key.clone());
            state.online.lock().await.insert(conn_id, m.name.clone());
            let (spaces, admin, dms) = {
                let data = state.data.lock().await;
                (data.spaces.values().cloned().collect(), data.admin.clone(), data.dms_of(&m.key))
            };
            send(ServerEvent::AuthOk {
                name: m.name.clone(),
                key: m.key.clone(),
                color: m.color.clone(),
                token,
                admin: admin.clone(),
            });
            send(ServerEvent::Spaces { list: spaces, admin });
            send(ServerEvent::Dms { list: dms });
            me = Some(m);
            state.broadcast_presence().await;
        }
    }

    state.online.lock().await.remove(&conn_id);
    state.broadcast_presence().await;
    writer.abort();
}

/// Tudo que precisa de login.
async fn handle_event(
    state: &Arc<AppState>,
    me: &Me,
    event: ClientEvent,
    send: &impl Fn(ServerEvent),
    err: &impl Fn(&str),
) {
    match event {
        ClientEvent::Register { .. }
        | ClientEvent::Login { .. }
        | ClientEvent::Resume { .. }
        | ClientEvent::Logout { .. } => {}

        ClientEvent::Join { room } => {
            if !can_see(&room, &me.key) || !state.room_exists(&room).await {
                err("sala não encontrada");
                return;
            }
            let messages = state
                .data
                .lock()
                .await
                .rooms
                .get(&room)
                .map(|m| m.iter().cloned().collect())
                .unwrap_or_default();
            send(ServerEvent::History { room, messages });
        }

        ClientEvent::OpenDm { with } => {
            let other = with.trim().to_lowercase();
            if other == me.key {
                err("não dá pra mandar mensagem direta pra você mesmo");
                return;
            }
            let data = state.data.lock().await;
            if !data.accounts.contains_key(&other) {
                err("essa pessoa não tem conta");
                return;
            }
            let room = dm_room(&me.key, &other);
            let messages = data.rooms.get(&room).map(|m| m.iter().cloned().collect()).unwrap_or_default();
            send(ServerEvent::History { room, messages });
        }

        ClientEvent::Send { room, text, reply_to } => {
            let text: String = text.trim().chars().take(MAX_TEXT).collect();
            if text.is_empty() {
                return;
            }
            if !can_see(&room, &me.key) || !state.room_exists(&room).await {
                err("sala não encontrada");
                return;
            }
            let (message, new_dm) = {
                let mut data = state.data.lock().await;
                let reply_to = reply_to.and_then(|rid| {
                    data.rooms.get(&room)?.iter().find(|m| m.id == rid).map(|m| ReplyRef {
                        id: m.id,
                        author: m.author.clone(),
                        text: excerpt(&m.text),
                    })
                });
                data.next_id += 1;
                let message = ChatMessage {
                    id: data.next_id,
                    room: room.clone(),
                    author: me.name.clone(),
                    color: me.color.clone(),
                    text,
                    ts: now_ms(),
                    reply_to,
                    reactions: BTreeMap::new(),
                };
                let list = data.rooms.entry(room.clone()).or_default();
                let new_dm = room.starts_with("dm:") && list.is_empty();
                list.push_back(message.clone());
                while list.len() > HISTORY_LIMIT {
                    list.pop_front();
                }
                (message, new_dm)
            };
            let audience = room_audience(&room);
            state.emit(audience.clone(), ServerEvent::Message { message });
            if new_dm {
                let data = state.data.lock().await;
                for person in audience.unwrap_or_default() {
                    state.emit(Some(vec![person.clone()]), ServerEvent::Dms { list: data.dms_of(&person) });
                }
            }
            state.save().await;
        }

        ClientEvent::React { room, id, emoji } => {
            let Some(emoji) = clean_emoji(&emoji) else {
                err("emoji inválido");
                return;
            };
            if !can_see(&room, &me.key) {
                return;
            }
            let reactions = {
                let mut data = state.data.lock().await;
                let Some(msg) = data.find_message_mut(&room, id) else {
                    err("mensagem não encontrada");
                    return;
                };
                if !msg.reactions.contains_key(&emoji) && msg.reactions.len() >= MAX_REACTIONS {
                    err("muitas reações nessa mensagem");
                    return;
                }
                let people = msg.reactions.entry(emoji.clone()).or_default();
                if let Some(pos) = people.iter().position(|p| p.to_lowercase() == me.key) {
                    people.remove(pos);
                } else {
                    people.push(me.name.clone());
                }
                if people.is_empty() {
                    msg.reactions.remove(&emoji);
                }
                msg.reactions.clone()
            };
            state.emit(room_audience(&room), ServerEvent::Reaction { room, id, reactions });
            state.save().await;
        }

        ClientEvent::DeleteMessage { room, id } => {
            if !can_see(&room, &me.key) {
                return;
            }
            {
                let mut data = state.data.lock().await;
                let moderator = split_channel_room(&room)
                    .map(|(space, _)| data.role(space, &me.key) >= Role::Mod)
                    .unwrap_or(false);
                let Some(list) = data.rooms.get_mut(&room) else { return };
                let Some(pos) = list.iter().position(|m| m.id == id) else {
                    err("mensagem não encontrada");
                    return;
                };
                if list[pos].author.to_lowercase() != me.key && !moderator {
                    err("você só pode apagar suas mensagens");
                    return;
                }
                list.remove(pos);
            }
            state.emit(room_audience(&room), ServerEvent::Deleted { room, id });
            state.save().await;
        }

        ClientEvent::CreateSpace { name } => {
            let (Some(display), Some(id)) = (clean_name(&name), clean_slug(&name)) else {
                err("nome de servidor inválido");
                return;
            };
            {
                let mut data = state.data.lock().await;
                if data.spaces.contains_key(&id) {
                    err("já existe um servidor com esse nome");
                    return;
                }
                if data.spaces.len() >= MAX_SPACES {
                    err("limite de servidores atingido");
                    return;
                }
                data.spaces.insert(
                    id.clone(),
                    Space {
                        id,
                        name: display,
                        channels: vec!["geral".into()],
                        owner: Some(me.key.clone()),
                        mods: Vec::new(),
                    },
                );
            }
            state.emit_spaces().await;
            state.save().await;
        }

        ClientEvent::DeleteSpace { space } => {
            {
                let mut data = state.data.lock().await;
                if space == DEFAULT_SPACE {
                    err("o servidor principal não pode ser apagado");
                    return;
                }
                if !data.spaces.contains_key(&space) {
                    err("servidor não encontrado");
                    return;
                }
                if data.role(&space, &me.key) < Role::Owner {
                    err("só o dono pode apagar o servidor");
                    return;
                }
                data.spaces.remove(&space);
                let prefix = format!("s:{space}/");
                data.rooms.retain(|r, _| !r.starts_with(&prefix));
            }
            state.emit_spaces().await;
            state.save().await;
        }

        ClientEvent::CreateChannel { space, name } => {
            let Some(channel) = clean_slug(&name) else {
                err("nome de canal inválido");
                return;
            };
            {
                let mut data = state.data.lock().await;
                if !data.spaces.contains_key(&space) {
                    err("servidor não encontrado");
                    return;
                }
                if data.role(&space, &me.key) < Role::Mod {
                    err("só dono e moderadores criam canais");
                    return;
                }
                let sp = data.spaces.get_mut(&space).expect("checado acima");
                if sp.channels.contains(&channel) {
                    err("esse canal já existe");
                    return;
                }
                if sp.channels.len() >= MAX_CHANNELS {
                    err("limite de canais atingido");
                    return;
                }
                sp.channels.push(channel);
            }
            state.emit_spaces().await;
            state.save().await;
        }

        ClientEvent::DeleteChannel { space, channel } => {
            {
                let mut data = state.data.lock().await;
                if !data.spaces.contains_key(&space) {
                    err("servidor não encontrado");
                    return;
                }
                if data.role(&space, &me.key) < Role::Owner {
                    err("só o dono apaga canais");
                    return;
                }
                let sp = data.spaces.get_mut(&space).expect("checado acima");
                if !sp.channels.contains(&channel) {
                    err("canal não encontrado");
                    return;
                }
                if sp.channels.len() <= 1 {
                    err("o servidor precisa ter pelo menos um canal");
                    return;
                }
                sp.channels.retain(|c| c != &channel);
                data.rooms.remove(&channel_room(&space, &channel));
            }
            state.emit_spaces().await;
            state.save().await;
        }

        ClientEvent::SetMod { space, user, on } => {
            let user = user.trim().to_lowercase();
            {
                let mut data = state.data.lock().await;
                if !data.spaces.contains_key(&space) {
                    err("servidor não encontrado");
                    return;
                }
                if data.role(&space, &me.key) < Role::Owner {
                    err("só o dono escolhe moderadores");
                    return;
                }
                if !data.accounts.contains_key(&user) {
                    err("essa pessoa não tem conta");
                    return;
                }
                let sp = data.spaces.get_mut(&space).expect("checado acima");
                if sp.owner.as_deref() == Some(user.as_str()) {
                    err("o dono já manda em tudo");
                    return;
                }
                if on {
                    if !sp.mods.contains(&user) {
                        if sp.mods.len() >= MAX_MODS {
                            err("limite de moderadores atingido");
                            return;
                        }
                        sp.mods.push(user);
                    }
                } else {
                    sp.mods.retain(|m| m != &user);
                }
            }
            state.emit_spaces().await;
            state.save().await;
        }

        ClientEvent::Typing { room } => {
            if can_see(&room, &me.key) {
                state.emit(room_audience(&room), ServerEvent::Typing { room, name: me.name.clone() });
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slug_limpo() {
        assert_eq!(clean_slug("#Bate Papo!").as_deref(), Some("bate-papo"));
        assert_eq!(clean_slug("   "), None);
    }

    #[test]
    fn cor_invalida_vira_padrao() {
        assert_eq!(clean_color(Some("red")), "#2ecc71");
        assert_eq!(clean_color(Some("#00ff00")), "#00ff00");
    }

    #[test]
    fn apelido_valido() {
        assert!(valid_username("Mano_10").is_ok());
        assert!(valid_username("ab").is_err());
        assert!(valid_username("a|b|c").is_err());
        assert!(valid_username("com espaço").is_err());
        assert!(valid_username(&"a".repeat(25)).is_err());
    }

    #[test]
    fn senha_confere() {
        assert!(valid_password("12345").is_err());
        let h = hash_password("segredo123").unwrap();
        assert!(verify_password("segredo123", &h));
        assert!(!verify_password("outra", &h));
        assert!(!verify_password("x", "lixo"));
    }

    #[test]
    fn sessao_guarda_so_o_hash() {
        let mut s = Stored::default();
        let token = s.new_session("ana");
        assert!(!s.sessions.contains_key(&token));
        assert_eq!(s.sessions.get(&token_hash(&token)).map(String::as_str), Some("ana"));
    }

    #[test]
    fn sessoes_limitadas() {
        let mut s = Stored::default();
        for _ in 0..(MAX_SESSIONS + 5) {
            s.new_session("ana");
        }
        assert_eq!(s.sessions.len(), MAX_SESSIONS);
    }

    #[test]
    fn cargos() {
        let mut s = Stored::default();
        s.migrate_and_seed();
        s.admin = Some("chefe".into());
        s.spaces.insert(
            "fut".into(),
            Space {
                id: "fut".into(),
                name: "Fut".into(),
                channels: vec!["geral".into()],
                owner: Some("ana".into()),
                mods: vec!["bia".into()],
            },
        );
        assert_eq!(s.role("fut", "chefe"), Role::Admin);
        assert_eq!(s.role("fut", "ana"), Role::Owner);
        assert_eq!(s.role("fut", "bia"), Role::Mod);
        assert_eq!(s.role("fut", "zé"), Role::Member);
        assert_eq!(s.role("gambix", "ana"), Role::Member);
    }

    #[test]
    fn sala_direta_igual_pros_dois() {
        assert_eq!(dm_room("Ana", "bruno"), dm_room("Bruno", "ana"));
        assert!(can_see(&dm_room("Ana", "Bruno"), "ana"));
        assert!(!can_see(&dm_room("Ana", "Bruno"), "carlos"));
        assert!(can_see("s:gambix/geral", "carlos"));
    }

    #[test]
    fn emoji_valido() {
        assert_eq!(clean_emoji("👍").as_deref(), Some("👍"));
        assert_eq!(clean_emoji("abc"), None);
        assert_eq!(clean_emoji(""), None);
    }

    #[test]
    fn migra_formato_antigo() {
        let old = r##"{"channels":{"geral":[{"id":1,"channel":"geral","author":"Mano","color":"#ff5a4e","text":"oi","ts":1}],"rock":[]},"next_id":1}"##;
        let mut s: Stored = serde_json::from_str(old).unwrap();
        s.migrate_and_seed();
        assert_eq!(s.rooms["s:gambix/geral"][0].text, "oi");
        assert!(s.spaces["gambix"].channels.contains(&"rock".to_string()));
        assert_eq!(s.next_id, 1);
    }

    #[test]
    fn le_arquivo_da_versao_02() {
        let v02 = r##"{"spaces":{"gambix":{"id":"gambix","name":"Gambix","channels":["geral"]}},"rooms":{},"next_id":3}"##;
        let mut s: Stored = serde_json::from_str(v02).unwrap();
        s.migrate_and_seed();
        assert_eq!(s.spaces["gambix"].owner, None);
        assert!(s.accounts.is_empty());
        assert_eq!(s.next_id, 3);
    }
}
