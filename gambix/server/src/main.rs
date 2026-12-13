//! Gambix: servidor de chat em tempo real escrito em Rust.
//!
//! Serve a interface web (que o app Android abre) e um WebSocket em `/ws`.
//! As mensagens ficam salvas em `gambix-data.json` na pasta onde o servidor roda.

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
    Json, Router,
};
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use tokio::sync::{broadcast, Mutex};

const HISTORY_LIMIT: usize = 300;
const MAX_TEXT: usize = 2000;
const MAX_NAME: usize = 24;
const MAX_CHANNELS: usize = 50;
const DEFAULT_CHANNELS: [&str; 3] = ["geral", "jogos", "memes"];

const INDEX_HTML: &str = include_str!("../static/index.html");
const ICON_SVG: &str = include_str!("../static/icon.svg");

#[derive(Clone, Serialize, Deserialize)]
struct ChatMessage {
    id: u64,
    channel: String,
    author: String,
    color: String,
    text: String,
    /// Milissegundos desde 1970 (UTC).
    ts: u64,
}

#[derive(Default, Serialize, Deserialize)]
struct Stored {
    channels: BTreeMap<String, VecDeque<ChatMessage>>,
    next_id: u64,
}

/// O que o cliente manda.
#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum ClientEvent {
    Hello { name: String, color: Option<String> },
    Join { channel: String },
    Send { channel: String, text: String },
    CreateChannel { name: String },
    Typing { channel: String },
}

/// O que o servidor manda.
#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum ServerEvent {
    Welcome { name: String },
    Channels { list: Vec<String> },
    History { channel: String, messages: Vec<ChatMessage> },
    Message { message: ChatMessage },
    Presence { users: Vec<String> },
    Typing { channel: String, name: String },
    Error { text: String },
}

struct AppState {
    data: Mutex<Stored>,
    online: Mutex<HashMap<u64, String>>,
    next_conn: AtomicU64,
    tx: broadcast::Sender<ServerEvent>,
    data_path: PathBuf,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Nome de canal: minúsculas, números e hífen.
fn clean_channel(raw: &str) -> Option<String> {
    let name: String = raw
        .trim()
        .trim_start_matches('#')
        .to_lowercase()
        .chars()
        .map(|c| if c.is_whitespace() { '-' } else { c })
        .filter(|c| c.is_alphanumeric() || *c == '-' || *c == '_')
        .take(MAX_NAME)
        .collect();
    (!name.is_empty()).then_some(name)
}

fn clean_name(raw: &str) -> Option<String> {
    let name: String = raw
        .trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(MAX_NAME)
        .collect();
    let name = name.trim().to_string();
    (!name.is_empty()).then_some(name)
}

fn clean_color(raw: Option<&str>) -> String {
    match raw {
        Some(c) if c.len() == 7 && c.starts_with('#') && c[1..].chars().all(|h| h.is_ascii_hexdigit()) => {
            c.to_string()
        }
        _ => "#ff5a4e".to_string(),
    }
}

impl AppState {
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

    async fn channel_list(&self) -> Vec<String> {
        self.data.lock().await.channels.keys().cloned().collect()
    }

