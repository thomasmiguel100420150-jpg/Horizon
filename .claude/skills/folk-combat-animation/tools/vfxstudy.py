# vfxstudy.py - 1:1 pack study pipeline helpers (pure Python 3.14, stdlib only).
#   patch <in.rbxl> <out.rbxm>      rename non-creatable containers (Workspace, StarterGui, StarterPack, Terrain, Players)
#                                   to Folder so Studio's game:GetObjects can load a place file (VFX bytes untouched)
#   wrap <in.lua> <out.rbxm> [name] wrap a text file as the Source of one ModuleScript in a binary .rbxm
#   unpack <chunks...> <out.json>   join "VFXSNAP i/n" base64 zstd chunks saved from Studio into the snapshot JSON
#   build <snap.json> <out.lua>     generate the exact Luau builder from a snapshot
#   spec <snap.json> <out.md>       generate the exhaustive layer tables from a snapshot
#   moon <place.rbxl> <out.md>      Moon Animator 2 saves -> marker frames (60 fps), full marker code, property tracks + eases
# Studio side: tools/VFXSnap.lua (prepare / chunk / verify). Workflow: SKILL.md "Capture any new pack 1:1".
import struct, sys, json, base64, re, os

# ------------------------------------------------------------------ binary chunks
def lz4_block(src):
    dst = bytearray(); i = 0; n = len(src)
    while i < n:
        tok = src[i]; i += 1
        lit = tok >> 4
        if lit == 15:
            while True:
                b = src[i]; i += 1; lit += b
                if b != 255: break
        dst += src[i:i + lit]; i += lit
        if i >= n: break
        off = src[i] | (src[i + 1] << 8); i += 2
        ml = tok & 15
        if ml == 15:
            while True:
                b = src[i]; i += 1; ml += b
                if b != 255: break
        ml += 4
        st = len(dst) - off
        if off >= ml: dst += dst[st:st + ml]
        else:
            for k in range(ml): dst.append(dst[st + k])
    return bytes(dst)

def chunks(data):
    assert data[:8] == b"<roblox!", "not a binary roblox file"
    i = 32
    out = []
    while i < len(data):
        name = data[i:i + 4]; clen, ulen, res = struct.unpack_from("<III", data, i + 4)
        raw = data[i + 16:i + 16 + (clen if clen else ulen)]
        out.append((name, clen, ulen, raw))
        i += 16 + (clen if clen else ulen)
        if name == b"END\x00": break
    return data[:32], out

def body(clen, ulen, raw):
    if not clen: return raw
    if raw[:4] == b"\x28\xb5\x2f\xfd":
        from compression import zstd
        return zstd.decompress(raw)
    return lz4_block(raw)

def chunk_bytes(name, payload):
    return name + struct.pack("<III", 0, len(payload), 0) + payload

RENAME = {"Workspace", "StarterGui", "StarterPack", "Terrain", "Players"}

def patch(src, dst):
    head, cs = chunks(open(src, "rb").read())
    renamed = set(); out = [head]
    for name, clen, ulen, raw in cs:
        if name == b"INST":
            b = body(clen, ulen, raw)
            cid = struct.unpack_from("<I", b, 0)[0]
            nl = struct.unpack_from("<I", b, 4)[0]
            cname = b[8:8 + nl].decode()
            if cname in RENAME:
                fmt = b[8 + nl]; n = struct.unpack_from("<I", b, 9 + nl)[0]
                refs = b[13 + nl:13 + nl + 4 * n]
                # every renamed container becomes a Model: a PVInstance, so adornments/welds pointing at
                # Workspace or Terrain still load (a Folder there fails the whole GetObjects call)
                new = b"Model"
                nb = struct.pack("<I", cid) + struct.pack("<I", len(new)) + new + b"\x00" + struct.pack("<I", n) + refs
                renamed.add(cid); out.append(chunk_bytes(b"INST", nb)); continue
        if name == b"PROP":
            b = body(clen, ulen, raw)
            cid = struct.unpack_from("<I", b, 0)[0]
            if cid in renamed:
                nl = struct.unpack_from("<I", b, 4)[0]
                if b[8:8 + nl] != b"Name": continue
        out.append(name + struct.pack("<III", clen, ulen, 0) + raw)
    open(dst, "wb").write(b"".join(out))
    return len(renamed)

# ------------------------------------------------------------------ minimal writer: one ModuleScript
def interleave_refs(refs):
    vals = []; prev = 0
    for r in refs:
        d = r - prev; prev = r
        vals.append(((d << 1) ^ (d >> 31)) & 0xFFFFFFFF)
    bs = [v.to_bytes(4, "big") for v in vals]
    return bytes(bs[j][k] for k in range(4) for j in range(len(bs)))

def wrap(src, dst, name="VFXBuild"):
    text = open(src, "rb").read()
    def s(b): return struct.pack("<I", len(b)) + b
    inst = struct.pack("<I", 0) + s(b"ModuleScript") + b"\x00" + struct.pack("<I", 1) + interleave_refs([0])
    p1 = struct.pack("<I", 0) + s(b"Name") + b"\x01" + s(name.encode())
    p2 = struct.pack("<I", 0) + s(b"Source") + b"\x01" + s(text)
    prnt = b"\x00" + struct.pack("<I", 1) + interleave_refs([0]) + interleave_refs([-1])
    head = b"<roblox!\x89\xff\x0d\x0a\x1a\x0a" + struct.pack("<H", 0) + struct.pack("<i", 1) + struct.pack("<i", 1) + b"\x00" * 8
    data = head + chunk_bytes(b"INST", inst) + chunk_bytes(b"PROP", p1) + chunk_bytes(b"PROP", p2) + chunk_bytes(b"PRNT", prnt) + chunk_bytes(b"END\x00", b"</roblox>")
    open(dst, "wb").write(data)

