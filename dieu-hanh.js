// =====================================================================
// TRANG ĐIỀU HÀNH GIẢI · Tam Điệp PickleHub
// Mở từ sự kiện trên hub: dieu-hanh.html?giai=<mã sự kiện>[&nd=<nội dung>]
// Dữ liệu điều hành lưu tại tam_diep_ops/<mã sự kiện>/<mã nội dung>.
// Thêm &demo=1 để chạy thử bằng dữ liệu mẫu trong trình duyệt (không ghi Firebase).
// =====================================================================
import * as Core from './dieu-hanh-core.js';

const FIREBASE_CONFIG = {
    apiKey: "AIzaSyAUgRtC6wgSO_ig4QIWnW9GWrJ0tHrLTps",
    authDomain: "tamdiephub.firebaseapp.com",
    databaseURL: "https://tamdiephub-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "tamdiephub",
    storageBucket: "tamdiephub.firebasestorage.app",
    messagingSenderId: "262568987644",
    appId: "1:262568987644:web:e2d83b29dcfcaa6b364079"
};
const EVENTS_COL = 'tam_diep_events';
const PLAYERS_COL = 'tam_diep_players';
const ADMINS_PATH = 'tam_diep_admins';
const OPS_ROOT = 'tam_diep_ops';

const params = new URLSearchParams(location.search);
const EVENT_ID = (params.get('giai') || params.get('event') || '').trim();
const DEMO = params.get('demo') === '1';

const state = {
    event: null,
    players: [],
    cats: [],
    catKey: '',
    catName: '',
    ops: null,
    isBtc: false,
    tab: 'schedule',
    filter: 'all',
    draftGroups: null
};

// ---------------------------------------------------------------------
// Lớp lưu trữ: Firebase thật hoặc bộ nhớ trình duyệt (chế độ demo)
// ---------------------------------------------------------------------
let backend = null;

async function createFirebaseBackend() {
    const [{ initializeApp }, db, auth] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js'),
        import('https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js')
    ]);
    const app = initializeApp(FIREBASE_CONFIG);
    const rtdb = db.getDatabase(app, FIREBASE_CONFIG.databaseURL);
    const fbAuth = auth.getAuth(app);
    return {
        subscribe(path, cb, onErr) {
            return db.onValue(db.ref(rtdb, path), snap => cb(snap.val()), onErr);
        },
        async get(path) {
            const snap = await db.get(db.ref(rtdb, path));
            return snap.val();
        },
        update(updates) { return db.update(db.ref(rtdb), updates); },
        set(path, val) { return db.set(db.ref(rtdb, path), val); },
        onAuth(cb) {
            auth.onAuthStateChanged(fbAuth, async (user) => {
                if (!user) return cb(false);
                try {
                    const snap = await db.get(db.ref(rtdb, `${ADMINS_PATH}/${user.uid}`));
                    if (snap.val() === true) return cb(true);
                } catch (e) { console.error(e); }
                toast('⚠️ Tài khoản này chưa được cấp quyền BTC.');
                await auth.signOut(fbAuth);
                cb(false);
            });
        },
        login(email, pass) { return auth.signInWithEmailAndPassword(fbAuth, email, pass); },
        logout() { return auth.signOut(fbAuth); }
    };
}

