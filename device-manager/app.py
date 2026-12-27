#!/usr/bin/env python3
"""
Generic Flask Device Manager Demo
- Safe, valid Flask structure
- Logging
- JSON API endpoints
- File handling examples
"""

import os
import json
import socket
import struct
from pathlib import Path
from datetime import datetime

from flask import Flask, render_template, request, jsonify

APP_VERSION = "2.0"
TARGET_FW = "14.40"
SUPPORTED_FW = ["3.00", "3.20", "4.03", "4.50", "5.00", "5.50", "6.00", "7.00", "7.60", "14.40"]
LATEST_JAILBREAK = "14.40"

PAYLOAD_DIR = Path("payloads")
LOG_FILE = Path("server_log.txt")

class C:
    R = "\033[91m"
    G = "\033[92m"
    Y = "\033[93m"
    B = "\033[94m"
    W = "\033[97m"
    END = "\033[0m"

def log(msg, color=C.W):
    ts = datetime.now().strftime("%H:%M:%S")
    line = f"[{ts}] {msg}"
    print(f"{color}{line}{C.END}")
    with open(LOG_FILE, "a", encoding="utf-8") as f:
        f.write(line + "\n")

app = Flask(__name__)

def get_json_data():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}

@app.route("/")
def index():
    return render_template(
        "index.html",
        version=APP_VERSION,
        target_fw=TARGET_FW,
        supported=SUPPORTED_FW,
        latest=LATEST_JAILBREAK
    )

@app.route("/api/status")
def api_status():
    return jsonify({
        "status": "online",
        "version": APP_VERSION,
        "target_fw": TARGET_FW,
        "supported_firmware": SUPPORTED_FW,
        "latest_supported_fw": LATEST_JAILBREAK,
        "timestamp": datetime.now().isoformat()
    })

@app.route("/api/detect", methods=["POST"])
def api_detect():
    data = get_json_data()
    method = data.get("method", "auto")
    ip_prefix = data.get("ip", "192.168.1")

    results = {
        "method": method,
        "timestamp": datetime.now().isoformat(),
        "devices": []
    }

    if method in ("network", "auto"):
        results["devices"].append({
            "type": "network_scan_placeholder",
            "ip_prefix": ip_prefix
        })

    if method in ("usb", "auto"):
        results["devices"].append({
            "type": "usb_detection_placeholder"
        })

    return jsonify(results)

def build_payload(fw_version):
    """
    Build a generic binary blob with a simple header and metadata.
    """
    fw_text = fw_version.encode("utf-8")[:16].ljust(16, b"\x00")
    body = b"\x90" * 4096

    magic = b"GEN1"
    version = 1
    flags = 0
    size = 16 + len(body)

    header = struct.pack(">4sIII", magic, version, flags, size)
    payload = header + fw_text + body
    return payload

@app.route("/api/build", methods=["POST"])
def api_build():
    data = get_json_data()
    fw = data.get("firmware", TARGET_FW)

    payload = build_payload(fw)
    return jsonify({
        "success": True,
        "firmware": fw,
        "payload_size": len(payload)
    })

@app.route("/api/save", methods=["POST"])
def api_save():
    data = get_json_data()
    fw = data.get("firmware", TARGET_FW)

    os.makedirs(PAYLOAD_DIR, exist_ok=True)
    payload = build_payload(fw)
    out_path = PAYLOAD_DIR / "payload.bin"

    with open(out_path, "wb") as f:
        f.write(payload)

    meta = {
        "firmware": fw,
        "date": datetime.now().isoformat(),
        "version": APP_VERSION
    }

    with open(PAYLOAD_DIR / "meta.json", "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)

    return jsonify({
        "success": True,
        "saved_to": str(out_path),
        "payload_size": len(payload)
    })

def main():
    os.makedirs(PAYLOAD_DIR, exist_ok=True)

    print(f"""
╔══════════════════════════════════════════════╗
║     Generic Flask Device Manager v{APP_VERSION}      ║
║                                              ║
║  Web interface for local management          ║
║  Target FW: {TARGET_FW}                      ║
║  Latest supported: {LATEST_JAILBREAK}        ║
╚══════════════════════════════════════════════╝
""")

    log("Starting server...", C.G)
    app.run(host="127.0.0.1", port=5000, debug=False)

if __name__ == "__main__":
    main()
