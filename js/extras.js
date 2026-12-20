// ==================== ЛИЦЕНЗИИ STEAM: КЛЮЧИ И ПОЛУЧЕННЫЕ ПОДАРКИ (БЕЗ БЕСПЛАТНЫХ) ====================

function classifyLicenseCategory(methodRaw, fallback = 'key') {
    const m = String(methodRaw || '').toLowerCase();
    if (/бесплатн|complimentary|\bfree\b/.test(m)) return 'free';
    if (/розница|retail|cd[\s-]?key|ключ/.test(m)) return 'key';
    if (/подарок|гостев|gift|guest\s*pass|received/.test(m)) return 'received_gift';
    if (/магазин\s*steam|steam\s*store/.test(m)) return 'store';
    if (['key', 'received_gift', 'store', 'other'].includes(fallback)) return fallback;
    return 'other';
}

function makeExtraRecord(raw, fallbackCategory = 'key') {
    if (!raw) return null;
    if (typeof raw === 'string') {
        const clean = decodeEntities(raw);
        if (!clean) return null;
        return {
            id: `ex_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            category: ['key', 'received_gift', 'store', 'other'].includes(fallbackCategory) ? fallbackCategory : 'key',
            name: clean,
            date: '',
            year: '??',
            monthKey: '00',
            sortKey: 0,
            acquisition: '',
            sender: '',
            package_id: null,
            is_dlc: typeof isHeuristicDlcName === 'function' ? isHeuristicDlcName(clean) : false,
            source: 'manual',
            note: ''
        };
    }

    const name = decodeEntities(raw.name || raw.title || raw.game || raw.item || '');
    if (!name) return null;

    const acq = decodeEntities(raw.acquisition || raw.method || raw.type_label || raw.source_label || '');
    let cat = raw.category;
    if (cat === 'free' || /бесплатн|complimentary|\bfree\b/i.test(acq)) {
        return null; // Бесплатные игры полностью исключаются из статистики и экспорта
    }
    if (!['key', 'received_gift', 'store', 'other'].includes(cat)) {
        cat = classifyLicenseCategory(`${acq} ${raw.type || ''} ${raw.note || ''}`, fallbackCategory);
        if (cat === 'free') return null;
    }

    const dateStr = decodeEntities(raw.date || raw.activated_at || raw.received_at || '');
    const dp = parseSteamDate(dateStr);

    return {
        id: raw.id || `ex_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        category: cat,
        name,
        date: dateStr,
        year: raw.year && /^\d{4}$/.test(String(raw.year)) ? String(raw.year) : dp.year,
        monthKey: raw.monthKey && /^\d{2}$/.test(String(raw.monthKey)) ? String(raw.monthKey) : dp.monthKey,
        sortKey: Number.isFinite(raw.sortKey) ? raw.sortKey : dp.sortKey,
        acquisition: acq,
        sender: decodeEntities(raw.sender || raw.from || raw.giver || ''),
        package_id: Number.isFinite(raw.package_id) ? raw.package_id : null,
        is_dlc: typeof raw.is_dlc === 'boolean' ? raw.is_dlc : (typeof isHeuristicDlcName === 'function' ? isHeuristicDlcName(name) : false),
        source: decodeEntities(raw.source || 'import'),
        note: decodeEntities(raw.note || '')
    };
}

function getExtraDedupKey(rec) {
    return `${rec.category}|${(rec.name || '').toLowerCase()}|${(rec.date || '').toLowerCase()}`;
}

function makeEmptyExtrasBucket() {
    return { keys: [], receivedGifts: [], store: [], other: [] };
}

function pushExtraToBucket(bucket, rec, seenMap) {
    if (!rec || rec.category === 'free') return;
    const targetArr = rec.category === 'received_gift'
        ? bucket.receivedGifts
        : (rec.category === 'store'
            ? bucket.store
            : (rec.category === 'other' ? bucket.other : bucket.keys));
    if (seenMap) {
        const k = getExtraDedupKey(rec);
        if (seenMap.has(k)) return;
        seenMap.add(k);
    }
    targetArr.push(rec);
}

function normalizeExtrasPayload(payload) {
    const out = makeEmptyExtrasBucket();
    if (!payload || typeof payload !== 'object') return out;
    const seen = new Set();

    const feed = (arr, fbCat) => {
        if (!Array.isArray(arr)) return;
        arr.forEach(x => pushExtraToBucket(out, makeExtraRecord(x, fbCat), seen));
    };

    feed(payload.keys, 'key');
    feed(payload.activated_keys, 'key');
    feed(payload.receivedGifts, 'received_gift');
    feed(payload.received_gifts, 'received_gift');
    feed(payload.gifts_received, 'received_gift');
    feed(payload.store, 'store');
    feed(payload.other, 'other');
    feed(payload.all_licenses, 'auto');
    feed(payload.licenses, 'auto');
    feed(payload.items, 'auto');

    return out;
}

function parseExtrasInput(rawInput, categoryMode = 'auto') {
    const text = String(rawInput || '').replace(/^\uFEFF/, '').trim();
    const out = makeEmptyExtrasBucket();
    if (!text) return out;
    const seen = new Set();

    const addParsed = (rec) => {
        if (!rec || rec.category === 'free') return;
        if (categoryMode === 'key') rec.category = 'key';
        else if (categoryMode === 'received_gift') rec.category = 'received_gift';
        pushExtraToBucket(out, rec, seen);
    };

    if ((text.startsWith('{') && text.endsWith('}')) || (text.startsWith('[') && text.endsWith(']'))) {
        try {
            const parsed = JSON.parse(text);
            if (Array.isArray(parsed)) {
                parsed.forEach(item => addParsed(makeExtraRecord(item, categoryMode === 'auto' ? 'auto' : categoryMode)));
                return out;
            }
            if (parsed && typeof parsed === 'object') {
                const norm = normalizeExtrasPayload(parsed);
                [...norm.keys, ...norm.receivedGifts, ...norm.store, ...norm.other].forEach(addParsed);
                if (getBucketTotalCount(out) > 0) return out;
            }
        } catch (e) {}
    }

    if (/<(?:tr|table|td)\b/i.test(text)) {
        try {
            const doc = new DOMParser().parseFromString(text, 'text/html');
            doc.querySelectorAll('table tr').forEach(tr => {
                const tds = tr.querySelectorAll('td');
                if (tds.length < 2) return;
                const dateCol = decodeEntities(tds[0]?.textContent || '');
                const nameCell = tds[1].cloneNode(true);
                nameCell.querySelector('.free_license_remove_link')?.remove();
                const itemCol = decodeEntities(nameCell.textContent || '').replace(/^(удалить|remove)\s*/i, '').trim();
                const acqCol = tds[2] ? decodeEntities(tds[2].textContent || '') : '';
                if (!itemCol) return;

                const detected = classifyLicenseCategory(acqCol, 'other');
                if (detected === 'free') return; // Исключаем бесплатные

                const cat = categoryMode === 'auto' ? detected : categoryMode;
                addParsed(makeExtraRecord({
                    name: itemCol,
                    date: dateCol,
                    acquisition: acqCol,
                    source: 'steam_licenses'
                }, cat));
            });
            if (getBucketTotalCount(out) > 0) return out;
        } catch (e) {}
    }

    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const dateStartRe = /^(\d{4}-\d{2}-\d{2}|\d{1,2}\s+[а-яa-zё.]{3,10}\s+\d{4}(?:\s*г\.?)?|\d{1,2}[./-]\d{1,2}[./-]\d{2,4})\s*(?:[\t|;—–-]+\s*|\s{2,})(.+)$/i;

    lines.forEach(line => {
        let dateStr = '';
        let name = '';
        let acq = '';
        let sender = '';

        if (line.includes('\t')) {
            const cols = line.split('\t').map(c => decodeEntities(c)).filter(Boolean);
            if (cols.length >= 2 && parseSteamDate(cols[0]).year !== '??') {
                dateStr = cols[0];
                name = cols[1];
                acq = cols[2] || '';
                sender = cols[3] || '';
            } else {
                name = cols[0] || '';
                acq = cols[1] || '';
            }
        } else if (line.includes('|')) {
            const cols = line.split('|').map(c => decodeEntities(c)).filter(Boolean);
            if (cols.length >= 2 && parseSteamDate(cols[0]).year !== '??') {
                dateStr = cols[0];
                name = cols[1];
                acq = cols[2] || '';
                sender = cols[3] || '';
            } else {
                name = cols[0] || '';
                dateStr = cols[1] || '';
                acq = cols[2] || '';
            }
        } else {
            const m = line.match(dateStartRe);
            if (m) {
                dateStr = decodeEntities(m[1]);
                name = decodeEntities(m[2]);
            } else {
                name = decodeEntities(line);
            }
        }

        if (!name || /^(дата|date|продукт|товар|item|способ|acquisition)$/i.test(name)) return;
        const detected = acq ? classifyLicenseCategory(acq, 'key') : 'key';
        if (detected === 'free') return;

        const fbCat = categoryMode === 'auto' ? detected : categoryMode;
        addParsed(makeExtraRecord({
            name,
            date: dateStr,
            acquisition: acq,
            sender,
            source: 'text'
        }, fbCat));
    });

    return out;
}

function getBucketTotalCount(b) {
    if (!b) return 0;
    return (b.keys?.length || 0) + (b.receivedGifts?.length || 0) + (b.store?.length || 0) + (b.other?.length || 0);
}

async function saveExtrasToStorage() {
    const payload = {
        format_type: 'steam_extras',
        format_version: APP_VERSION,
        excludes_free: true,
        savedAt: new Date().toISOString(),
        keys: userExtras.keys || [],
        receivedGifts: userExtras.receivedGifts || [],
        store: userExtras.store || [],
        other: userExtras.other || []
    };

    try {
        if (typeof openStorageDb === 'function') {
            const db = await openStorageDb();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(SFP_STORE_NAME, 'readwrite');
                tx.objectStore(SFP_STORE_NAME).put(payload, SFP_EXTRAS_IDB_KEY);
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
                tx.onabort = () => reject(tx.error);
            });
            db.close();
            try { localStorage.removeItem(SFP_LS_EXTRAS_KEY); } catch (e) {}
            return true;
        }
    } catch (idbErr) {
        console.warn('[Steam Finance Pro] IndexedDB extras save failed, trying localStorage:', idbErr);
    }

    try {
        localStorage.setItem(SFP_LS_EXTRAS_KEY, JSON.stringify(payload));
        return true;
    } catch (lsErr) {
        console.warn('[Steam Finance Pro] localStorage extras save failed:', lsErr);
        return false;
    }
}

