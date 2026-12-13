//! Gambix: servidor de chat em tempo real escrito em Rust.
//!
//! Serve a interface web (que o app Android abre) e um WebSocket em `/ws`.
//! Tudo fica salvo em `gambix-data.json` na pasta onde o servidor roda.
//!
//! Conceitos:
//! - **servidor** (no código `Space`): um grupo com vários canais.
//! - **sala** (`room`): onde as mensagens ficam. Canal de servidor = `s:<servidor>/<canal>`,
//!   conversa direta = `dm:<nome1>|<nome2>` (nomes em minúsculas, em ordem).

use std::{
    collections::{BTreeMap, HashMap, VecDeque},
    net::SocketAddr,
    path::PathBuf,
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc,
    },
    time::{SystemTime, UNIX_EPOCH},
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
use tokio::sync::{broadcast, Mutex};

const HISTORY_LIMIT: usize = 300;
const MAX_TEXT: usize = 2000;
const MAX_NAME: usize = 24;
const MAX_SPACES: usize = 30;
const MAX_CHANNELS: usize = 30;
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
    /// Só existe em arquivos antigos.
    #[serde(default, skip_serializing)]
    channels: Option<BTreeMap<String, VecDeque<LegacyMessage>>>,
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

    fn find_message_mut(&mut self, room: &str, id: u64) -> Option<&mut ChatMessage> {
        self.rooms.get_mut(room)?.iter_mut().find(|m| m.id == id)
    }

    /// Conversas diretas de que `name` participa, com a hora da última mensagem.
    fn dms_of(&self, name: &str) -> Vec<DmInfo> {
        let me = name.to_lowercase();
        let mut list: Vec<DmInfo> = self
            .rooms
            .iter()
            .filter_map(|(room, msgs)| {
                let (a, b) = room.strip_prefix("dm:")?.split_once('|')?;
                if a != me && b != me {
                    return None;
                }
                let other_key = if a == me { b } else { a };
                // Usa o nome do jeito que a pessoa escreveu, se ela já mandou mensagem.
                let with = msgs
                    .iter()
                    .rev()
                    .find(|m| m.author.to_lowercase() == other_key)
                    .map(|m| m.author.clone())
                    .unwrap_or_else(|| other_key.to_string());
                Some(DmInfo { room: room.clone(), with, last: msgs.back().map(|m| m.ts).unwrap_or(0) })
            })
            .collect();
        list.sort_by(|x, y| y.last.cmp(&x.last));
        list
    }
}

fn default_space() -> Space {
    Space {
        id: DEFAULT_SPACE.into(),
        name: "Gambix".into(),
        channels: DEFAULT_CHANNELS.iter().map(|c| c.to_string()).collect(),
    }
}

fn channel_room(space: &str, channel: &str) -> String {
    format!("s:{space}/{channel}")
}

fn dm_room(a: &str, b: &str) -> String {
    let (a, b) = (a.to_lowercase(), b.to_lowercase());
    if a <= b {
        format!("dm:{a}|{b}")
    } else {
        format!("dm:{b}|{a}")
    }
}

/// Quem pode ver a sala: `None` = todo mundo, `Some` = só esses nomes (minúsculos).
fn room_audience(room: &str) -> Option<Vec<String>> {
    let (a, b) = room.strip_prefix("dm:")?.split_once('|')?;
    Some(vec![a.to_string(), b.to_string()])
}

fn can_see(room: &str, name: &str) -> bool {
    match room_audience(room) {
        None => true,
        Some(people) => people.contains(&name.to_lowercase()),
    }
}

// ---------- protocolo ----------

/// O que o cliente manda.
#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum ClientEvent {
    Hello { name: String, color: Option<String> },
    Join { room: String },
    Send { room: String, text: String, reply_to: Option<u64> },
    React { room: String, id: u64, emoji: String },
    CreateSpace { name: String },
    CreateChannel { space: String, name: String },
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
    Welcome { name: String },
    Spaces { list: Vec<Space> },
    Dms { list: Vec<DmInfo> },
    History { room: String, messages: Vec<ChatMessage> },
    Message { message: ChatMessage },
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