function createDemoBackend() {
    const KEY = 'tam_diep_ops_demo_v1';
    let root;
    try { root = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { root = null; }
    if (!root) root = demoSeed();
    const subs = [];
    const getAt = (path) => path.split('/').filter(Boolean).reduce((o, k) => (o == null ? undefined : o[k]), root);
    const setAt = (path, val) => {
        const keys = path.split('/').filter(Boolean);
        let o = root;
        keys.slice(0, -1).forEach(k => { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; o = o[k]; });
        if (val === null) delete o[keys[keys.length - 1]];
        else o[keys[keys.length - 1]] = JSON.parse(JSON.stringify(val));
    };
    const flush = () => {
        localStorage.setItem(KEY, JSON.stringify(root));
        subs.forEach(s => s.cb(clone(getAt(s.path))));
    };
    const clone = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
    let authCb = () => {};
    return {
        subscribe(path, cb) { subs.push({ path, cb }); setTimeout(() => cb(clone(getAt(path))), 0); return () => {}; },
        async get(path) { return clone(getAt(path)); },
        async update(updates) { Object.entries(updates).forEach(([p, v]) => setAt(p, v)); flush(); },
        async set(path, val) { setAt(path, val); flush(); },
        onAuth(cb) { authCb = cb; cb(false); },
        async login() { authCb(true); },
        async logout() { authCb(false); }
    };
}

function demoSeed() {
    const names = ['Tuấn', 'Hùng', 'Nam', 'Long', 'Dũng', 'Minh', 'Hải', 'Quang', 'Sơn', 'Phong', 'Thắng', 'Bình', 'Trung', 'Khoa', 'Việt', 'Đức', 'Toàn', 'Hiếu', 'Lâm', 'Kiên'];
    const regs = {};
    for (let i = 0; i < 10; i++) {
        const id = `reg_${1700000000000 + i}_d${i}`;
        regs[id] = {
            id, category: i < 7 ? 'Đôi nam' : 'Đôi nam nữ',
            name: names[i * 2], score: (2.6 + (i % 5) * 0.2).toFixed(2),
            partnerName: names[i * 2 + 1], partnerScore: (2.5 + (i % 3) * 0.25).toFixed(2), club: 'Tam Điệp'
        };
    }
    return {
        [EVENTS_COL]: {
            ev_demo: {
                id: 'ev_demo', title: 'Giải Tam Điệp Mở Rộng (dữ liệu mẫu)', date: '2026-12-20',
                location: 'Tam Điệp, Ninh Bình', format: 'Đôi nam, Đôi nam nữ', status: 'Đang mở đăng ký',
                registrations: regs
            }
        }
    };
}

// ---------------------------------------------------------------------
// Tiện ích giao diện
// ---------------------------------------------------------------------
const $ = (id) => document.getElementById(id);

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

let toastTimer = null;
function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

function notice(html, tone = 'info') {
    const el = $('notice');
    if (!html) { el.classList.add('hidden'); return; }
    el.className = `mb-4 p-3 rounded-2xl text-sm font-semibold ${tone === 'warn' ? 'bg-amber-50 text-amber-900 border border-amber-200' : 'bg-teal-50 text-teal-900 border border-teal-200'}`;
    el.innerHTML = html;
}

function icons() { if (window.lucide) window.lucide.createIcons(); }

async function save(updates, okMsg) {
    try {
        await backend.update(updates);
        if (okMsg) toast(okMsg);
        return true;
    } catch (err) {
        console.error(err);
        const denied = /permission/i.test(String(err?.code || err?.message || ''));
        toast(denied
            ? '⛔ Firebase từ chối ghi. Cần thêm quyền cho nhánh tam_diep_ops (xem file database.rules.dieu-hanh.json).'
            : '⚠️ Không lưu được, kiểm tra mạng rồi thử lại.');
        return false;
    }
}

const opsPath = () => `${OPS_ROOT}/${EVENT_ID}/${state.catKey}`;

// ---------------------------------------------------------------------
// Dữ liệu điều hành của nội dung đang chọn
// ---------------------------------------------------------------------
function opsData() {
    const o = state.ops || {};
    return {
        config: Core.normalizeConfig(o.config),
        entries: Core.toList(o.entries),
        groups: Core.toList(o.groups).map(g => ({ ...g, entryIds: Core.toList(g.entryIds) })),
        matches: Core.toList(o.matches)
    };
}

function entryMap(entries) {
    return Object.fromEntries(entries.map(e => [e.id, e]));
}

function playerScore(name) {
    const key = String(name || '').trim().toLowerCase();
    const p = state.players.find(pl => String(pl?.name || '').trim().toLowerCase() === key);
    return p ? (p.tdScore ?? p.score ?? null) : null;
}

function registrationsForCat() {
    return Core.buildEntriesFromRegistrations(state.event?.registrations, state.catName, playerScore);
}

// ---------------------------------------------------------------------
// Khởi động
// ---------------------------------------------------------------------
let opsUnsub = null;

async function init() {
    bindStaticUi();
    if (!EVENT_ID) {
        $('eventTitle').textContent = 'Chưa chọn giải đấu';
        notice('Mở trang này từ nút <b>Điều hành</b> của một sự kiện trên Tam Điệp PickleHub. Muốn xem thử với dữ liệu mẫu: <a class="underline font-bold" href="?giai=ev_demo&demo=1">mở bản demo</a>.', 'warn');
        renderAll();
        return;
    }
    try {
        backend = DEMO ? createDemoBackend() : await createFirebaseBackend();
    } catch (err) {
        console.error(err);
        $('eventTitle').textContent = 'Không kết nối được máy chủ';
        notice('Không tải được Firebase. Kiểm tra mạng rồi tải lại trang.', 'warn');
        return;
    }
    if (DEMO) notice('Đang chạy <b>bản demo</b>: dữ liệu chỉ lưu trong trình duyệt này. Bấm "Đăng nhập BTC" với email/mật khẩu bất kỳ để thử phần điều hành.');

    backend.onAuth((isAdmin) => {
        state.isBtc = isAdmin;
        renderAll();
    });

    backend.get(PLAYERS_COL).then(v => { state.players = Core.toList(v); }).catch(() => {});

    backend.subscribe(`${EVENTS_COL}/${EVENT_ID}`, (ev) => {
        setBadge(true);
        if (!ev) {
            $('eventTitle').textContent = 'Không tìm thấy giải đấu';
            notice('Mã giải không tồn tại hoặc đã bị xóa trên hub.', 'warn');
            return;
        }
        state.event = ev;
        buildCategories();
        renderAll();
    }, (err) => { console.error(err); setBadge(false); });
}

function setBadge(ok) {
    const b = $('syncBadge');
    b.textContent = DEMO ? 'Bản demo' : (ok ? '● Trực tuyến' : 'Mất kết nối');
}

function buildCategories() {
    const ev = state.event;
    const fromFormat = String(ev.format || '').split(/,|&|\+|\/|\n/).map(s => s.trim()).filter(Boolean);
    const fromRegs = Core.toList(ev.registrations).map(r => String(r.category || '').trim()).filter(Boolean);
    const cats = [...new Set([...fromFormat, ...fromRegs])];
    if (!cats.length) cats.push(ev.format || 'Nội dung chính');
    state.cats = cats;
    const wanted = params.get('nd');
    const current = state.catName && cats.includes(state.catName) ? state.catName
        : (cats.find(c => Core.slugKey(c) === wanted) || cats[0]);
    selectCategory(current, false);
}

function selectCategory(name, pushUrl = true) {
    const key = Core.slugKey(name);
    const changed = key !== state.catKey;
    state.catName = name;
    state.catKey = key;
    if (pushUrl) {
        const u = new URL(location.href);
        u.searchParams.set('nd', key);
        history.replaceState(null, '', u.toString());
    }
    if (changed) {
        state.ops = null;
        state.draftGroups = null;
        if (opsUnsub) opsUnsub();
        opsUnsub = backend.subscribe(opsPath(), (val) => {
            state.ops = val || {};
            renderAll();
        }, (err) => console.error(err));
    }
}

// ---------------------------------------------------------------------
// Giao diện tĩnh
// ---------------------------------------------------------------------
function bindStaticUi() {
    document.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', () => {
        state.tab = btn.dataset.tab;
        renderAll();
    }));
    $('catSelect').addEventListener('change', (e) => { selectCategory(e.target.value); renderAll(); });
    $('btcBtn').addEventListener('click', async () => {
        if (!backend) return;
        if (state.isBtc) { await backend.logout(); toast('Đã thoát chế độ BTC'); return; }
        $('loginModal').classList.remove('hidden');
    });
    $('loginCancel').addEventListener('click', () => $('loginModal').classList.add('hidden'));
    $('loginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            await backend.login($('loginEmail').value.trim(), $('loginPass').value);
            $('loginModal').classList.add('hidden');
            toast('👑 Đã vào chế độ BTC');
        } catch (err) {
            toast('Sai email hoặc mật khẩu.');
        }
    });
    document.addEventListener('click', onAction);
    document.addEventListener('change', onChange);
}

