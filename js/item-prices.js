// ==================== ТОЧНЫЕ ЦЕНЫ ТОВАРОВ В КОРЗИНАХ (ВРУЧНУЮ И АВТО) ====================
let activeItemPriceTxIndex = null;
let activeItemPriceRows = [];

function parseCurrencyStringSimple(text, fallbackCurrency) {
    if (!text) return null;
    const clean = decodeEntities(text);
    if (!clean) return null;
    if (/^(бесплатно|free)$/i.test(clean)) {
        return { amount: 0, currency: fallbackCurrency || mainCurrency || 'RUB' };
    }
    const numMatch = clean.match(/([+-]?)\s*[^\d+-]*([\d][\d\s.,]*\d|\d)/);
    if (!numMatch) return null;
    const sign = numMatch[1] === '-' ? '-' : '';
    const val = parseAmountValue(sign + numMatch[2]);
    if (val === null) return null;
    const numIdx = clean.indexOf(numMatch[2]);
    const rest = (clean.slice(0, numIdx) + ' ' + clean.slice(numIdx + numMatch[2].length)).replace(/[+-]/g, '').trim();
    const curr = rest ? normalizeCurrency(rest) : (fallbackCurrency || mainCurrency || 'RUB');
    return { amount: Math.abs(val), currency: curr };
}