# ------------------------------------------------------------------ snapshot transport
def unpack(paths, dst):
    # paths: the key first, then tool-result files or folders to scan for "VFXSNAP <key> i/n <b64>"
    key, paths = paths[0], paths[1:]
    files = []
    for p in paths:
        if os.path.isdir(p): files += [os.path.join(p, f) for f in os.listdir(p) if f.endswith(".txt")]
        else: files.append(p)
    files.sort(key=os.path.getmtime)  # newest run wins when a key was exported twice
    parts = {}; total = None
    for p in files:
        t = open(p, encoding="utf-8", errors="replace").read()
        for m in re.finditer(r"VFXSNAP (\S+) (\d+)/(\d+) ([A-Za-z0-9+/=]+)", t):
            if m.group(1) != key: continue
            parts[int(m.group(2))] = m.group(4); total = int(m.group(3))
    assert total and len(parts) == total, "have %s of %s chunks" % (sorted(parts), total)
    raw = base64.b64decode("".join(parts[i] for i in range(1, total + 1)))
    from compression import zstd
    js = zstd.decompress(raw)
    open(dst, "wb").write(js)
    return len(js)

# ------------------------------------------------------------------ Luau literal output
def num(s):
    # snapshot numbers are "%.17g" strings: keep them exact, tidy the common cases
    if s in ("inf", "1.#INF"): return "math.huge"
    if s in ("-inf", "-1.#INF"): return "-math.huge"
    if s in ("nan", "-nan", "1.#IND", "-1.#IND"): return "0/0"
    try:
        f = float(s)
        if f == int(f) and abs(f) < 1e15: return str(int(f))
        r = repr(f)
        if float(r) == f: return r
    except ValueError:
        pass
    return s

def qstr(s):
    # Luau quoted string: escape quote, backslash and every control byte as \ddd (Luau has no \uXXXX)
    out = ['"']
    for ch in s:
        o = ord(ch)
        if ch == '"': out.append('\\"')
        elif ch == "\\": out.append("\\\\")
        elif ch == "\n": out.append("\\n")
        elif ch == "\r": out.append("\\r")
        elif ch == "\t": out.append("\\t")
        elif o < 32 or o == 127: out.append("\\%03d" % o)
        else: out.append(ch)
    out.append('"')
    return "".join(out)

def lstr(s):
    # long bracket only for clean multi-line text (a leading newline is dropped by Luau, so add one; no \r or control bytes)
    if ("\n" in s or len(s) > 200) and not re.search(r"[\x00-\x08\x0b-\x1f\x7f]", s):
        lvl = 0
        while ("]" + "=" * lvl + "]") in s or s.endswith("]" + "=" * lvl): lvl += 1
        eq = "=" * lvl
        return "[" + eq + "[\n" + s + "]" + eq + "]"
    return qstr(s)

def lval(v):
    t = v[0]
    if t == "b": return "true" if v[1] else "false"
    if t == "n": return num(v[1])
    if t == "s": return lstr(v[1])
    if t == "s64": return 'B64(%s)' % json.dumps(v[1])
    if t == "V3": return "V3(%s)" % ",".join(num(x) for x in v[1:])
    if t == "V2": return "V2(%s)" % ",".join(num(x) for x in v[1:])
    if t == "C3": return "C3(%s)" % ",".join(num(x) for x in v[1:])
    if t == "CF": return "CF(%s)" % ",".join(num(x) for x in v[1:])
    if t == "U": return "UDim.new(%s,%s)" % (num(v[1]), num(v[2]))
    if t == "U2": return "UDim2.new(%s)" % ",".join(num(x) for x in v[1:])
    if t == "NR": return "NR(%s,%s)" % (num(v[1]), num(v[2]))
    if t == "NS": return "NS{%s}" % ",".join("{%s,%s,%s}" % (num(a), num(b), num(c)) for a, b, c in v[1])
    if t == "CS": return "CS{%s}" % ",".join("{%s,%s,%s,%s}" % (num(a), num(b), num(c), num(d)) for a, b, c, d in v[1])
    if t == "E": return "Enum.%s.%s" % (v[1], v[2])
    if t == "R": return "Rect.new(%s)" % ",".join(num(x) for x in v[1:])
    if t == "PP": return "PhysicalProperties.new(%s)" % ",".join(num(x) for x in v[1:])
    if t == "PPnil": return "nil"
    if t == "F": return "Font.new(%s,Enum.FontWeight.%s,Enum.FontStyle.%s)" % (json.dumps(v[1]), v[2], v[3])
    if t == "BC": return "BrickColor.new(%s)" % num(v[1])
    if t == "FC": return "Faces.new(%s)" % ",".join("Enum.NormalId." + x for x in v[1])
    if t == "AX": return "Axes.new(%s)" % ",".join("Enum.Axis." + x for x in v[1])
    if t == "REF" or t == "EXT": return None
    raise ValueError("unknown value tag %r" % (t,))