let renderDeferred = false;
function renderAll() {
    // Đang gõ tỷ số / số sân: chờ rời ô nhập rồi mới vẽ lại để không mất chữ đang gõ.
    const active = document.activeElement;
    if (active && active.matches && active.matches('main input')) {
        if (!renderDeferred) {
            renderDeferred = true;
            active.addEventListener('blur', () => { renderDeferred = false; setTimeout(renderAll, 0); }, { once: true });
        }
        return;
    }
    const ev = state.event;
    if (ev) {
        $('eventTitle').textContent = ev.title || 'Giải đấu';
        $('eventMeta').textContent = [ev.date, ev.location, ev.status].filter(Boolean).join(' · ');
        document.title = `${ev.title || 'Giải đấu'} · Điều hành`;
    }
    const sel = $('catSelect');
    sel.innerHTML = state.cats.map(c => `<option value="${esc(c)}" ${c === state.catName ? 'selected' : ''}>${esc(c)}</option>`).join('');

    $('btcBtn').textContent = state.isBtc ? 'Thoát BTC' : 'Đăng nhập BTC';
    document.querySelectorAll('[data-btc-only]').forEach(el => el.classList.toggle('hidden', !state.isBtc));
    if (state.tab === 'setup' && !state.isBtc) state.tab = 'schedule';
    document.querySelectorAll('.tab-btn').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === state.tab)));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('hidden', p.id !== `tab-${state.tab}`));

    const d = opsData();
    const champ = Core.knockoutChampion(d.matches) || (d.config.format === 'rr' && d.groups[0] && Core.groupStageComplete(d.groups, d.matches)
        ? Core.computeStandings(d.groups[0], d.matches, entryMap(d.entries))[0]?.id : null);
    const cb = $('champBadge');
    cb.classList.toggle('hidden', !champ);
    if (champ) cb.textContent = `🏆 Vô địch: ${entryMap(d.entries)[champ]?.name || ''}`;

    if (state.ops === null) {
        $(`tab-${state.tab}`).innerHTML = loadingHtml();
        return;
    }
    const renderers = { schedule: renderSchedule, groups: renderGroups, bracket: renderBracket, entries: renderEntries, setup: renderSetup };
    $(`tab-${state.tab}`).innerHTML = renderers[state.tab](d);
    icons();
}

function loadingHtml() {
    return '<div class="py-10 text-center text-gray-500 text-sm">Đang tải dữ liệu…</div>';
}

function emptyHtml(title, desc = '') {
    return `<div class="py-10 px-6 text-center bg-white rounded-3xl border border-dashed border-gray-300">
        <div class="font-extrabold text-gray-800">${title}</div>
        ${desc ? `<p class="text-sm text-gray-500 mt-1 max-w-md mx-auto">${desc}</p>` : ''}
    </div>`;
}

function notReadyHtml() {
    return emptyHtml('Nội dung này chưa được BTC chia bảng / tạo lịch.',
        state.isBtc ? 'Vào tab <b>Thiết lập (BTC)</b> để nạp danh sách đăng ký và tạo lịch.' : 'Lịch thi đấu sẽ hiện ở đây ngay khi BTC tạo xong.');
}

// ---------------------------------------------------------------------
// Tab: Lịch & tỷ số
// ---------------------------------------------------------------------
function matchTitle(m, groups) {
    if (m.stage === 'group') {
        const g = groups.find(x => x.key === m.group);
        return `${g ? g.name : 'Bảng ' + m.group} · Lượt ${m.round}`;
    }
    return m.label || 'Loại trực tiếp';
}