async function loadExtrasFromStorage() {
    let raw = null;
    try {
        if (typeof openStorageDb === 'function') {
            const db = await openStorageDb();
            raw = await new Promise((resolve, reject) => {
                const tx = db.transaction(SFP_STORE_NAME, 'readonly');
                const req = tx.objectStore(SFP_STORE_NAME).get(SFP_EXTRAS_IDB_KEY);
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => reject(req.error);
            });
            db.close();
        }
    } catch (e) {}

    if (!raw) {
        try {
            const ls = localStorage.getItem(SFP_LS_EXTRAS_KEY);
            if (ls) raw = JSON.parse(ls);
        } catch (e) {}
    }

    if (raw && typeof raw === 'object') {
        const hadFree = Array.isArray(raw.free) && raw.free.length > 0;
        userExtras = normalizeExtrasPayload(raw);
        if (hadFree) {
            saveExtrasToStorage(); // Очищаем старое хранилище от бесплатных записей
        }
    } else {
        userExtras = makeEmptyExtrasBucket();
    }
    renderExtrasPanel();
    return userExtras;
}

async function clearExtrasFromStorage() {
    try { localStorage.removeItem(SFP_LS_EXTRAS_KEY); } catch (e) {}
    try {
        if (typeof openStorageDb === 'function') {
            const db = await openStorageDb();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(SFP_STORE_NAME, 'readwrite');
                tx.objectStore(SFP_STORE_NAME).delete(SFP_EXTRAS_IDB_KEY);
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
                tx.onabort = () => reject(tx.error);
            });
            db.close();
        }
    } catch (e) {}
}

