const net = require('net');

const CLIENT_ID = process.env.KOLOPA_DISCORD_ID || '1576280430829764840';

let sock = null, ready = false, last = null, retry = null;

function frame(op, data) {
  const json = Buffer.from(JSON.stringify(data));
  const h = Buffer.alloc(8); h.writeInt32LE(op, 0); h.writeInt32LE(json.length, 4);
  return Buffer.concat([h, json]);
}
const pipe = i => process.platform === 'win32' ? `\\\\?\\pipe\\discord-ipc-${i}`
  : `${process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || '/tmp'}/discord-ipc-${i}`;

function tryConnect(i = 0) {
  if (!/^\d{17,20}$/.test(CLIENT_ID) || i > 9) return schedule();
  const s = net.createConnection(pipe(i));
  s.once('error', () => { s.destroy(); tryConnect(i + 1); });
  s.once('connect', () => {
    sock = s; s.removeAllListeners('error');
    s.write(frame(0, { v: 1, client_id: CLIENT_ID }));
    s.on('data', b => { if (!ready && b.length >= 8 && b.readInt32LE(0) === 1) { ready = true; if (last) push(last); } });
    s.on('error', () => {});
    s.on('close', () => { sock = null; ready = false; schedule(); });
  });
}
function schedule() { clearTimeout(retry); retry = setTimeout(() => tryConnect(), 15000); }
function push(activity) {
  if (!sock || !ready) return;
  sock.write(frame(1, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity }, nonce: String(Date.now()) + Math.random() }));
}

function setPresence({ details, state, start, version }) {
  last = {
    details, state,
    timestamps: start ? { start: Math.floor(start / 1000) } : undefined,
    assets: { large_image: 'logo', large_text: `KOLOPA LAUNCHER v${version}` },
    buttons: [{ label: 'POBIERZ KOLOPA LAUNCHER', url: 'https://kolopa-launcher.nfy.fyi' }],
    instance: false
  };
  push(last);
}

module.exports = { start: () => tryConnect(), setPresence, CLIENT_ID };