function renderSchedule(d) {
    const playable = d.matches.filter(m => !m.bye);
    if (!playable.length) return notReadyHtml();
    const byE = entryMap(d.entries);
    const counts = {
        all: playable.length,
        live: playable.filter(m => m.status === 'live').length,
        pending: playable.filter(m => m.status === 'pending').length,
        done: playable.filter(m => m.status === 'done').length
    };
    const numbering = Object.fromEntries([...playable].sort((a, b) => a.order - b.order).map((m, i) => [m.id, i + 1]));
    const rank = { live: 0, pending: 1, done: 2 };
    const list = playable
        .filter(m => state.filter === 'all' || m.status === state.filter)
        .sort((a, b) => (rank[a.status] - rank[b.status]) || (a.order - b.order));
    const chip = (key, label) => `<button data-act="filter" data-f="${key}" class="px-3 py-1.5 rounded-full text-xs font-extrabold border ${state.filter === key ? 'bg-teal-700 text-white border-teal-700' : 'bg-white border-gray-200 text-gray-700'}">${label} (${counts[key]})</button>`;
    return `
        <div class="flex flex-wrap gap-2 mb-4">
            ${chip('all', 'Tất cả')}${chip('live', '🔴 Đang đánh')}${chip('pending', 'Chưa đánh')}${chip('done', 'Đã xong')}
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            ${list.map(m => matchCardHtml(m, d, byE, numbering[m.id])).join('') || '<div class="text-sm text-gray-500">Không có trận nào.</div>'}
        </div>`;
}

function teamLine(m, side, byE) {
    const id = m[side];
    const e = byE[id];
    const score = side === 'a' ? m.sa : m.sb;
    const won = Core.matchWinner(m) === id && id;
    const name = e ? esc(e.name) : '<span class="text-gray-400 italic">Chờ xác định</span>';
    const rating = e && e.rating ? `<span class="text-[11px] text-gray-400 font-semibold ml-1">${Number(e.rating).toFixed(2)}</span>` : '';
    const scoreHtml = state.isBtc && m.status === 'live'
        ? `<div class="flex items-center gap-1.5">
              <button data-act="score" data-id="${m.id}" data-side="${side}" data-delta="-1" class="score-btn bg-gray-100 text-gray-700">−</button>
              <input data-act="score-input" data-id="${m.id}" data-side="${side}" type="number" min="0" inputmode="numeric" value="${Number(score) || 0}" class="w-14 text-center text-2xl font-black rounded-xl border border-gray-200 py-1">
              <button data-act="score" data-id="${m.id}" data-side="${side}" data-delta="1" class="score-btn bg-teal-600 text-white">+</button>
           </div>`
        : `<div class="text-2xl font-black tabular-nums ${won ? 'text-teal-700' : 'text-gray-800'}">${m.status === 'pending' ? '–' : (Number(score) || 0)}</div>`;
    return `<div class="flex items-center justify-between gap-2 py-1.5">
        <div class="min-w-0 font-bold ${won ? 'text-teal-800' : ''}">${won ? '🏅 ' : ''}${name}${rating}</div>
        ${scoreHtml}
    </div>`;
}

function matchCardHtml(m, d, byE, no) {
    const statusPill = {
        live: '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[11px] font-black"><span class="live-dot w-1.5 h-1.5 rounded-full bg-rose-600"></span>ĐANG ĐÁNH</span>',
        pending: '<span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[11px] font-black">CHƯA ĐÁNH</span>',
        done: '<span class="px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 text-[11px] font-black">KẾT THÚC</span>'
    }[m.status] || '';
    const ready = m.a && m.b;
    let controls = '';
    if (state.isBtc) {
        const court = `<label class="text-xs font-bold text-gray-500 inline-flex items-center gap-1">Sân
            <input data-act="court" data-id="${m.id}" value="${esc(m.court || '')}" class="w-12 px-2 py-1 rounded-lg border border-gray-200 text-center font-bold"></label>`;
        let btns = '';
        if (m.status === 'pending' && ready) btns = `<button data-act="start" data-id="${m.id}" class="px-3 py-1.5 rounded-full bg-rose-600 text-white text-xs font-extrabold">▶ Bắt đầu</button>`;
        if (m.status === 'live') btns = `<button data-act="finish" data-id="${m.id}" class="px-3 py-1.5 rounded-full bg-teal-700 text-white text-xs font-extrabold">✔ Kết thúc trận</button>`;
        if (m.status === 'done') btns = `<button data-act="reopen" data-id="${m.id}" class="px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-extrabold">Sửa kết quả</button>`;
        controls = `<div class="flex flex-wrap items-center justify-between gap-2 pt-2 mt-2 border-t border-gray-100">${court}<div class="flex gap-2">${btns}</div></div>`;
    }
    const hint = state.isBtc && m.status === 'live' && Core.reachedTarget(m, d.config)
        ? '<div class="mt-1 text-xs font-bold text-teal-700">Đã đủ điểm kết thúc, bấm "Kết thúc trận" để chốt.</div>' : '';
    return `<article class="bg-white rounded-2xl border ${m.status === 'live' ? 'border-rose-300 shadow-md' : 'border-gray-200'} p-3.5">
        <div class="flex items-center justify-between gap-2 text-xs font-bold text-gray-500 mb-1">
            <span>Trận ${no} · ${esc(matchTitle(m, d.groups))}${m.court ? ` · Sân ${esc(m.court)}` : ''}</span>
            ${statusPill}
        </div>
        ${teamLine(m, 'a', byE)}
        ${teamLine(m, 'b', byE)}
        ${hint}
        ${controls}
    </article>`;
}