function isExtraRecordDlc(rec) {
    if (!rec) return false;
    if (typeof rec.is_dlc === 'boolean') return rec.is_dlc;
    return typeof isHeuristicDlcName === 'function' ? isHeuristicDlcName(rec.name) : false;
}

function getExtrasPeriodCount(year = null, monthKey = null) {
    const match = (x) => {
        if (year && x.year !== year) return false;
        if (monthKey && x.monthKey !== monthKey) return false;
        return true;
    };
    const kList = (Array.isArray(userExtras?.keys) ? userExtras.keys : []).filter(match);
    const gList = (Array.isArray(userExtras?.receivedGifts) ? userExtras.receivedGifts : []).filter(match);
    let keys = 0, keysDlc = 0, gifts = 0, giftsDlc = 0;
    kList.forEach(x => { if (isExtraRecordDlc(x)) keysDlc++; else keys++; });
    gList.forEach(x => { if (isExtraRecordDlc(x)) giftsDlc++; else gifts++; });
    return {
        keys,
        gifts,
        total: keys + gifts,
        keysDlc,
        giftsDlc,
        dlcTotal: keysDlc + giftsDlc,
        keysAll: kList.length,
        giftsAll: gList.length
    };
}

function getExtrasCounts(period = 'all') {
    const isAll = !period || period === 'all';
    const filt = (arr) => {
        if (!Array.isArray(arr)) return [];
        return isAll ? arr : arr.filter(x => x.year === period);
    };
    const kArr = filt(userExtras?.keys);
    const gArr = filt(userExtras?.receivedGifts);
    const sArr = filt(userExtras?.store);
    const oArr = filt(userExtras?.other);
    let keysGames = 0, keysDlc = 0, giftsGames = 0, giftsDlc = 0;
    kArr.forEach(x => { if (isExtraRecordDlc(x)) keysDlc++; else keysGames++; });
    gArr.forEach(x => { if (isExtraRecordDlc(x)) giftsDlc++; else giftsGames++; });
    return {
        keys: kArr.length,
        receivedGifts: gArr.length,
        store: sArr.length,
        other: oArr.length,
        keysGames,
        giftsGames,
        keysDlc,
        giftsDlc,
        dlcTotal: keysDlc + giftsDlc,
        total: kArr.length + gArr.length + sArr.length + oArr.length
    };
}

