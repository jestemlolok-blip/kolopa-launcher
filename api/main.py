# KOLOPA API v8 - peleryny, katalog, zgloszenia (kreator) i kody publikacji
import os, io, re, time, json, uuid, sqlite3, secrets, struct, hashlib
from flask import Flask, request, jsonify, send_file, g, abort, Response

HASLO_ADMINA = "ZMIEN_MNIE"   # wpisz wlasne haslo (litery i cyfry)
VERSION = "9"
BASE = os.path.dirname(os.path.abspath(__file__))
CAPES = os.path.join(BASE, "capes"); SEED = os.path.join(BASE, "seed")
DB = os.path.join(BASE, "kolopa.db")
PORT = int(os.environ.get("SERVER_PORT") or os.environ.get("KOLOPA_PORT") or 25882)
BASE_URL = os.environ.get("KOLOPA_BASE_URL", "http://de3.bot-hosting.cloud:%d" % PORT)
MAX_BYTES = 200 * 1024
os.makedirs(CAPES, exist_ok=True)
app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 400 * 1024

def db():
    if "db" not in g:
        g.db = sqlite3.connect(DB); g.db.row_factory = sqlite3.Row
    return g.db
@app.teardown_appcontext
def _close(_):
    d = g.pop("db", None)
    if d: d.close()

def init_db():
    c = sqlite3.connect(DB)
    c.executescript("""
    CREATE TABLE IF NOT EXISTS capes(nick_lower TEXT PRIMARY KEY, nick TEXT NOT NULL, file TEXT NOT NULL, added INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS catalog(id TEXT PRIMARY KEY, name TEXT NOT NULL, cat TEXT NOT NULL, license TEXT, source TEXT, type TEXT DEFAULT 'cape', file TEXT NOT NULL, added INTEGER, removed INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS subs(id TEXT PRIMARY KEY, name TEXT, author TEXT, file TEXT NOT NULL, status TEXT NOT NULL, code TEXT, used_by TEXT, created INTEGER);
    """)
    try: c.execute("ALTER TABLE catalog ADD COLUMN slot TEXT"); c.commit()
    except sqlite3.OperationalError: pass
    # seed: nowe pliki z folderu seed/ trafiaja do katalogu (bez duplikatow i bez usunietych)
    if os.path.isdir(SEED):
        meta = {}
        try: meta = json.load(open(os.path.join(SEED, "meta.json"), encoding="utf8"))
        except Exception: pass
        for f in sorted(os.listdir(SEED)):
            if not f.endswith(".png"): continue
            cid = "ai-" + re.sub(r"[^a-z0-9]+", "-", f[:-4].lower()).strip("-")
            m = meta.get(f, f[:-4].replace("_", " "))
            if isinstance(m, str): m = {"name": m}
            row = c.execute("SELECT 1 FROM catalog WHERE id=?", (cid,)).fetchone()
            if row: continue
            data = open(os.path.join(SEED, f), "rb").read()
            fn = cid + ".png"; open(os.path.join(CAPES, fn), "wb").write(data)
            c.execute("INSERT INTO catalog(id,name,cat,license,source,type,slot,file,added) VALUES(?,?,?,?,?,?,?,?,?)",
                      (cid, m["name"], "ai", "own", "KOLOPA", m.get("type", "cape"), m.get("slot"), fn, int(time.time())))
        c.commit()
    c.close()

_hits = {}
def limit(key, n, per):
    now = time.time(); l = [t for t in _hits.get(key, []) if now - t < per]
    if len(l) >= n: abort(429)
    l.append(now); _hits[key] = l
def ip(): return (request.headers.get("X-Forwarded-For") or request.remote_addr or "?").split(",")[0].strip()
@app.before_request
def _rl(): limit(("g", ip()), 240, 60)

def admin():
    k = request.headers.get("X-Admin-Key", "").strip()
    if not secrets.compare_digest(k.encode(), HASLO_ADMINA.strip().encode()): abort(401)

def png_size(b):
    if len(b) < 24 or b[:8] != b"\x89PNG\r\n\x1a\n" or b[12:16] != b"IHDR": return None
    return struct.unpack(">II", b[16:24])
def good_size(w, h):
    for bw, bh in ((64, 32), (22, 17), (46, 22)):
        if w % bw == 0 and w // bw == h // bh and h % bh == 0 and 1 <= w // bw <= 16: return True
    return False
def read_png(field="file", allow64=False):
    f = request.files.get(field)
    if not f: abort(400, "Brak pliku")
    d = f.read()
    if len(d) > MAX_BYTES: abort(400, "Plik za duzy (max 200 KB)")
    s = png_size(d)
    if not s or not (good_size(*s) or (allow64 and s == (64, 64))): abort(400, "Zly PNG: dozwolone 64x32, 22x17, 46x22 (i wielokrotnosci)")
    return d
