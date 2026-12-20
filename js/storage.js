// Локальное хранилище браузера (IndexedDB + localStorage), загрузка и экспорт JSON

function openStorageDb() {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
            reject(new Error('IndexedDB unavailable'));
            return;
        }
        let req;
        try {
            req = indexedDB.open(SFP_DB_NAME, SFP_DB_VERSION);
        } catch (err) {
            reject(err);
            return;
        }
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(SFP_STORE_NAME)) {
                db.createObjectStore(SFP_STORE_NAME);
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
        req.onblocked = () => reject(new Error('IndexedDB blocked'));
    });
}

function sanitizeTransactionsForStorage(transactions) {
    if (!Array.isArray(transactions)) return [];
    return transactions.map(tx => {
        if (!tx || typeof tx !== 'object') return tx;
        const { _parsed, ...clean } = tx;
        return clean;
    });
}

async function saveDatasetToStorage(transactions, meta, fileName = null) {
    const record = {
        version: APP_VERSION,
        savedAt: new Date().toISOString(),
        fileName: fileName || null,
        meta: meta || null,
        transactions: sanitizeTransactionsForStorage(transactions)
    };

    try {
        const db = await openStorageDb();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(SFP_STORE_NAME, 'readwrite');
            tx.objectStore(SFP_STORE_NAME).put(record, SFP_RECORD_KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error || new Error('IndexedDB write error'));
            tx.onabort = () => reject(tx.error || new Error('IndexedDB write aborted'));
        });
        db.close();
        try { localStorage.removeItem(SFP_LS_DATA_KEY); } catch (e) {}
        return true;
    } catch (idbErr) {
        console.warn('[Steam Finance Pro] IndexedDB save failed, trying localStorage:', idbErr);
        try {
            localStorage.setItem(SFP_LS_DATA_KEY, JSON.stringify(record));
            return true;
        } catch (lsErr) {
            console.warn('[Steam Finance Pro] localStorage save failed:', lsErr);
            return false;
        }
    }
}

async function loadDatasetFromStorage() {
    try {
        const db = await openStorageDb();
        const record = await new Promise((resolve, reject) => {
            const tx = db.transaction(SFP_STORE_NAME, 'readonly');
            const req = tx.objectStore(SFP_STORE_NAME).get(SFP_RECORD_KEY);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error || new Error('IndexedDB read error'));
        });
        db.close();
        if (record && Array.isArray(record.transactions)) return record;
    } catch (idbErr) {
        console.warn('[Steam Finance Pro] IndexedDB read failed, trying localStorage:', idbErr);
    }

    try {
        const raw = localStorage.getItem(SFP_LS_DATA_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.transactions)) return parsed;
    } catch (lsErr) {
        console.warn('[Steam Finance Pro] localStorage read failed:', lsErr);
    }
    return null;
}

async function clearDatasetFromStorage() {
    try { localStorage.removeItem(SFP_LS_DATA_KEY); } catch (e) {}
    try {
        const db = await openStorageDb();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(SFP_STORE_NAME, 'readwrite');
            tx.objectStore(SFP_STORE_NAME).delete(SFP_RECORD_KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
        });
        db.close();
    } catch (e) {
        console.warn('[Steam Finance Pro] IndexedDB clear warning:', e);
    }
}

async function clearSavedData() {
    await clearDatasetFromStorage();
    allData = [];
    accountMeta = null;
    currentFileName = null;
    isDatasetPersisted = false;
    expandedYears = new Set();
    topPurchasesFilter = 'all_years';
    activeFilterState = { year: null, month: null, cat: null, singleIndex: null, recipientKey: null, recipientName: null };

    if (barChartInstance) { barChartInstance.destroy(); barChartInstance = null; }
    if (pieChartInstance) { pieChartInstance.destroy(); pieChartInstance = null; }

    showError('');
    document.getElementById('accountBanner').style.display = 'none';
    const shareBtn = document.getElementById('shareCardBtn');
    if (shareBtn) {
        shareBtn.style.display = 'none';
        shareBtn.classList.remove('active');
    }
    if (typeof showMainView === 'function') {
        showMainView('dashboard');
    } else {
        document.getElementById('results').style.display = 'none';
        document.getElementById('dropZone').style.display = 'block';
    }
    updateSettingsDataStatus();
}