function parseHelpTransactionHtmlOrText(rawInput, fallbackCurrency = 'RUB') {
    const raw = String(rawInput || '').trim();
    if (!raw) return { items: [], purchaseDate: null };

    const results = [];
    let purchaseDate = null;

    // 1. Попытка разбора как HTML страницы HelpWithTransaction
    if (/<[a-z][\s\S]*>/i.test(raw)) {
        try {
            const doc = new DOMParser().parseFromString(raw, 'text/html');
            const dateEl = doc.querySelector('.purchase_date');
            if (dateEl) purchaseDate = decodeEntities(dateEl.textContent);

            const gameMetaByName = {};
            const gameMetaByLineId = {};
            let singlePageGameMeta = null;

            const helpGameLinks = Array.from(doc.querySelectorAll('a[href*="HelpWithGame"]'));
            helpGameLinks.forEach(a => {
                const href = a.getAttribute('href') || '';
                const appid = href.match(/[?&]appid=(\d+)/i)?.[1] || null;
                const lid = href.match(/[?&]line_item=(\d+)/i)?.[1] || null;
                const imgSrc = a.querySelector('img')?.getAttribute('src') || '';
                const parentAppId = imgSrc.match(/\/apps\/(\d+)\//i)?.[1] || null;
                const darkTxt = decodeEntities(a.querySelector('.help_wizard_button_dark')?.textContent || '');
                const fullTxt = decodeEntities(a.textContent || '');
                const isDlc = /\(\s*dlc\s*\)/i.test(darkTxt) || /\(\s*dlc\s*\)/i.test(fullTxt);
                const spanEl = a.querySelector('span');
                let nm = fullTxt;
                if (spanEl) {
                    const clone = spanEl.cloneNode(true);
                    clone.querySelectorAll('.help_wizard_button_dark').forEach(el => el.remove());
                    nm = decodeEntities(clone.textContent || '');
                }
                nm = nm.replace(/\(\s*dlc\s*\)\s*$/i, '').trim();
                const meta = { is_dlc: isDlc, appid, parent_appid: parentAppId, line_item_id: lid, name: nm };
                if (lid) gameMetaByLineId[lid] = meta;
                if (nm) gameMetaByName[nm.toLowerCase()] = meta;
                if (helpGameLinks.length === 1) singlePageGameMeta = meta;
            });

            const findGameMeta = (nameLow, lid) => {
                if (lid && gameMetaByLineId[lid]) return gameMetaByLineId[lid];
                if (nameLow && gameMetaByName[nameLow]) return gameMetaByName[nameLow];
                if (singlePageGameMeta) return singlePageGameMeta;
                return null;
            };

            const bundleByName = {};
            const lineIdByName = {};
            const refundedByBtnName = new Set();

            doc.querySelectorAll('.purchase_item_bundle').forEach(bundleEl => {
                const bLink = bundleEl.querySelector('.bundle_name a');
                const bRaw = bLink
                    ? decodeEntities(bLink.textContent)
                    : decodeEntities(bundleEl.querySelector('.bundle_name')?.textContent || '').replace(/^(набор|bundle)\s*:\s*/i, '');
                bundleEl.querySelectorAll('a.help_purchase_button').forEach(btn => {
                    const nm = decodeEntities(btn.querySelector('.help_purchase_content')?.textContent || '');
                    if (nm && bRaw) bundleByName[nm.toLowerCase()] = bRaw;
                });
            });

            doc.querySelectorAll('a.help_purchase_button').forEach(btn => {
                const nm = decodeEntities(btn.querySelector('.help_purchase_content')?.textContent || '');
                const href = btn.getAttribute('href') || '';
                const lid = href.match(/line_item=(\d+)/i)?.[1] || null;
                if (nm && lid) lineIdByName[nm.toLowerCase()] = lid;
                const rightTxt = decodeEntities(btn.querySelector('.help_purchase_right')?.textContent || '');
                if (nm && (btn.querySelector('.price_strikeout') || /средства возвращены|refunded/i.test(rightTxt))) {
                    refundedByBtnName.add(nm.toLowerCase());
                }
            });

            doc.querySelectorAll('.purchase_line_items > div').forEach(row => {
                const nameEl = row.querySelector('.purchase_detail_field');
                if (!nameEl) return;
                const name = decodeEntities(nameEl.textContent);
                if (!name) return;
                const valEl = row.querySelector('.refund_value');
                const parsedPrice = parseCurrencyStringSimple(valEl ? valEl.textContent : '', fallbackCurrency);
                const low = name.toLowerCase();
                const refunded = row.classList.contains('lineitem_price_strikeout') || refundedByBtnName.has(low);
                const lid = lineIdByName[low] || null;
                const gMeta = findGameMeta(low, lid);
                results.push({
                    name,
                    amount: parsedPrice ? parsedPrice.amount : null,
                    currency: parsedPrice ? parsedPrice.currency : fallbackCurrency,
                    refunded,
                    bundle: bundleByName[low] || null,
                    line_item_id: lid || gMeta?.line_item_id || null,
                    is_dlc: gMeta ? Boolean(gMeta.is_dlc) : null,
                    appid: gMeta?.appid || null,
                    parent_appid: gMeta?.parent_appid || null
                });
            });

            // Запасной вариант HTML: если скопирован только нижний список кнопок .help_purchase_button
            if (results.length === 0) {
                doc.querySelectorAll('a.help_purchase_button').forEach(btn => {
                    const name = decodeEntities(btn.querySelector('.help_purchase_content')?.textContent || '');
                    if (!name) return;
                    const priceEl = btn.querySelector('.help_purchase_price.price_strikeout') || btn.querySelector('.help_purchase_price');
                    const parsedPrice = parseCurrencyStringSimple(priceEl ? priceEl.textContent : '', fallbackCurrency);
                    const low = name.toLowerCase();
                    const lid = lineIdByName[low] || null;
                    const gMeta = findGameMeta(low, lid);
                    results.push({
                        name,
                        amount: parsedPrice ? parsedPrice.amount : null,
                        currency: parsedPrice ? parsedPrice.currency : fallbackCurrency,
                        refunded: refundedByBtnName.has(low),
                        bundle: bundleByName[low] || null,
                        line_item_id: lid || gMeta?.line_item_id || null,
                        is_dlc: gMeta ? Boolean(gMeta.is_dlc) : null,
                        appid: gMeta?.appid || null,
                        parent_appid: gMeta?.parent_appid || null
                    });
                });
            }
        } catch (err) {
            console.warn('[Steam Finance Pro] Help HTML parse error:', err);
        }
    }

    if (results.length > 0) {
        return { items: results, purchaseDate };
    }

    // 2. Разбор обычного текста (Ctrl+A -> Ctrl+C со страницы поддержки Steam)
    const lines = raw.split(/\r?\n/).map(l => decodeEntities(l)).filter(Boolean);
    const refundedTextNames = new Set();
    for (let i = 0; i < lines.length; i++) {
        if (/^(средства возвращены|refunded)$/i.test(lines[i])) {
            for (let k = i + 1; k <= Math.min(lines.length - 1, i + 4); k++) {
                if (!/руб|usd|eur|кошелёк|wallet|^\d{1,2}\s+[а-яa-z]+/i.test(lines[k])) {
                    refundedTextNames.add(lines[k].toLowerCase());
                    break;
                }
            }
        }
    }

    const dlcTextNames = new Set();
    lines.forEach(line => {
        if (/\(\s*dlc\s*\)\s*$/i.test(line)) {
            const cleanNm = line.replace(/\(\s*dlc\s*\)\s*$/i, '').trim().toLowerCase();
            if (cleanNm) dlcTextNames.add(cleanNm);
        }
    });

    const ignoreHeaders = /^(промежуточный итог|скидка|налог|всего|итого|subtotal|discount|tax|total|shipping|доставка)\b/i;
    const lineRe = /^(.+)\s+[-–—]\s+([+-]?(?:R\$|zł|[$€£₽₴₸¥₺])?\s*\d(?:[\d\s.,]*\d)?(?:\s*(?:руб\.?|pуб\.?|грн\.?|zł|R\$|[$€£₽₴₸¥₺]|\b(?:USD|EUR|GBP|RUB|UAH|KZT|JPY|TRY|PLN|BRL)\b))?|бесплатно|free)$/i;

    lines.forEach(line => {
        const m = line.match(lineRe);
        if (!m) return;
        const name = decodeEntities(m[1]);
        if (!name || ignoreHeaders.test(name)) return;
        const parsedPrice = parseCurrencyStringSimple(m[2], fallbackCurrency);
        const low = name.toLowerCase();
        results.push({
            name,
            amount: parsedPrice ? parsedPrice.amount : null,
            currency: parsedPrice ? parsedPrice.currency : fallbackCurrency,
            refunded: refundedTextNames.has(low),
            bundle: null,
            line_item_id: null,
            is_dlc: dlcTextNames.has(low) ? true : null,
            appid: null,
            parent_appid: null
        });
    });

    return { items: results, purchaseDate };
}

function openItemPricesModal(txIndex) {
    const tx = allData[txIndex];
    if (!tx || !tx._parsed) return;
    const p = tx._parsed;
    const t = i18n[currentLang];

    activeItemPriceTxIndex = txIndex;
    closeAllModals();

    // Подготовка строк редактора: из уже сохранённых line_items или из items + автодетект возвратов и DLC
    if (p.hasExactLineItems && p.lineItems.length > 0) {
        activeItemPriceRows = p.lineItems.map(li => ({
            ...li,
            is_dlc: Boolean(li.isDlc)
        }));
    } else {
        const srcItems = (p.itemsArray && p.itemsArray.length > 0) ? p.itemsArray : [p.desc || t.noTitle];
        const refSet = new Set(p.refundedItemNames || []);
        const refPrices = p.refundedItemPrices || {};

        activeItemPriceRows = srcItems.map(name => {
            const low = name.toLowerCase();
            const isRef = refSet.has(low);
            const knownAmt = refPrices[low] !== undefined
                ? refPrices[low]
                : (srcItems.length === 1 && p.hasTotal ? p.amount : null);
            const rowIsDlc = srcItems.length === 1
                ? (typeof tx.is_dlc === 'boolean' ? tx.is_dlc : isHeuristicDlcName(name))
                : isHeuristicDlcName(name);
            return {
                name,
                amount: knownAmt,
                currency: p.currency,
                refunded: isRef,
                bundle: null,
                line_item_id: null,
                is_dlc: Boolean(rowIsDlc),
                appid: srcItems.length === 1 ? (tx.app_id || null) : null,
                parent_appid: srcItems.length === 1 ? (tx.parent_appid || null) : null
            };
        });

        // Если осталась ровно 1 невозвращённая позиция и сумма возврата известна — подставим её цену автоматически
        const missingNonRef = activeItemPriceRows.filter(r => !r.refunded && r.amount === null);
        const knownSum = activeItemPriceRows.reduce((s, r) => s + (r.amount !== null ? r.amount : 0), 0);
        if (missingNonRef.length === 1 && p.hasTotal && p.amount > knownSum) {
            missingNonRef[0].amount = Math.round((p.amount - knownSum) * 100) / 100;
        }
    }

    // Шапка с мета-информацией о чеке
    const metaBar = document.getElementById('ipMetaBar');
    const totalText = p.hasTotal ? `${fNum(p.amount)} ${p.currency}` : '—';
    metaBar.innerHTML = `
        <div><b>${escapeHtml(tx.date || '—')}</b>${tx.trans_id ? ` · <span style="color:var(--text-muted);">ID ${escapeHtml(tx.trans_id)}</span>` : ''}</div>
        <div>${escapeHtml(t.ipReceiptTotal)} <b style="color:var(--steam-red);">${escapeHtml(totalText)}</b></div>
    `;

    const steamLink = document.getElementById('ipOpenSteamLink');
    const href = safeUrl(tx.transaction_link);
    if (steamLink) {
        if (href) {
            steamLink.href = href;
            steamLink.style.display = 'inline-flex';
        } else {
            steamLink.style.display = 'none';
        }
    }

    const pasteEl = document.getElementById('ipPasteInput');
    if (pasteEl) pasteEl.value = '';
    const fbEl = document.getElementById('ipParseFeedback');
    if (fbEl) { fbEl.textContent = ''; fbEl.classList.remove('warn'); }

    const clearBtn = document.getElementById('ipClearBtn');
    if (clearBtn) clearBtn.style.display = (p.hasExactLineItems || typeof tx.is_dlc === 'boolean' || tx.dlc_checked) ? 'inline-flex' : 'none';

    renderItemPriceEditorRows();
    document.getElementById('itemPricesModal').classList.add('open');
    document.getElementById('overlay').style.display = 'block';
}

function renderItemPriceEditorRows() {
    const listEl = document.getElementById('ipEditorList');
    const t = i18n[currentLang];
    if (!listEl) return;

    listEl.innerHTML = activeItemPriceRows.map((row, idx) => {
        const valStr = row.amount !== null && row.amount !== undefined ? String(row.amount).replace('.', ',') : '';
        const bTag = row.bundle ? `<span class="bundle-tag">${escapeHtml(row.bundle)}</span>` : '';
        const dlcTag = row.is_dlc ? `<span class="dlc-badge">DLC</span>` : '';
        return `<div class="ip-editor-row${row.refunded ? ' row-refunded' : ''}${row.is_dlc ? ' row-dlc' : ''}" data-row-idx="${idx}">
            <div class="ip-item-name">${escapeHtml(row.name)}${dlcTag}${bTag}</div>
            <div class="ip-price-input-wrap">
                <input type="text" inputmode="decimal" class="ip-price-input" value="${escapeHtml(valStr)}" placeholder="0,00" oninput="onItemPriceInput(${idx}, this.value)">
                <span style="font-size:0.74rem; color:var(--text-muted);">${escapeHtml(row.currency)}</span>
            </div>
            <label class="ip-dlc-check">
                <input type="checkbox" ${row.is_dlc ? 'checked' : ''} onchange="onItemDlcToggle(${idx}, this.checked)">
                <span>${escapeHtml(t.ipDlcChk)}</span>
            </label>
            <label class="ip-refund-check">
                <input type="checkbox" ${row.refunded ? 'checked' : ''} onchange="onItemRefundToggle(${idx}, this.checked)">
                <span>${escapeHtml(t.ipRefundedChk)}</span>
            </label>
        </div>`;
    }).join('');

    updateItemPriceReconcileBar();
}

function onItemPriceInput(idx, rawVal) {
    if (!activeItemPriceRows[idx]) return;
    const parsed = parseAmountValue(rawVal);
    activeItemPriceRows[idx].amount = parsed !== null ? Math.abs(parsed) : null;
    updateItemPriceReconcileBar();
}

function onItemRefundToggle(idx, checked) {
    if (!activeItemPriceRows[idx]) return;
    activeItemPriceRows[idx].refunded = Boolean(checked);
    const rowEl = document.querySelector(`#ipEditorList .ip-editor-row[data-row-idx="${idx}"]`);
    if (rowEl) rowEl.classList.toggle('row-refunded', Boolean(checked));
    updateItemPriceReconcileBar();
}

function onItemDlcToggle(idx, checked) {
    if (!activeItemPriceRows[idx]) return;
    activeItemPriceRows[idx].is_dlc = Boolean(checked);
    renderItemPriceEditorRows();
}

async function toggleTxDlc(txIndex) {
    const tx = allData[txIndex];
    if (!tx || !tx._parsed) return;
    const nextVal = !Boolean(tx._parsed.isDlc);
    tx.is_dlc = nextVal;
    tx.dlc_checked = true;
    if (Array.isArray(tx.line_items) && tx.line_items.length === 1) {
        tx.line_items[0].is_dlc = nextVal;
    }
    await persistAndRefreshAfterPriceEdit('');
}

function updateItemPriceReconcileBar() {
    const bar = document.getElementById('ipReconcileBar');
    const tx = activeItemPriceTxIndex !== null ? allData[activeItemPriceTxIndex] : null;
    if (!bar || !tx || !tx._parsed) return;
    const p = tx._parsed;
    const t = i18n[currentLang];

    const sum = activeItemPriceRows.reduce((acc, r) => acc + (r.amount !== null ? r.amount : 0), 0);
    const diff = p.hasTotal ? (p.amount - sum) : 0;
    const isMatch = p.hasTotal && Math.abs(diff) < 0.02;

    const statusHtml = !p.hasTotal
        ? ''
        : (isMatch
            ? `<span class="ip-sum-ok">${escapeHtml(t.ipMatchOk)}</span>`
            : `<span class="ip-sum-diff">${escapeHtml(t.ipDiffLabel.replace('{diff}', (diff > 0 ? '+' : '') + fNum(diff) + ' ' + p.currency))}</span>`);

    bar.innerHTML = `
        <span>${escapeHtml(t.ipSumItems)} <b>${fNum(sum)} ${escapeHtml(p.currency)}</b></span>
        ${statusHtml}
    `;
}

function distributeRemainingEvenly() {
    const tx = activeItemPriceTxIndex !== null ? allData[activeItemPriceTxIndex] : null;
    if (!tx || !tx._parsed || !tx._parsed.hasTotal) return;
    const total = tx._parsed.amount;

    let targets = activeItemPriceRows.filter(r => r.amount === null);
    let remaining = total - activeItemPriceRows.reduce((s, r) => s + (r.amount !== null ? r.amount : 0), 0);

    if (targets.length === 0) {
        targets = activeItemPriceRows;
        remaining = total;
    }
    if (targets.length === 0 || remaining < 0) return;

    const baseShare = Math.floor((remaining / targets.length) * 100) / 100;
    let assigned = 0;
    targets.forEach((r, idx) => {
        if (idx === targets.length - 1) {
            r.amount = Math.max(0, Math.round((remaining - assigned) * 100) / 100);
        } else {
            r.amount = Math.max(0, baseShare);
            assigned += r.amount;
        }
    });
    renderItemPriceEditorRows();
}

function parsePastedHelpData() {
    const tx = activeItemPriceTxIndex !== null ? allData[activeItemPriceTxIndex] : null;
    const pasteEl = document.getElementById('ipPasteInput');
    const fbEl = document.getElementById('ipParseFeedback');
    const t = i18n[currentLang];
    if (!tx || !tx._parsed || !pasteEl) return;

    const parsed = parseHelpTransactionHtmlOrText(pasteEl.value, tx._parsed.currency);
    if (!parsed.items || parsed.items.length === 0) {
        if (fbEl) {
            fbEl.textContent = t.ipParsedNone;
            fbEl.classList.add('warn');
        }
        return;
    }

    // Сопоставляем распознанные строки с текущим списком позиций
    const usedParsed = new Set();
    let matchedCount = 0;
    activeItemPriceRows.forEach(row => {
        const low = row.name.toLowerCase();
        let idx = parsed.items.findIndex((pi, i) => !usedParsed.has(i) && pi.name.toLowerCase() === low);
        if (idx === -1) {
            idx = parsed.items.findIndex((pi, i) => !usedParsed.has(i) && (pi.name.toLowerCase().includes(low) || low.includes(pi.name.toLowerCase())));
        }
        if (idx !== -1) {
            usedParsed.add(idx);
            const pi = parsed.items[idx];
            if (pi.amount !== null) row.amount = pi.amount;
            if (pi.currency) row.currency = pi.currency;
            row.refunded = Boolean(pi.refunded);
            if (pi.bundle) row.bundle = pi.bundle;
            if (pi.line_item_id) row.line_item_id = pi.line_item_id;
            if (typeof pi.is_dlc === 'boolean') row.is_dlc = pi.is_dlc;
            if (pi.appid) row.appid = pi.appid;
            if (pi.parent_appid) row.parent_appid = pi.parent_appid;
            matchedCount++;
        }
    });

    // Если в вставленном чеке структура отличается (например, все позиции новые) — берём список из чека напрямую
    if (matchedCount === 0) {
        activeItemPriceRows = parsed.items.map(pi => ({ ...pi }));
        matchedCount = activeItemPriceRows.length;
    }

    renderItemPriceEditorRows();
    if (fbEl) {
        fbEl.textContent = t.ipParsedOk.replace('{n}', matchedCount);
        fbEl.classList.remove('warn');
    }
}

async function persistAndRefreshAfterPriceEdit(bannerMsg) {
    processData(allData);
    renderDashboard();
    renderSummaryTable();
    applyHistoryControls();
    updateSettingsDataStatus();
    if (typeof isShareCardOpen === 'function' && isShareCardOpen()) {
        renderShareCard();
    }

    if (userSettings.autoSaveJson) {
        const ok = await saveDatasetToStorage(allData, accountMeta, currentFileName);
        isDatasetPersisted = Boolean(ok);
        updateSettingsDataStatus();
    }
    if (bannerMsg) showInfo(bannerMsg);
}

async function saveItemPricesFromModal() {
    const tx = activeItemPriceTxIndex !== null ? allData[activeItemPriceTxIndex] : null;
    if (!tx || !tx._parsed) return;

    const cleaned = activeItemPriceRows
        .filter(r => r && r.name)
        .map(r => ({
            name: decodeEntities(r.name),
            amount: r.amount !== null && r.amount !== undefined ? Math.abs(Number(r.amount)) : null,
            currency: r.currency || tx._parsed.currency,
            refunded: Boolean(r.refunded),
            bundle: r.bundle || null,
            line_item_id: r.line_item_id || null,
            is_dlc: Boolean(r.is_dlc),
            appid: r.appid || null,
            parent_appid: r.parent_appid || null
        }));

    const isSingleItemTx = !tx._parsed.isMultiItemCart && cleaned.length === 1;
    if (isSingleItemTx) {
        tx.is_dlc = Boolean(cleaned[0].is_dlc);
        tx.dlc_checked = true;
        if (cleaned[0].appid) tx.app_id = cleaned[0].appid;
        if (cleaned[0].parent_appid) tx.parent_appid = cleaned[0].parent_appid;
        if (Array.isArray(tx.line_items) && tx.line_items.length > 0) {
            tx.line_items = cleaned;
            tx.line_items_source = 'manual';
        }
    } else if (cleaned.some(r => r.amount !== null)) {
        tx.line_items = cleaned;
        tx.line_items_source = 'manual';
        tx.dlc_checked = true;
    } else {
        delete tx.line_items;
        delete tx.line_items_source;
    }

    closeAllModals();
    await persistAndRefreshAfterPriceEdit(i18n[currentLang].ipSavedBanner);
}

async function clearItemPricesFromModal() {
    const tx = activeItemPriceTxIndex !== null ? allData[activeItemPriceTxIndex] : null;
    if (!tx) return;
    delete tx.line_items;
    delete tx.line_items_source;
    delete tx.is_dlc;
    delete tx.dlc_checked;
    delete tx.parent_appid;
    closeAllModals();
    await persistAndRefreshAfterPriceEdit('');
}

// ==================== АВТОСБОР ЦЕН И DLC (help.steampowered.com) ====================
function setBatchScanScope(scope) {
    if (scope !== 'all_store' && scope !== 'carts') return;
    batchScanScope = scope;
    document.getElementById('bpScopeAllBtn')?.classList.toggle('active', scope === 'all_store');
    document.getElementById('bpScopeCartsBtn')?.classList.toggle('active', scope === 'carts');
    refreshBatchPricesScript();
}

function openBatchPricesModal() {
    if (typeof openInstructionsView === 'function') {
        openInstructionsView('prices');
    }
}

function buildBatchHelpScript(transIds, accName, fetchDlcDetails = true) {
    const idsJson = JSON.stringify(transIds);
    const safeAcc = (accName || 'steam').replace(/[^a-zA-Z0-9_-]/g, '_');
    const langPath = currentLang === 'en' ? 'en' : 'ru';
    return `(async () => {
    if (!location.hostname.includes('help.steampowered.com')) {
        alert('Откройте https://help.steampowered.com/${langPath}/ и запустите скрипт в консоли на этой странице!');
        return;
    }

    const TRANS_IDS = ${idsJson};
    const FETCH_DLC_DETAILS = ${fetchDlcDetails ? 'true' : 'false'};
    window.__sfpStop = false;

    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const decEl = document.createElement('textarea');
    const dec = (s) => {
        if (!s) return '';
        let out = String(s);
        for (let i = 0; i < 2 && /&(?:#\\d+|#x[0-9a-f]+|[a-z]+);/i.test(out); i++) {
            decEl.innerHTML = out;
            if (decEl.value === out) break;
            out = decEl.value;
        }
        return out.replace(/\\u00a0/g, ' ').replace(/\\s+/g, ' ').trim();
    };
    const parsePrice = (txt) => {
        const clean = dec(txt);
        if (!clean) return null;
        if (/^(бесплатно|free)$/i.test(clean)) return { amount: 0, currency: '' };
        const m = clean.match(/([+-]?)\\s*[^\\d+-]*([\\d][\\d\\s.,]*\\d|\\d)/);
        if (!m) return null;
        let raw = m[2].replace(/\\s+/g, '');
        const lc = raw.lastIndexOf(','), ld = raw.lastIndexOf('.');
        if (lc !== -1 && ld !== -1) raw = lc > ld ? raw.replace(/\\./g, '').replace(',', '.') : raw.replace(/,/g, '');
        else if (lc !== -1) { const p = raw.split(','); raw = (p.length === 2 && p[1].length <= 2) ? p[0] + '.' + p[1] : raw.replace(/,/g, ''); }
        else if (ld !== -1 && raw.split('.').length > 2) raw = raw.replace(/\\./g, '');
        const amount = parseFloat((m[1] === '-' ? '-' : '') + raw);
        if (Number.isNaN(amount)) return null;
        const idx = clean.indexOf(m[2]);
        const rest = (clean.slice(0, idx) + ' ' + clean.slice(idx + m[2].length)).replace(/[+-]/g, '').trim();
        let currency = rest;
        if (/\\bUSD\\b/i.test(rest) || rest.includes('$')) currency = 'USD';
        else if (/\\bEUR\\b/i.test(rest) || rest.includes('€')) currency = 'EUR';
        else if (/\\bGBP\\b/i.test(rest) || rest.includes('£')) currency = 'GBP';
        else if (/руб\\.?|pуб\\.?|\\bRUB\\b|₽/i.test(rest)) currency = 'RUB';
        else if (/₴|\\bUAH\\b|грн/i.test(rest)) currency = 'UAH';
        else if (/₸|\\bKZT\\b/i.test(rest)) currency = 'KZT';
        return { amount: Math.abs(amount), currency };
    };

    const fetchWithRetry = async (url, label) => {
        for (let attempt = 1; attempt <= 4; attempt++) {
            try {
                const resp = await fetch(url, { credentials: 'same-origin' });
                if (resp.status === 429) {
                    const waitMs = 5000 * attempt;
                    console.warn(\`[Steam Finance Pro] 429 Rate Limit на \${label}, пауза \${waitMs / 1000}с...\`);
                    await sleep(waitMs);
                    continue;
                }
                if (!resp.ok) throw new Error('HTTP ' + resp.status);
                return await resp.text();
            } catch (err) {
                if (attempt === 4) {
                    console.warn(\`[Steam Finance Pro] Ошибка загрузки \${label}:\`, err);
                    return null;
                }
                await sleep(1800 * attempt);
            }
        }
        return null;
    };

    const extractHelpGameMeta = (doc) => {
        const byLineId = {};
        const byName = {};
        const list = [];
        doc.querySelectorAll('a[href*="HelpWithGame"]').forEach(a => {
            const href = a.getAttribute('href') || '';
            const appid = href.match(/[?&]appid=(\\d+)/i)?.[1] || null;
            const lid = href.match(/[?&]line_item=(\\d+)/i)?.[1] || null;
            const imgSrc = a.querySelector('img')?.getAttribute('src') || '';
            const parentAppId = imgSrc.match(/\\/apps\\/(\\d+)\\//i)?.[1] || null;
            const darkTxt = dec(a.querySelector('.help_wizard_button_dark')?.textContent || '');
            const fullTxt = dec(a.textContent || '');
            const isDlc = /\\(\\s*dlc\\s*\\)/i.test(darkTxt) || /\\(\\s*dlc\\s*\\)/i.test(fullTxt);
            let nm = fullTxt;
            const sp = a.querySelector('span');
            if (sp) {
                const cl = sp.cloneNode(true);
                cl.querySelectorAll('.help_wizard_button_dark').forEach(e => e.remove());
                nm = dec(cl.textContent || '');
            }
            nm = nm.replace(/\\(\\s*dlc\\s*\\)\\s*$/i, '').trim();
            const meta = { is_dlc: isDlc, appid, parent_appid: parentAppId, line_item_id: lid, name: nm };
            list.push(meta);
            if (lid) byLineId[lid] = meta;
            if (nm) byName[nm.toLowerCase()] = meta;
        });
        return { byLineId, byName, list };
    };

    const pricesByTransId = {};
    let okCount = 0;
    let failCount = 0;
    let dlcFoundCount = 0;
    console.log(\`[Steam Finance Pro] Старт: \${TRANS_IDS.length} чеков (DLC внутри корзин: \${FETCH_DLC_DETAILS ? 'ДА' : 'НЕТ'}). Для ранней остановки с сохранением введите: window.__sfpStop = true\`);

    for (let i = 0; i < TRANS_IDS.length; i++) {
        if (window.__sfpStop) {
            console.warn('[Steam Finance Pro] Остановлено пользователем — сохраняем собранные данные...');
            break;
        }
        const tid = TRANS_IDS[i];
        const html = await fetchWithRetry(\`https://help.steampowered.com/${langPath}/wizard/HelpWithTransaction?transid=\${tid}\`, tid);
        if (!html) {
            failCount++;
            continue;
        }

        const doc = new DOMParser().parseFromString(html, 'text/html');
        const purchaseDate = dec(doc.querySelector('.purchase_date')?.textContent || '') || null;
        const pageMeta = extractHelpGameMeta(doc);

        const bundleByName = {};
        const lineIdByName = {};
        const refundedByBtn = new Set();

        doc.querySelectorAll('.purchase_item_bundle').forEach(b => {
            const bName = dec(b.querySelector('.bundle_name a')?.textContent || b.querySelector('.bundle_name')?.textContent || '').replace(/^(набор|bundle)\\s*:\\s*/i, '');
            b.querySelectorAll('a.help_purchase_button').forEach(btn => {
                const nm = dec(btn.querySelector('.help_purchase_content')?.textContent || '');
                if (nm && bName) bundleByName[nm.toLowerCase()] = bName;
            });
        });
        doc.querySelectorAll('a.help_purchase_button').forEach(btn => {
            const nm = dec(btn.querySelector('.help_purchase_content')?.textContent || '');
            const lid = (btn.getAttribute('href') || '').match(/line_item=(\\d+)/i)?.[1] || null;
            if (nm && lid) lineIdByName[nm.toLowerCase()] = lid;
            const rt = dec(btn.querySelector('.help_purchase_right')?.textContent || '');
            if (nm && (btn.querySelector('.price_strikeout') || /средства возвращены|refunded/i.test(rt))) {
                refundedByBtn.add(nm.toLowerCase());
            }
        });

        const items = [];
        doc.querySelectorAll('.purchase_line_items > div').forEach(row => {
            const nm = dec(row.querySelector('.purchase_detail_field')?.textContent || '');
            if (!nm) return;
            const pr = parsePrice(row.querySelector('.refund_value')?.textContent || '');
            const low = nm.toLowerCase();
            const lid = lineIdByName[low] || null;
            const m = (lid && pageMeta.byLineId[lid]) || pageMeta.byName[low] || (pageMeta.list.length === 1 ? pageMeta.list[0] : null);
            items.push({
                name: nm,
                amount: pr ? pr.amount : null,
                currency: pr ? pr.currency : null,
                refunded: row.classList.contains('lineitem_price_strikeout') || refundedByBtn.has(low),
                bundle: bundleByName[low] || null,
                line_item_id: lid || m?.line_item_id || null,
                is_dlc: m ? Boolean(m.is_dlc) : null,
                appid: m?.appid || null,
                parent_appid: m?.parent_appid || null
            });
        });

        if (FETCH_DLC_DETAILS && items.length > 0 && pageMeta.list.length === 0) {
            for (const it of items) {
                if (window.__sfpStop) break;
                if (!it.line_item_id || typeof it.is_dlc === 'boolean') continue;
                await sleep(340);
                const liHtml = await fetchWithRetry(
                    \`https://help.steampowered.com/${langPath}/wizard/HelpWithMyPurchase?transid=\${tid}&line_item=\${it.line_item_id}\`,
                    \`\${tid}/\${it.line_item_id}\`
                );
                if (!liHtml) continue;
                const liDoc = new DOMParser().parseFromString(liHtml, 'text/html');
                const liMeta = extractHelpGameMeta(liDoc);
                const matched = liMeta.byLineId[it.line_item_id] || liMeta.byName[it.name.toLowerCase()] || (liMeta.list.length === 1 ? liMeta.list[0] : null);
                if (matched) {
                    it.is_dlc = Boolean(matched.is_dlc);
                    if (matched.appid) it.appid = matched.appid;
                    if (matched.parent_appid) it.parent_appid = matched.parent_appid;
                }
            }
        }

        if (items.length > 0) {
            items.forEach(it => { if (it.is_dlc === true) dlcFoundCount++; });
            pricesByTransId[tid] = { purchase_date: purchaseDate, line_items: items };
            okCount++;
        }

        if ((i + 1) % 10 === 0 || i === TRANS_IDS.length - 1) {
            console.log(\`[Steam Finance Pro] Прогресс: \${i + 1}/\${TRANS_IDS.length} (чеков: \${okCount}, DLC: \${dlcFoundCount}, ошибок: \${failCount})\`);
        }
        if (i < TRANS_IDS.length - 1 && !window.__sfpStop) await sleep(380);
    }

    const payload = {
        format_type: 'steam_item_prices',
        format_version: '5.0',
        includes_dlc_flags: true,
        exported_at: new Date().toISOString(),
        account_name: '${safeAcc}',
        prices_by_trans_id: pricesByTransId
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'steam_item_prices_${safeAcc}.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    console.log(\`[Steam Finance Pro] Готово! Собрано чеков: \${okCount}/\${TRANS_IDS.length}, найдено DLC: \${dlcFoundCount}.\`);
    return payload;
})();`;
}

function refreshBatchPricesScript() {
    const t = i18n[currentLang];
    const hasData = Array.isArray(allData) && allData.length > 0;
    const noticeEl = document.getElementById('bpNeedDataNotice');
    const grid = document.getElementById('bpStatsGrid');
    const codeEl = document.getElementById('batchPricesScriptCode');
    const copyBtn = document.getElementById('bpCopyBtn');
    const impBtn = document.getElementById('bpImportBtn');

    document.getElementById('bpScopeAllBtn')?.classList.toggle('active', batchScanScope === 'all_store');
    document.getElementById('bpScopeCartsBtn')?.classList.toggle('active', batchScanScope === 'carts');

    if (!hasData) {
        if (noticeEl) noticeEl.style.display = 'flex';
        if (grid) grid.style.display = 'none';
        if (codeEl) codeEl.textContent = '// ' + t.bpNeedMainJson;
        if (copyBtn) copyBtn.disabled = true;
        if (impBtn) impBtn.disabled = true;
        return;
    }

    if (noticeEl) noticeEl.style.display = 'none';
    if (grid) grid.style.display = 'grid';
    if (impBtn) impBtn.disabled = false;

    const st = getStoreDlcScanStats();
    const isAllScope = batchScanScope === 'all_store';
    const fetchDlcDetails = Boolean(document.getElementById('bpFetchDlcToggle')?.checked);
    const onlyMissing = Boolean(document.getElementById('bpOnlyMissingToggle')?.checked);

    if (grid) {
        if (isAllScope) {
            grid.innerHTML = `
                <div class="batch-stat-box"><span class="batch-stat-label">${escapeHtml(t.bpStatAllStore)}</span><span class="batch-stat-val">${st.totalStore}</span></div>
                <div class="batch-stat-box"><span class="batch-stat-label">${escapeHtml(t.bpStatDlcScanned)}</span><span class="batch-stat-val" style="color:var(--steam-teal);">${st.scannedStore}</span></div>
                <div class="batch-stat-box"><span class="batch-stat-label">${escapeHtml(t.bpStatDlcFound)}</span><span class="batch-stat-val" style="color:var(--steam-purple);">${st.dlcCount}</span></div>
            `;
        } else {
            grid.innerHTML = `
                <div class="batch-stat-box"><span class="batch-stat-label">${escapeHtml(t.bpStatTotal)}</span><span class="batch-stat-val">${st.totalCarts}</span></div>
                <div class="batch-stat-box"><span class="batch-stat-label">${escapeHtml(t.bpStatPriced)}</span><span class="batch-stat-val" style="color:var(--steam-teal);">${st.pricedCarts}</span></div>
                <div class="batch-stat-box"><span class="batch-stat-label">${escapeHtml(t.bpStatLeft)}</span><span class="batch-stat-val" style="color:var(--steam-orange);">${st.missingCarts}</span></div>
            `;
        }
    }

    let targetTxs = [];
    if (isAllScope) {
        targetTxs = onlyMissing
            ? st.storeTxs.filter(tx => !tx._parsed.dlcConfirmed || (tx._parsed.isMultiItemCart && !tx._parsed.hasExactLineItems))
            : st.storeTxs;
    } else {
        targetTxs = onlyMissing
            ? st.carts.filter(tx => !tx._parsed.hasExactLineItems || (fetchDlcDetails && !tx._parsed.dlcConfirmed))
            : st.carts;
    }
    const transIds = Array.from(new Set(targetTxs.map(tx => tx.trans_id).filter(Boolean)));

    if (transIds.length === 0) {
        if (codeEl) codeEl.textContent = '// ' + t.bpAllDoneHint;
        if (copyBtn) copyBtn.disabled = true;
    } else {
        if (codeEl) codeEl.textContent = buildBatchHelpScript(transIds, accountMeta?.account_name || 'steam', fetchDlcDetails);
        if (copyBtn) copyBtn.disabled = false;
    }
}

function copyBatchPricesScript() {
    const codeText = document.getElementById('batchPricesScriptCode')?.textContent.trim();
    const fb = document.getElementById('bpFeedback');
    const t = i18n[currentLang];
    if (!codeText) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(codeText).then(() => {
            if (fb) { fb.textContent = t.bpScriptCopied; fb.classList.remove('warn'); }
        }).catch(() => alert(t.copyFailed));
    } else {
        alert(t.copyFailed);
    }
}