PRELUDE = '''-- %(title)s
-- Generated by vfxstudy.py from a Studio ReflectionService snapshot of the original file.
-- Rebuilds the studied instances exactly (every scriptable property, attribute, tag and script source).
-- Run in Studio (plugin / command bar / execute_luau): `local roots, services = loadstring(src)()`.
-- Roots come back unparented. Non-creatable containers (Workspace, Lighting, StarterPlayerScripts ...) are Folders
-- named after them; `services[name]` holds the original service properties to apply to the real service.
local AssetService = game:GetService("AssetService")
local CS_ = game:GetService("CollectionService")
local function V3(x, y, z) return Vector3.new(x, y, z) end
local function V2(x, y) return Vector2.new(x, y) end
local function C3(r, g, b) return Color3.new(r, g, b) end
local function CF(...) return CFrame.new(...) end
local function NR(a, b) return NumberRange.new(a, b) end
local function NS(k) local t = {} for i, p in k do t[i] = NumberSequenceKeypoint.new(p[1], p[2], p[3]) end return NumberSequence.new(t) end
local function CS(k) local t = {} for i, p in k do t[i] = ColorSequenceKeypoint.new(p[1], Color3.new(p[2], p[3], p[4])) end return ColorSequence.new(t) end
local function B64(s) local E = game:GetService("EncodingService") return buffer.tostring(E:Base64Decode(buffer.fromstring(s))) end
local I, services, swapped = {}, {}, {}
local function new(i, class, name, meshId, mopts)
	local ok, o
	if class == "MeshPart" and meshId and meshId ~= "" then
		ok, o = pcall(AssetService.CreateMeshPartAsync, AssetService, meshId, mopts)
		if not ok then warn("[build] mesh " .. meshId .. ": " .. tostring(o)); o = Instance.new("MeshPart") end
	else
		ok, o = pcall(Instance.new, class)
		if not ok then o = Instance.new("Folder"); swapped[i] = class end
	end
	o.Name = name
	I[i] = o
	return o
end
local function set(o, k, v)
	local ok, err = pcall(function() o[k] = v end)
	if not ok then warn("[build] " .. o:GetFullName() .. "." .. k .. ": " .. tostring(err)) end
end
'''

ALIAS_SKIP = {"VelocitySpread", "Pitch", "Elasticity", "Friction", "FormFactor",  # deprecated aliases that overwrite the real property
              "AttachmentForward", "AttachmentPos", "AttachmentRight", "AttachmentUp", "GripForward", "GripPos", "GripRight", "GripUp"}
PRUNE = {"HumanoidDescription"}  # avatar data the engine rebuilds itself (Instance.new adds its own children); VFXSnap skips it too

def load_snap(path):
    snap = json.load(open(path, encoding="utf-8"))
    keep, remap, dropped = [], {}, set()
    for nd in snap["nodes"]:
        if nd["pi"] == 0 and nd["n"] in ("Workspace", "StarterGui", "StarterPack", "Players") and nd["c"] == "Folder":
            nd["c"] = "Model"  # patched containers load as Model (older patches used Folder)
        if nd["c"] in PRUNE or nd["pi"] in dropped:
            dropped.add(nd["i"]); continue
        remap[nd["i"]] = len(keep) + 1
        keep.append(nd)
    for nd in keep:
        nd["i"] = remap[nd["i"]]
        nd["pi"] = remap.get(nd["pi"], 0)
        for k, v in list(nd.get("p", {}).items()):
            if v[0] == "REF":
                if v[1] in remap: v[1] = remap[v[1]]
                else: del nd["p"][k]
    snap["nodes"] = keep
    return snap