function handleFile(file) {
    showError('');
    const reader = new FileReader();
    reader.onload = async (event) => {
        let parsed;
        try {
            const rawText = String(event.target.result || '').replace(/^\uFEFF/, '');
            parsed = JSON.parse(rawText);
        } catch (err) {
            console.error('JSON parse error:', err);
            showError(i18n[currentLang].invalidJson);
            return;
        }

        // Поддержка восстановления полного бэкапа (steam_finance_pro_backup_*.json)
        if (parsed && !Array.isArray(parsed) && parsed.format_type === 'steam_finance_pro_backup') {
            await importFullBackupPayload(parsed, file?.name || null);
            return;
        }

        // Поддержка импорта файла точных цен корзин (steam_item_prices_*.json)
        if (parsed && !Array.isArray(parsed) && (parsed.format_type === 'steam_item_prices' || (parsed.prices_by_trans_id && typeof parsed.prices_by_trans_id === 'object'))) {
            await importItemPricesPayload(parsed);
            return;
        }

        // Поддержка импорта файла активированных ключей и полученных подарков (steam_keys_and_gifts_*.json)
        if (parsed && !Array.isArray(parsed) && (parsed.format_type === 'steam_extras' || Array.isArray(parsed.keys) || Array.isArray(parsed.received_gifts) || Array.isArray(parsed.receivedGifts))) {
            if (typeof importExtrasJsonPayload === 'function') {
                await importExtrasJsonPayload(parsed);
                return;
            }
        }

        let meta = null;
        let transactions = null;
        if (Array.isArray(parsed)) {
            transactions = parsed;
        } else if (parsed && Array.isArray(parsed.transactions)) {
            meta = parsed.meta || null;
            transactions = parsed.transactions;
        } else {
            showError(i18n[currentLang].invalidJson);
            return;
        }

        const fileName = file?.name || null;
        const savedPromise = userSettings.autoSaveJson
            ? saveDatasetToStorage(transactions, meta, fileName)
            : Promise.resolve(null);
        try {
            currentFileName = fileName;
            analyze(transactions, meta);
        } catch (err) {
            console.error('Analysis error:', err);
            showError((currentLang === 'ru' ? 'Ошибка анализа данных: ' : 'Data analysis error: ') + (err?.message || err));
            return;
        }

        if (userSettings.autoSaveJson) {
            const savedOk = await savedPromise;
            isDatasetPersisted = Boolean(savedOk);
            if (!savedOk) {
                showError(i18n[currentLang].storageSaveWarning);
            }
        } else {
            isDatasetPersisted = false;
        }
        updateSettingsDataStatus();
    };
    reader.onerror = () => showError(i18n[currentLang].invalidJson);
    reader.readAsText(file);
}

function persistUserSettings() {
    try {
        localStorage.setItem(SFP_LS_SETTINGS_KEY, JSON.stringify(userSettings));
    } catch (e) {}
}