    async fn broadcast_presence(&self) {
        let mut users: Vec<String> = self.online.lock().await.values().cloned().collect();
        users.sort_by_key(|u| u.to_lowercase());
        users.dedup();
        let _ = self.tx.send(ServerEvent::Presence { users });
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

    let mut stored: Stored = std::fs::read(&data_path)
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default();
    for c in DEFAULT_CHANNELS {
        stored.channels.entry(c.to_string()).or_default();
    }

    let (tx, _) = broadcast::channel(256);
    let state = Arc::new(AppState {
        data: Mutex::new(stored),
        online: Mutex::new(HashMap::new()),
        next_conn: AtomicU64::new(1),
        tx,
        data_path,
    });

    let app = Router::new()
        .route("/", get(|| async { Html(INDEX_HTML) }))
        .route(
            "/icon.svg",
            get(|| async { ([(header::CONTENT_TYPE, "image/svg+xml")], ICON_SVG) }),
        )
        .route("/api/health", get(|| async { "gambix ok" }))
        .route("/api/channels", get(api_channels))
        .route("/ws", get(ws_handler))
        .with_state(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    println!("🔥 Gambix rodando em http://0.0.0.0:{port}");
    println!("   No celular, use o IP deste PC na mesma rede, ex: http://192.168.0.10:{port}");
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("não deu pra abrir a porta");
    axum::serve(listener, app).await.expect("servidor caiu");
}

async fn api_channels(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    Json(state.channel_list().await)
}

async fn ws_handler(ws: WebSocketUpgrade, State(state): State<Arc<AppState>>) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_socket(socket, state))
}

async fn handle_socket(socket: WebSocket, state: Arc<AppState>) {
    let conn_id = state.next_conn.fetch_add(1, Ordering::Relaxed);
    let (mut sink, mut stream) = socket.split();
    // Fila só deste cliente (respostas diretas), além do broadcast geral.
    let (direct_tx, mut direct_rx) = tokio::sync::mpsc::unbounded_channel::<ServerEvent>();
    let mut rx = state.tx.subscribe();

    let writer = tokio::spawn(async move {
        loop {
            let ev = tokio::select! {
                Some(ev) = direct_rx.recv() => ev,
                res = rx.recv() => match res {
                    Ok(ev) => ev,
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

    let mut me: Option<(String, String)> = None; // (nome, cor)

    while let Some(Ok(msg)) = stream.next().await {
        let text = match msg {
            Message::Text(t) => t,
            Message::Close(_) => break,
            _ => continue,
        };
        let Ok(event) = serde_json::from_str::<ClientEvent>(&text) else {
            let _ = direct_tx.send(ServerEvent::Error { text: "mensagem inválida".into() });
            continue;
        };
        match event {
            ClientEvent::Hello { name, color } => {
                let Some(name) = clean_name(&name) else {
                    let _ = direct_tx.send(ServerEvent::Error { text: "nome vazio".into() });
                    continue;
                };
                let color = clean_color(color.as_deref());
                state.online.lock().await.insert(conn_id, name.clone());
                me = Some((name.clone(), color));
                let _ = direct_tx.send(ServerEvent::Welcome { name });
                let _ = direct_tx.send(ServerEvent::Channels { list: state.channel_list().await });
                state.broadcast_presence().await;
            }
            ClientEvent::Join { channel } => {
                let Some(channel) = clean_channel(&channel) else { continue };
                let messages = state
                    .data
                    .lock()
                    .await
                    .channels
                    .get(&channel)
                    .map(|m| m.iter().cloned().collect())
                    .unwrap_or_default();
                let _ = direct_tx.send(ServerEvent::History { channel, messages });
            }
            ClientEvent::Send { channel, text } => {
                let Some((name, color)) = me.clone() else {
                    let _ = direct_tx.send(ServerEvent::Error { text: "diga seu nome primeiro".into() });
                    continue;
                };
                let text: String = text.trim().chars().take(MAX_TEXT).collect();
                let Some(channel) = clean_channel(&channel) else { continue };
                if text.is_empty() {
                    continue;
                }
                let message = {
                    let mut data = state.data.lock().await;
                    if !data.channels.contains_key(&channel) {
                        let _ = direct_tx.send(ServerEvent::Error { text: "canal não existe".into() });
                        continue;
                    }
                    data.next_id += 1;
                    let message = ChatMessage {
                        id: data.next_id,
                        channel: channel.clone(),
                        author: name,
                        color,
                        text,
                        ts: now_ms(),
                    };
                    let list = data.channels.get_mut(&channel).expect("checado acima");
                    list.push_back(message.clone());
                    while list.len() > HISTORY_LIMIT {
                        list.pop_front();
                    }
                    message
                };
                let _ = state.tx.send(ServerEvent::Message { message });
                state.save().await;
            }
            ClientEvent::CreateChannel { name } => {
                if me.is_none() {
                    continue;
                }
                let Some(channel) = clean_channel(&name) else {
                    let _ = direct_tx.send(ServerEvent::Error { text: "nome de canal inválido".into() });
                    continue;
                };
                {
                    let mut data = state.data.lock().await;
                    if data.channels.len() >= MAX_CHANNELS && !data.channels.contains_key(&channel) {
                        let _ = direct_tx.send(ServerEvent::Error { text: "limite de canais atingido".into() });
                        continue;
                    }
                    data.channels.entry(channel).or_default();
                }
                let _ = state.tx.send(ServerEvent::Channels { list: state.channel_list().await });
                state.save().await;
            }
            ClientEvent::Typing { channel } => {
                if let (Some((name, _)), Some(channel)) = (&me, clean_channel(&channel)) {
                    let _ = state.tx.send(ServerEvent::Typing { channel, name: name.clone() });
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
    fn canal_limpo() {
        assert_eq!(clean_channel("#Bate Papo!").as_deref(), Some("bate-papo"));
        assert_eq!(clean_channel("   "), None);
    }

    #[test]
    fn cor_invalida_vira_padrao() {
        assert_eq!(clean_color(Some("red")), "#ff5a4e");
        assert_eq!(clean_color(Some("#00ff00")), "#00ff00");
    }

    #[test]
    fn nome_cortado() {
        let n = clean_name(&"a".repeat(100)).unwrap();
        assert_eq!(n.len(), MAX_NAME);
    }
}