function getExtrasTimelineStats(period = 'all') {
    const isAll = !period || period === 'all';
    const keysArr = Array.isArray(userExtras?.keys) ? userExtras.keys : [];
    const giftsArr = Array.isArray(userExtras?.receivedGifts) ? userExtras.receivedGifts : [];
    const storeArr = Array.isArray(userExtras?.store) ? userExtras.store : [];

    if (isAll) {
        const yearSet = new Set();
        [...keysArr, ...giftsArr, ...storeArr].forEach(x => {
            if (x.year && x.year !== '??') yearSet.add(x.year);
        });
        const years = Array.from(yearSet).sort((a, b) => Number(a) - Number(b));
        const byYear = {};
        years.forEach(y => { byYear[y] = { keys: 0, gifts: 0, store: 0 }; });
        keysArr.forEach(x => { if (byYear[x.year]) byYear[x.year].keys++; });
        giftsArr.forEach(x => { if (byYear[x.year]) byYear[x.year].gifts++; });
        storeArr.forEach(x => { if (byYear[x.year]) byYear[x.year].store++; });

        const kgYears = years.filter(y => byYear[y].keys > 0 || byYear[y].gifts > 0);
        const sliceYears = (kgYears.length > 0 ? kgYears : years).slice(-16);

        return {
            years,
            byYear,
            series: sliceYears.map(y => ({
                label: sliceYears.length > 10 ? ("'" + y.slice(-2)) : y,
                fullLabel: y,
                keys: byYear[y].keys,
                gifts: byYear[y].gifts,
                store: byYear[y].store
            })),
            seriesHorizontal: [...(kgYears.length > 0 ? kgYears : years)].reverse().map(y => ({
                label: y,
                fullLabel: y,
                keys: byYear[y].keys,
                gifts: byYear[y].gifts,
                store: byYear[y].store
            }))
        };
    }

    const byMonth = {};
    for (let m = 1; m <= 12; m++) {
        byMonth[String(m).padStart(2, '0')] = { keys: 0, gifts: 0, store: 0 };
    }
    keysArr.forEach(x => { if (x.year === period && byMonth[x.monthKey]) byMonth[x.monthKey].keys++; });
    giftsArr.forEach(x => { if (x.year === period && byMonth[x.monthKey]) byMonth[x.monthKey].gifts++; });
    storeArr.forEach(x => { if (x.year === period && byMonth[x.monthKey]) byMonth[x.monthKey].store++; });

    const series = [];
    for (let m = 1; m <= 12; m++) {
        const mKey = String(m).padStart(2, '0');
        const lbl = getMonthLabel(mKey, currentLang).replace('.', '');
        series.push({
            label: lbl,
            fullLabel: lbl,
            keys: byMonth[mKey].keys,
            gifts: byMonth[mKey].gifts,
            store: byMonth[mKey].store
        });
    }
    return { years: [], byYear: {}, series, seriesHorizontal: series };
}

function getPeakYearForList(list) {
    const counts = {};
    (list || []).forEach(x => {
        if (x.year && x.year !== '??') counts[x.year] = (counts[x.year] || 0) + 1;
    });
    let bestYear = null;
    let bestCnt = 0;
    Object.entries(counts).forEach(([y, c]) => {
        if (c > bestCnt || (c === bestCnt && bestYear && Number(y) > Number(bestYear))) {
            bestYear = y;
            bestCnt = c;
        }
    });
    return bestYear ? { year: bestYear, count: bestCnt } : null;
}

function setExtrasTab(tab) {
    if (!['kg', 'key', 'received_gift', 'store', 'all'].includes(tab)) return;
    extrasFilterTab = tab;
    const map = {
        kg: 'extrasTabKgBtn',
        key: 'extrasTabKeysBtn',
        received_gift: 'extrasTabGiftsBtn',
        store: 'extrasTabStoreBtn',
        all: 'extrasTabAllBtn'
    };
    Object.entries(map).forEach(([k, id]) => {
        document.getElementById(id)?.classList.toggle('active', tab === k);
    });
    renderExtrasPanel();
}

function setExtrasChartMode(mode) {
    if (mode !== 'bar' && mode !== 'line') return;
    extrasChartMode = mode;
    document.getElementById('extrasChartBarBtn')?.classList.toggle('active', mode === 'bar');
    document.getElementById('extrasChartLineBtn')?.classList.toggle('active', mode === 'line');
    renderExtrasCharts();
}

function setExtrasChartScope(scope) {
    if (scope !== 'kg' && scope !== 'all') return;
    extrasChartScope = scope;
    document.getElementById('extrasScopeKgBtn')?.classList.toggle('active', scope === 'kg');
    document.getElementById('extrasScopeAllBtn')?.classList.toggle('active', scope === 'all');
    renderExtrasCharts();
}

function renderExtrasKpis() {
    const t = i18n[currentLang];
    const kpiGrid = document.getElementById('extrasKpiGrid');
    if (!kpiGrid) return;

    const cnt = getExtrasCounts('all');
    if (cnt.total === 0) {
        kpiGrid.style.display = 'none';
        return;
    }
    kpiGrid.style.display = 'grid';

    const loc = currentLang === 'ru' ? 'ru-RU' : 'en-US';
    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };

    setTxt('statExtrasKeys', cnt.keys.toLocaleString(loc));
    const pkKey = getPeakYearForList(userExtras.keys);
    setTxt('statExtrasKeysSub', pkKey ? t.extrasCardPeak.replace('{year}', pkKey.year).replace('{n}', pkKey.count) : '—');

    setTxt('statExtrasGifts', cnt.receivedGifts.toLocaleString(loc));
    const pkGift = getPeakYearForList(userExtras.receivedGifts);
    setTxt('statExtrasGiftsSub', pkGift ? t.extrasCardPeak.replace('{year}', pkGift.year).replace('{n}', pkGift.count) : '—');

    setTxt('statExtrasStore', cnt.store.toLocaleString(loc));
    const storePct = cnt.total > 0 ? Math.round((cnt.store / cnt.total) * 100) : 0;
    setTxt('statExtrasStoreSub', cnt.store > 0 ? t.extrasCardShareOfAll.replace('{pct}', storePct) : '—');

    setTxt('statExtrasTotal', cnt.total.toLocaleString(loc));
    const totSubParts = [`${t.extrasLblKeys}: ${cnt.keys}`, `${t.extrasLblGifts}: ${cnt.receivedGifts}`];
    if (cnt.other > 0) totSubParts.push(`${t.extrasLblOther}: ${cnt.other}`);
    setTxt('statExtrasTotalSub', totSubParts.join(' · '));
}