def build(snap_path, dst):
    snap = load_snap(snap_path)
    nodes = snap["nodes"]
    out = [PRELUDE % {"title": "build.lua for " + snap.get("file", "?")}]
    refs = []
    per = 600
    nchunk = 0
    for start in range(0, len(nodes), per):
        nchunk += 1
        out.append("local function part%d()\n\tlocal o" % nchunk)
        for nd in nodes[start:start + per]:
            i = nd["i"]; cls = nd["c"]
            ro = nd.get("ro", {})
            mesh = ro.get("MeshId", ["s", ""])[1] if cls == "MeshPart" else None
            if mesh:
                opts = []
                for k in ("CollisionFidelity", "RenderFidelity", "FluidFidelity"):
                    if k in nd.get("p", {}): opts.append("%s = %s" % (k, lval(nd["p"][k])))
                out.append("\to = new(%d, %s, %s, %s, {%s})" % (i, json.dumps(cls), lstr(nd["n"]), json.dumps(mesh), ", ".join(opts)))
            else:
                out.append("\to = new(%d, %s, %s)" % (i, json.dumps(cls), lstr(nd["n"])))
            if nd.get("svc"):
                out.append("\tservices[%s] = {%s}" % (lstr(nd["n"]), ", ".join("[%s] = %s" % (json.dumps(k), lval(v)) for k, v in sorted(nd.get("p", {}).items()) if lval(v) is not None)))
            else:
                for k, v in sorted(nd.get("p", {}).items()):
                    if k in ALIAS_SKIP: continue
                    if cls == "HumanoidDescription" and k.endswith("Accessory"): continue  # derived from AccessoryDescription children
                    if v[0] in ("REF", "EXT"):
                        refs.append((i, k, v)); continue
                    lv = lval(v)
                    if lv is None: continue
                    if re.match(r"^[A-Za-z_][A-Za-z0-9_]*$", k): out.append("\tset(o, %s, %s)" % (json.dumps(k), lv))
            for k, v in sorted(nd.get("a", {}).items()):
                lv = lval(v)
                if lv is None: continue
                if k.startswith("RBX"): out.append("\t-- engine-reserved attribute (CoreScript only): %s = %s" % (k, lv.replace("\n", " ")[:200]))
                else: out.append("\to:SetAttribute(%s, %s)" % (qstr(k), lv))
            for tg in nd.get("t", []):
                out.append("\tCS_:AddTag(o, %s)" % lstr(tg))
            if "src" in nd:
                out.append("\tset(o, \"Source\", %s)" % lstr(nd["src"]))
        out.append("end")
    out.append("for _, f in {%s} do f() end" % ", ".join("part%d" % k for k in range(1, nchunk + 1)))
    out.append("local roots = {}")
    out.append("local parent = {%s}" % ",".join(str(nd["pi"]) for nd in nodes))
    out.append("for i = 1, #parent do local p = parent[i] if p == 0 then table.insert(roots, I[i]) else I[i].Parent = I[p] end end")
    out.append("-- references after parenting (PrimaryPart must be a descendant)")
    for i, k, v in refs:
        if v[0] == "REF": out.append("set(I[%d], %s, I[%d])" % (i, json.dumps(k), v[1]))
        else: out.append("-- external ref: I[%d].%s -> %s (outside the studied set)" % (i, k, v[1]))
    pivots = [(nd["i"], nd["p"]["WorldPivot"]) for nd in nodes if nd["c"] in ("Model", "Actor", "WorldModel", "Tool", "Accessory") and "WorldPivot" in nd.get("p", {}) and not nd.get("svc")]
    if pivots:
        out.append("-- pivots last: adding parts to a Model recomputes its pivot")
        for i, v in pivots: out.append("set(I[%d], \"WorldPivot\", %s)" % (i, lval(v)))
    out.append("return roots, services, swapped")
    src = "\n".join(out) + "\n"
    open(dst, "w", encoding="utf-8", newline="\n").write(src)
    return len(nodes), len(src)

# ------------------------------------------------------------------ spec tables
def short(v):
    t = v[0]
    if t == "n":
        f = float(v[1]) if v[1] not in ("inf", "-inf", "nan") else v[1]
        return ("%.6g" % f) if isinstance(f, float) else f
    if t == "b": return "T" if v[1] else "F"
    if t == "s": return v[1] if len(v[1]) < 80 else v[1][:77] + "..."
    if t in ("V3", "V2"): return "(" + ",".join("%.4g" % float(x) for x in v[1:]) + ")"
    if t == "C3": return "(" + ",".join(str(round(float(x) * 255)) for x in v[1:]) + ")"
    if t == "NR":
        a, b = float(v[1]), float(v[2])
        return ("%.4g" % a) if a == b else "%.4g-%.4g" % (a, b)
    if t == "NS":
        return " ".join(("%.4g" % float(b)) + ("" if float(c) == 0 else "~%.3g" % float(c)) + "@" + ("%.3g" % float(a)) for a, b, c in v[1])
    if t == "CS":
        return " ".join("(%d,%d,%d)@%.3g" % (round(float(r) * 255), round(float(g) * 255), round(float(b) * 255), float(a)) for a, r, g, b in v[1])
    if t == "E": return v[2]
    if t == "CF":
        p = ",".join("%.4g" % float(x) for x in v[1:4])
        return "pos(" + p + ")" + ("" if [float(x) for x in v[4:]] == [1, 0, 0, 0, 1, 0, 0, 0, 1] else " rot(" + ",".join("%.3g" % float(x) for x in v[4:]) + ")")
    if t == "REF": return "#%d" % v[1]
    if t == "EXT": return "ext:" + v[1]
    if t == "s64": return "<buffer %d b64>" % len(v[1])
    return json.dumps(v[1:])

def asset(s):
    m = re.search(r"(\d{5,})", s or "")
    return m.group(1) if m else (s or "")

PE_COLS = [("Texture", "tex"), ("FlipbookLayout", "fb"), ("FlipbookMode", "fbm"), ("FlipbookFramerate", "fps"), ("Lifetime", "life"),
           ("Rate", "rate"), ("Size", "size"), ("Transparency", "T"), ("Color", "color"), ("Brightness", "Br"), ("LightEmission", "LE"),
           ("LightInfluence", "LI"), ("ZOffset", "Z"), ("Orientation", "orient"), ("EmissionDirection", "dir"), ("Speed", "speed"),
           ("SpreadAngle", "spread"), ("Acceleration", "acc"), ("Drag", "drag"), ("Rotation", "rot"), ("RotSpeed", "rotspd"),
           ("Squash", "squash"), ("LockedToPart", "locked"), ("Shape", "shape"), ("ShapeStyle", "style"), ("ShapeInOut", "inout"),
           ("TimeScale", "ts"), ("VelocityInheritance", "vinh"), ("Enabled", "on")]
