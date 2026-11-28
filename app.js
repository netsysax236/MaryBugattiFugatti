/* Mary-OS — a simulated desktop for a local invitation.
   Everything runs in this browser tab. No network attacks, no credential
   capture, no external services. "Mesh chat" uses BroadcastChannel so two
   tabs on the same machine/device can talk to each other locally. */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const iconsEl = $('#icons');
const taskbarEl = $('#taskbar-apps');
const windowsEl = $('#windows');
const startMenu = $('#start-menu');

let zTop = 20;
const openWins = new Map();

/* ---------------- helpers ---------------- */
function esc(value) {
  return String(value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function store(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function save(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function randNick() {
  return 'guest-' + Math.floor(100 + Math.random() * 900);
}

/* ---------------- app definitions ---------------- */
const apps = {
  invite: { title: 'Invitation', glyph: '✉', w: 580, h: 470, render: renderInvite },
  chat:   { title: 'Mesh Chat (local)', glyph: '💬', w: 430, h: 470, render: renderChat },
  magnet: { title: 'Magnet Log', glyph: '🧲', w: 500, h: 420, render: renderMagnet },
  wish:   { title: 'One Wish', glyph: '✦', w: 430, h: 350, render: renderWish },
  sketch: { title: 'Sketchpad', glyph: '✎', w: 540, h: 430, render: renderSketch },
  about:  { title: 'About Mary-OS', glyph: 'ⓘ', w: 470, h: 400, render: renderAbout }
};

/* ---------------- window manager ---------------- */
function openApp(id) {
  if (openWins.has(id)) {
    const existing = openWins.get(id);
    existing.classList.remove('minimized');
    focusWin(existing);
    return;
  }
  const def = apps[id];
  const win = document.createElement('section');
  win.className = 'window';
  win.dataset.app = id;
  win.style.width = Math.min(def.w, window.innerWidth - 30) + 'px';
  win.style.height = Math.min(def.h, window.innerHeight - 110) + 'px';

  const offset = (openWins.size % 6) * 26;
  win.style.left = Math.max(12, Math.min(150 + offset, window.innerWidth - def.w - 20)) + 'px';
  win.style.top = Math.max(12, 40 + offset) + 'px';

  win.innerHTML = `
    <header class="titlebar">
      <span class="titlebar-icon">${def.glyph}</span>
      <span class="titlebar-title">${esc(def.title)}</span>
      <div class="titlebar-actions">
        <button data-act="min" title="Minimize">_</button>
        <button data-act="close" title="Close">×</button>
      </div>
    </header>
    <div class="win-body"></div>`;

  windowsEl.appendChild(win);
  openWins.set(id, win);
  def.render($('.win-body', win), win);
  bindWindow(win, id);
  focusWin(win);
  refreshTaskbar();
}

function focusWin(win) {
  win.style.zIndex = ++zTop;
  $$('.window').forEach(w => w.classList.remove('active'));
  win.classList.add('active');
  refreshTaskbar();
}

function closeWin(win, id) {
  win.remove();
  openWins.delete(id);
  refreshTaskbar();
}

function bindWindow(win, id) {
  const bar = $('.titlebar', win);
  $('[data-act="close"]', bar).addEventListener('click', () => closeWin(win, id));
  $('[data-act="min"]', bar).addEventListener('click', () => {
    win.classList.add('minimized');
    refreshTaskbar();
  });

  let dragging = false, dx = 0, dy = 0;
  bar.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    dragging = true;
    const rect = win.getBoundingClientRect();
    const parent = windowsEl.getBoundingClientRect();
    dx = e.clientX - rect.left;
    dy = e.clientY - rect.top;
    bar.setPointerCapture(e.pointerId);
    focusWin(win);
  });
  bar.addEventListener('pointermove', e => {
    if (!dragging) return;
    const parent = windowsEl.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - dx, parent.width - win.offsetWidth));
    const y = Math.max(0, Math.min(e.clientY - dy, parent.height - win.offsetHeight));
    win.style.left = x + 'px';
    win.style.top = y + 'px';
  });
  const stop = () => { dragging = false; };
  bar.addEventListener('pointerup', stop);
  bar.addEventListener('pointercancel', stop);
  win.addEventListener('pointerdown', () => focusWin(win));
}