def nick_ok(n):
    if not re.fullmatch(r"[A-Za-z0-9_]{1,16}", n or ""): abort(400, "Zly nick (1-16 znakow: litery, cyfry, _)")
    return n
def clean(s, n=32): return re.sub(r"[^\w \-\.\u00C0-\u024F]", "", (s or "")).strip()[:n]
def txt(lines): return Response("\n".join(lines) + "\n", mimetype="text/plain; charset=utf-8")

@app.after_request
def _cors(r):
    r.headers['Access-Control-Allow-Origin'] = '*'
    return r

@app.errorhandler(400)
@app.errorhandler(401)
@app.errorhandler(404)
@app.errorhandler(413)
@app.errorhandler(429)
def err(e):
    m = {401: "Zle haslo", 404: "Nie znaleziono", 413: "Plik za duzy", 429: "Za duzo zapytan"}.get(e.code) or (e.description if isinstance(e.description, str) else "Blad")
    return jsonify(error=m), e.code

@app.get("/health")
def health(): return jsonify(ok=True, version=VERSION)

def set_cape(nick, data):
    fn = hashlib.sha1((nick.lower() + str(time.time())).encode()).hexdigest()[:16] + ".png"
    open(os.path.join(CAPES, fn), "wb").write(data)
    old = db().execute("SELECT file FROM capes WHERE nick_lower=?", (nick.lower(),)).fetchone()
    db().execute("INSERT OR REPLACE INTO capes VALUES(?,?,?,?)", (nick.lower(), nick, fn, int(time.time()))); db().commit()
    if old and not db().execute("SELECT 1 FROM catalog WHERE file=?", (old["file"],)).fetchone() and not db().execute("SELECT 1 FROM subs WHERE file=?", (old["file"],)).fetchone():
        try: os.remove(os.path.join(CAPES, old["file"]))
        except OSError: pass

@app.get("/cape/<nick>.png")
def cape(nick):
    r = db().execute("SELECT file FROM capes WHERE nick_lower=?", (nick.lower(),)).fetchone()
    if not r: abort(404)
    return send_file(os.path.join(CAPES, r["file"]), mimetype="image/png", max_age=60)
@app.get("/cosmetics/<nick>")
def cosmetics(nick):
    r = db().execute("SELECT 1 FROM capes WHERE nick_lower=?", (nick.lower(),)).fetchone()
    return jsonify(nick=nick, cape=("%s/cape/%s.png" % (BASE_URL, nick)) if r else None, items=[])

# ---- katalog
@app.get("/catalog")
def catalog():
    rows = db().execute("SELECT * FROM catalog WHERE removed=0 ORDER BY cat, name").fetchall()
    return jsonify(items=[dict(id=r["id"], name=r["name"], cat=r["cat"], license=r["license"], source=r["source"], type=r["type"], slot=r["slot"], url="%s/catalog/%s.png" % (BASE_URL, r["id"])) for r in rows])
@app.get("/catalog/<cid>.png")
def catalog_png(cid):
    r = db().execute("SELECT file FROM catalog WHERE id=? AND removed=0", (cid,)).fetchone()
    if not r: abort(404)
    return send_file(os.path.join(CAPES, r["file"]), mimetype="image/png", max_age=300)

# ---- zgloszenia z kreatora
@app.post("/submit")
def submit():
    limit(("s", ip()), 5, 3600)
    d = read_png()
    if db().execute("SELECT COUNT(*) FROM subs WHERE status='pending'").fetchone()[0] >= 300: abort(429)
    sid = secrets.token_hex(3).upper()
    fn = "sub-" + sid + ".png"; open(os.path.join(CAPES, fn), "wb").write(d)
    db().execute("INSERT INTO subs VALUES(?,?,?,?,?,?,?,?)", (sid, clean(request.form.get("name")) or None, clean(request.form.get("author"), 16) or None, fn, "pending", None, None, int(time.time()))); db().commit()
    return jsonify(ok=True, id=sid)
@app.get("/submit/<sid>")
def submit_status(sid):
    r = db().execute("SELECT status,name FROM subs WHERE id=?", (sid.upper(),)).fetchone()
    if not r: abort(404)
    return jsonify(id=sid.upper(), status=r["status"], name=r["name"])
@app.post("/redeem")
def redeem():
    limit(("r", ip()), 10, 600)
    p = request.get_json(silent=True) or request.form
    code = (p.get("code") or "").strip().upper(); nick = nick_ok((p.get("nick") or "").strip())
    r = db().execute("SELECT * FROM subs WHERE code=? AND status='approved'", (code,)).fetchone()
    if not code or not r: abort(404)
    name = r["name"] or clean(p.get("name")) or None
    set_cape(nick, open(os.path.join(CAPES, r["file"]), "rb").read())
    db().execute("UPDATE subs SET status='used', used_by=?, name=? WHERE id=?", (nick, name, r["id"])); db().commit()
    return jsonify(ok=True, nick=nick, name=name)