function triggerPricesFileSelect() {
    const inp = document.getElementById('pricesFileInput');
    if (!inp) return;
    inp.value = '';
    inp.click();
}

function handlePricesFileEvent(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
        try {
            const rawText = String(ev.target.result || '').replace(/^\uFEFF/, '');
            const parsed = JSON.parse(rawText);
            await importItemPricesPayload(parsed);
        } catch (err) {
            console.error('Prices JSON parse error:', err);
            showError(i18n[currentLang].invalidJson);
        }
    };
    reader.readAsText(file);
}

async function importItemPricesPayload(parsed) {
    const t = i18n[currentLang];
    if (!allData || allData.length === 0) {
        showError(t.bpNeedMainJson);
        return;
    }

    const map = parsed?.prices_by_trans_id || (parsed?.format_type === 'steam_item_prices' ? {} : null);
    if (!map || typeof map !== 'object') {
        showError(t.invalidJson);
        return;
    }

    const totalInFile = Object.keys(map).length;
    let updatedCount = 0;
    let dlcMarkedCount = 0;

    allData.forEach(tx => {
        if (!tx || !tx.trans_id) return;
        const p = tx._parsed;
        if (p && (p.isRefund || p.isTechnical)) return;
        const entry = map[String(tx.trans_id)];
        if (!entry) return;
        const items = Array.isArray(entry) ? entry : (Array.isArray(entry.line_items) ? entry.line_items : []);
        if (items.length === 0) return;

        const normItems = items.map(li => ({
            name: decodeEntities(li.name || ''),
            amount: parseAmountValue(li.amount),
            currency: normalizeCurrency(li.currency || tx.total?.currency || mainCurrency),
            refunded: Boolean(li.refunded),
            bundle: li.bundle ? decodeEntities(li.bundle) : null,
            line_item_id: li.line_item_id ? String(li.line_item_id) : null,
            is_dlc: typeof li.is_dlc === 'boolean' ? li.is_dlc : null,
            appid: li.appid ? String(li.appid) : null,
            parent_appid: li.parent_appid ? String(li.parent_appid) : null
        })).filter(li => li.name);

        if (normItems.length === 0) return;

        const hasAnyBoolDlc = normItems.some(li => typeof li.is_dlc === 'boolean');
        normItems.forEach(li => { if (li.is_dlc === true) dlcMarkedCount++; });

        const isSingleNonCart = p && !p.isMultiItemCart && normItems.length === 1;
        if (isSingleNonCart) {
            if (typeof normItems[0].is_dlc === 'boolean') {
                tx.is_dlc = normItems[0].is_dlc;
                tx.dlc_checked = true;
            }
            if (normItems[0].appid) tx.app_id = normItems[0].appid;
            if (normItems[0].parent_appid) tx.parent_appid = normItems[0].parent_appid;
            if (entry.purchase_date) tx.purchase_time_detail = decodeEntities(entry.purchase_date);
        } else {
            tx.line_items = normItems;
            tx.line_items_source = 'auto';
            if (hasAnyBoolDlc) tx.dlc_checked = true;
            if (entry.purchase_date) tx.purchase_time_detail = decodeEntities(entry.purchase_date);
        }
        updatedCount++;
    });

    closeAllModals();
    const msg = t.bpImportedBanner
        .replace('{updated}', updatedCount)
        .replace('{total}', totalInFile)
        .replace('{dlc}', dlcMarkedCount);
    await persistAndRefreshAfterPriceEdit(msg);
    if (typeof isInstructionsViewOpen === 'function' && isInstructionsViewOpen() && activeInstructionsTab === 'prices') {
        refreshBatchPricesScript();
    }
}