BEAM_COLS = [("Texture", "tex"), ("Width0", "w0"), ("Width1", "w1"), ("CurveSize0", "c0"), ("CurveSize1", "c1"), ("Segments", "seg"),
             ("Color", "color"), ("Transparency", "T"), ("Brightness", "Br"), ("LightEmission", "LE"), ("LightInfluence", "LI"),
             ("ZOffset", "Z"), ("FaceCamera", "facecam"), ("TextureMode", "mode"), ("TextureLength", "len"), ("TextureSpeed", "tspd"),
             ("Attachment0", "a0"), ("Attachment1", "a1"), ("Enabled", "on")]
TRAIL_COLS = [("Texture", "tex"), ("Lifetime", "life"), ("WidthScale", "width"), ("Color", "color"), ("Transparency", "T"),
              ("Brightness", "Br"), ("LightEmission", "LE"), ("LightInfluence", "LI"), ("FaceCamera", "facecam"), ("TextureMode", "mode"),
              ("TextureLength", "len"), ("MinLength", "minlen"), ("MaxLength", "maxlen"), ("Attachment0", "a0"), ("Attachment1", "a1"), ("Enabled", "on")]

def spec(snap_path, dst):
    snap = load_snap(snap_path)
    nodes = snap["nodes"]; byi = {nd["i"]: nd for nd in nodes}
    def path(nd):
        parts = []; cur = nd
        while cur:
            parts.append(cur["n"]); cur = byi.get(cur["pi"])
        return "/".join(reversed(parts))
    defaults = snap.get("defaults") or {}
    if isinstance(defaults, list): defaults = {}  # Luau's empty table encodes as []
    def val(nd, k):
        if k in nd.get("p", {}): return nd["p"][k]
        return defaults.get(nd["c"], {}).get(k)
    L = ["# Exact spec: %s" % snap.get("file", "?"), "",
         "Generated from a Studio snapshot (every value as Studio reads it; NumberSequence keys `value~envelope@time`, colours 0-255).",
         "Rebuild: `build.lua` in this folder. `#n` = node number (build order).", ""]
    from collections import Counter
    cnt = Counter(nd["c"] for nd in nodes)
    L.append("Counts: " + ", ".join("%s %d" % kv for kv in cnt.most_common()))
    L.append("")
    # Forge emit timeline: everything carrying emit attributes, grouped by EmitDelay
    def anum(nd, k):
        v = nd.get("a", {}).get(k)
        return float(v[1]) if v and v[0] == "n" else None
    timed = [nd for nd in nodes if any(k in nd.get("a", {}) for k in ("EmitDelay", "EmitCount", "EmitDuration", "EffectDuration"))]
    if timed:
        L.append("## Forge emit timeline (by EmitDelay; count = EmitCount burst, dur = EmitDuration stream at Rate, life = EffectDuration)")
        L.append("")
        groups = {}
        for nd in timed: groups.setdefault(anum(nd, "EmitDelay") or 0.0, []).append(nd)
        for d in sorted(groups):
            items = []
            for nd in groups[d]:
                bits = []
                for k, lab in (("EmitCount", "count"), ("EmitDuration", "dur"), ("EffectDuration", "life")):
                    x = anum(nd, k)
                    if x is not None: bits.append("%s %.4g" % (lab, x))
                items.append("%s[%s]%s" % (nd["n"], nd["c"], (" " + " ".join(bits)) if bits else ""))
            L.append("- t = %.4g s (%d): %s" % (d, len(items), "; ".join(items)))
        L.append("")
    def table(cls, cols, title):
        rows = [nd for nd in nodes if nd["c"] == cls]
        if not rows: return
        L.append("## %s (%d)" % (title, len(rows)))
        L.append("")
        for nd in rows:
            bits = []
            for k, lab in cols:
                v = val(nd, k)
                if v is None: continue
                s = short(v)
                if k == "Texture": s = asset(s)
                bits.append("%s %s" % (lab, s))
            at = nd.get("a", {})
            if at: bits.append("attrs {" + ", ".join("%s=%s" % (k, short(v)) for k, v in sorted(at.items())) + "}")
            if nd.get("t"): bits.append("tags " + ",".join(nd["t"]))
            L.append("- #%d `%s`: %s" % (nd["i"], path(nd), " | ".join(bits)))
        L.append("")
    table("ParticleEmitter", PE_COLS, "ParticleEmitters")
    table("Beam", BEAM_COLS, "Beams")
    table("Trail", TRAIL_COLS, "Trails")
    # attachments, parts, meshes, lights, decals, everything else: all recorded props
    L.append("## Everything else (all non-default properties)")
    L.append("")
    for nd in nodes:
        if nd["c"] in ("ParticleEmitter", "Beam", "Trail"): continue
        if nd["c"] in ("Pose", "NumberPose", "Keyframe"): continue
        bits = ["%s %s" % (k, short(v)) for k, v in sorted(nd.get("p", {}).items()) if k not in ("Source",)]
        bits += ["%s %s" % (k, short(v)) for k, v in sorted(nd.get("ro", {}).items())]
        at = nd.get("a", {})
        if at: bits.append("attrs {" + ", ".join("%s=%s" % (k, short(v)) for k, v in sorted(at.items())) + "}")
        if nd.get("t"): bits.append("tags " + ",".join(nd["t"]))
        if "src" in nd: bits.append("source %d chars" % len(nd["src"]))
        L.append("- #%d [%s] `%s`: %s" % (nd["i"], nd["c"], path(nd), " | ".join(bits)))
    ks = [nd for nd in nodes if nd["c"] == "Keyframe"]
    if ks:
        L.append("")
        L.append("## Keyframes (%d; poses are in build.lua)" % len(ks))
        L.append("")
        groups = {}
        for nd in ks: groups.setdefault(nd["pi"], []).append(nd)
        for pi, lst in groups.items():
            times = sorted(float(val(nd, "Time")[1]) if val(nd, "Time") else 0.0 for nd in lst)
            L.append("- `%s`: %d keys, %.3f s, times %s" % (path(byi[pi]) if pi in byi else "?", len(lst), times[-1] if times else 0,
                                                     " ".join("%.3f" % t for t in times[:120]) + (" ..." if len(times) > 120 else "")))
    open(dst, "w", encoding="utf-8", newline="\n").write("\n".join(L) + "\n")
    return len(L)