# ---- admin
@app.post("/admin/assign")
def a_assign():
    admin(); nick = nick_ok(request.form.get("nick", "").strip()); set_cape(nick, read_png()); return jsonify(ok=True, nick=nick)
@app.delete("/admin/cape/<nick>")
def a_del(nick):
    admin(); db().execute("DELETE FROM capes WHERE nick_lower=?", (nick.lower(),)); db().commit(); return jsonify(ok=True)
@app.get("/admin/list")
def a_list():
    admin(); rows = db().execute("SELECT nick FROM capes ORDER BY nick_lower").fetchall()
    return txt([r["nick"] for r in rows]) if request.args.get("txt") else jsonify(nicks=[r["nick"] for r in rows])
@app.post("/admin/catalog")
def a_cat_add():
    admin(); slot = request.form.get("slot", "").strip().lower() or None
    d = read_png(allow64=bool(slot)); name = clean(request.form.get("name")) or abort(400, "Brak nazwy")
    typ = "clothes" if slot else "cape"
    if slot and slot not in ("jacket", "pants", "hat", "shoes", "face", "gloves", "scarf", "back"): abort(400, "Zly slot")
    if slot and png_size(d) != (64, 64): abort(400, "Ubranie musi miec 64x64")
    cat = "cc0" if request.form.get("cat", "ai").lower() in ("c", "cc0") else "ai"
    lic = request.form.get("license", "own" if cat == "ai" else ""); src = request.form.get("source", "")
    if cat == "cc0" and (lic.upper() != "CC0" or not src.startswith("http")): abort(400, "CC0 wymaga license=CC0 i linku source")
    cid = "%s-%s" % (cat, secrets.token_hex(3)); fn = cid + ".png"; open(os.path.join(CAPES, fn), "wb").write(d)
    db().execute("INSERT INTO catalog(id,name,cat,license,source,type,slot,file,added) VALUES(?,?,?,?,?,?,?,?,?)", (cid, name, cat, lic, src, typ, slot, fn, int(time.time()))); db().commit()
    return jsonify(ok=True, id=cid)
@app.get("/admin/catalog")
def a_cat_list():
    admin(); rows = db().execute("SELECT id,name,cat FROM catalog WHERE removed=0 ORDER BY cat,name").fetchall()
    return txt(["%s | %s | %s" % (r["id"], r["cat"], r["name"]) for r in rows])
@app.delete("/admin/catalog/<cid>")
def a_cat_del(cid):
    admin(); db().execute("UPDATE catalog SET removed=1 WHERE id=?", (cid,)); db().commit(); return jsonify(ok=True)
@app.get("/admin/subs")
def a_subs():
    admin(); rows = db().execute("SELECT * FROM subs WHERE status IN ('pending','approved') ORDER BY created DESC LIMIT 60").fetchall()
    return txt(["%s | %-8s | nazwa: %s | autor: %s | kod: %s" % (r["id"], r["status"], r["name"] or "-", r["author"] or "-", r["code"] or "-") for r in rows] or ["(brak zgloszen)"])
@app.get("/admin/sub/<sid>.png")
def a_sub_png(sid):
    admin(); r = db().execute("SELECT file FROM subs WHERE id=?", (sid.upper(),)).fetchone()
    if not r: abort(404)
    return send_file(os.path.join(CAPES, r["file"]), mimetype="image/png")
@app.post("/admin/approve")
def a_approve():
    admin(); sid = (request.form.get("id") or "").upper(); name = clean(request.form.get("name"))
    r = db().execute("SELECT * FROM subs WHERE id=? AND status IN ('pending','approved')", (sid,)).fetchone()
    if not r: abort(404)
    code = r["code"] or "".join(secrets.choice("ABCDEFGHJKMNPQRSTUVWXYZ23456789") for _ in range(8))
    db().execute("UPDATE subs SET status='approved', code=?, name=COALESCE(?,name) WHERE id=?", (code, name or None, sid)); db().commit()
    return jsonify(ok=True, id=sid, code=code, name=name or r["name"])
@app.post("/admin/reject")
def a_reject():
    admin(); sid = (request.form.get("id") or "").upper(); r = db().execute("SELECT file FROM subs WHERE id=?", (sid,)).fetchone()
    if not r: abort(404)
    db().execute("UPDATE subs SET status='rejected', code=NULL WHERE id=?", (sid,)); db().commit()
    try: os.remove(os.path.join(CAPES, r["file"]))
    except OSError: pass
    return jsonify(ok=True)

init_db()
if __name__ == "__main__":
    from waitress import serve
    print("[KOLOPA API] v%s port %d" % (VERSION, PORT), flush=True)
    serve(app, host="0.0.0.0", port=PORT)