/// Nome de pessoa ou de servidor pra mostrar.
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

    async fn spaces(&self) -> Vec<Space> {
        self.data.lock().await.spaces.values().cloned().collect()
    }

    async fn room_exists(&self, room: &str) -> bool {
        if room.starts_with("dm:") {
            return true;
        }
        let Some((space, channel)) = room.strip_prefix("s:").and_then(|r| r.split_once('/')) else {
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
            eprintln!("arquivo {} com problema ({e}), começando do zero", data_path.display());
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
    // Nome desta conexão (minúsculo), pra filtrar conversas diretas.
    let who: Arc<std::sync::Mutex<Option<String>>> = Arc::default();
    let who_writer = who.clone();

    let writer = tokio::spawn(async move {
        loop {
            let ev = tokio::select! {
                Some(ev) = direct_rx.recv() => ev,
                res = rx.recv() => match res {
                    Ok(out) => {
                        if let Some(people) = &out.audience {
                            let me = who_writer.lock().unwrap().clone();
                            if !me.is_some_and(|m| people.contains(&m)) {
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

    let err = |t: &str| {
        let _ = direct_tx.send(ServerEvent::Error { text: t.to_string() });
    };
    let mut me: Option<(String, String)> = None; // (nome, cor)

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

        if let ClientEvent::Hello { name, color } = event {
            let Some(name) = clean_name(&name) else {
                err("nome vazio");
                continue;
            };
            let color = clean_color(color.as_deref());
            *who.lock().unwrap() = Some(name.to_lowercase());
            state.online.lock().await.insert(conn_id, name.clone());
            let _ = direct_tx.send(ServerEvent::Welcome { name: name.clone() });
            let _ = direct_tx.send(ServerEvent::Spaces { list: state.spaces().await });
            let dms = state.data.lock().await.dms_of(&name);
            let _ = direct_tx.send(ServerEvent::Dms { list: dms });
            me = Some((name, color));
            state.broadcast_presence().await;
            continue;
        }
        let Some((name, color)) = me.clone() else {
            err("diga seu nome primeiro");
            continue;
        };

        match event {
            ClientEvent::Hello { .. } => unreachable!("tratado acima"),

            ClientEvent::Join { room } => {
                if !can_see(&room, &name) || !state.room_exists(&room).await {
                    err("sala não encontrada");
                    continue;
                }
                let messages = state
                    .data
                    .lock()
                    .await
                    .rooms
                    .get(&room)
                    .map(|m| m.iter().cloned().collect())
                    .unwrap_or_default();
                let _ = direct_tx.send(ServerEvent::History { room, messages });
            }

            ClientEvent::OpenDm { with } => {
                let Some(with) = clean_name(&with) else { continue };
                if with.to_lowercase() == name.to_lowercase() {
                    err("não dá pra mandar mensagem direta pra você mesmo");
                    continue;
                }
                let room = dm_room(&name, &with);
                let messages = state
                    .data
                    .lock()
                    .await
                    .rooms
                    .get(&room)
                    .map(|m| m.iter().cloned().collect())
                    .unwrap_or_default();
                let _ = direct_tx.send(ServerEvent::History { room, messages });
            }

            ClientEvent::Send { room, text, reply_to } => {
                let text: String = text.trim().chars().take(MAX_TEXT).collect();
                if text.is_empty() {
                    continue;
                }
                if !can_see(&room, &name) || !state.room_exists(&room).await {
                    err("sala não encontrada");
                    continue;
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
                        author: name.clone(),
                        color: color.clone(),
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
                    // Avisa os dois lados pra conversa aparecer na lista.
                    let data = state.data.lock().await;
                    for person in audience.unwrap_or_default() {
                        state.emit(
                            Some(vec![person.clone()]),
                            ServerEvent::Dms { list: data.dms_of(&person) },
                        );
                    }
                }
                state.save().await;
            }

            ClientEvent::React { room, id, emoji } => {
                let Some(emoji) = clean_emoji(&emoji) else {
                    err("emoji inválido");
                    continue;
                };
                if !can_see(&room, &name) {
                    continue;
                }
                let reactions = {
                    let mut data = state.data.lock().await;
                    let Some(msg) = data.find_message_mut(&room, id) else {
                        err("mensagem não encontrada");
                        continue;
                    };
                    if !msg.reactions.contains_key(&emoji) && msg.reactions.len() >= MAX_REACTIONS {
                        err("muitas reações nessa mensagem");
                        continue;
                    }
                    let people = msg.reactions.entry(emoji.clone()).or_default();
                    if let Some(pos) = people.iter().position(|p| p.eq_ignore_ascii_case(&name)) {
                        people.remove(pos);
                    } else {
                        people.push(name.clone());
                    }
                    if people.is_empty() {
                        msg.reactions.remove(&emoji);
                    }
                    msg.reactions.clone()
                };
                state.emit(room_audience(&room), ServerEvent::Reaction { room, id, reactions });
                state.save().await;
            }

            ClientEvent::CreateSpace { name: space_name } => {
                let (Some(display), Some(id)) = (clean_name(&space_name), clean_slug(&space_name)) else {
                    err("nome de servidor inválido");
                    continue;
                };
                {
                    let mut data = state.data.lock().await;
                    if data.spaces.contains_key(&id) {
                        err("já existe um servidor com esse nome");
                        continue;
                    }
                    if data.spaces.len() >= MAX_SPACES {
                        err("limite de servidores atingido");
                        continue;
                    }
                    data.spaces.insert(
                        id.clone(),
                        Space { id, name: display, channels: vec!["geral".into()] },
                    );
                }
                state.emit(None, ServerEvent::Spaces { list: state.spaces().await });
                state.save().await;
            }

            ClientEvent::CreateChannel { space, name: channel } => {
                let Some(channel) = clean_slug(&channel) else {
                    err("nome de canal inválido");
                    continue;
                };
                {
                    let mut data = state.data.lock().await;
                    let Some(sp) = data.spaces.get_mut(&space) else {
                        err("servidor não encontrado");
                        continue;
                    };
                    if sp.channels.contains(&channel) {
                        err("esse canal já existe");
                        continue;
                    }
                    if sp.channels.len() >= MAX_CHANNELS {
                        err("limite de canais atingido");
                        continue;
                    }
                    sp.channels.push(channel);
                }
                state.emit(None, ServerEvent::Spaces { list: state.spaces().await });
                state.save().await;
            }

            ClientEvent::Typing { room } => {
                if can_see(&room, &name) {
                    state.emit(room_audience(&room), ServerEvent::Typing { room, name: name.clone() });
                }
            }
        }
    }

    state.online.lock().await.remove(&conn_id);
    state.broadcast_presence().await;
    writer.abort();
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
    fn nome_cortado_e_sem_barra() {
        assert_eq!(clean_name(&"a".repeat(100)).unwrap().len(), MAX_NAME);
        assert_eq!(clean_name("a|b").as_deref(), Some("ab"));
    }

    #[test]
    fn sala_direta_igual_pros_dois() {
        assert_eq!(dm_room("Ana", "bruno"), dm_room("Bruno", "ana"));
        assert!(can_see(&dm_room("Ana", "Bruno"), "ANA"));
        assert!(!can_see(&dm_room("Ana", "Bruno"), "Carlos"));
        assert!(can_see("s:gambix/geral", "Carlos"));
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
}