function loadUserSettingsFromStorage() {
    try {
        const raw = localStorage.getItem(SFP_LS_SETTINGS_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return;
        const fs = parseInt(parsed.fontScale, 10);
        if (Number.isFinite(fs) && fs >= 75 && fs <= 140) userSettings.fontScale = fs;
        if (typeof parsed.compactMode === 'boolean') userSettings.compactMode = parsed.compactMode;
        if (typeof parsed.hideSystemInAll === 'boolean') userSettings.hideSystemInAll = parsed.hideSystemInAll;
        if (typeof parsed.fullHeightHistory === 'boolean') userSettings.fullHeightHistory = parsed.fullHeightHistory;
        if (typeof parsed.fullHeightGifts === 'boolean') userSettings.fullHeightGifts = parsed.fullHeightGifts;
        if (typeof parsed.fullHeightPurchases === 'boolean') userSettings.fullHeightPurchases = parsed.fullHeightPurchases;
        if (typeof parsed.autoSaveJson === 'boolean') userSettings.autoSaveJson = parsed.autoSaveJson;
        if (parsed.chartMode === 'bar' || parsed.chartMode === 'line') userSettings.chartMode = parsed.chartMode;
    } catch (e) {}
}

function exportCurrentJson() {
    if (!allData || allData.length === 0) return;
    const cleanTx = sanitizeTransactionsForStorage(allData);
    const payload = accountMeta
        ? { format_version: APP_VERSION, meta: accountMeta, transactions: cleanTx }
        : cleanTx;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeAcc = (accountMeta?.account_name || 'steam').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = currentFileName || `steam_wallet_history_${safeAcc}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}


function downloadJsonBlob(payload, filename) {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getExportablePricesMap() {
    const map = {};
    if (!Array.isArray(allData)) return map;
    allData.forEach(tx => {
        if (!tx || !tx.trans_id) return;
        const p = tx._parsed;
        if (p && (p.isRefund || p.isTechnical)) return;
        const hasLineItems = Array.isArray(tx.line_items) && tx.line_items.length > 0;
        const hasSingleDlc = typeof tx.is_dlc === 'boolean' || Boolean(tx.dlc_checked);
        if (!hasLineItems && !hasSingleDlc) return;

        if (hasLineItems) {
            map[String(tx.trans_id)] = {
                purchase_date: tx.purchase_time_detail || null,
                line_items: tx.line_items.map(li => ({
                    name: li.name || '',
                    amount: li.amount !== undefined ? li.amount : null,
                    currency: li.currency || tx.total?.currency || mainCurrency,
                    refunded: Boolean(li.refunded),
                    bundle: li.bundle || null,
                    line_item_id: li.line_item_id || null,
                    is_dlc: typeof li.is_dlc === 'boolean' ? li.is_dlc : null,
                    appid: li.appid || null,
                    parent_appid: li.parent_appid || null
                }))
            };
        } else {
            const firstName = (p && p.itemsArray && p.itemsArray[0]) || (Array.isArray(tx.items) ? tx.items[0] : (tx.items || ''));
            if (!firstName) return;
            map[String(tx.trans_id)] = {
                purchase_date: tx.purchase_time_detail || null,
                line_items: [{
                    name: decodeEntities(firstName),
                    amount: p && p.hasTotal ? p.amount : parseAmountValue(tx.total?.amount),
                    currency: (p && p.currency) || normalizeCurrency(tx.total?.currency || mainCurrency),
                    refunded: Boolean(p && p.isRefundedPurchase),
                    bundle: null,
                    line_item_id: null,
                    is_dlc: typeof tx.is_dlc === 'boolean' ? tx.is_dlc : null,
                    appid: tx.app_id || null,
                    parent_appid: tx.parent_appid || null
                }]
            };
        }
    });
    return map;
}

function exportItemPricesJson() {
    const map = getExportablePricesMap();
    if (Object.keys(map).length === 0) return;
    const safeAcc = (accountMeta?.account_name || 'steam').replace(/[^a-zA-Z0-9_-]/g, '_');
    const payload = {
        format_type: 'steam_item_prices',
        format_version: APP_VERSION,
        includes_dlc_flags: true,
        exported_at: new Date().toISOString(),
        account_name: accountMeta?.account_name || null,
        prices_by_trans_id: map
    };
    downloadJsonBlob(payload, `steam_item_prices_${safeAcc}.json`);
}

function exportFullBackupJson() {
    const hasTx = Array.isArray(allData) && allData.length > 0;
    const hasExtras = typeof getBucketTotalCount === 'function' && getBucketTotalCount(userExtras) > 0;
    if (!hasTx && !hasExtras) return;

    const cleanTx = hasTx ? sanitizeTransactionsForStorage(allData) : [];
    const safeAcc = (accountMeta?.account_name || 'steam').replace(/[^a-zA-Z0-9_-]/g, '_');
    const payload = {
        format_type: 'steam_finance_pro_backup',
        format_version: APP_VERSION,
        exported_at: new Date().toISOString(),
        fileName: currentFileName || null,
        meta: accountMeta || null,
        transactions: cleanTx,
        extras: {
            keys: Array.isArray(userExtras?.keys) ? userExtras.keys : [],
            received_gifts: Array.isArray(userExtras?.receivedGifts) ? userExtras.receivedGifts : [],
            store: Array.isArray(userExtras?.store) ? userExtras.store : [],
            other: Array.isArray(userExtras?.other) ? userExtras.other : []
        },
        userSettings: { ...userSettings },
        shareCfg: typeof shareCfg === 'object' && shareCfg ? { ...shareCfg } : null
    };
    downloadJsonBlob(payload, `steam_finance_pro_backup_${safeAcc}.json`);
}

async function importFullBackupPayload(parsed, fileName = null) {
    const t = i18n[currentLang];
    if (parsed.userSettings && typeof parsed.userSettings === 'object') {
        userSettings = { ...DEFAULT_SETTINGS, ...parsed.userSettings };
        persistUserSettings();
        applyAllSettings(true);
    }
    if (parsed.shareCfg && typeof parsed.shareCfg === 'object' && typeof persistShareSettings === 'function') {
        try {
            localStorage.setItem(SFP_LS_SHARE_KEY, JSON.stringify(parsed.shareCfg));
            if (typeof loadShareSettingsFromStorage === 'function') loadShareSettingsFromStorage();
        } catch (e) {}
    }

    let keysCnt = 0;
    let giftsCnt = 0;
    if (parsed.extras && typeof normalizeExtrasPayload === 'function' && typeof applyParsedExtras === 'function') {
        const normEx = normalizeExtrasPayload(parsed.extras);
        keysCnt = normEx.keys.length;
        giftsCnt = normEx.receivedGifts.length;
        await applyParsedExtras(normEx, 'replace', 'auto');
    }

    const txs = Array.isArray(parsed.transactions) ? parsed.transactions : [];
    if (txs.length > 0) {
        currentFileName = parsed.fileName || fileName || null;
        const meta = parsed.meta || null;
        analyze(txs, meta);
        if (userSettings.autoSaveJson) {
            const ok = await saveDatasetToStorage(txs, meta, currentFileName);
            isDatasetPersisted = Boolean(ok);
        } else {
            isDatasetPersisted = false;
        }
    }
    updateSettingsDataStatus();
    showInfo(
        t.backupRestoredBanner
            .replace('{tx}', txs.length)
            .replace('{keys}', keysCnt)
            .replace('{gifts}', giftsCnt)
    );
}