function renderExtrasCharts() {
    if (typeof Chart === 'undefined') return;
    const wrap = document.getElementById('extrasChartsWrap');
    const contentEl = document.getElementById('extrasContent');
    if (!wrap) return;

    const cnt = getExtrasCounts('all');
    if (cnt.total === 0) {
        wrap.style.display = 'none';
        if (extrasBarChartInstance) { extrasBarChartInstance.destroy(); extrasBarChartInstance = null; }
        if (extrasPieChartInstance) { extrasPieChartInstance.destroy(); extrasPieChartInstance = null; }
        return;
    }

    const hasStoreLicenses = cnt.store > 0;
    const scopeGroup = document.getElementById('extrasChartScopeGroup');
    if (scopeGroup) scopeGroup.style.display = hasStoreLicenses ? 'inline-flex' : 'none';
    if (!hasStoreLicenses && extrasChartScope === 'all') {
        extrasChartScope = 'kg';
    }
    document.getElementById('extrasScopeKgBtn')?.classList.toggle('active', extrasChartScope === 'kg');
    document.getElementById('extrasScopeAllBtn')?.classList.toggle('active', extrasChartScope === 'all');
    document.getElementById('extrasChartBarBtn')?.classList.toggle('active', extrasChartMode === 'bar');
    document.getElementById('extrasChartLineBtn')?.classList.toggle('active', extrasChartMode === 'line');

    wrap.style.display = 'grid';
    if (contentEl && contentEl.style.display === 'none') return;

    const t = i18n[currentLang];
    const titleEl = document.getElementById('i18n-extrasBarChartTitle');
    if (titleEl) {
        titleEl.textContent = extrasChartScope === 'all' ? t.extrasBarChartAllTitle : t.extrasBarChartTitle;
    }

    const scale = getUiScale();
    const fontSize = Math.round(12 * scale);
    const legendFontSize = Math.round(12.5 * scale);

    const tl = getExtrasTimelineStats('all');
    const years = extrasChartScope === 'all'
        ? tl.years
        : tl.years.filter(y => tl.byYear[y].keys > 0 || tl.byYear[y].gifts > 0);

    const commonLineOpts = extrasChartMode === 'line' ? {
        type: 'line',
        tension: 0.3,
        borderWidth: Math.max(2, Math.round(2 * scale)),
        pointRadius: Math.max(3, Math.round(4 * scale)),
        fill: false
    } : {};

    const datasets = [];
    if (extrasChartScope === 'all' && cnt.store > 0) {
        datasets.push({
            label: t.extrasLblStore,
            data: years.map(y => tl.byYear[y]?.store || 0),
            backgroundColor: '#66c0f4',
            borderColor: '#66c0f4',
            borderRadius: Math.round(4 * scale),
            ...commonLineOpts
        });
    }
    datasets.push({
        label: t.extrasLblKeys,
        data: years.map(y => tl.byYear[y]?.keys || 0),
        backgroundColor: '#ffb01f',
        borderColor: '#ffb01f',
        borderRadius: Math.round(4 * scale),
        ...commonLineOpts
    });
    datasets.push({
        label: t.extrasLblGifts,
        data: years.map(y => tl.byYear[y]?.gifts || 0),
        backgroundColor: '#b565d9',
        borderColor: '#b565d9',
        borderRadius: Math.round(4 * scale),
        ...commonLineOpts
    });

    const barCanvas = document.getElementById('extrasBarChart');
    if (barCanvas) {
        if (extrasBarChartInstance) extrasBarChartInstance.destroy();
        extrasBarChartInstance = new Chart(barCanvas, {
            type: 'bar',
            data: { labels: years, datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                plugins: {
                    legend: {
                        display: true,
                        labels: {
                            color: '#d0dce6',
                            boxWidth: Math.round(14 * scale),
                            padding: Math.round(12 * scale),
                            font: { size: legendFontSize }
                        }
                    },
                    tooltip: {
                        mode: 'index',
                        intersect: false,
                        titleFont: { size: legendFontSize },
                        bodyFont: { size: fontSize },
                        padding: Math.round(10 * scale)
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: 'rgba(255,255,255,0.06)' },
                        ticks: { precision: 0, font: { size: fontSize } }
                    },
                    x: {
                        grid: { display: false },
                        ticks: { font: { size: fontSize } }
                    }
                }
            }
        });
    }

    const pieCanvas = document.getElementById('extrasDoughnutChart');
    if (pieCanvas) {
        if (extrasPieChartInstance) extrasPieChartInstance.destroy();
        const pieLabels = [];
        const pieVals = [];
        const pieColors = [];
        if (extrasChartScope === 'all' && hasStoreLicenses) {
            if (cnt.store > 0) { pieLabels.push(t.extrasLblStore); pieVals.push(cnt.store); pieColors.push('#66c0f4'); }
            if (cnt.keys > 0) { pieLabels.push(t.extrasLblKeys); pieVals.push(cnt.keys); pieColors.push('#ffb01f'); }
            if (cnt.receivedGifts > 0) { pieLabels.push(t.extrasLblGifts); pieVals.push(cnt.receivedGifts); pieColors.push('#b565d9'); }
            if (cnt.other > 0) { pieLabels.push(t.extrasLblOther); pieVals.push(cnt.other); pieColors.push('#78909c'); }
        } else {
            pieLabels.push(t.extrasLblKeys, t.extrasLblGifts);
            pieVals.push(cnt.keys, cnt.receivedGifts);
            pieColors.push('#ffb01f', '#b565d9');
        }

        extrasPieChartInstance = new Chart(pieCanvas, {
            type: 'doughnut',
            data: {
                labels: pieLabels,
                datasets: [{
                    data: pieVals,
                    backgroundColor: pieColors,
                    borderWidth: 0,
                    hoverOffset: Math.round(10 * scale)
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            color: '#d0dce6',
                            boxWidth: Math.round(13 * scale),
                            padding: Math.round(10 * scale),
                            font: { size: legendFontSize }
                        }
                    },
                    tooltip: {
                        titleFont: { size: legendFontSize },
                        bodyFont: { size: fontSize },
                        padding: Math.round(10 * scale)
                    }
                },
                cutout: '66%'
            }
        });
    }
}

