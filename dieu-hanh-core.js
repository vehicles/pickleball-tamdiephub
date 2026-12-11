// =====================================================================
// LÕI ĐIỀU HÀNH GIẢI (không phụ thuộc giao diện / Firebase)
// Chia bảng theo điểm trình, lịch vòng tròn, xếp hạng bảng, nhánh loại trực tiếp.
// =====================================================================

export const FORMATS = {
    group_ko: 'Vòng bảng + loại trực tiếp',
    rr: 'Vòng tròn 1 lượt (một bảng)',
    ko: 'Loại trực tiếp'
};

export const DEFAULT_CONFIG = {
    format: 'group_ko',
    groupCount: 2,
    advance: 2,          // số đội/cặp mỗi bảng vào vòng loại trực tiếp
    pointsToWin: 11,     // điểm kết thúc 1 trận (1 game)
    winBy2: true,
    courts: 2,
    thirdPlace: false
};

const GROUP_NAMES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function toList(raw) {
    if (Array.isArray(raw)) return raw.filter(Boolean);
    if (raw && typeof raw === 'object') return Object.values(raw).filter(Boolean);
    return [];
}

export function slugKey(text) {
    return String(text || '')
        .toLowerCase()
        .replace(/đ/g, 'd')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40) || 'chung';
}

export function normalizeConfig(cfg) {
    const c = { ...DEFAULT_CONFIG, ...(cfg || {}) };
    if (!FORMATS[c.format]) c.format = DEFAULT_CONFIG.format;
    c.groupCount = clampInt(c.groupCount, 1, 16, DEFAULT_CONFIG.groupCount);
    c.advance = clampInt(c.advance, 1, 8, DEFAULT_CONFIG.advance);
    c.pointsToWin = clampInt(c.pointsToWin, 1, 99, DEFAULT_CONFIG.pointsToWin);
    c.courts = clampInt(c.courts, 1, 30, DEFAULT_CONFIG.courts);
    c.winBy2 = c.winBy2 !== false;
    c.thirdPlace = Boolean(c.thirdPlace);
    return c;
}