function refreshTaskbar() {
  taskbarEl.innerHTML = '';
  Object.keys(apps).forEach(id => {
    const win = openWins.get(id);
    const btn = document.createElement('button');
    btn.className = 'task-app' + (win && !win.classList.contains('minimized') && win.classList.contains('active') ? ' active' : '');
    btn.textContent = apps[id].glyph + ' ' + apps[id].title;
    btn.addEventListener('click', () => {
      if (!win) return openApp(id);
      if (win.classList.contains('minimized')) {
        win.classList.remove('minimized');
        focusWin(win);
      } else if (win.classList.contains('active')) {
        win.classList.add('minimized');
        refreshTaskbar();
      } else {
        focusWin(win);
      }
    });
    taskbarEl.appendChild(btn);
  });
}

/* ---------------- dock + menu ---------------- */
function buildDock() {
  Object.entries(apps).forEach(([id, def]) => {
    const btn = document.createElement('button');
    btn.className = 'icon';
    btn.innerHTML = `<span class="icon-glyph">${def.glyph}</span><span>${esc(def.title)}</span>`;
    btn.addEventListener('click', () => openApp(id));
    iconsEl.appendChild(btn);
  });

  startMenu.innerHTML = Object.entries(apps)
    .map(([id, def]) => `<button data-open="${id}">${def.glyph} &nbsp; ${esc(def.title)}</button>`)
    .join('');
  $$('[data-open]', startMenu).forEach(btn =>
    btn.addEventListener('click', () => { openApp(btn.dataset.open); startMenu.hidden = true; })
  );
}

$('#start-btn').addEventListener('click', e => {
  e.stopPropagation();
  startMenu.hidden = !startMenu.hidden;
});
document.addEventListener('click', e => {
  if (!startMenu.hidden && !startMenu.contains(e.target) && e.target.id !== 'start-btn') {
    startMenu.hidden = true;
  }
});