function renderExtrasPanel() {
    const t = i18n[currentLang];
    const keysList = Array.isArray(userExtras?.keys) ? userExtras.keys : [];
    const giftsList = Array.isArray(userExtras?.receivedGifts) ? userExtras.receivedGifts : [];
    const storeList = Array.isArray(userExtras?.store) ? userExtras.store : [];
    const otherList = Array.isArray(userExtras?.other) ? userExtras.other : [];
    const allItems = [...keysList, ...giftsList, ...storeList, ...otherList]
        .sort((a, b) => (b.sortKey || 0) - (a.sortKey || 0));

    const kPill = document.getElementById('extrasKeysCountPill');
    const gPill = document.getElementById('extrasGiftsCountPill');
    if (kPill) kPill.textContent = `🔑 ${keysList.length}`;
    if (gPill) gPill.textContent = `🎁 ${giftsList.length}`;

    const storeTab = document.getElementById('extrasTabStoreBtn');
    const allTab = document.getElementById('extrasTabAllBtn');
    const hasExtraCats = storeList.length > 0 || otherList.length > 0;
    if (storeTab) storeTab.style.display = storeList.length > 0 ? 'inline-block' : 'none';
    if (allTab) allTab.style.display = hasExtraCats ? 'inline-block' : 'none';

    const searchInput = document.getElementById('extrasSearchInput');
    if (searchInput) searchInput.placeholder = t.extrasSearchPlaceholder;

    const emptyEl = document.getElementById('extrasEmptyState');
    const tableWrap = document.getElementById('extrasTableWrap');
    const countLbl = document.getElementById('extrasCountLabel');
    const yearSel = document.getElementById('extrasYearSelect');

    const hasAny = allItems.length > 0;
    if (emptyEl) emptyEl.style.display = hasAny ? 'none' : 'flex';
    if (tableWrap) tableWrap.style.display = hasAny ? 'block' : 'none';

    renderExtrasKpis();
    renderExtrasCharts();

    if (yearSel) {
        const prevY = yearSel.value || '';
        const years = Array.from(new Set(allItems.map(x => x.year).filter(y => y && y !== '??')))
            .sort((a, b) => Number(b) - Number(a));
        yearSel.innerHTML = `<option value="">${escapeHtml(t.extrasAllYearsOpt)}</option>` +
            years.map(y => `<option value="${escapeHtml(y)}">${escapeHtml(y)}</option>`).join('');
        yearSel.value = years.includes(prevY) ? prevY : '';
    }

    if (!hasAny) {
        if (countLbl) countLbl.textContent = '';
        return;
    }

    const q = (searchInput?.value || '').trim().toLowerCase();
    const selYear = yearSel?.value || '';

    const filtered = allItems.filter(item => {
        if (extrasFilterTab === 'kg' && item.category !== 'key' && item.category !== 'received_gift') return false;
        if (extrasFilterTab !== 'kg' && extrasFilterTab !== 'all' && item.category !== extrasFilterTab) return false;
        if (selYear && item.year !== selYear) return false;
        if (q) {
            const hay = `${item.name} ${item.date} ${item.acquisition} ${item.sender} ${item.note}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    if (countLbl) {
        countLbl.textContent = t.showingCount
            .replace('{shown}', filtered.length.toLocaleString(currentLang === 'ru' ? 'ru-RU' : 'en-US'))
            .replace('{total}', allItems.length.toLocaleString(currentLang === 'ru' ? 'ru-RU' : 'en-US'));
    }

    const tbody = document.getElementById('extrasTableBody');
    if (!tbody) return;

    const tagMeta = {
        key: { cls: 'extras-tag-key', lbl: t.extrasTagKey },
        received_gift: { cls: 'extras-tag-gift', lbl: t.extrasTagGift },
        store: { cls: 'extras-tag-store', lbl: t.extrasTagStore },
        other: { cls: 'extras-tag-other', lbl: t.extrasTagOther }
    };

    const maxRender = 500;
    const slice = filtered.slice(0, maxRender);
    const rowsHtml = slice.map(item => {
        const tm = tagMeta[item.category] || tagMeta.other;
        const sourceParts = [item.acquisition, item.sender, item.note].filter(Boolean);
        return `<tr>
            <td style="white-space:nowrap;">${escapeHtml(item.date || '—')}</td>
            <td><span class="tag ${tm.cls}">${escapeHtml(tm.lbl)}</span></td>
            <td style="font-weight:600; color:#eef5fb;">${escapeHtml(item.name)}${isExtraRecordDlc(item) ? ' <span class="dlc-badge is-heuristic">DLC</span>' : ''}</td>
            <td style="color:var(--text-muted);">${escapeHtml(sourceParts.join(' · ') || '—')}</td>
            <td style="text-align:right;">
                <button class="extras-del-btn" onclick="deleteExtraItem('${escapeHtml(item.category)}', '${escapeHtml(item.id)}')" title="✕">✕</button>
            </td>
        </tr>`;
    }).join('');

    const moreHint = filtered.length > maxRender
        ? `<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:0.85rem; font-size:0.8rem;">${escapeHtml(t.showingCount.replace('{shown}', maxRender).replace('{total}', filtered.length))} — ${escapeHtml(t.extrasSearchPlaceholder)}</td></tr>`
        : '';

    tbody.innerHTML = rowsHtml
        ? (rowsHtml + moreHint)
        : `<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:1.4rem;">${escapeHtml(t.noData)}</td></tr>`;
}

function copyLicensesExportScript() {
    const codeText = document.getElementById('licensesExportScriptCode')?.textContent?.trim() ||
        (typeof STEAM_LICENSES_EXPORT_SCRIPT === 'string' ? STEAM_LICENSES_EXPORT_SCRIPT : '');
    const fb = document.getElementById('extrasScriptFeedback');
    const t = i18n[currentLang];
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(codeText).then(() => {
            if (fb) { fb.textContent = t.extrasScriptCopied; fb.classList.remove('warn'); }
        }).catch(() => {
            if (fb) { fb.textContent = t.copyFailed; fb.classList.add('warn'); }
        });
    } else {
        if (fb) { fb.textContent = t.copyFailed; fb.classList.add('warn'); }
    }
}

function openExtrasImportModal(defaultCategory = 'auto') {
    const pasteEl = document.getElementById('extrasPasteInput');
    const fbEl = document.getElementById('extrasModalFeedback');
    const sFbEl = document.getElementById('extrasScriptFeedback');
    if (pasteEl) pasteEl.value = '';
    if (fbEl) { fbEl.textContent = ''; fbEl.classList.remove('warn'); }
    if (sFbEl) { sFbEl.textContent = ''; sFbEl.classList.remove('warn'); }
    if (typeof openInstructionsView === 'function') {
        openInstructionsView('licenses', defaultCategory);
    }
}

function triggerExtrasFileSelect() {
    const inp = document.getElementById('extrasFileInput');
    if (!inp) return;
    inp.value = '';
    inp.click();
}

function handleExtrasFileEvent(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
        const content = String(ev.target.result || '');
        const isJsonFile = /\.json$/i.test(file.name || '') || content.trim().startsWith('{') || content.trim().startsWith('[');
        const onLicensesTab = typeof isInstructionsViewOpen === 'function' && isInstructionsViewOpen() && activeInstructionsTab === 'licenses';
        if (onLicensesTab && !isJsonFile) {
            const pasteEl = document.getElementById('extrasPasteInput');
            if (pasteEl) pasteEl.value = content;
            updateExtrasImportPreview();
        } else {
            const parsed = parseExtrasInput(content, 'auto');
            if (getBucketTotalCount(parsed) === 0) {
                showError(i18n[currentLang].extrasImportNothing);
                return;
            }
            await applyParsedExtras(parsed, 'merge', 'auto');
            expandExtrasPanelWithBanner(parsed);
        }
    };
    reader.readAsText(file);
}

function updateExtrasImportPreview() {
    const prevEl = document.getElementById('extrasImportPreview');
    const pasteEl = document.getElementById('extrasPasteInput');
    const catSel = document.getElementById('extrasImportCategory');
    if (!prevEl || !pasteEl) return;

    const t = i18n[currentLang];
    const raw = pasteEl.value.trim();
    if (!raw) {
        prevEl.textContent = t.extrasPreviewEmpty;
        return;
    }
    const parsed = parseExtrasInput(raw, catSel?.value || 'auto');
    const total = getBucketTotalCount(parsed);
    prevEl.textContent = t.extrasPreviewFound
        .replace('{total}', total)
        .replace('{keys}', parsed.keys.length)
        .replace('{gifts}', parsed.receivedGifts.length);
}

function expandExtrasPanelWithBanner(parsed) {
    const t = i18n[currentLang];
    const content = document.getElementById('extrasContent');
    const icon = document.getElementById('extrasToggleIcon');
    if (content && content.style.display === 'none') {
        content.style.display = 'block';
        if (icon) icon.innerText = '▲';
    }
    renderExtrasCharts();

    if (parsed.store.length > 0) {
        showInfo(
            t.extrasImportedFullBanner
                .replace('{keys}', parsed.keys.length)
                .replace('{gifts}', parsed.receivedGifts.length)
                .replace('{store}', parsed.store.length)
        );
    } else {
        showInfo(
            t.extrasImportedBanner
                .replace('{keys}', parsed.keys.length)
                .replace('{gifts}', parsed.receivedGifts.length)
        );
    }
}

async function applyParsedExtras(parsed, mode = 'merge', categoryScope = 'auto') {
    const mergeList = (existing, incoming) => {
        const seen = new Set((existing || []).map(getExtraDedupKey));
        const merged = [...(existing || [])];
        (incoming || []).forEach(rec => {
            const k = getExtraDedupKey(rec);
            if (!seen.has(k)) {
                seen.add(k);
                merged.push(rec);
            }
        });
        return merged;
    };

    if (mode === 'replace') {
        if (categoryScope === 'key') {
            userExtras.keys = parsed.keys;
        } else if (categoryScope === 'received_gift') {
            userExtras.receivedGifts = parsed.receivedGifts;
        } else {
            userExtras = {
                keys: parsed.keys,
                receivedGifts: parsed.receivedGifts,
                store: parsed.store,
                other: parsed.other
            };
        }
    } else {
        userExtras.keys = mergeList(userExtras.keys, parsed.keys);
        userExtras.receivedGifts = mergeList(userExtras.receivedGifts, parsed.receivedGifts);
        userExtras.store = mergeList(userExtras.store, parsed.store);
        userExtras.other = mergeList(userExtras.other, parsed.other);
    }

    await saveExtrasToStorage();
    renderExtrasPanel();
    if (typeof updateSettingsDataStatus === 'function') updateSettingsDataStatus();
    if (allData && allData.length > 0) {
        renderDashboard();
        if (typeof renderSummaryTable === 'function') renderSummaryTable();
        if (typeof isShareCardOpen === 'function' && isShareCardOpen()) {
            renderShareCard();
        }
    }
}

async function importExtrasFromModal() {
    const pasteEl = document.getElementById('extrasPasteInput');
    const catSel = document.getElementById('extrasImportCategory');
    const modeSel = document.getElementById('extrasImportMode');
    const fbEl = document.getElementById('extrasModalFeedback');
    const t = i18n[currentLang];

    const cat = catSel?.value || 'auto';
    const mode = modeSel?.value || 'merge';
    const parsed = parseExtrasInput(pasteEl?.value || '', cat);

    if (getBucketTotalCount(parsed) === 0) {
        if (fbEl) {
            fbEl.textContent = t.extrasImportNothing;
            fbEl.classList.add('warn');
        }
        return;
    }

    await applyParsedExtras(parsed, mode, cat);
    if (pasteEl) pasteEl.value = '';
    updateExtrasImportPreview();
    if (fbEl) { fbEl.textContent = ''; fbEl.classList.remove('warn'); }
    expandExtrasPanelWithBanner(parsed);
}

async function importExtrasJsonPayload(parsedObj) {
    const t = i18n[currentLang];
    const norm = normalizeExtrasPayload(parsedObj);
    if (getBucketTotalCount(norm) === 0) {
        showError(t.extrasImportNothing);
        return;
    }
    await applyParsedExtras(norm, 'merge', 'auto');
    expandExtrasPanelWithBanner(norm);
}

async function deleteExtraItem(category, id) {
    const keyMap = {
        key: 'keys',
        received_gift: 'receivedGifts',
        store: 'store',
        other: 'other'
    };
    const prop = keyMap[category] || 'keys';
    userExtras[prop] = (userExtras[prop] || []).filter(x => x.id !== id);
    await saveExtrasToStorage();
    renderExtrasPanel();
    if (typeof updateSettingsDataStatus === 'function') updateSettingsDataStatus();
    if (allData && allData.length > 0) {
        renderDashboard();
        if (typeof renderSummaryTable === 'function') renderSummaryTable();
        if (typeof isShareCardOpen === 'function' && isShareCardOpen()) renderShareCard();
    }
}

async function clearAllExtras() {
    if (!confirm(i18n[currentLang].extrasClearConfirm)) return;
    userExtras = makeEmptyExtrasBucket();
    await clearExtrasFromStorage();
    renderExtrasPanel();
    if (typeof updateSettingsDataStatus === 'function') updateSettingsDataStatus();
    if (allData && allData.length > 0) {
        renderDashboard();
        if (typeof renderSummaryTable === 'function') renderSummaryTable();
        if (typeof isShareCardOpen === 'function' && isShareCardOpen()) renderShareCard();
    }
}

function exportExtrasJson() {
    const cleanRec = (x) => {
        const obj = {
            date: x.date || '',
            name: x.name || '',
            acquisition: x.acquisition || '',
            category: x.category || 'other'
        };
        if (x.sender) obj.sender = x.sender;
        if (x.note) obj.note = x.note;
        if (Number.isFinite(x.package_id)) obj.package_id = x.package_id;
        return obj;
    };

    const keysClean = (userExtras.keys || []).map(cleanRec);
    const giftsClean = (userExtras.receivedGifts || []).map(cleanRec);
    const storeClean = (userExtras.store || []).map(cleanRec);
    const otherClean = (userExtras.other || []).map(cleanRec);

    const allLicenses = [
        ...(userExtras.keys || []),
        ...(userExtras.receivedGifts || []),
        ...(userExtras.store || []),
        ...(userExtras.other || [])
    ]
        .sort((a, b) => (b.sortKey || 0) - (a.sortKey || 0))
        .map(cleanRec);

    const payload = {
        format_type: 'steam_extras',
        format_version: APP_VERSION,
        source: 'steam_licenses',
        excludes_free: true,
        exported_at: new Date().toISOString(),
        account_name: accountMeta?.account_name || null,
        summary: {
            total: allLicenses.length,
            keys: keysClean.length,
            received_gifts: giftsClean.length,
            store: storeClean.length,
            other: otherClean.length
        },
        keys: keysClean,
        received_gifts: giftsClean,
        all_licenses: allLicenses
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeAcc = (accountMeta?.account_name || 'steam').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `steam_licenses_${safeAcc}_no_free.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