function clampInt(v, min, max, fallback) {
    const n = parseInt(v, 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

function num(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(String(v).replace(',', '.'));
    return Number.isFinite(n) ? n : null;
}

// Đăng ký trên hub → danh sách đội/cặp thi đấu.
// findPlayerScore(name) dùng để bù điểm trình khi đăng ký thiếu điểm.
export function buildEntriesFromRegistrations(registrations, category, findPlayerScore = () => null) {
    return toList(registrations)
        .filter(r => r && r.id && (!category || category === 'ALL' || r.category === category))
        .map((r) => {
            const p1 = String(r.name || '').trim();
            let p2 = String(r.partnerName || '').trim();
            if (!p2) {
                const raw = String(r.partner || '').trim();
                if (raw && raw !== 'Chưa khai báo partner' && raw !== '—') p2 = raw.replace(/\s*[\(\[]\s*\d+(?:[.,]\d+)?\s*[\)\]]\s*$/, '').trim();
            }
            const s1 = num(r.score) ?? num(findPlayerScore(p1));
            const s2 = p2 ? (num(r.partnerScore) ?? num(findPlayerScore(p2))) : null;
            const rating = Number(((s1 || 0) + (s2 || 0)).toFixed(2));
            return {
                id: 'e_' + String(r.id).replace(/[^a-zA-Z0-9_]/g, ''),
                regId: r.id,
                name: p2 ? `${p1} & ${p2}` : p1,
                p1, p2,
                s1, s2,
                rating,
                club: r.club || ''
            };
        })
        .filter(e => e.p1);
}

export function sortByRating(entries) {
    return [...entries].sort((a, b) => (b.rating || 0) - (a.rating || 0) || String(a.name).localeCompare(String(b.name), 'vi'));
}

// Chia bảng kiểu "rắn" theo điểm trình: bảng nào cũng có hạt giống mạnh và yếu.
export function seedGroups(entries, groupCount) {
    const n = Math.max(1, Math.min(groupCount, entries.length || 1));
    const groups = Array.from({ length: n }, (_, i) => ({ key: GROUP_NAMES[i] || `G${i + 1}`, name: `Bảng ${GROUP_NAMES[i] || i + 1}`, entryIds: [] }));
    sortByRating(entries).forEach((e, i) => {
        const row = Math.floor(i / n);
        const col = i % n;
        const gi = row % 2 === 0 ? col : n - 1 - col;
        groups[gi].entryIds.push(e.id);
    });
    return groups;
}

// Lịch vòng tròn theo phương pháp xoay vòng: mỗi lượt không ai đánh 2 trận.
export function roundRobinRounds(ids) {
    const list = [...ids];
    if (list.length < 2) return [];
    if (list.length % 2 === 1) list.push(null);
    const n = list.length;
    const rounds = [];
    let arr = list;
    for (let r = 0; r < n - 1; r++) {
        const pairs = [];
        for (let i = 0; i < n / 2; i++) {
            const a = arr[i];
            const b = arr[n - 1 - i];
            if (a !== null && b !== null) pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
        }
        rounds.push(pairs);
        arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
    }
    return rounds;
}

export function buildGroupMatches(groups) {
    const matches = [];
    // Xen kẽ trận các bảng theo lượt để các bảng chạy song song.
    const perGroup = groups.map(g => roundRobinRounds(g.entryIds));
    const maxRounds = Math.max(0, ...perGroup.map(r => r.length));
    let order = 0;
    for (let r = 0; r < maxRounds; r++) {
        groups.forEach((g, gi) => {
            (perGroup[gi][r] || []).forEach(([a, b], k) => {
                matches.push({
                    id: `g${g.key}_r${r + 1}_${k + 1}`,
                    stage: 'group',
                    group: g.key,
                    round: r + 1,
                    a, b,
                    sa: 0, sb: 0,
                    status: 'pending',
                    court: '',
                    order: ++order
                });
            });
        });
    }
    return matches;
}

export function isDone(m) {
    return m && m.status === 'done';
}

export function matchWinner(m) {
    if (!isDone(m)) return null;
    if (m.walkover === 'a') return m.a;
    if (m.walkover === 'b') return m.b;
    if (Number(m.sa) === Number(m.sb)) return null;
    return Number(m.sa) > Number(m.sb) ? m.a : m.b;
}

export function matchLoser(m) {
    const w = matchWinner(m);
    if (!w) return null;
    return w === m.a ? m.b : m.a;
}

// Trận đã đạt điểm kết thúc chưa (để gợi ý trọng tài bấm "Kết thúc").
export function reachedTarget(m, cfg) {
    const c = normalizeConfig(cfg);
    const a = Number(m.sa) || 0;
    const b = Number(m.sb) || 0;
    const hi = Math.max(a, b);
    if (hi < c.pointsToWin) return false;
    return c.winBy2 ? Math.abs(a - b) >= 2 : a !== b;
}

// Bảng xếp hạng: Thắng → hiệu số trận đối đầu (khi 2 đội bằng nhau) → hiệu số điểm → điểm ghi được.
export function computeStandings(group, matches, entriesById = {}) {
    const rows = {};
    group.entryIds.forEach(id => {
        rows[id] = { id, name: entriesById[id]?.name || id, rating: entriesById[id]?.rating || 0, played: 0, won: 0, lost: 0, pf: 0, pa: 0, diff: 0 };
    });
    const gm = toList(matches).filter(m => m.stage === 'group' && m.group === group.key && isDone(m));
    gm.forEach(m => {
        const ra = rows[m.a];
        const rb = rows[m.b];
        if (!ra || !rb) return;
        const sa = Number(m.sa) || 0;
        const sb = Number(m.sb) || 0;
        ra.played++; rb.played++;
        ra.pf += sa; ra.pa += sb;
        rb.pf += sb; rb.pa += sa;
        const w = matchWinner(m);
        if (w === m.a) { ra.won++; rb.lost++; } else if (w === m.b) { rb.won++; ra.lost++; }
    });
    const list = Object.values(rows).map(r => ({ ...r, diff: r.pf - r.pa }));
    const h2h = (x, y) => {
        const m = gm.find(mm => (mm.a === x.id && mm.b === y.id) || (mm.a === y.id && mm.b === x.id));
        const w = m ? matchWinner(m) : null;
        if (w === x.id) return -1;
        if (w === y.id) return 1;
        return 0;
    };
    list.sort((x, y) => (y.won - x.won)
        || (countTiedOnWins(list, x) === 2 ? h2h(x, y) : 0)
        || (y.diff - x.diff)
        || (y.pf - x.pf)
        || (y.rating - x.rating)
        || String(x.name).localeCompare(String(y.name), 'vi'));
    list.forEach((r, i) => { r.rank = i + 1; });
    return list;
}

function countTiedOnWins(list, row) {
    return list.filter(r => r.won === row.won).length;
}

export function groupStageComplete(groups, matches) {
    const gm = toList(matches).filter(m => m.stage === 'group');
    return gm.length > 0 && gm.every(isDone) && groups.length > 0;
}

// Thứ tự hạt giống chuẩn cho nhánh kích thước size (1 gặp size, 2 gặp size-1 ...).
export function bracketSeedOrder(size) {
    let order = [1];
    while (order.length < size) {
        const n = order.length * 2;
        order = order.flatMap(s => [s, n + 1 - s]);
    }
    return order;
}

export function nextPow2(n) {
    let p = 1;
    while (p < n) p *= 2;
    return p;
}

export function roundLabel(teamsInRound) {
    if (teamsInRound === 2) return 'Chung kết';
    if (teamsInRound === 4) return 'Bán kết';
    if (teamsInRound === 8) return 'Tứ kết';
    return `Vòng 1/${teamsInRound / 2}`;
}

// Hạt giống từ vòng bảng: tất cả nhất bảng trước, rồi nhì bảng... (cùng hạng xếp theo thành tích).
export function qualifiersFromGroups(groups, matches, entriesById, advance) {
    const tables = groups.map(g => computeStandings(g, matches, entriesById));
    const seeds = [];
    for (let pos = 0; pos < advance; pos++) {
        const tier = tables.map((t, gi) => t[pos] ? { ...t[pos], group: groups[gi].key } : null).filter(Boolean);
        tier.sort((x, y) => (y.won - x.won) || (y.diff - x.diff) || (y.pf - x.pf));
        seeds.push(...tier);
    }
    return seeds;
}

// Nhánh loại trực tiếp. seeds: danh sách id theo thứ tự hạt giống (mạnh → yếu).
// Tránh để 2 đội cùng bảng gặp nhau ngay trận đầu khi có thể.
export function buildKnockout(seedIds, opts = {}) {
    const ids = seedIds.filter(Boolean);
    if (ids.length < 2) return [];
    const size = nextPow2(ids.length);
    const order = bracketSeedOrder(size);
    const slots = order.map(s => ids[s - 1] || null);

    if (opts.groupOf) separateSameGroup(slots, opts.groupOf);

    const matches = [];
    const rounds = Math.log2(size);
    let order2 = 1000;
    for (let r = 1; r <= rounds; r++) {
        const count = size / Math.pow(2, r);
        const teams = count * 2;
        for (let i = 0; i < count; i++) {
            const m = {
                id: `ko_r${r}_${i + 1}`,
                stage: 'ko',
                round: r,
                slot: i + 1,
                label: roundLabel(teams),
                a: r === 1 ? slots[i * 2] : null,
                b: r === 1 ? slots[i * 2 + 1] : null,
                sa: 0, sb: 0,
                status: 'pending',
                court: '',
                order: ++order2
            };
            if (r < rounds) m.next = { id: `ko_r${r + 1}_${Math.floor(i / 2) + 1}`, side: i % 2 === 0 ? 'a' : 'b' };
            matches.push(m);
        }
    }
    if (opts.thirdPlace && rounds >= 2) {
        matches.push({ id: 'ko_3rd', stage: 'ko', round: rounds, slot: 2, label: 'Tranh hạng 3', a: null, b: null, sa: 0, sb: 0, status: 'pending', court: '', order: ++order2 });
        matches.filter(m => m.round === rounds - 1).forEach((m, i) => { m.loserTo = { id: 'ko_3rd', side: i % 2 === 0 ? 'a' : 'b' }; });
    }
    // Bye: đội gặp ô trống được đi thẳng.
    const byId = Object.fromEntries(matches.map(m => [m.id, m]));
    matches.filter(m => m.round === 1).forEach(m => {
        if ((m.a && !m.b) || (!m.a && m.b)) {
            m.status = 'done';
            m.bye = true;
            m.walkover = m.a ? 'a' : 'b';
            propagate(byId, m);
        }
    });
    return matches;
}

function separateSameGroup(slots, groupOf) {
    for (let i = 0; i < slots.length; i += 2) {
        const a = slots[i];
        const b = slots[i + 1];
        if (!a || !b || groupOf[a] !== groupOf[b]) continue;
        // Tìm cặp khác cùng nửa nhánh để đổi đội ở vị trí b.
        for (let j = 0; j < slots.length; j += 2) {
            if (j === i) continue;
            const c = slots[j];
            const d = slots[j + 1];
            if (!d) continue;
            if (groupOf[d] !== groupOf[a] && groupOf[b] !== groupOf[c]) {
                slots[i + 1] = d;
                slots[j + 1] = b;
                break;
            }
        }
    }
}

// Đẩy đội thắng (và thua, nếu có trận tranh hạng 3) sang trận kế tiếp.
// Trả về danh sách trận đã thay đổi.
export function propagate(byId, m) {
    const changed = [];
    const w = matchWinner(m);
    const l = matchLoser(m);
    if (m.next && byId[m.next.id]) {
        const nm = byId[m.next.id];
        if (nm[m.next.side] !== w) {
            nm[m.next.side] = w;
            changed.push(nm);
        }
    }
    if (m.loserTo && byId[m.loserTo.id] && !m.bye) {
        const lm = byId[m.loserTo.id];
        if (lm[m.loserTo.side] !== l) {
            lm[m.loserTo.side] = l;
            changed.push(lm);
        }
    }
    return changed;
}

// Gán sân lần lượt cho các trận chưa có sân, theo thứ tự thi đấu.
export function assignCourts(matches, courts) {
    let i = 0;
    toList(matches)
        .filter(m => !m.bye)
        .sort((a, b) => a.order - b.order)
        .forEach(m => {
            if (!m.court) m.court = String((i % courts) + 1);
            i++;
        });
    return matches;
}

export function knockoutChampion(matches) {
    const ko = toList(matches).filter(m => m.stage === 'ko' && m.id !== 'ko_3rd');
    if (!ko.length) return null;
    const maxRound = Math.max(...ko.map(m => m.round));
    const final = ko.find(m => m.round === maxRound);
    return final ? matchWinner(final) : null;
}