// ---------------------------------------------------------------------
// Tab: Bảng đấu
// ---------------------------------------------------------------------
function renderGroups(d) {
    if (d.config.format === 'ko') return emptyHtml('Nội dung này đấu loại trực tiếp, không có vòng bảng.', 'Xem tab Nhánh đấu.');
    if (!d.groups.length) return notReadyHtml();
    const byE = entryMap(d.entries);
    const advance = d.config.format === 'group_ko' ? d.config.advance : 1;
    return `<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">${d.groups.map(g => {
        const rows = Core.computeStandings(g, d.matches, byE);
        return `<div class="bg-white rounded-3xl border border-gray-200 overflow-hidden">
            <div class="px-4 py-3 bg-teal-50 font-display font-extrabold text-teal-900">${esc(g.name)}</div>
            <table class="w-full text-sm">
                <thead><tr class="text-xs text-gray-500 border-b border-gray-100">
                    <th class="py-2 pl-4 text-left">#</th><th class="text-left">Đội / cặp</th><th>Trận</th><th>T</th><th>B</th><th>HS</th><th class="pr-4">Điểm</th>
                </tr></thead>
                <tbody>${rows.map(r => `<tr class="border-b border-gray-50 ${r.rank <= advance ? 'bg-teal-50/60' : ''}">
                    <td class="py-2 pl-4 font-black ${r.rank <= advance ? 'text-teal-700' : 'text-gray-400'}">${r.rank}</td>
                    <td class="font-bold">${esc(r.name)}</td>
                    <td class="text-center">${r.played}</td><td class="text-center font-bold">${r.won}</td><td class="text-center">${r.lost}</td>
                    <td class="text-center">${r.diff > 0 ? '+' : ''}${r.diff}</td><td class="text-center pr-4 text-gray-500">${r.pf}-${r.pa}</td>
                </tr>`).join('')}</tbody>
            </table>
            ${d.config.format === 'group_ko' ? `<div class="px-4 py-2 text-[11px] text-gray-500">Tô xanh: ${advance} đội đầu bảng vào vòng loại trực tiếp. Xếp hạng theo số trận thắng, đối đầu, hiệu số, điểm ghi được.</div>` : ''}
        </div>`;
    }).join('')}</div>`;
}

// ---------------------------------------------------------------------
// Tab: Nhánh đấu
// ---------------------------------------------------------------------
function renderBracket(d) {
    const ko = d.matches.filter(m => m.stage === 'ko');
    if (!ko.length) {
        if (d.config.format === 'rr') return emptyHtml('Nội dung này đánh vòng tròn, không có nhánh loại trực tiếp.');
        return emptyHtml('Chưa có nhánh đấu.', d.config.format === 'group_ko' ? 'Nhánh loại trực tiếp được tạo sau khi vòng bảng kết thúc.' : '');
    }
    const byE = entryMap(d.entries);
    const rounds = [...new Set(ko.filter(m => m.id !== 'ko_3rd').map(m => m.round))].sort((a, b) => a - b);
    const box = (m) => {
        const row = (side) => {
            const id = m[side];
            const w = Core.matchWinner(m) === id && id;
            const sc = side === 'a' ? m.sa : m.sb;
            return `<div class="flex justify-between gap-2 px-2.5 py-1.5 ${w ? 'bg-teal-50 font-extrabold text-teal-900' : ''}">
                <span class="truncate">${id ? esc(byE[id]?.name || '?') : (m.bye ? '<span class="text-gray-300">—</span>' : '<span class="text-gray-400 italic">Chờ</span>')}</span>
                <span class="tabular-nums">${m.status === 'pending' || m.bye ? '' : (Number(sc) || 0)}</span>
            </div>`;
        };
        return `<div class="bg-white rounded-xl border ${m.status === 'live' ? 'border-rose-300' : 'border-gray-200'} text-sm overflow-hidden ${m.bye ? 'opacity-60' : ''}">
            ${row('a')}<div class="border-t border-gray-100"></div>${row('b')}
            ${m.status === 'live' ? '<div class="px-2.5 py-1 text-[10px] font-black text-rose-600">● ĐANG ĐÁNH</div>' : ''}
        </div>`;
    };
    const third = ko.find(m => m.id === 'ko_3rd');
    return `<div class="overflow-x-auto pb-3"><div class="flex gap-4">
        ${rounds.map(r => {
            const ms = ko.filter(m => m.round === r && m.id !== 'ko_3rd').sort((a, b) => a.slot - b.slot);
            return `<div class="bracket-col flex flex-col">
                <div class="text-xs font-black uppercase tracking-wider text-teal-800 mb-2">${esc(ms[0]?.label || '')}</div>
                <div class="flex flex-col justify-around flex-1 gap-3">${ms.map(box).join('')}</div>
            </div>`;
        }).join('')}
    </div></div>
    ${third ? `<div class="mt-4 max-w-xs"><div class="text-xs font-black uppercase tracking-wider text-gray-600 mb-2">Tranh hạng 3</div>${box(third)}</div>` : ''}`;
}