function tickClock() {
  $('#clock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
tickClock();
setInterval(tickClock, 30000);

/* ---------------- Invitation ---------------- */
function renderInvite(body) {
  const paths = [
    { id: 'magnet', glyph: '🧲', title: 'Magnet fishing', desc: 'Drag the riverbed for history. Every find has a story.' },
    { id: 'gadgets', glyph: '🔧', title: 'Reverse-engineer gadgets', desc: 'Open it up, understand it, then rebuild it better.' },
    { id: 'software', glyph: '🧩', title: 'Reverse-engineer software', desc: 'Study how things work — ethically, locally, and for learning.' },
    { id: 'wish', glyph: '✦', title: 'One wish', desc: 'Name one thing you would change if you could.' }
  ];
  const chosen = store('mary_choice', null);

  body.innerHTML = `
    <h1>You're invited, Mary.</h1>
    <p class="lead">Pick a path. We'll start there and see where it goes.</p>
    <div class="grid">
      ${paths.map(p => `
        <div class="card">
          <div class="glyph">${p.glyph}</div>
          <h3>${esc(p.title)}</h3>
          <p>${esc(p.desc)}</p>
          <button class="btn ${chosen === p.id ? 'chosen' : ''}" data-choice="${p.id}">
            ${chosen === p.id ? '✓ Your pick' : 'Choose this'}
          </button>
        </div>`).join('')}
    </div>
    <p class="small" id="invite-status" style="margin-top:12px">
      ${chosen ? 'Saved locally: your pick is remembered in this browser.' : 'Nothing leaves this browser.'}
    </p>
    <div class="note">This is a local invitation demo. No attack tools, no credential forms, no downloads.</div>`;

  $$('[data-choice]', body).forEach(btn => btn.addEventListener('click', () => {
    const id = btn.dataset.choice;
    save('mary_choice', id);
    $$('[data-choice]', body).forEach(b => {
      b.classList.toggle('chosen', b === btn);
      const p = paths.find(x => x.id === b.dataset.choice);
      b.textContent = b === btn ? '✓ Your pick' : 'Choose this';
    });
    $('#invite-status', body).textContent = 'Saved locally: your pick is remembered in this browser.';
  }));
}

/* ---------------- Local mesh chat ---------------- */
function renderChat(body) {
  body.innerHTML = `
    <h2>Mesh Chat</h2>
    <p class="small">Local demo — messages go only to other tabs of this page on this device. Nothing is sent over the network.</p>
    <div class="chat-wrap">
      <div class="chat-log" id="chat-log"></div>
      <form class="chat-form" id="chat-form">
        <input id="chat-input" placeholder="Type a local message…" autocomplete="off" maxlength="500" />
        <button class="btn primary" type="submit">Send</button>
      </form>
      <div class="status-line" id="chat-status">nick: …</div>
    </div>`;

  const log = $('#chat-log', body);
  const form = $('#chat-form', body);
  const input = $('#chat-input', body);
  const KEY = 'mary_chat_history';
  let history = store(KEY, []);
  const nick = store('mary_nick', null) || (() => { const n = randNick(); save('mary_nick', n); return n; })();
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel('mary-local-mesh') : null;
  $('#chat-status', body).textContent = `nick: ${nick} · ${channel ? 'local tabs connected' : 'single-tab mode'}`;

  function append(msg, persist) {
    const el = document.createElement('div');
    el.className = 'msg' + (msg.from === nick ? ' mine' : '');
    el.innerHTML = `
      <span class="msg-from">${esc(msg.from)}</span>
      <span class="msg-text">${esc(msg.text)}</span>
      <time>${esc(new Date(msg.ts).toLocaleTimeString())}</time>`;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    if (persist) {
      history.push(msg);
      history = history.slice(-100);
      save(KEY, history);
    }
  }

  history.forEach(m => append(m, false));

  form.addEventListener('submit', e => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    const msg = { from: nick, text, ts: Date.now() };
    append(msg, true);
    if (channel) channel.postMessage(msg);
    input.value = '';
  });

  if (channel) {
    channel.onmessage = e => {
      const msg = e.data;
      if (msg && typeof msg.text === 'string') append(msg, true);
    };
  }
}

/* ---------------- Magnet log ---------------- */
function renderMagnet(body) {
  const KEY = 'mary_magnet_log';
  let entries = store(KEY, []);

  body.innerHTML = `
    <h2>Magnet Log</h2>
    <p class="small">Keep a personal record of your magnet-fishing trips. Stored only in this browser.</p>
    <form id="mag-form">
      <div class="row">
        <div style="flex:1"><label for="mag-place">Place</label><input id="mag-place" maxlength="80" required placeholder="River, pier, beach…" /></div>
        <div style="flex:1"><label for="mag-find">Best find</label><input id="mag-find" maxlength="80" required placeholder="What did you pull up?" /></div>
      </div>
      <button class="btn primary" type="submit">Add entry</button>
    </form>
    <div class="list" id="mag-list"></div>`;

  const list = $('#mag-list', body);
  function draw() {
    list.innerHTML = entries.length
      ? entries.map((e, i) => `
          <div class="item">
            <div><div>${esc(e.place)} — <strong>${esc(e.find)}</strong></div><div class="meta">${esc(new Date(e.ts).toLocaleString())}</div></div>
            <button data-del="${i}" title="Delete">✕</button>
          </div>`).join('')
      : '<div class="empty">No entries yet.</div>';
    $$('[data-del]', list).forEach(b => b.addEventListener('click', () => {
      entries.splice(Number(b.dataset.del), 1);
      save(KEY, entries);
      draw();
    }));
  }
  draw();

  $('#mag-form', body).addEventListener('submit', e => {
    e.preventDefault();
    entries.unshift({
      place: $('#mag-place', body).value.trim(),
      find: $('#mag-find', body).value.trim(),
      ts: Date.now()
    });
    save(KEY, entries);
    e.target.reset();
    draw();
  });
}

/* ---------------- One wish ---------------- */
function renderWish(body) {
  const KEY = 'mary_wish';
  const saved = store(KEY, '');
  const ideas = [
    'A river that gives back everything it takes.',
    'A workshop where every broken thing can be understood.',
    'One more hour in the day for curiosity.',
    'A map to every lost thing worth finding.'
  ];

  body.innerHTML = `
    <h2>One Wish</h2>
    <p class="small">If you could change one thing, what would it be? It stays in this browser.</p>
    <textarea id="wish-text" maxlength="280" placeholder="Write your wish…">${esc(saved)}</textarea>
    <div class="row" style="margin-top:10px">
      <button class="btn primary" id="wish-save">Save wish</button>
      <button class="btn" id="wish-idea">Surprise me</button>
    </div>
    <p class="small" id="wish-status">${saved ? 'Saved.' : 'Not saved yet.'}</p>`;

  const area = $('#wish-text', body);
  $('#wish-save', body).addEventListener('click', () => {
    save(KEY, area.value.trim());
    $('#wish-status', body).textContent = 'Saved locally.';
  });
  $('#wish-idea', body).addEventListener('click', () => {
    area.value = ideas[Math.floor(Math.random() * ideas.length)];
  });
}

/* ---------------- Sketchpad ---------------- */
function renderSketch(body) {
  body.innerHTML = `
    <h2>Sketchpad</h2>
    <p class="small">Sketch your next gadget idea. Nothing is uploaded.</p>
    <div class="toolbar">
      <input type="color" id="pen-color" value="#57e3a5" />
      <button class="btn" id="pen-clear">Clear</button>
    </div>
    <canvas id="sketch-canvas"></canvas>`;

  const canvas = $('#sketch-canvas', body);
  const ctx = canvas.getContext('2d');
  const color = $('#pen-color', body);
  let drawing = false;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
    ctx.fillStyle = '#081a14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  resize();

  function pos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  canvas.addEventListener('pointerdown', e => {
    drawing = true;
    canvas.setPointerCapture(e.pointerId);
    const p = pos(e);
    ctx.beginPath(); ctx.moveTo(p.x, p.y);
  });
  canvas.addEventListener('pointermove', e => {
    if (!drawing) return;
    const p = pos(e);
    ctx.strokeStyle = color.value;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  });
  canvas.addEventListener('pointerup', () => { drawing = false; });
  canvas.addEventListener('pointercancel', () => { drawing = false; });
  $('#pen-clear', body).addEventListener('click', resize);
}

/* ---------------- About ---------------- */
function renderAbout(body) {
  body.innerHTML = `
    <h1>About Mary-OS</h1>
    <p class="lead">A small, local-only desktop built around an invitation.</p>
    <h2>What's inside</h2>
    <p>An invitation with four paths, a personal magnet log, a wish box, a sketchpad, and a chat that only works between tabs on this device.</p>
    <h2>What's deliberately not inside</h2>
    <p>No WiFi deauthentication flood, no fake captive portal / credential collector, and no bundled APK meant for sharing. Those tools attack or impersonate other people and networks; they aren't part of this project.</p>
    <div class="badge-row">
      <span class="badge">runs on localhost</span>
      <span class="badge">no external network calls</span>
      <span class="badge">no accounts</span>
      <span class="badge">localStorage only</span>
    </div>
    <div class="note" style="margin-top:14px">To use it like an app, open this page in a browser and choose “Add to Home screen” / “Install” — no APK required.</div>`;
}

/* ---------------- boot ---------------- */
buildDock();
refreshTaskbar();
openApp('invite');
setTimeout(() => $('#boot').classList.add('done'), 1200);