# ------------------------------------------------------------------ Moon Animator 2 timelines
AXES = [(1, 0, 0), (0, 1, 0), (0, 0, 1), (-1, 0, 0), (0, -1, 0), (0, 0, -1)]
def rot_from_id(k):
    # binary special rotation id: k - 1 = 6 * (RightVector axis) + (UpVector axis), axes +X +Y +Z -X -Y -Z
    x = AXES[(k - 1) // 6]; y = AXES[(k - 1) % 6]
    z = (x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0])
    return (x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2])

def mval(v):
    if isinstance(v, bytes): return v.decode("utf-8", "replace")
    if isinstance(v, float): return "%.6g" % v
    if isinstance(v, tuple) and v and v[0] == "rgb": return "rgb(%d,%d,%d)" % v[1:]
    if isinstance(v, tuple) and v and v[0] == "CF":
        p, r = v[1], v[2]
        if isinstance(r, tuple) and r and r[0] == "rotid": r = rot_from_id(r[1])
        ident = tuple(round(x, 6) for x in r) == (1, 0, 0, 0, 1, 0, 0, 0, 1)
        return "pos(%s)%s" % (",".join("%.5g" % x for x in p), "" if ident else " rot(" + ",".join("%.4g" % x for x in r) + ")")
    if isinstance(v, tuple): return "(" + ",".join(mval(x) for x in v) + ")"
    return str(v)

def moon(src, dst, fps=60):
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import rbxdump
    inst, meta = rbxdump.load(src)
    def name(r):
        v = inst[r]["props"].get("Name", b"?"); return v.decode("utf-8", "replace") if isinstance(v, bytes) else "?"
    def val(r): return inst[r]["props"].get("Value")
    def kid(r, nm):
        for k in inst[r]["kids"]:
            if name(k) == nm: return k
    L = ["# Moon Animator timeline: %s" % os.path.basename(src), "",
         "Read from the place's MoonAnimator2Saves (autosaves skipped). Frames at %d fps (Moon's default; check against the" % fps,
         "exported KeyframeSequence length). An ease is stored on a key and shapes the segment that leaves that key",
         "(Roblox Pose convention, which Moon exports). Moon marker code and its Camera/Lighting tracks run only inside",
         "Moon: in a game, replay them from a timeline script or KeyframeMarkers (GetMarkerReachedSignal).", ""]
    saves = [r for r, v in inst.items() if name(r) == "MoonAnimator2Saves"]
    found = 0
    for sv in saves:
        for anim in inst[sv]["kids"]:
            if name(anim) == "Autosaves": continue
            hdr = val(anim)
            try: j = json.loads(hdr.decode("utf-8")) if isinstance(hdr, bytes) else {}
            except Exception: j = {}
            info = j.get("Information", {}); items = j.get("Items", [])
            found += 1
            ln = info.get("Length")
            L.append("## Save `%s`: %s frames = %.3f s, looped %s, priority %s" % (name(anim), ln, (ln or 0) / fps, info.get("Looped"), info.get("ExportPriority")))
            L.append("")
            for idx, it in enumerate(items, 1):
                path = ".".join(it.get("Path", {}).get("InstanceNames", []) or ["?"])
                f = kid(anim, str(idx))
                if f is None: continue
                rig = kid(f, "Rig") is not None or it.get("ItemType") == "Rig"
                L.append("### Item %d `%s`%s" % (idx, path, " (rig: poses exported as its KeyframeSequence)" if rig else ""))
                for tr in inst[f]["kids"]:
                    tn = name(tr)
                    if tn == "MarkerTrack":
                        for fr in sorted(inst[tr]["kids"], key=lambda r: int(name(r)) if name(r).isdigit() else 0):
                            fno = int(name(fr)) if name(fr).isdigit() else 0
                            cb = kid(fr, "codeBegin"); ce = kid(fr, "codeEnd"); w = kid(fr, "width"); km = kid(fr, "KFMarkers")
                            names = [mval(val(k)) for k in inst[km]["kids"]] if km else []
                            L.append("- marker frame %d (%.3f s)%s%s" % (fno, fno / fps, (" width %s" % mval(val(w))) if w and val(w) else "",
                                                                     (" KeyframeMarkers: " + ", ".join(names)) if names else ""))
                            for lab, node in (("codeBegin", cb), ("codeEnd", ce)):
                                if node and val(node):
                                    L.append("  - %s:" % lab)
                                    L.append("    ```lua")
                                    for line in mval(val(node)).splitlines(): L.append("    " + line)
                                    L.append("    ```")
                        continue
                    if rig or tn.startswith("_"): continue
                    keys = []
                    dflt = kid(tr, "default")
                    for fr in inst[tr]["kids"]:
                        if not name(fr).isdigit(): continue
                        vals = kid(fr, "Values"); eases = kid(fr, "Eases")
                        v0 = mval(val(inst[vals]["kids"][0])) if vals and inst[vals]["kids"] else "?"
                        ez = ""
                        if eases and inst[eases]["kids"]:
                            e0 = inst[eases]["kids"][0]; ty = kid(e0, "Type"); pr = kid(e0, "Params")
                            d = kid(pr, "Direction") if pr else None
                            ez = " %s%s" % (mval(val(ty)) if ty else "", ("-" + mval(val(d))) if d else "")
                        keys.append((int(name(fr)), v0, ez))
                    keys.sort()
                    if keys:
                        L.append("- `%s` (default %s): %s" % (tn, mval(val(dflt)) if dflt else "-",
                                 " -> ".join("%s @f%d/%.3fs%s" % (v, fno, fno / fps, ez) for fno, v, ez in keys)))
                L.append("")
    if not found: L.append("No Moon Animator saves in this file.")
    open(dst, "w", encoding="utf-8", newline="\n").write("\n".join(L) + "\n")
    moon_lua(inst, os.path.join(os.path.dirname(os.path.abspath(dst)), "timeline.lua"), os.path.basename(src), fps)
    return found