// ---------------------------------------------------------------------
// Tab: Đội / cặp
// ---------------------------------------------------------------------
function renderEntries(d) {
    const regs = registrationsForCat();
    const list = d.entries.length ? d.entries : regs;
    if (!list.length) return emptyHtml('Chưa có VĐV / cặp nào đăng ký nội dung này.');
    const groupOf = {};
    d.groups.forEach(g => g.entryIds.forEach(id => { groupOf[id] = g.name; }));
    return `<div class="bg-white rounded-3xl border border-gray-200 overflow-hidden">
        <div class="px-4 py-3 text-sm font-bold text-gray-600">${list.length} đội / cặp ${d.entries.length ? 'thi đấu' : 'đã đăng ký (BTC chưa chốt danh sách)'} · xếp theo tổng điểm trình</div>
        <table class="w-full text-sm">
            <thead><tr class="text-xs text-gray-500 border-y border-gray-100"><th class="py-2 pl-4 text-left">#</th><th class="text-left">Đội / cặp</th><th>Điểm trình</th><th class="pr-4">Bảng</th></tr></thead>
            <tbody>${Core.sortByRating(list).map((e, i) => `<tr class="border-b border-gray-50">
                <td class="py-2 pl-4 text-gray-400 font-bold">${i + 1}</td>
                <td class="font-bold">${esc(e.name)}${e.club ? `<div class="text-[11px] text-gray-400 font-semibold">${esc(e.club)}</div>` : ''}</td>
                <td class="text-center tabular-nums">${e.rating ? Number(e.rating).toFixed(2) : '—'}</td>
                <td class="text-center pr-4">${esc(groupOf[e.id] || '—')}</td>
            </tr>`).join('')}</tbody>
        </table>
    </div>`;
}