def moon_lua(inst, dst, srcname, fps=60):
    # Same saves as timeline.md, as a Luau table that tools/VFXReplay.lua plays. Paths are name lists from the
    # DataModel ("Workspace", "Folder", ...); instance values are {ref = {...}}; marker code becomes real functions,
    # so no loadstring is needed in a live game.
    def name(r):
        v = inst[r]["props"].get("Name", b"?"); return v.decode("utf-8", "replace") if isinstance(v, bytes) else "?"
    def val(r): return inst[r]["props"].get("Value")
    def kid(r, nm):
        for k in inst[r]["kids"]:
            if name(k) == nm: return k
    par = {}
    for r, v in inst.items():
        for k in v["kids"]: par[k] = r
    def path_of(r):
        out = []
        while r is not None and r in inst:
            out.append(name(r)); r = par.get(r)
        return out[::-1]
    def find(names):
        cur = [r for r in inst if r not in par and name(r) == names[0]]
        for nm in names[1:]:
            cur = [k for c in cur for k in inst[c]["kids"] if name(k) == nm]
        return cur[0] if cur else None
    def ls(names): return "{" + ", ".join(qstr(n) for n in names) + "}"
    def lua(node):
        v = val(node); cls = inst[node]["class"]
        if cls == "ObjectValue":
            return "{ref = %s}" % ls(path_of(v)) if isinstance(v, int) and v in inst else "nil"
        if isinstance(v, bool): return "true" if v else "false"
        if isinstance(v, (int, float)): return "%.9g" % v
        if isinstance(v, bytes): return qstr(v.decode("utf-8", "replace"))
        if isinstance(v, tuple) and v and v[0] == "rgb": return "Color3.fromRGB(%d, %d, %d)" % v[1:]
        if isinstance(v, tuple) and v and v[0] == "CF":
            r = v[2]
            if isinstance(r, tuple) and r and r[0] == "rotid": r = rot_from_id(r[1])
            return "CFrame.new(%s)" % ", ".join("%.9g" % x for x in tuple(v[1]) + tuple(r))
        if isinstance(v, tuple) and len(v) == 3 and all(isinstance(x, float) for x in v):
            return "Vector3.new(%s)" % ", ".join("%.9g" % x for x in v)
        raise ValueError("moon_lua: unsupported value %r on %s" % (v, cls))
    def ks_len(ks):
        ts = [float(inst[k]["props"].get("Time", 0.0)) for k in inst[ks]["kids"] if inst[k]["class"] == "Keyframe"]
        return max(ts) if ts else 0.0
    out = ["-- timeline.lua for %s, generated by vfxstudy.py moon (Moon Animator 2 saves, autosaves skipped)." % srcname,
           "-- Play with tools/VFXReplay.lua: Replay.play(require(this)[1], opts). Frames are %d fps; an ease sits on a key" % fps,
           "-- and shapes the segment leaving it; a key with no ease is Linear. Ease params (Elastic/Back) are kept but",
           "-- Roblox TweenService curves use fixed params.",
           "return {"]
    saves = [r for r in inst if name(r) == "MoonAnimator2Saves"]
    for sv in saves:
        for anim in inst[sv]["kids"]:
            if name(anim) == "Autosaves": continue
            hdr = val(anim)
            try: j = json.loads(hdr.decode("utf-8")) if isinstance(hdr, bytes) else {}
            except Exception: j = {}
            info = j.get("Information", {}); items = j.get("Items", [])
            ln = info.get("Length") or 0
            rigs = []; markers = []; tracks = []
            for idx, it in enumerate(items, 1):
                names = (it.get("Path", {}).get("InstanceNames") or ["?"])[1:]
                f = kid(anim, str(idx))
                if f is None: continue
                is_rig = kid(f, "Rig") is not None or it.get("ItemType") == "Rig"
                if is_rig:
                    anim_path = None; ri = find(names)
                    aset = kid(ri, "AnimSaves") if ri is not None else None
                    kss = [k for k in inst[aset]["kids"] if inst[k]["class"] == "KeyframeSequence"] if aset is not None else []
                    if kss:
                        best = min(kss, key=lambda k: (abs(ks_len(k) - ln / fps), name(k) != name(anim)))
                        anim_path = path_of(best)
                    rigs.append((idx, names, anim_path))
                for tr in inst[f]["kids"]:
                    tn = name(tr)
                    if tn == "MarkerTrack":
                        for fr in inst[tr]["kids"]:
                            if not name(fr).isdigit(): continue
                            cb = kid(fr, "codeBegin"); ce = kid(fr, "codeEnd"); w = kid(fr, "width"); km = kid(fr, "KFMarkers")
                            nms = [mval(val(k)) for k in inst[km]["kids"]] if km else []
                            code = lambda n: mval(val(n)) if n is not None and val(n) else None
                            markers.append((int(name(fr)), idx, nms, int(val(w) or 0) if w is not None else 0, code(cb), code(ce)))
                        continue
                    if is_rig or tn.startswith("_"): continue
                    keys = []
                    dflt = kid(tr, "default")
                    for fr in inst[tr]["kids"]:
                        if not name(fr).isdigit(): continue
                        vals = kid(fr, "Values"); eases = kid(fr, "Eases")
                        if vals is None or not inst[vals]["kids"]: continue
                        style, dirn, extra = "Linear", "In", []
                        if eases is not None and inst[eases]["kids"]:
                            e0 = inst[eases]["kids"][0]; ty = kid(e0, "Type"); pr = kid(e0, "Params")
                            if ty is not None: style = mval(val(ty))
                            if pr is not None:
                                for p in inst[pr]["kids"]:
                                    if name(p) == "Direction": dirn = mval(val(p))
                                    else: extra.append("%s = %s" % (name(p), lua(p)))
                        keys.append((int(name(fr)), lua(inst[vals]["kids"][0]), style, dirn, extra))
                    if not keys: continue
                    keys.sort(key=lambda k: k[0])
                    tracks.append((names, tn, lua(dflt) if dflt is not None and val(dflt) is not None else "nil", keys))
            markers.sort(key=lambda m: (m[0], m[1]))
            out.append("\t{")
            out.append("\t\tname = %s, fps = %d, length = %d, looped = %s, priority = %s," % (
                qstr(name(anim)), fps, ln, "true" if info.get("Looped") else "false", qstr(info.get("ExportPriority") or "Action")))
            out.append("\t\trigs = {")
            for idx, names, ap in rigs:
                out.append("\t\t\t{item = %d, path = %s, anim = %s}," % (idx, ls(names), ls(ap) if ap else "nil"))
            out.append("\t\t},")
            out.append("\t\tmarkers = {")
            for fno, idx, nms, w, cb, ce in markers:
                out.append("\t\t\t{frame = %d, item = %d, names = {%s}, width = %d," % (fno, idx, ", ".join(qstr(n) for n in nms), w))
                for lab, code in (("fn", cb), ("fnEnd", ce)):
                    if code:
                        out.append("\t\t\t\t%s = function()" % lab)
                        out.extend("\t\t\t\t\t" + line if line.strip() else "" for line in code.splitlines())
                        out.append("\t\t\t\tend,")
                out.append("\t\t\t},")
            out.append("\t\t},")
            out.append("\t\ttracks = {")
            for names, tn, dv, keys in tracks:
                out.append("\t\t\t{target = %s, prop = %s, default = %s, keys = {" % (ls(names), qstr(tn), dv))
                for fno, v, st, d, extra in keys:
                    out.append("\t\t\t\t{frame = %d, value = %s, style = %s, dir = %s%s}," % (
                        fno, v, qstr(st), qstr(d), (", params = {" + ", ".join(extra) + "}") if extra else ""))
                out.append("\t\t\t}},")
            out.append("\t\t},")
            out.append("\t},")
    out.append("}")
    open(dst, "w", encoding="utf-8", newline="\n").write("\n".join(out) + "\n")

if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "moon":
        print("saves:", moon(sys.argv[2], sys.argv[3])); raise SystemExit
    if cmd == "patch": print("renamed classes:", patch(sys.argv[2], sys.argv[3]))
    elif cmd == "wrap": wrap(sys.argv[2], sys.argv[3], *(sys.argv[4:5])); print("ok")
    elif cmd == "unpack": print("json bytes:", unpack(sys.argv[2:-1], sys.argv[-1]))
    elif cmd == "build": print("nodes, chars:", build(sys.argv[2], sys.argv[3]))
    elif cmd == "spec": print("lines:", spec(sys.argv[2], sys.argv[3]))
    else: raise SystemExit("unknown command " + cmd)