// ---------------------------------------------------------------------
// Tab: Thiết lập (BTC)
// ---------------------------------------------------------------------
function renderSetup(d) {
    const c = d.config;
    const regs = registrationsForCat();
    const hasMatches = d.matches.length > 0;
    const anyPlayed = d.matches.some(m => !m.bye && m.status !== 'pending');
    const groupDone = Core.groupStageComplete(d.groups, d.matches);
    const hasKo = d.matches.some(m => m.stage === 'ko');
    const field = (label, inner) => `<label class="block"><span class="text-xs font-bold text-gray-600">${label}</span>${inner}</label>`;
    const inputCls = 'mt-1 w-full px-3 py-2 rounded-xl border border-gray-300 font-bold';

    const groupsEditor = (c.format !== 'ko' && d.groups.length) ? (() => {
        const draft = state.draftGroups || d.groups;
        const byE = entryMap(d.entries);
        const groupOf = {};
        draft.forEach(g => g.entryIds.forEach(id => { groupOf[id] = g.key; }));
        return `<div class="bg-white rounded-3xl border border-gray-200 p-4 space-y-3">
            <div class="font-display font-extrabold">3. Chỉnh chia bảng (tùy chọn)</div>
            <p class="text-xs text-gray-500">Đổi bảng cho từng đội rồi bấm "Áp dụng". Lịch vòng bảng sẽ được tạo lại, nên chỉ làm khi chưa trận nào bắt đầu.</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                ${Core.sortByRating(d.entries).map(e => `<div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-gray-50">
                    <span class="text-sm font-bold truncate">${esc(e.name)} <span class="text-gray-400 text-xs">${Number(e.rating || 0).toFixed(2)}</span></span>
                    <select data-act="move-group" data-id="${e.id}" ${anyPlayed ? 'disabled' : ''} class="px-2 py-1 rounded-lg border border-gray-300 text-sm font-bold">
                        ${draft.map(g => `<option value="${g.key}" ${groupOf[e.id] === g.key ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}
                    </select>
                </div>`).join('')}
            </div>
            <button data-act="apply-groups" ${anyPlayed || !state.draftGroups ? 'disabled' : ''} class="px-4 py-2 rounded-xl bg-teal-700 disabled:opacity-40 text-white text-sm font-extrabold">Áp dụng chia bảng & tạo lại lịch</button>
        </div>`;
    })() : '';

    return `<div class="space-y-4">
        <div class="bg-white rounded-3xl border border-gray-200 p-4 space-y-3">
            <div class="font-display font-extrabold">1. Thể thức · ${esc(state.catName)}</div>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
                ${field('Thể thức', `<select id="cfgFormat" class="${inputCls}">${Object.entries(Core.FORMATS).map(([k, v]) => `<option value="${k}" ${c.format === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`)}
                ${field('Số bảng', `<input id="cfgGroups" type="number" min="1" max="16" value="${c.groupCount}" class="${inputCls}">`)}
                ${field('Số đội vào vòng trong / bảng', `<input id="cfgAdvance" type="number" min="1" max="8" value="${c.advance}" class="${inputCls}">`)}
                ${field('Điểm kết thúc trận', `<input id="cfgPoints" type="number" min="1" max="99" value="${c.pointsToWin}" class="${inputCls}">`)}
                ${field('Số sân', `<input id="cfgCourts" type="number" min="1" max="30" value="${c.courts}" class="${inputCls}">`)}
                <div class="flex flex-col justify-end gap-1.5 text-sm font-bold">
                    <label class="inline-flex items-center gap-2"><input id="cfgWinBy2" type="checkbox" ${c.winBy2 ? 'checked' : ''}> Thắng cách 2 điểm</label>
                    <label class="inline-flex items-center gap-2"><input id="cfgThird" type="checkbox" ${c.thirdPlace ? 'checked' : ''}> Có trận tranh hạng 3</label>
                </div>
            </div>
            <button data-act="save-config" class="px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-extrabold">Lưu thể thức</button>
        </div>

        <div class="bg-white rounded-3xl border border-gray-200 p-4 space-y-3">
            <div class="font-display font-extrabold">2. Danh sách thi đấu & tạo lịch</div>
            <p class="text-sm text-gray-600">Hub có <b>${regs.length}</b> đăng ký cho nội dung này. Danh sách thi đấu hiện có <b>${d.entries.length}</b> đội / cặp.
                Bảng được chia "rắn" theo tổng điểm trình để các bảng cân sức.</p>
            <div class="flex flex-wrap gap-2">
                <button data-act="generate" class="px-4 py-2 rounded-xl bg-teal-700 text-white text-sm font-extrabold">
                    ${hasMatches ? 'Tạo lại từ đầu' : (c.format === 'ko' ? 'Nạp đăng ký & tạo nhánh đấu' : 'Nạp đăng ký & tạo bảng + lịch')}
                </button>
                ${c.format === 'group_ko' && d.groups.length ? `<button data-act="build-ko" ${groupDone ? '' : 'disabled'} class="px-4 py-2 rounded-xl bg-amber-500 disabled:opacity-40 text-white text-sm font-extrabold">
                    ${hasKo ? 'Tạo lại nhánh từ kết quả vòng bảng' : 'Tạo nhánh loại trực tiếp'}</button>` : ''}
                <button data-act="auto-courts" ${hasMatches ? '' : 'disabled'} class="px-4 py-2 rounded-xl border border-gray-300 disabled:opacity-40 text-sm font-extrabold">Tự xếp sân cho trận chưa có sân</button>
            </div>
            ${c.format === 'group_ko' && d.groups.length && !groupDone ? '<p class="text-xs text-gray-500">Nút tạo nhánh sẽ bật khi tất cả trận vòng bảng đã kết thúc.</p>' : ''}
        </div>

        ${groupsEditor}

        <div class="bg-white rounded-3xl border border-rose-200 p-4 space-y-2">
            <div class="font-display font-extrabold text-rose-700">Xóa dữ liệu điều hành</div>
            <p class="text-xs text-gray-500">Chỉ xóa bảng, lịch và tỷ số của nội dung "${esc(state.catName)}". Danh sách đăng ký trên hub không bị ảnh hưởng.</p>
            <button data-act="reset" class="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-extrabold">Xóa dữ liệu nội dung này</button>
        </div>

        <div class="text-xs text-gray-500">Link cho khán giả xem lịch & tỷ số trực tiếp:
            <a class="font-bold text-teal-700 underline break-all" href="${esc(publicLink())}" target="_blank" rel="noopener">${esc(publicLink())}</a>
        </div>
    </div>`;
}

function publicLink() {
    const u = new URL(location.href);
    u.search = '';
    u.searchParams.set('giai', EVENT_ID);
    u.searchParams.set('nd', state.catKey);
    if (DEMO) u.searchParams.set('demo', '1');
    return u.toString();
}

// ---------------------------------------------------------------------
// Hành động
// ---------------------------------------------------------------------
function matchesToObject(list) {
    return Object.fromEntries(list.map(m => [m.id, m]));
}

function readConfigForm() {
    return Core.normalizeConfig({
        format: $('cfgFormat')?.value,
        groupCount: $('cfgGroups')?.value,
        advance: $('cfgAdvance')?.value,
        pointsToWin: $('cfgPoints')?.value,
        courts: $('cfgCourts')?.value,
        winBy2: $('cfgWinBy2')?.checked,
        thirdPlace: $('cfgThird')?.checked
    });
}

function buildSchedule(cfg, entries) {
    let groups = [];
    let matches = [];
    if (cfg.format === 'ko') {
        matches = Core.buildKnockout(Core.sortByRating(entries).map(e => e.id), { thirdPlace: cfg.thirdPlace });
    } else {
        groups = Core.seedGroups(entries, cfg.format === 'rr' ? 1 : cfg.groupCount);
        if (cfg.format === 'rr') groups[0].name = 'Vòng tròn';
        matches = Core.buildGroupMatches(groups);
    }
    Core.assignCourts(matches, cfg.courts);
    return { groups, matches };
}

async function onAction(e) {
    const el = e.target.closest('[data-act]');
    if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
    const act = el.dataset.act;
    if (act === 'filter') { state.filter = el.dataset.f; renderAll(); return; }
    if (!state.isBtc) return;
    const d = opsData();
    const byId = matchesToObject(d.matches.map(m => ({ ...m })));
    const m = byId[el.dataset.id];
    const base = opsPath();

    if (act === 'save-config') {
        await save({ [`${base}/config`]: readConfigForm(), [`${base}/updatedAt`]: Date.now() }, 'Đã lưu thể thức');
    }

    if (act === 'generate') {
        const cfg = readConfigForm();
        const entries = registrationsForCat();
        if (entries.length < 2) { toast('Cần ít nhất 2 đội / cặp đăng ký.'); return; }
        if (d.matches.length && !confirm('Tạo lại sẽ xóa toàn bộ bảng, lịch và tỷ số hiện tại của nội dung này. Tiếp tục?')) return;
        const { groups, matches } = buildSchedule(cfg, entries);
        state.draftGroups = null;
        await save({
            [base]: { config: cfg, entries: Object.fromEntries(entries.map(x => [x.id, x])), groups, matches: matchesToObject(matches), updatedAt: Date.now() }
        }, `Đã tạo ${matches.filter(x => !x.bye).length} trận cho ${entries.length} đội / cặp`);
    }

    if (act === 'build-ko') {
        if (d.matches.some(x => x.stage === 'ko' && x.status !== 'pending' && !x.bye) && !confirm('Nhánh đấu đã có trận được đánh. Tạo lại sẽ xóa kết quả nhánh. Tiếp tục?')) return;
        const byE = entryMap(d.entries);
        const q = Core.qualifiersFromGroups(d.groups, d.matches, byE, d.config.advance);
        const groupOf = Object.fromEntries(q.map(r => [r.id, r.group]));
        const ko = Core.buildKnockout(q.map(r => r.id), { groupOf, thirdPlace: d.config.thirdPlace });
        Core.assignCourts(ko, d.config.courts);
        const updates = {};
        d.matches.filter(x => x.stage === 'ko').forEach(x => { updates[`${base}/matches/${x.id}`] = null; });
        ko.forEach(x => { updates[`${base}/matches/${x.id}`] = x; });
        updates[`${base}/updatedAt`] = Date.now();
        await save(updates, `Đã tạo nhánh đấu cho ${q.length} đội / cặp`);
        state.tab = 'bracket';
        renderAll();
    }

    if (act === 'auto-courts') {
        const copy = d.matches.map(x => ({ ...x }));
        const pending = copy.filter(x => x.status === 'pending');
        Core.assignCourts(pending, d.config.courts);
        const updates = {};
        pending.forEach(x => { updates[`${base}/matches/${x.id}/court`] = x.court; });
        await save(updates, 'Đã xếp sân');
    }

    if (act === 'apply-groups' && state.draftGroups) {
        const groups = state.draftGroups.filter(g => g.entryIds.length);
        const matches = Core.buildGroupMatches(groups);
        Core.assignCourts(matches, d.config.courts);
        const updates = { [`${base}/groups`]: groups, [`${base}/matches`]: matchesToObject(matches), [`${base}/updatedAt`]: Date.now() };
        state.draftGroups = null;
        await save(updates, 'Đã áp dụng chia bảng mới');
    }

    if (act === 'reset') {
        if (!confirm(`Xóa toàn bộ bảng, lịch và tỷ số của "${state.catName}"?`)) return;
        await save({ [base]: null }, 'Đã xóa dữ liệu điều hành');
    }

    if (!m) return;

    if (act === 'start') {
        await save({ [`${base}/matches/${m.id}/status`]: 'live', [`${base}/matches/${m.id}/startedAt`]: Date.now() });
    }

    if (act === 'score') {
        const key = el.dataset.side === 'a' ? 'sa' : 'sb';
        const next = Math.max(0, (Number(m[key]) || 0) + Number(el.dataset.delta));
        await save({ [`${base}/matches/${m.id}/${key}`]: next });
    }

    if (act === 'finish') {
        if (Number(m.sa) === Number(m.sb)) { toast('Tỷ số đang hòa, chưa thể kết thúc trận.'); return; }
        if (!Core.reachedTarget(m, d.config) && !confirm(`Tỷ số ${m.sa}-${m.sb} chưa đạt điểm kết thúc (${d.config.pointsToWin}). Vẫn chốt kết quả?`)) return;
        m.status = 'done';
        const updates = {
            [`${base}/matches/${m.id}/status`]: 'done',
            [`${base}/matches/${m.id}/finishedAt`]: Date.now(),
            [`${base}/updatedAt`]: Date.now()
        };
        Core.propagate(byId, m).forEach(nm => {
            updates[`${base}/matches/${nm.id}/a`] = nm.a || null;
            updates[`${base}/matches/${nm.id}/b`] = nm.b || null;
        });
        await save(updates, 'Đã chốt kết quả');
    }

    if (act === 'reopen') {
        const blocked = [m.next, m.loserTo].filter(Boolean).map(t => byId[t.id]).find(nm => nm && nm.status !== 'pending');
        if (blocked) { toast(`Trận sau (${blocked.label || blocked.id}) đã bắt đầu, không thể sửa trận này.`); return; }
        const updates = { [`${base}/matches/${m.id}/status`]: 'live' };
        [m.next, m.loserTo].filter(Boolean).forEach(t => { updates[`${base}/matches/${t.id}/${t.side}`] = null; });
        await save(updates, 'Đã mở lại trận để sửa tỷ số');
    }
}

async function onChange(e) {
    const el = e.target;
    const act = el.dataset?.act;
    if (!act || !state.isBtc) return;
    const base = opsPath();
    if (act === 'court') {
        await save({ [`${base}/matches/${el.dataset.id}/court`]: el.value.trim() });
    }
    if (act === 'score-input') {
        const key = el.dataset.side === 'a' ? 'sa' : 'sb';
        await save({ [`${base}/matches/${el.dataset.id}/${key}`]: Math.max(0, parseInt(el.value, 10) || 0) });
    }
    if (act === 'move-group') {
        const d = opsData();
        const draft = (state.draftGroups || d.groups).map(g => ({ ...g, entryIds: g.entryIds.filter(id => id !== el.dataset.id) }));
        const target = draft.find(g => g.key === el.value);
        if (target) target.entryIds.push(el.dataset.id);
        state.draftGroups = draft;
        renderAll();
    }
}

init();
