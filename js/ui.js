// Интерфейс: модалки, настройки, дашборд, графики Chart.js, топы, сводная и детальная таблицы

function updateExpandBtnLabel() {
    const t = i18n[currentLang];
    const el = document.getElementById('i18n-expandTable');
    if (el) el.textContent = isHistoryExpanded ? t.collapseTable : t.expandTable;
    const histBtn = document.getElementById('historyExpandBtn');
    if (histBtn) histBtn.classList.toggle('btn-expand-active', Boolean(isHistoryExpanded));

    const gExpanded = Boolean(userSettings.fullHeightGifts);
    const pExpanded = Boolean(userSettings.fullHeightPurchases);
    const gLbl = document.getElementById('topGiftsExpandLabel');
    const pLbl = document.getElementById('topPurchasesExpandLabel');
    const gBtn = document.getElementById('topGiftsExpandBtn');
    const pBtn = document.getElementById('topPurchasesExpandBtn');
    if (gLbl) gLbl.textContent = gExpanded ? t.collapseTable : t.expandTable;
    if (pLbl) pLbl.textContent = pExpanded ? t.collapseTable : t.expandTable;
    if (gBtn) gBtn.classList.toggle('btn-expand-active', gExpanded);
    if (pBtn) pBtn.classList.toggle('btn-expand-active', pExpanded);
}

function toggleHistoryHeight() {
    onFullHeightChange(!isHistoryExpanded);
}

function toggleTopPanelHeight(panel) {
    if (panel === 'gifts') {
        userSettings.fullHeightGifts = !userSettings.fullHeightGifts;
    } else if (panel === 'purchases') {
        userSettings.fullHeightPurchases = !userSettings.fullHeightPurchases;
    } else {
        return;
    }
    persistUserSettings();
    applyAllSettings(true);
}

function onFullHeightTopsChange(checked) {
    const val = Boolean(checked);
    userSettings.fullHeightGifts = val;
    userSettings.fullHeightPurchases = val;
    persistUserSettings();
    applyAllSettings(true);
}

function setLanguage(lang) {
    currentLang = lang;
    try { localStorage.setItem(SFP_LS_LANG_KEY, lang); } catch (e) {}
    const t = i18n[lang];

    const flagCode = lang === 'ru' ? 'ru' : 'us';
    const langLabel = lang === 'ru' ? 'RU' : 'EN';
    document.getElementById('langBtn').innerHTML = `<img src="https://flagcdn.com/24x18/${flagCode}.png" alt="${langLabel}"> ${langLabel}`;
    document.documentElement.lang = lang;

    for (const key in t) {
        const el = document.getElementById(`i18n-${key}`);
        if (el) el.innerHTML = t[key];
    }
    updateExpandBtnLabel();

    const searchInput = document.getElementById('historySearch');
    if (searchInput) searchInput.placeholder = t.searchPlaceholder;

    document.getElementById('settingsLangRuBtn')?.classList.toggle('active', lang === 'ru');
    document.getElementById('settingsLangEnBtn')?.classList.toggle('active', lang === 'en');
    updateSettingsDataStatus();
    updateFullscreenBackLabels();

    if (allData && allData.length > 0) {
        renderAccountBanner();
        renderDashboard();
        renderSummaryTable();
        applyHistoryControls();
        if (typeof isShareCardOpen === 'function' && isShareCardOpen()) {
            populateSharePeriodOptions();
            renderShareCard();
        }
        if (isInstructionsViewOpen() && activeInstructionsTab === 'prices') {
            refreshBatchPricesScript();
        }
        if (document.getElementById('itemPricesModal')?.classList.contains('open')) {
            renderItemPriceEditorRows();
        }
        if (typeof renderExtrasPanel === 'function') {
            renderExtrasPanel();
        }
    }
}

function toggleLanguage() {
    setLanguage(currentLang === 'ru' ? 'en' : 'ru');
}

function showError(msg) {
    const el = document.getElementById('errorBanner');
    if (!msg) {
        el.style.display = 'none';
        el.textContent = '';
    } else {
        el.textContent = msg;
        el.style.display = 'block';
    }
}

function showInfo(msg) {
    const el = document.getElementById('infoBanner');
    const txt = document.getElementById('infoBannerText');
    if (!el || !txt) return;
    if (!msg) {
        el.classList.remove('show');
        txt.textContent = '';
    } else {
        txt.textContent = msg;
        el.classList.add('show');
    }
}

function triggerFileSelect() {
    fileInput.value = '';
    fileInput.click();
}

function closeAllModals() {
    const ipModal = document.getElementById('itemPricesModal');
    const overlay = document.getElementById('overlay');
    if (ipModal) ipModal.classList.remove('open');
    if (overlay) overlay.style.display = 'none';
}

function isSettingsViewOpen() {
    return activeMainView === 'settings';
}

function isInstructionsViewOpen() {
    return activeMainView === 'instructions';
}

function updateFullscreenBackLabels() {
    const t = i18n[currentLang];
    const hasData = Array.isArray(allData) && allData.length > 0;
    const setLbl = document.getElementById('i18n-settingsBackBtn');
    const insLbl = document.getElementById('i18n-instrBackBtn');
    if (setLbl) setLbl.textContent = hasData ? t.settingsBackBtn : t.settingsBackEmptyBtn;
    if (insLbl) insLbl.textContent = hasData ? t.instrBackBtn : t.settingsBackEmptyBtn;
}

function showMainView(viewName, subTab = null) {
    closeAllModals();
    const hasData = Array.isArray(allData) && allData.length > 0;
    if (viewName === 'share' && !hasData) viewName = 'dashboard';

    activeMainView = viewName || 'dashboard';

    const dropEl = document.getElementById('dropZone');
    const resEl = document.getElementById('results');
    const shareEl = document.getElementById('shareCardView');
    const setEl = document.getElementById('settingsView');
    const instrEl = document.getElementById('instructionsView');

    if (dropEl) dropEl.style.display = 'none';
    if (resEl) resEl.style.display = 'none';
    if (shareEl) { shareEl.style.display = 'none'; shareEl.classList.remove('open'); }
    if (setEl) { setEl.style.display = 'none'; setEl.classList.remove('open'); }
    if (instrEl) { instrEl.style.display = 'none'; instrEl.classList.remove('open'); }

    document.getElementById('instructionsBtn')?.classList.toggle('active', activeMainView === 'instructions');
    document.getElementById('shareCardBtn')?.classList.toggle('active', activeMainView === 'share');
    document.getElementById('settingsBtn')?.classList.toggle('active', activeMainView === 'settings');

    updateFullscreenBackLabels();

    if (activeMainView === 'dashboard') {
        if (hasData) {
            if (resEl) resEl.style.display = 'block';
            renderCharts();
            if (typeof renderExtrasCharts === 'function') renderExtrasCharts();
        } else {
            if (dropEl) dropEl.style.display = 'block';
        }
    } else if (activeMainView === 'settings') {
        syncSettingsModalControls();
        updateSettingsDataStatus();
        if (setEl) { setEl.style.display = 'flex'; setEl.classList.add('open'); }
        window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (activeMainView === 'instructions') {
        if (instrEl) { instrEl.style.display = 'flex'; instrEl.classList.add('open'); }
        setInstructionsTab(subTab || activeInstructionsTab || 'history');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (activeMainView === 'share') {
        if (typeof loadShareSettingsFromStorage === 'function') loadShareSettingsFromStorage();
        if (shareEl) { shareEl.style.display = 'flex'; shareEl.classList.add('open'); }
        if (typeof populateSharePeriodOptions === 'function') populateSharePeriodOptions();
        if (typeof syncShareModalControls === 'function') syncShareModalControls();
        if (typeof setShareFeedback === 'function') setShareFeedback('');
        if (typeof loadSavedCustomAvatar === 'function') {
            loadSavedCustomAvatar().then(() => {
                if (typeof syncCustomAvatarUi === 'function') syncCustomAvatarUi();
                if (typeof renderShareCard === 'function') renderShareCard();
            });
        } else if (typeof renderShareCard === 'function') {
            renderShareCard();
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
}

function setInstructionsTab(tab) {
    const valid = ['history', 'prices', 'licenses', 'legend'];
    const target = valid.includes(tab) ? tab : 'history';
    activeInstructionsTab = target;

    const map = {
        history: ['instrTabBtnHistory', 'instrPaneHistory'],
        prices: ['instrTabBtnPrices', 'instrPanePrices'],
        licenses: ['instrTabBtnLicenses', 'instrPaneLicenses'],
        legend: ['instrTabBtnLegend', 'instrPaneLegend']
    };
    Object.entries(map).forEach(([k, [btnId, paneId]]) => {
        document.getElementById(btnId)?.classList.toggle('active', k === target);
        const pane = document.getElementById(paneId);
        if (pane) pane.style.display = k === target ? 'flex' : 'none';
    });

    if (target === 'prices' && typeof refreshBatchPricesScript === 'function') {
        refreshBatchPricesScript();
    }
    if (target === 'licenses') {
        const codeEl = document.getElementById('licensesExportScriptCode');
        if (codeEl && typeof STEAM_LICENSES_EXPORT_SCRIPT === 'string' && !codeEl.textContent) {
            codeEl.textContent = STEAM_LICENSES_EXPORT_SCRIPT;
        }
        if (typeof updateExtrasImportPreview === 'function') updateExtrasImportPreview();
    }
}

function openInstructionsView(tab = 'history', extrasDefaultCat = 'auto') {
    if (tab === 'licenses') {
        const catSel = document.getElementById('extrasImportCategory');
        const modeSel = document.getElementById('extrasImportMode');
        if (catSel && ['auto', 'key', 'received_gift'].includes(extrasDefaultCat)) catSel.value = extrasDefaultCat;
        if (modeSel) modeSel.value = 'merge';
    }
    showMainView('instructions', tab);
}

function closeInstructionsView() {
    showMainView('dashboard');
}

function toggleInstructions() {
    if (isInstructionsViewOpen()) closeInstructionsView();
    else openInstructionsView(activeInstructionsTab || 'history');
}

function toggleLegend() {
    openInstructionsView('legend');
}

function openSettingsView() {
    showMainView('settings');
}

function closeSettingsView() {
    showMainView('dashboard');
}

function toggleSettings() {
    if (isSettingsViewOpen()) closeSettingsView();
    else openSettingsView();
}

function syncSettingsModalControls() {
    const scaleVal = userSettings.fontScale;
    const rangeEl = document.getElementById('fontScaleRange');
    const pillEl = document.getElementById('fontScaleValue');
    if (rangeEl) rangeEl.value = String(scaleVal);
    if (pillEl) pillEl.textContent = scaleVal + '%';
    document.querySelectorAll('#fontScalePresets .preset-btn').forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.getAttribute('data-scale'), 10) === scaleVal);
    });

    const compactEl = document.getElementById('settingCompactToggle');
    if (compactEl) compactEl.checked = Boolean(userSettings.compactMode);

    const hideSysEl = document.getElementById('settingHideSystemToggle');
    if (hideSysEl) hideSysEl.checked = Boolean(userSettings.hideSystemInAll);

    const fullH = document.getElementById('settingFullHeightToggle');
    if (fullH) fullH.checked = Boolean(userSettings.fullHeightHistory);

    const fullTopsEl = document.getElementById('settingFullHeightTopsToggle');
    if (fullTopsEl) fullTopsEl.checked = Boolean(userSettings.fullHeightGifts && userSettings.fullHeightPurchases);

    const autoSaveEl = document.getElementById('settingAutoSaveToggle');
    if (autoSaveEl) autoSaveEl.checked = Boolean(userSettings.autoSaveJson);

    document.getElementById('settingsLangRuBtn')?.classList.toggle('active', currentLang === 'ru');
    document.getElementById('settingsLangEnBtn')?.classList.toggle('active', currentLang === 'en');
    document.getElementById('settingsChartBarBtn')?.classList.toggle('active', chartMode === 'bar');
    document.getElementById('settingsChartLineBtn')?.classList.toggle('active', chartMode === 'line');
    document.getElementById('chartModeBarBtn')?.classList.toggle('active', chartMode === 'bar');
    document.getElementById('chartModeLineBtn')?.classList.toggle('active', chartMode === 'line');
}

function updateSettingsDataStatus() {
    const box = document.getElementById('settingsStorageStatus');
    const sumGrid = document.getElementById('settingsSummaryGrid');
    const t = i18n[currentLang];
    const loc = currentLang === 'ru' ? 'ru-RU' : 'en-US';
    const hasData = Array.isArray(allData) && allData.length > 0;
    const extrasCounts = typeof getExtrasCounts === 'function'
        ? getExtrasCounts('all')
        : { keys: 0, receivedGifts: 0, store: 0, total: 0 };
    const hasExtras = (extrasCounts.total || 0) > 0;
    const pricesMapCount = typeof getExportablePricesMap === 'function'
        ? Object.keys(getExportablePricesMap()).length
        : 0;
    const dlcStats = hasData && typeof getStoreDlcScanStats === 'function'
        ? getStoreDlcScanStats()
        : { totalCarts: 0, pricedCarts: 0, dlcCount: 0 };

    const setDis = (id, disabled) => {
        const el = document.getElementById(id);
        if (el) el.disabled = Boolean(disabled);
    };
    setDis('settingsExportJsonBtn', !hasData);
    setDis('settingsExportPricesBtn', pricesMapCount === 0);
    setDis('settingsExportExtrasBtn', !hasExtras);
    setDis('settingsExportBackupBtn', !hasData && !hasExtras);
    setDis('settingsBatchPricesBtn', !hasData);
    setDis('settingsImportPricesBtn', !hasData);
    setDis('settingsClearExtrasBtn', !hasExtras);
    setDis('settingsResetJsonBtn', !hasData && !isDatasetPersisted);

    if (sumGrid) {
        const cartsStr = hasData ? `${dlcStats.pricedCarts}/${dlcStats.totalCarts} · DLC ${dlcStats.dlcCount}` : '—';
        const licStr = hasExtras ? `🔑 ${extrasCounts.keys} · 🎁 ${extrasCounts.receivedGifts}` : '0';
        sumGrid.innerHTML = `
            <div class="batch-stat-box"><span class="batch-stat-label">${escapeHtml(t.settingsSumTx)}</span><span class="batch-stat-val">${hasData ? allData.length.toLocaleString(loc) : '0'}</span></div>
            <div class="batch-stat-box"><span class="batch-stat-label">${escapeHtml(t.settingsSumCartsDlc)}</span><span class="batch-stat-val" style="color:var(--steam-teal); font-size:0.98rem;">${escapeHtml(cartsStr)}</span></div>
            <div class="batch-stat-box"><span class="batch-stat-label">${escapeHtml(t.settingsSumLicenses)}</span><span class="batch-stat-val" style="color:var(--steam-purple); font-size:0.98rem;">${escapeHtml(licStr)}</span></div>
        `;
    }

    if (!box) return;
    if (!hasData) {
        box.innerHTML = `<div class="storage-status-main">${escapeHtml(t.storageStatusEmpty)}</div><div>${escapeHtml(t.storageStatusEmptyHint)}</div>`;
        return;
    }

    const accName = accountMeta?.persona_name || accountMeta?.account_name || '';
    const titleParts = [];
    if (accName) titleParts.push(decodeEntities(accName));
    if (currentFileName) titleParts.push(currentFileName);
    const mainTitle = titleParts.join(' · ') || 'steam_wallet_history.json';
    const countLine = t.storageStatusLoaded.replace('{count}', allData.length.toLocaleString(loc));
    const persistLine = isDatasetPersisted
        ? `<span style="color:var(--steam-green);">● ${escapeHtml(t.storageStatusSaved)}</span>`
        : `<span style="color:var(--steam-orange);">○ ${escapeHtml(t.storageStatusNotSaved)}</span>`;

    box.innerHTML = `<div class="storage-status-main">${escapeHtml(mainTitle)}</div><div>${escapeHtml(countLine)} · ${persistLine}</div>`;
}

let fontScaleChartTimer = null;
function applyAllSettings(skipChartRedraw = false) {
    document.documentElement.style.setProperty('--ui-scale', String(userSettings.fontScale / 100));
    document.body.classList.toggle('compact-mode', Boolean(userSettings.compactMode));

    isHistoryExpanded = Boolean(userSettings.fullHeightHistory);
    const wrap = document.getElementById('historyTableScroll');
    if (wrap) wrap.classList.toggle('expanded', isHistoryExpanded);

    const giftsPanel = document.getElementById('topGiftsPanel');
    const purchasesPanel = document.getElementById('topPurchasesPanel');
    if (giftsPanel) giftsPanel.classList.toggle('expanded', Boolean(userSettings.fullHeightGifts));
    if (purchasesPanel) purchasesPanel.classList.toggle('expanded', Boolean(userSettings.fullHeightPurchases));
    updateExpandBtnLabel();

    chartMode = userSettings.chartMode === 'line' ? 'line' : 'bar';
    syncSettingsModalControls();

    if (!skipChartRedraw && allData && allData.length > 0) {
        clearTimeout(fontScaleChartTimer);
        fontScaleChartTimer = setTimeout(() => {
            renderCharts();
            if (typeof renderExtrasCharts === 'function') renderExtrasCharts();
        }, 60);
    }
}

function setFontScale(val) {
    const num = Math.max(75, Math.min(140, parseInt(val, 10) || 100));
    userSettings.fontScale = num;
    persistUserSettings();
    applyAllSettings(false);
}

function onFontScaleInput(val) {
    setFontScale(val);
}

function onCompactModeChange(checked) {
    userSettings.compactMode = Boolean(checked);
    persistUserSettings();
    applyAllSettings(false);
}

function onHideSystemChange(checked) {
    userSettings.hideSystemInAll = Boolean(checked);
    persistUserSettings();
    syncSettingsModalControls();
    if (allData && allData.length > 0) {
        applyHistoryControls();
    }
}

function onFullHeightChange(checked) {
    userSettings.fullHeightHistory = Boolean(checked);
    persistUserSettings();
    applyAllSettings(true);
}

async function onAutoSaveChange(checked) {
    userSettings.autoSaveJson = Boolean(checked);
    persistUserSettings();
    if (userSettings.autoSaveJson && allData && allData.length > 0) {
        const ok = await saveDatasetToStorage(allData, accountMeta, currentFileName);
        isDatasetPersisted = Boolean(ok);
    } else if (!userSettings.autoSaveJson) {
        await clearDatasetFromStorage();
        isDatasetPersisted = false;
    }
    updateSettingsDataStatus();
}

function loadJsonFromSettings() {
    closeAllModals();
    triggerFileSelect();
}

async function resetJsonFromSettings() {
    await clearSavedData();
    closeAllModals();
}

async function resetUserSettings() {
    userSettings = { ...DEFAULT_SETTINGS };
    persistUserSettings();
    applyAllSettings(false);
    if (allData && allData.length > 0) {
        if (userSettings.autoSaveJson && !isDatasetPersisted) {
            isDatasetPersisted = Boolean(await saveDatasetToStorage(allData, accountMeta, currentFileName));
        }
        applyHistoryControls();
    }
    updateSettingsDataStatus();
}

function toggleSection(contentId, iconId) {
    const content = document.getElementById(contentId);
    const icon = document.getElementById(iconId);
    if (content.style.display === 'none') {
        content.style.display = 'block';
        if (icon) icon.innerText = '▲';
        if (contentId === 'extrasContent' && typeof renderExtrasCharts === 'function') {
            renderExtrasCharts();
        }
    } else {
        content.style.display = 'none';
        if (icon) icon.innerText = '▼';
    }
}

function copyScript() {
    const codeText = document.getElementById('exportScriptCode')?.textContent?.trim() || '';
    const fb = document.getElementById('instrHistoryFeedback');
    const t = i18n[currentLang];
    if (!codeText) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(codeText).then(() => {
            if (fb) { fb.textContent = t.scriptCopied; fb.classList.remove('warn'); }
            else showInfo(t.scriptCopied);
        }).catch(() => {
            if (fb) { fb.textContent = t.copyFailed; fb.classList.add('warn'); }
            else alert(t.copyFailed);
        });
    } else {
        if (fb) { fb.textContent = t.copyFailed; fb.classList.add('warn'); }
        else alert(t.copyFailed);
    }
}

function setChartMode(mode) {
    if (chartMode === mode) return;
    chartMode = mode;
    userSettings.chartMode = mode;
    persistUserSettings();
    syncSettingsModalControls();
    if (allData && allData.length > 0) renderCharts();
}

function setGiftSort(mode) {
    if (giftSortMode === mode) return;
    giftSortMode = mode;
    document.getElementById('giftSortAmtBtn')?.classList.toggle('active', giftSortMode === 'amount');
    document.getElementById('giftSortCntBtn')?.classList.toggle('active', giftSortMode === 'count');
    renderTopGifts();
}

function setTopPurchasesFilter(filterKey) {
    topPurchasesFilter = filterKey;
    renderTopPurchases();
}

function setTopPurchasesDlcFilter(mode) {
    if (!['all', 'no_dlc', 'only_dlc'].includes(mode)) return;
    topPurchasesDlcFilter = mode;
    document.getElementById('tpDlcAllBtn')?.classList.toggle('active', mode === 'all');
    document.getElementById('tpDlcNoBtn')?.classList.toggle('active', mode === 'no_dlc');
    document.getElementById('tpDlcOnlyBtn')?.classList.toggle('active', mode === 'only_dlc');
    renderTopPurchases();
}

function analyze(data, meta = null) {
    allData = data;
    accountMeta = meta;
    expandedYears = new Set();
    topPurchasesFilter = 'all_years';
    activeFilterState = { year: null, month: null, cat: null, singleIndex: null, recipientKey: null, recipientName: null };
    document.getElementById('historySearch').value = '';
    document.getElementById('historyTypeSelect').value = '';

    const shareBtn = document.getElementById('shareCardBtn');
    if (shareBtn) {
        shareBtn.style.display = 'inline-flex';
        shareBtn.classList.remove('active');
    }
    activeMainView = 'dashboard';
    document.getElementById('dropZone').style.display = 'none';
    ['shareCardView', 'settingsView', 'instructionsView'].forEach(id => {
        const el = document.getElementById(id);
        if (el) { el.style.display = 'none'; el.classList.remove('open'); }
    });
    ['instructionsBtn', 'shareCardBtn', 'settingsBtn'].forEach(id => {
        document.getElementById(id)?.classList.remove('active');
    });
    document.getElementById('results').style.display = 'block';
    updateFullscreenBackLabels();

    processData(data);
    renderAccountBanner();
    renderDashboard();
    renderSummaryTable();
    applyHistoryControls();
    if (typeof renderExtrasPanel === 'function') renderExtrasPanel();
    updateSettingsDataStatus();
}

function renderAccountBanner() {
    const banner = document.getElementById('accountBanner');
    if (!accountMeta || (!accountMeta.persona_name && !accountMeta.account_name)) {
        banner.style.display = 'none';
        return;
    }

    const t = i18n[currentLang];
    const profileUrl = safeUrl(accountMeta.profile_url);
    const avatarUrl = safeUrl(accountMeta.avatar_url);
    const displayName = escapeHtml(decodeEntities(accountMeta.persona_name || accountMeta.account_name));
    const loginName = accountMeta.account_name ? escapeHtml(accountMeta.account_name) : '';

    const nameHtml = profileUrl
        ? `<a class="account-persona" href="${escapeHtml(profileUrl)}" target="_blank" rel="noopener noreferrer">${displayName}</a>`
        : `<span class="account-persona">${displayName}</span>`;

    const avatarHtml = avatarUrl
        ? `<img class="account-avatar" src="${escapeHtml(avatarUrl)}" alt="${displayName}">`
        : '';

    const metaItems = [];
    if (accountMeta.current_wallet_balance && accountMeta.current_wallet_balance.amount !== null) {
        const wb = accountMeta.current_wallet_balance;
        metaItems.push(`
            <div class="account-meta-item">
                <span class="account-meta-label">${t.accWallet}</span>
                <span class="account-meta-value" style="color: var(--steam-green);">${fNum(wb.amount)} ${escapeHtml(normalizeCurrency(wb.currency))}</span>
            </div>
        `);
    }
    if (typeof accountMeta.wishlist_count === 'number') {
        metaItems.push(`
            <div class="account-meta-item">
                <span class="account-meta-label">${t.accWishlist}</span>
                <span class="account-meta-value">${accountMeta.wishlist_count}</span>
            </div>
        `);
    }
    if (accountMeta.country) {
        metaItems.push(`
            <div class="account-meta-item">
                <span class="account-meta-label">${t.accRegion}</span>
                <span class="account-meta-value">${escapeHtml(accountMeta.country)}</span>
            </div>
        `);
    }
    if (accountMeta.exported_at) {
        const d = new Date(accountMeta.exported_at);
        const formatted = Number.isNaN(d.getTime())
            ? accountMeta.exported_at
            : d.toLocaleDateString(currentLang === 'ru' ? 'ru-RU' : 'en-US');
        metaItems.push(`
            <div class="account-meta-item">
                <span class="account-meta-label">${t.accExported}</span>
                <span class="account-meta-value">${escapeHtml(formatted)}</span>
            </div>
        `);
    }

    banner.innerHTML = `
        <div class="account-profile">
            ${avatarHtml}
            <div>
                <div class="account-name-row">
                    ${nameHtml}
                    ${accountMeta.country ? `<span class="account-pill">${escapeHtml(accountMeta.country)}</span>` : ''}
                </div>
                ${loginName ? `<div class="account-login">@${loginName}${accountMeta.steam_id ? ' · SteamID ' + escapeHtml(accountMeta.steam_id) : ''}</div>` : ''}
            </div>
        </div>
        <div class="account-meta-stats">${metaItems.join('')}</div>
    `;
    banner.style.display = 'flex';
}

function renderTopGifts() {
    const t = i18n[currentLang];
    const container = document.getElementById('statTopGifts');
    const countPill = document.getElementById('topGiftsCountPill');
    const footer = document.getElementById('topGiftsFooter');

    const sortedGifts = Object.values(giftRecipients).sort((a, b) => {
        const aMain = a.amounts[mainCurrency] || 0;
        const bMain = b.amounts[mainCurrency] || 0;
        if (giftSortMode === 'count') {
            if (b.count !== a.count) return b.count - a.count;
            return bMain - aMain;
        }
        if (bMain !== aMain) return bMain - aMain;
        return b.count - a.count;
    });

    if (countPill) countPill.textContent = sortedGifts.length;

    if (sortedGifts.length === 0) {
        container.innerHTML = `<div style="color:var(--text-muted); padding: 1rem 0.25rem;">${t.noData}</div>`;
        footer.style.display = 'none';
        return;
    }

    const maxMetric = Math.max(
        1,
        ...sortedGifts.map(g => giftSortMode === 'count' ? g.count : (g.amounts[mainCurrency] || 0))
    );

    container.innerHTML = sortedGifts.map((g, idx) => {
        const rank = idx + 1;
        const rankClass = rank <= 3 ? ` rank-${rank}` : '';
        const metricVal = giftSortMode === 'count' ? g.count : (g.amounts[mainCurrency] || 0);
        const pct = Math.max(4, Math.min(100, Math.round((metricVal / maxMetric) * 100)));

        const amtHtml = Object.entries(g.amounts)
            .filter(([, v]) => v > 0)
            .map(([c, v]) => `${g.isApprox ? '~' : ''}${fNum(v)} <small>${escapeHtml(c)}</small>`)
            .join('<br>') || '—';

        const safeProfile = safeUrl(g.profileUrl);
        const nameHtml = safeProfile
            ? `<a class="recipient-link" href="${escapeHtml(safeProfile)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(g.name)}">${escapeHtml(g.name)}</a>`
            : `<span style="color:#fff; font-weight:600;" title="${escapeHtml(g.name)}">${escapeHtml(g.name)}</span>`;

        return `<div class="gift-row">
            <div class="gift-bar-fill" style="width:${pct}%;"></div>
            <span class="rank-badge${rankClass}">${rank}</span>
            <span class="gift-name-col">${nameHtml}</span>
            <span class="gift-count-pill">${g.count} ${t.pcs}</span>
            <span class="gift-amt-col">${amtHtml}</span>
            <button class="btn small-action-btn" data-recipient-key="${escapeHtml(g.key)}" data-recipient-name="${escapeHtml(g.name)}" onclick="filterByRecipientBtn(this)" title="${escapeHtml(t.showInHistory)}">🔍</button>
        </div>`;
    }).join('');

    const hasAnySplit = sortedGifts.some(g => g.isApprox);
    if (hasAnySplit) {
        footer.textContent = `~ ${t.approxSplitHint}`;
        footer.style.display = 'block';
    } else {
        footer.style.display = 'none';
    }
}

function updateBatchPricesButton() {
    const btn = document.getElementById('batchPricesOpenBtn');
    const pill = document.getElementById('batchPricesProgressPill');
    if (!btn || !pill) return;
    const st = getStoreDlcScanStats();
    if (st.totalStore === 0 && st.totalCarts === 0) {
        btn.style.display = 'none';
        return;
    }
    btn.style.display = 'inline-flex';
    const allDone = st.totalStore > 0 ? (st.scannedStore >= st.totalStore && st.missingCarts === 0) : (st.pricedCarts > 0 && st.missingCarts === 0);
    btn.classList.toggle('has-prices', allDone);
    pill.textContent = st.totalCarts > 0
        ? `(${st.pricedCarts}/${st.totalCarts}${st.dlcCount > 0 ? ' · DLC ' + st.dlcCount : ''})`
        : (st.dlcCount > 0 ? `(DLC ${st.dlcCount})` : '');
}

function renderTopPurchases() {
    const t = i18n[currentLang];
    const pillsEl = document.getElementById('topPurchasesYearPills');
    const bodyEl = document.getElementById('statTopPurchases');
    const noteEl = document.getElementById('topPurchasesModeNote');
    updateBatchPricesButton();

    const matchTpDlc = (p) => {
        if (topPurchasesDlcFilter === 'no_dlc') return !p.isDlc;
        if (topPurchasesDlcFilter === 'only_dlc') return Boolean(p.isDlc);
        return true;
    };
    const filteredTopByYear = {};
    Object.keys(topPurchasesByYear).forEach(y => {
        if (y === '??') return;
        const arr = (topPurchasesByYear[y] || []).filter(matchTpDlc);
        if (arr.length > 0) filteredTopByYear[y] = arr;
    });

    const validYears = Object.keys(filteredTopByYear)
        .sort((a, b) => Number(b) - Number(a));

    if (validYears.length === 0) {
        pillsEl.innerHTML = '';
        noteEl.textContent = '';
        bodyEl.innerHTML = `<div style="color:var(--text-muted); padding: 1rem 0.25rem;">${t.noData}</div>`;
        return;
    }

    if (topPurchasesFilter !== 'all_years' && topPurchasesFilter !== 'all_time' && !validYears.includes(topPurchasesFilter)) {
        topPurchasesFilter = 'all_years';
    }

    const pills = [
        `<button class="year-pill${topPurchasesFilter === 'all_years' ? ' active' : ''}" onclick="setTopPurchasesFilter('all_years')">${escapeHtml(t.pillAllYears)}</button>`,
        `<button class="year-pill${topPurchasesFilter === 'all_time' ? ' active' : ''}" onclick="setTopPurchasesFilter('all_time')">${escapeHtml(t.pillAllTimeTop)}</button>`,
        ...validYears.map(y =>
            `<button class="year-pill${topPurchasesFilter === y ? ' active' : ''}" onclick="setTopPurchasesFilter('${escapeHtml(y)}')">${escapeHtml(y)}</button>`
        )
    ];
    pillsEl.innerHTML = pills.join('');

    const buildTpMetaAndBtn = (p, showYearTag) => {
        const dlcBadge = p.isDlc
            ? `<span class="dlc-badge${p.dlcConfirmed ? '' : ' is-heuristic'}">DLC</span>`
            : '';
        const discBadge = p.discountPct
            ? `<span class="discount-badge" style="margin-left:0;">-${p.discountPct}%</span>`
            : '';
        const yearTag = showYearTag && p.year && p.year !== '??'
            ? `<span class="tp-year-tag">${escapeHtml(p.year)}</span>`
            : '';
        const exactTag = p.isSplitItem
            ? `<span class="exact-price-tag">${escapeHtml(t.exactPriceBadge)}</span>`
            : '';
        const bundleTag = p.bundleName
            ? `<span class="bundle-tag">${escapeHtml(t.bundlePrefix)} ${escapeHtml(p.bundleName)}</span>`
            : '';
        const partialTag = p.isNetAfterPartialRefund
            ? `<span class="partial-net-tag">${escapeHtml(t.partialNetBadge)}</span>`
            : '';
        const cartNote = (!p.isSplitItem && p.rawItemsCount > 1)
            ? `<span class="tp-cart-note">${escapeHtml(t.nonUniquePurchase.replace('{count}', p.rawItemsCount))}</span>`
            : '';
        const metaParts = [yearTag, dlcBadge, exactTag, bundleTag, partialTag, discBadge, cartNote].filter(Boolean);
        const metaHtml = metaParts.length > 0 ? `<div class="tp-meta">${metaParts.join('')}</div>` : '';
        const canSplit = p.isMultiItemCart || p.isSplitItem || p.hasExactLineItems;
        const splitTitle = p.hasExactLineItems ? t.ipEditBtnTitleDone : t.ipEditBtnTitle;
        const splitBtn = canSplit
            ? `<button class="btn split-price-btn${p.hasExactLineItems ? ' has-prices' : ''}" onclick="openItemPricesModal(${p.originalIndex})" title="${escapeHtml(splitTitle)}">✂️</button>`
            : `<button class="btn split-price-btn${p.dlcConfirmed ? ' has-prices' : ''}" onclick="openItemPricesModal(${p.originalIndex})" title="${escapeHtml(t.ipEditSingleTitle)}">🏷️</button>`;
        return { metaHtml, splitBtn };
    };

    const renderSingleRow = (p, idx, showYearTag) => {
        const rank = idx + 1;
        const rankClass = rank <= 3 ? ` rank-${rank}` : '';
        const descText = p.desc
            ? escapeHtml(p.desc)
            : `<span style="color:var(--text-muted); font-style:italic;">${t.noTitle}</span>`;
        const { metaHtml, splitBtn } = buildTpMetaAndBtn(p, showYearTag);

        return `<div class="top-purchase-row single-list">
            <span class="rank-badge${rankClass}">${rank}</span>
            <div class="tp-main">
                <div class="tp-title-clamp" title="${escapeHtml(p.desc || t.noTitle)}">${descText}</div>
                ${metaHtml}
            </div>
            <span class="tp-amt">${fNum(p.amount)} <small style="color:var(--text-muted); font-weight:600;">${escapeHtml(p.currency)}</small></span>
            ${splitBtn}
            <button class="btn small-action-btn" onclick="showSingleTransaction(${p.originalIndex})" title="${escapeHtml(t.showInHistory)}">🔍</button>
        </div>`;
    };

    if (topPurchasesFilter === 'all_time') {
        noteEl.textContent = t.topModeAllTimeNote;
        const allFlat = validYears.flatMap(y => filteredTopByYear[y]);
        const top10 = allFlat
            .sort((a, b) => {
                const aMain = a.currency === mainCurrency ? 1 : 0;
                const bMain = b.currency === mainCurrency ? 1 : 0;
                if (aMain !== bMain) return bMain - aMain;
                return b.amount - a.amount;
            })
            .slice(0, 10);
        bodyEl.innerHTML = top10.map((p, i) => renderSingleRow(p, i, true)).join('');
    } else if (topPurchasesFilter !== 'all_years') {
        noteEl.textContent = t.topModeSingleYearNote.replace('{year}', topPurchasesFilter);
        const top10Year = [...(filteredTopByYear[topPurchasesFilter] || [])]
            .sort((a, b) => b.amount - a.amount)
            .slice(0, 10);
        bodyEl.innerHTML = top10Year.map((p, i) => renderSingleRow(p, i, false)).join('');
    } else {
        noteEl.textContent = t.topModeYearsNote;
        const cardsHtml = validYears.map(year => {
            const top5 = [...filteredTopByYear[year]].sort((a, b) => b.amount - a.amount).slice(0, 5);
            const gYr = globalYearly[year]?.games?.[mainCurrency] || 0;
            const dYr = globalYearly[year]?.dlc?.[mainCurrency] || 0;
            const yearSpend = topPurchasesDlcFilter === 'only_dlc'
                ? dYr
                : (topPurchasesDlcFilter === 'no_dlc' ? gYr : (gYr + dYr));
            const subStr = yearSpend > 0 ? `${fNum(yearSpend)} ${mainCurrency}` : '';

            const rowsHtml = top5.map((p, idx) => {
                const descText = p.desc
                    ? escapeHtml(p.desc)
                    : `<span style="color:var(--text-muted); font-style:italic;">${t.noTitle}</span>`;
                const { metaHtml, splitBtn } = buildTpMetaAndBtn(p, false);

                return `<div class="top-purchase-row">
                    <span class="tp-idx">${idx + 1}.</span>
                    <div class="tp-main">
                        <div class="tp-title-clamp" title="${escapeHtml(p.desc || t.noTitle)}">${descText}</div>
                        ${metaHtml}
                    </div>
                    <span class="tp-amt">${fNum(p.amount)} <small style="color:var(--text-muted); font-weight:600;">${escapeHtml(p.currency)}</small></span>
                    ${splitBtn}
                    <button class="btn small-action-btn" onclick="showSingleTransaction(${p.originalIndex})" title="${escapeHtml(t.showInHistory)}">🔍</button>
                </div>`;
            }).join('');

            return `<div class="top-year-card">
                <div class="top-year-card-head">
                    <span class="top-year-card-title" onclick="setTopPurchasesFilter('${escapeHtml(year)}')">${escapeHtml(year)} ${escapeHtml(t.yearSuffix)}</span>
                    <span class="top-year-card-sub">${escapeHtml(subStr)}</span>
                </div>
                ${rowsHtml}
            </div>`;
        }).join('');

        bodyEl.innerHTML = `<div class="top-years-grid">${cardsHtml}</div>`;
    }
    bodyEl.scrollTop = 0;
}

function renderCharts() {
    if (typeof Chart === 'undefined') return;
    const t = i18n[currentLang];
    const scale = getUiScale();

    const years = Object.keys(globalYearly).filter(y => y !== '??').sort((a, b) => Number(a) - Number(b));
    const spendData = years.map(y => globalYearly[y].out[mainCurrency] || 0);
    const gamesData = years.map(y => globalYearly[y].games[mainCurrency] || 0);
    const dlcData = years.map(y => globalYearly[y].dlc?.[mainCurrency] || 0);
    const giftsData = years.map(y => globalYearly[y].gifts[mainCurrency] || 0);
    const incomeData = years.map(y => globalYearly[y].marketIn[mainCurrency] || 0);
    const gamesCountData = years.map(y => globalYearly[y].gamesCount || 0);

    const fontSize = Math.round(12 * scale);
    const legendFontSize = Math.round(12.5 * scale);

    Chart.defaults.color = '#8b9aa8';
    Chart.defaults.font.family = "'Segoe UI', system-ui, sans-serif";
    Chart.defaults.font.size = fontSize;

    if (barChartInstance) barChartInstance.destroy();

    const commonLineOpts = chartMode === 'line' ? {
        type: 'line',
        tension: 0.3,
        borderWidth: Math.max(2, Math.round(2 * scale)),
        pointRadius: Math.max(3, Math.round(4 * scale)),
        fill: false
    } : {};

    barChartInstance = new Chart(document.getElementById('barChart'), {
        type: 'bar',
        data: {
            labels: years,
            datasets: [
                {
                    label: `${t.lblSpend} (${mainCurrency})`,
                    data: spendData,
                    backgroundColor: '#e05260',
                    borderColor: '#e05260',
                    borderRadius: Math.round(4 * scale),
                    yAxisID: 'y',
                    ...commonLineOpts
                },
                {
                    label: `${t.lblGames} (${mainCurrency})`,
                    data: gamesData,
                    backgroundColor: '#66c0f4',
                    borderColor: '#66c0f4',
                    borderRadius: Math.round(4 * scale),
                    yAxisID: 'y',
                    ...commonLineOpts
                },
                {
                    label: `${t.lblDlc} (${mainCurrency})`,
                    data: dlcData,
                    backgroundColor: '#e879f9',
                    borderColor: '#e879f9',
                    borderRadius: Math.round(4 * scale),
                    yAxisID: 'y',
                    ...commonLineOpts
                },
                {
                    label: `${t.lblGifts} (${mainCurrency})`,
                    data: giftsData,
                    backgroundColor: '#b565d9',
                    borderColor: '#b565d9',
                    borderRadius: Math.round(4 * scale),
                    yAxisID: 'y',
                    ...commonLineOpts
                },
                {
                    label: `${t.lblMarketIn} (${mainCurrency})`,
                    data: incomeData,
                    backgroundColor: '#a4d007',
                    borderColor: '#a4d007',
                    borderRadius: Math.round(4 * scale),
                    yAxisID: 'y',
                    ...commonLineOpts
                },
                {
                    label: t.lblGamesCount,
                    data: gamesCountData,
                    type: 'line',
                    borderColor: '#ffffff',
                    backgroundColor: '#ffffff',
                    pointBackgroundColor: '#ffffff',
                    tension: 0.3,
                    borderWidth: Math.max(2, Math.round(2 * scale)),
                    pointRadius: Math.max(3, Math.round(4 * scale)),
                    yAxisID: 'y1'
                }
            ]
        },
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
                        padding: Math.round(14 * scale),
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
                    type: 'linear',
                    display: true,
                    position: 'left',
                    grid: { color: 'rgba(255,255,255,0.06)' },
                    ticks: { font: { size: fontSize } }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    grid: { display: false },
                    ticks: { color: '#fff', precision: 0, font: { size: fontSize } }
                },
                x: {
                    grid: { display: false },
                    ticks: { font: { size: fontSize } }
                }
            }
        }
    });

    const pieData = [
        Math.max(0, globalOverall.games[mainCurrency] || 0),
        Math.max(0, globalOverall.dlc?.[mainCurrency] || 0),
        Math.max(0, globalOverall.inGame[mainCurrency] || 0),
        Math.max(0, globalOverall.market[mainCurrency] || 0),
        Math.max(0, globalOverall.gifts[mainCurrency] || 0)
    ];

    if (pieChartInstance) pieChartInstance.destroy();
    pieChartInstance = new Chart(document.getElementById('doughnutChart'), {
        type: 'doughnut',
        data: {
            labels: [t.pieGames, t.pieDlc, t.pieInGame, t.pieMarket, t.pieGifts],
            datasets: [{
                data: pieData,
                backgroundColor: ['#66c0f4', '#e879f9', '#3d6b8d', '#ffb01f', '#b565d9'],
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
                        padding: Math.round(12 * scale),
                        font: { size: legendFontSize }
                    }
                },
                tooltip: {
                    titleFont: { size: legendFontSize },
                    bodyFont: { size: fontSize },
                    padding: Math.round(10 * scale)
                }
            },
            cutout: '68%'
        }
    });
}

function renderDashboard() {
    const t = i18n[currentLang];

    document.getElementById('statTotalOut').innerHTML = `${fNum(globalOverall.out[mainCurrency])} <span class="currency">${escapeHtml(mainCurrency)}</span>`;
    const otherOut = formatOtherCurrencies(globalOverall.out, mainCurrency);
    const taxSummary = Object.entries(trackTaxesByCurrency).map(([c, v]) => `${fNum(v)} ${c}`).join(', ');
    const extSummary = Object.entries(trackDirectExternalByCurrency).map(([c, v]) => `${fNum(v)} ${c}`).join(', ');
    document.getElementById('statTotalOutSub').textContent = [
        otherOut,
        extSummary ? t.directExternalNote.replace('{val}', extSummary) : '',
        taxSummary ? t.taxNote.replace('{tax}', taxSummary) : ''
    ].filter(Boolean).join(' · ');

    document.getElementById('statGames').innerHTML = `${fNum(globalOverall.games[mainCurrency])} <span class="currency">${escapeHtml(mainCurrency)}</span>`;
    document.getElementById('statGamesSub').textContent = formatOtherCurrencies(globalOverall.games, mainCurrency);

    const extrasCnt = typeof getExtrasCounts === 'function'
        ? getExtrasCounts('all')
        : { keys: 0, receivedGifts: 0, keysGames: 0, giftsGames: 0, dlcTotal: 0 };
    const dlcMainSpend = globalOverall.dlc?.[mainCurrency] || 0;
    const dlcTotalCnt = (globalOverall.dlcCount || 0) + (extrasCnt.dlcTotal || 0);

    document.getElementById('statGamesCount').innerText = "~" + (globalOverall.gamesCount || 0);
    const extrasSubParts = [];
    const kGames = extrasCnt.keysGames !== undefined ? extrasCnt.keysGames : extrasCnt.keys;
    const gGames = extrasCnt.giftsGames !== undefined ? extrasCnt.giftsGames : extrasCnt.receivedGifts;
    if (kGames > 0) extrasSubParts.push(t.extrasSubKeys.replace('{n}', kGames));
    if (gGames > 0) extrasSubParts.push(t.extrasSubGifts.replace('{n}', gGames));
    document.getElementById('statGamesCountSub').textContent = extrasSubParts.join(' · ');

    const statDlcEl = document.getElementById('statDlc');
    const statDlcSubEl = document.getElementById('statDlcSub');
    if (statDlcEl) {
        if (dlcMainSpend > 0.005) {
            statDlcEl.innerHTML = `${fNum(dlcMainSpend)} <span class="currency">${escapeHtml(mainCurrency)}</span>`;
        } else if (dlcTotalCnt > 0) {
            statDlcEl.innerHTML = `${dlcTotalCnt} <span class="currency">${escapeHtml(t.pcs)}</span>`;
        } else {
            statDlcEl.textContent = '0';
        }
    }
    if (statDlcSubEl) {
        const otherDlcCurr = formatOtherCurrencies(globalOverall.dlc || {}, mainCurrency);
        const totalOutMain = globalOverall.out?.[mainCurrency] || 0;
        const dlcPct = totalOutMain > 0 && dlcMainSpend > 0.005 ? Math.round((dlcMainSpend / totalOutMain) * 100) : 0;
        const dlcSubLine = dlcTotalCnt > 0
            ? (dlcMainSpend > 0.005 && dlcPct > 0
                ? t.cardKpiDlcSub.replace('{n}', dlcTotalCnt).replace('{pct}', dlcPct)
                : t.cardKpiDlcCntOnlySub.replace('{n}', dlcTotalCnt))
            : '';
        statDlcSubEl.textContent = [dlcSubLine, otherDlcCurr].filter(Boolean).join(' · ');
    }

    const savedMain = globalOverall.saved[mainCurrency] || 0;
    if (discountStats.hasData) {
        document.getElementById('statSavings').innerHTML = `${fNum(savedMain)} <span class="currency">${escapeHtml(mainCurrency)}</span>`;
        const avgPct = discountStats.discountedOrders > 0
            ? Math.round(discountStats.totalPctSum / discountStats.discountedOrders)
            : 0;
        const share = discountStats.eligibleOrders > 0
            ? Math.round((discountStats.discountedOrders / discountStats.eligibleOrders) * 100)
            : 0;
        document.getElementById('statSavingsSub').textContent = t.avgDiscountNote
            .replace('{avg}', avgPct)
            .replace('{count}', discountStats.discountedOrders)
            .replace('{share}', share);
    } else {
        document.getElementById('statSavings').textContent = '—';
        document.getElementById('statSavingsSub').textContent = t.noDiscountData;
    }

    const marketInMain = globalOverall.marketIn[mainCurrency] || 0;
    const marketOutMain = globalOverall.market[mainCurrency] || 0;
    const marketNet = marketInMain - marketOutMain;
    const netSign = marketNet >= 0 ? '+' : '';
    document.getElementById('statMarketIn').innerHTML = `${fNum(marketInMain)} <span class="currency">${escapeHtml(mainCurrency)}</span>`;
    const netStr = `${netSign}${fNum(marketNet)} ${mainCurrency}`;
    document.getElementById('statMarketInSub').textContent = trackMarketItemsCount > 0
        ? t.marketStatsNote.replace('{net}', netStr).replace('{items}', trackMarketItemsCount.toLocaleString(currentLang === 'ru' ? 'ru-RU' : 'en-US'))
        : t.marketNetOnly.replace('{net}', netStr);

    document.getElementById('statTxCount').innerText = allData.length.toLocaleString(currentLang === 'ru' ? 'ru-RU' : 'en-US');

    document.getElementById('statRefundCount').innerText = trackRefundCount;
    const refundMain = trackRefundsByCurrency[mainCurrency] || 0;
    const refundEntries = Object.entries(trackRefundsByCurrency).filter(([, v]) => v > 0);
    if (refundMain > 0 || refundEntries.length === 0) {
        document.getElementById('statRefundTotal').innerHTML = `${fNum(refundMain)} <span class="currency">${escapeHtml(mainCurrency)}</span>`;
        document.getElementById('statRefundTotalSub').textContent = formatOtherCurrencies(trackRefundsByCurrency, mainCurrency);
    } else {
        const [firstCurr, firstVal] = refundEntries[0];
        document.getElementById('statRefundTotal').innerHTML = `${fNum(firstVal)} <span class="currency">${escapeHtml(firstCurr)}</span>`;
        document.getElementById('statRefundTotalSub').textContent = formatOtherCurrencies(trackRefundsByCurrency, firstCurr);
    }

    document.getElementById('statTopupRUB').innerHTML = `${fNum(trackTopupRUB)} <span class="currency">RUB</span>`;
    document.getElementById('statTopupRUBDate').textContent = trackTopupRUBDate ? `${t.lastDatePrefix} ${trackTopupRUBDate}` : '';

    document.getElementById('statTopupUSD').innerHTML = `${fNum(trackTopupUSD)} <span class="currency">USD</span>`;
    const usdSubParts = [];
    if (trackTopupUSDDate) usdSubParts.push(`${t.lastDatePrefix} ${trackTopupUSDDate}`);
    if (trackUsdConvertedRUB > 0 && trackUsdConvertedBaseUSD > 0) {
        const avgRate = (trackUsdConvertedRUB / trackUsdConvertedBaseUSD).toFixed(2);
        usdSubParts.push(t.usdConvertedNote.replace('{rub}', fNum(trackUsdConvertedRUB)).replace('{rate}', avgRate));
    }
    document.getElementById('statTopupUSDDate').textContent = usdSubParts.join(' · ');

    document.getElementById('statTopupCount').innerText = trackTopupCount;
    const otherTopupsStr = Object.entries(trackTopupOther).map(([c, v]) => `${fNum(v)} ${c}`).join(' · ');
    document.getElementById('statTopupCountSub').textContent = otherTopupsStr;

    renderTopGifts();
    renderTopPurchases();
    renderCharts();
}

function renderSummaryTable() {
    const t = i18n[currentLang];

    const fmtCell = (obj, year, month, cat, clickable = true) => {
        const entries = Object.entries(obj || {}).filter(([, v]) => Math.abs(v) > 0.005);
        const text = entries.map(([c, v]) => `<div>${fNum(v)} <small style="color:var(--text-muted)">${escapeHtml(c)}</small></div>`).join('') || '—';
        if (!clickable || entries.length === 0) {
            return `<div>${text}</div>`;
        }
        const yArg = year ? `'${escapeHtml(year)}'` : 'null';
        const mArg = month ? `'${escapeHtml(month)}'` : 'null';
        const cArg = cat ? `'${escapeHtml(cat)}'` : 'null';
        return `<div class="clickable-cell" onclick="event.stopPropagation(); setFilter(${yArg}, ${mArg}, ${cArg})" title="${escapeHtml(t.summaryHint)}">${text}</div>`;
    };

    const fmtGamesCntCell = (storeCnt, year = null, monthKey = null) => {
        const base = Math.max(0, storeCnt || 0);
        const ex = typeof getExtrasPeriodCount === 'function' ? getExtrasPeriodCount(year, monthKey) : { keys: 0, gifts: 0, total: 0 };
        const total = base + ex.total;
        if (ex.total <= 0) return `~${total}`;
        const parts = [];
        if (ex.keys > 0) parts.push(`🔑${ex.keys}`);
        if (ex.gifts > 0) parts.push(`🎁${ex.gifts}`);
        return `~${total} <small style="color:var(--text-muted); font-weight:600; white-space:nowrap;">(${parts.join(' ')})</small>`;
    };

    const fmtDlcCntCell = (storeDlcCnt, year = null, monthKey = null) => {
        const base = Math.max(0, storeDlcCnt || 0);
        const ex = typeof getExtrasPeriodCount === 'function' ? getExtrasPeriodCount(year, monthKey) : { keysDlc: 0, giftsDlc: 0, dlcTotal: 0 };
        const total = base + (ex.dlcTotal || 0);
        if (total <= 0) return '—';
        const yArg = year ? `'${escapeHtml(year)}'` : 'null';
        const mArg = monthKey ? `'${escapeHtml(monthKey)}'` : 'null';
        const extraStr = (ex.dlcTotal || 0) > 0
            ? ` <small style="color:var(--text-muted); font-weight:600; white-space:nowrap;">(${[ex.keysDlc > 0 ? '🔑' + ex.keysDlc : '', ex.giftsDlc > 0 ? '🎁' + ex.giftsDlc : ''].filter(Boolean).join(' ')})</small>`
            : '';
        return `<span class="clickable-cell" style="border-bottom-color:var(--steam-dlc);" onclick="event.stopPropagation(); setFilter(${yArg}, ${mArg}, 'dlc')" title="${escapeHtml(t.summaryHint)}">${total}</span>${extraStr}`;
    };

    const rowsHtml = [];

    rowsHtml.push(`<tr class="total-row">
        <td onclick="resetFilter()" style="cursor:pointer; color:var(--steam-blue);">${t.allTime}</td>
        <td class="tabular" style="font-weight:bold; color:var(--steam-blue); text-align:center;">${fmtGamesCntCell(globalOverall.gamesCount, null, null)}</td>
        <td class="tabular" style="font-weight:bold; color:var(--steam-dlc); text-align:center;">${fmtDlcCntCell(globalOverall.dlcCount, null, null)}</td>
        <td>${fmtCell(globalOverall.out, null, null, 'out')}</td>
        <td>${fmtCell(globalOverall.games, null, null, 'games')}</td>
        <td style="color:var(--steam-dlc);">${fmtCell(globalOverall.dlc, null, null, 'dlc')}</td>
        <td>${fmtCell(globalOverall.inGame, null, null, 'inGame')}</td>
        <td>${fmtCell(globalOverall.market, null, null, 'market')}</td>
        <td>${fmtCell(globalOverall.gifts, null, null, 'gifts')}</td>
        <td style="color:var(--steam-teal);">${fmtCell(globalOverall.saved, null, null, 'saved', true)}</td>
        <td style="color:var(--steam-green);">${fmtCell(globalOverall.marketIn, null, null, 'marketIn')}</td>
    </tr>`);

    const sortedYears = Object.keys(globalYearly).sort((a, b) => {
        if (a === '??') return 1;
        if (b === '??') return -1;
        return Number(b) - Number(a);
    });

    sortedYears.forEach(y => {
        const isExpanded = expandedYears.has(y);
        const arrow = isExpanded ? '▲' : '▼';

        rowsHtml.push(`<tr onclick="toggleMonths('${escapeHtml(y)}')" style="cursor:pointer; background: rgba(0,0,0,0.16);">
            <td style="color:var(--steam-blue); font-weight:bold; white-space:nowrap;">
                <span class="clickable-cell" onclick="event.stopPropagation(); setFilter('${escapeHtml(y)}', null, null)">${escapeHtml(y)}</span>
                <span id="year-arrow-${escapeHtml(y)}" style="font-size:0.7em; margin-left:0.3rem;">${arrow}</span>
            </td>
            <td class="tabular" style="font-weight:bold; color:var(--steam-blue); text-align:center;">${fmtGamesCntCell(globalYearly[y].gamesCount, y, null)}</td>
            <td class="tabular" style="font-weight:bold; color:var(--steam-dlc); text-align:center;">${fmtDlcCntCell(globalYearly[y].dlcCount, y, null)}</td>
            <td style="font-weight:bold;">${fmtCell(globalYearly[y].out, y, null, 'out')}</td>
            <td>${fmtCell(globalYearly[y].games, y, null, 'games')}</td>
            <td style="color:var(--steam-dlc);">${fmtCell(globalYearly[y].dlc, y, null, 'dlc')}</td>
            <td>${fmtCell(globalYearly[y].inGame, y, null, 'inGame')}</td>
            <td>${fmtCell(globalYearly[y].market, y, null, 'market')}</td>
            <td>${fmtCell(globalYearly[y].gifts, y, null, 'gifts')}</td>
            <td style="color:var(--steam-teal);">${fmtCell(globalYearly[y].saved, y, null, 'saved', true)}</td>
            <td style="color:var(--steam-green);">${fmtCell(globalYearly[y].marketIn, y, null, 'marketIn')}</td>
        </tr>`);

        if (globalYearly[y].months) {
            const sortedMonths = Object.keys(globalYearly[y].months).sort((a, b) => Number(b) - Number(a));
            sortedMonths.forEach(mKey => {
                const mData = globalYearly[y].months[mKey];
                const mNum = parseInt(mKey, 10);

                let saleIcon = '';
                let saleColor = '#8f98a0';
                if (mNum === 12 || mNum === 1) { saleIcon = '❄️'; saleColor = '#66c0f4'; }
                else if (mNum === 3) { saleIcon = '🌱'; saleColor = '#a4d007'; }
                else if (mNum === 6 || mNum === 7) { saleIcon = '☀️'; saleColor = '#ffb01f'; }
                else if (mNum === 10 || mNum === 11) { saleIcon = '🍂'; saleColor = '#e9684c'; }

                const saleClass = saleIcon ? 'sale-month' : '';
                const displayMonth = getMonthLabel(mKey, currentLang);
                const rowDisplay = isExpanded ? 'table-row' : 'none';

                rowsHtml.push(`<tr class="month-row-${escapeHtml(y)} ${saleClass}" style="display:${rowDisplay}; font-size:0.92em; background: rgba(0,0,0,0.28);">
                    <td style="padding-left: 1.4rem; color: ${saleColor}; white-space:nowrap;">
                        <span class="sale-icon">${saleIcon}</span>
                        <span class="clickable-cell" style="border-bottom-color:${saleColor};" onclick="event.stopPropagation(); setFilter('${escapeHtml(y)}', '${escapeHtml(mKey)}', null)">${escapeHtml(displayMonth)}</span>
                    </td>
                    <td class="tabular" style="color:var(--steam-blue); text-align:center;">${fmtGamesCntCell(mData.gamesCount, y, mKey)}</td>
                    <td class="tabular" style="color:var(--steam-dlc); text-align:center;">${fmtDlcCntCell(mData.dlcCount, y, mKey)}</td>
                    <td>${fmtCell(mData.out, y, mKey, 'out')}</td>
                    <td>${fmtCell(mData.games, y, mKey, 'games')}</td>
                    <td style="color:var(--steam-dlc);">${fmtCell(mData.dlc, y, mKey, 'dlc')}</td>
                    <td>${fmtCell(mData.inGame, y, mKey, 'inGame')}</td>
                    <td>${fmtCell(mData.market, y, mKey, 'market')}</td>
                    <td>${fmtCell(mData.gifts, y, mKey, 'gifts')}</td>
                    <td style="color:var(--steam-teal);">${fmtCell(mData.saved, y, mKey, 'saved', true)}</td>
                    <td style="color:var(--steam-green);">${fmtCell(mData.marketIn, y, mKey, 'marketIn')}</td>
                </tr>`);
            });
        }
    });

    document.getElementById('yearTableBody').innerHTML = rowsHtml.join('');
}

function toggleMonths(year) {
    if (expandedYears.has(year)) expandedYears.delete(year);
    else expandedYears.add(year);

    const isExpanded = expandedYears.has(year);
    document.querySelectorAll(`.month-row-${CSS.escape(year)}`).forEach(row => {
        row.style.display = isExpanded ? 'table-row' : 'none';
    });
    const arrowEl = document.getElementById(`year-arrow-${year}`);
    if (arrowEl) arrowEl.innerText = isExpanded ? '▲' : '▼';
}

function openHistoryPanel() {
    const historyContent = document.getElementById('historyContent');
    const historyIcon = document.getElementById('historyToggleIcon');
    if (historyContent.style.display === 'none') {
        historyContent.style.display = 'block';
        if (historyIcon) historyIcon.innerText = '▲';
    }
}

function getActiveFilterLabel() {
    const t = i18n[currentLang];
    const st = activeFilterState;

    if (st.singleIndex !== null) return t.singleTxSearch;
    if (st.recipientKey) return t.recipientFilterLabel.replace('{name}', st.recipientName || '');

    const parts = [];
    if (st.month && st.year) {
        parts.push(`${getMonthLabel(st.month, currentLang)} ${st.year}`);
    } else if (st.year) {
        parts.push(st.year);
    }

    const catLabels = {
        out: t.labelSpend,
        games: t.lblGames,
        dlc: t.lblDlc,
        inGame: t.labelInGame,
        market: t.labelBuy,
        marketIn: t.labelSale,
        gifts: t.lblGifts,
        saved: t.lblSaved
    };
    if (st.cat && catLabels[st.cat]) parts.push(catLabels[st.cat]);

    return parts.join(' — ');
}

function resetFilter() {
    activeFilterState = { year: null, month: null, cat: null, singleIndex: null, recipientKey: null, recipientName: null };
    document.getElementById('historySearch').value = '';
    document.getElementById('historyTypeSelect').value = '';
    applyHistoryControls();
}

function setFilter(year, month, cat) {
    openHistoryPanel();
    if (!year && !month && !cat) {
        resetFilter();
        return;
    }
    activeFilterState = { year: year || null, month: month || null, cat: cat || null, singleIndex: null, recipientKey: null, recipientName: null };
    applyHistoryControls();
    document.getElementById('activeFilter').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function filterByRecipientBtn(btn) {
    const key = btn.getAttribute('data-recipient-key');
    const name = btn.getAttribute('data-recipient-name');
    openHistoryPanel();
    activeFilterState = { year: null, month: null, cat: null, singleIndex: null, recipientKey: key, recipientName: name };
    applyHistoryControls();
    document.getElementById('activeFilter').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function showSingleTransaction(index) {
    openHistoryPanel();
    activeFilterState = { year: null, month: null, cat: null, singleIndex: index, recipientKey: null, recipientName: null };
    applyHistoryControls();
    document.getElementById('activeFilter').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function matchesCategory(p, cat) {
    if (!cat) return true;
    if (cat === 'out') return !p.isTechnical && (!p.isIncome || p.isRefund);
    if (cat === 'games') {
        if (p.isRefund) return p.refundOrigCat === 'games' && !p.isDlcRefund;
        return !p.isTechnical && !p.isIncome && !p.isMarket && !p.isGift && !p.isInGame && !p.isDlcTx;
    }
    if (cat === 'inGame') {
        if (p.isRefund) return p.refundOrigCat === 'inGame';
        return p.isInGame && !p.isTechnical;
    }
    if (cat === 'market') return !p.isIncome && !p.isTechnical && p.isMarket;
    if (cat === 'marketIn') return p.isIncome && !p.isTechnical && p.isMarket;
    if (cat === 'gifts') {
        if (p.isRefund) return p.refundOrigCat === 'gifts';
        return !p.isTechnical && !p.isIncome && p.isGift;
    }
    if (cat === 'saved') return p.savedAmount > 0;
    if (cat === 'topup') return p.isTopup || (p.isIncome && !p.isMarket && !p.isRefund);
    if (cat === 'refund') return p.isRefund || p.isRefundedPurchase || p.isPartiallyRefunded;
    if (cat === 'dlc') return Boolean(p.isDlcTx || p.hasDlcItems || p.isDlcRefund);
    if (cat === 'multi') return Boolean(p.isMultiItemCart);
    if (cat === 'system') return p.isTechnical;
    return true;
}

function applyHistoryControls() {
    const st = activeFilterState;
    const searchVal = (document.getElementById('historySearch')?.value || '').trim().toLowerCase();
    const typeSelectVal = document.getElementById('historyTypeSelect')?.value || '';

    const filterUI = document.getElementById('activeFilter');
    const hasStructFilter = Boolean(st.year || st.month || st.cat || st.singleIndex !== null || st.recipientKey);
    if (hasStructFilter) {
        filterUI.style.display = 'inline-block';
        document.getElementById('activeFilterText').textContent = getActiveFilterLabel();
    } else {
        filterUI.style.display = 'none';
    }

    let baseList = allData;
    if (st.singleIndex !== null) {
        baseList = allData[st.singleIndex] ? [allData[st.singleIndex]] : [];
    } else {
        baseList = allData.filter(item => {
            const p = item._parsed;
            if (!p) return false;
            if (st.year && p.year !== st.year) return false;
            if (st.month && p.monthKey !== st.month) return false;
            if (st.cat && !matchesCategory(p, st.cat)) return false;
            if (st.recipientKey && !p.recipientKeys.includes(st.recipientKey)) return false;
            if (typeSelectVal && !matchesCategory(p, typeSelectVal)) return false;
            if (!typeSelectVal && !st.cat && userSettings.hideSystemInAll && p.isConversion) return false;
            if (searchVal) {
                const hay = (
                    (item.date || '') + ' ' +
                    (p.desc || '') + ' ' +
                    (p.refundOrigItems ? p.refundOrigItems.join(' ') : '') + ' ' +
                    (p.inGameItems ? p.inGameItems.join(' ') : '') + ' ' +
                    (p.appId || '') + ' ' +
                    (item.type || '') + ' ' +
                    (item.payment_method || '') + ' ' +
                    p.gifts.map(g => g.recipient).join(' ')
                ).toLowerCase();
                if (!hay.includes(searchVal)) return false;
            }
            return true;
        });
    }

    renderHistory(baseList);
}

function renderHistory(dataToRender) {
    const tbody = document.getElementById('mainTable');
    const t = i18n[currentLang];

    document.getElementById('historyCountLabel').textContent = t.showingCount
        .replace('{shown}', dataToRender.length.toLocaleString(currentLang === 'ru' ? 'ru-RU' : 'en-US'))
        .replace('{total}', allData.length.toLocaleString(currentLang === 'ru' ? 'ru-RU' : 'en-US'));

    const rowsHtml = [];

    dataToRender.forEach(item => {
        const p = item._parsed;
        if (!p) return;

        let label = p.isIncome ? (p.isMarket ? t.tagSale : t.tagTopup) : (p.isGift ? t.tagGift : (p.isMarket ? t.tagMarket : t.tagBuy));
        if (p.isInGame && !p.isIncome && !p.isGift && !p.isMarket) label = t.tagInGame;

        let tagColor = p.isIncome
            ? (p.isMarket ? '#699907' : '#4b6b10')
            : (p.isGift ? '#8e3eb0' : (p.isMarket ? '#d48806' : '#2d7fb8'));
        if (p.isInGame && !p.isIncome && !p.isGift && !p.isMarket) tagColor = '#3d6b8d';

        if (p.isTopup) { label = t.tagTopup; tagColor = '#4b6b10'; }
        else if (p.isTechnical) { label = t.tagSystem; tagColor = '#45515e'; }
        if (p.isRefund) { label = t.tagRefund; tagColor = '#546e7a'; }

        const descStyle = p.isRefundedPurchase ? 'text-decoration: line-through;' : 'text-decoration: none;';
        let displayDesc;
        if (p.desc) {
            displayDesc = escapeHtml(p.desc);
        } else if (p.isRefund) {
            displayDesc = `<span style="color:#9aa8b4; font-style:italic;">${escapeHtml(t.emptyRefundTitle)}</span>`;
        } else {
            displayDesc = `<span style="color:var(--text-muted); font-style:italic;">${t.noTitle}</span>`;
        }

        const linkHref = safeUrl(item.transaction_link);
        const mainContent = linkHref
            ? `<a href="${escapeHtml(linkHref)}" target="_blank" rel="noopener noreferrer" style="color: var(--steam-blue); ${descStyle}">${displayDesc}</a>`
            : `<span style="${descStyle}">${displayDesc}</span>`;

        const emptyRefundHintHtml = (p.isRefund && !p.desc && p.refundOrigItems && p.refundOrigItems.length > 0)
            ? `<span class="ingame-item-note">${escapeHtml(t.emptyRefundOrderHint.replace('{items}', p.refundOrigItems.join(', ')))}</span>`
            : '';

        const partialRefundHtml = p.isPartiallyRefunded
            ? `<span class="pay-badge" style="border-color:#607d8b; color:#b0bec5;">${escapeHtml(t.partialRefundBadge)}</span>`
            : '';

        const discountHtml = (p.discountPct && p.savedAmount > 0)
            ? `<span class="discount-badge">-${p.discountPct}%</span>` + (p.origPriceAmt ? `<span class="orig-price">${fNum(p.origPriceAmt)} ${escapeHtml(p.currency)}</span>` : '')
            : '';

        let payBadgeText = p.externalPayMethod;
        if (p.externalSplits && p.externalSplits.length > 0) {
            payBadgeText = p.externalSplits
                .map(s => s.amount !== null ? `${s.method} ${fNum(s.amount)} ${s.currency}` : s.method)
                .join(' + ');
        }
        const payBadgeHtml = payBadgeText
            ? `<span class="pay-badge">${escapeHtml(payBadgeText)}</span>`
            : '';

        const inGameSubParts = [];
        if (p.inGameItems && p.inGameItems.length > 0) inGameSubParts.push(p.inGameItems.join(', '));
        if (p.appId && /^uninitialized$/i.test(p.desc || '')) inGameSubParts.push(`AppID ${p.appId}`);
        const inGameHtml = inGameSubParts.length > 0
            ? `<span class="ingame-item-note">${escapeHtml(inGameSubParts.join(' · '))}</span>`
            : '';

        const convHtml = p.conversionInfo
            ? `<span class="conv-note">${escapeHtml(t.convRateLine.replace('{rub}', fNum(p.conversionInfo.creditedRub) + ' RUB').replace('{rate}', p.conversionInfo.rate.toFixed(2)))}</span>`
            : '';

        const histSplitTitle = p.hasExactLineItems ? t.ipEditBtnTitleDone : t.ipEditBtnTitle;
        const histSplitBtnHtml = (p.isMultiItemCart || p.hasExactLineItems)
            ? `<button class="btn split-price-btn${p.hasExactLineItems ? ' has-prices' : ''}" style="margin-left:0.4rem; padding:0.1rem 0.42rem; font-size:0.72rem;" onclick="openItemPricesModal(${p.originalIndex})" title="${escapeHtml(histSplitTitle)}">✂️</button>`
            : (p.isStoreGamePurchase
                ? `<button class="btn dlc-toggle-btn${p.isDlc ? ' is-dlc' : ''}" onclick="toggleTxDlc(${p.originalIndex})" title="${escapeHtml(p.isDlc ? t.dlcToggleTitleOn : t.dlcToggleTitleOff)}">DLC</button>`
                : '');
        const histDlcBadgeHtml = (!p.isStoreGamePurchase && p.isDlc)
            ? `<span class="dlc-badge" style="margin-left:0.35rem;">DLC</span>`
            : '';

        const lineItemsHtml = p.hasExactLineItems
            ? `<div class="line-items-breakdown">${p.lineItems.map(li => {
                const dTag = li.isDlc ? `<span class="dlc-badge${li.dlcConfirmed ? '' : ' is-heuristic'}">DLC</span>` : '';
                const bTag = li.bundle ? `<span class="bundle-tag">${escapeHtml(li.bundle)}</span>` : '';
                const pStr = li.amount !== null ? `${fNum(li.amount)} ${escapeHtml(li.currency)}` : '—';
                return `<div class="line-item-subrow${li.refunded ? ' is-refunded' : ''}">
                    <span class="li-name">${escapeHtml(li.name)}${dTag}${bTag}</span>
                    <span class="li-price">${pStr}</span>
                </div>`;
            }).join('')}</div>`
            : '';

        let recipientTd = '<span style="color: var(--text-dim);">—</span>';
        if (p.gifts.length > 0) {
            const uniqueNames = new Map();
            p.gifts.forEach(g => {
                const key = g.account_id || g.recipient;
                if (!uniqueNames.has(key)) uniqueNames.set(key, g);
            });
            recipientTd = Array.from(uniqueNames.values()).map(g => {
                const pUrl = safeUrl(g.profile_url);
                return pUrl
                    ? `<a class="recipient-link" href="${escapeHtml(pUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(g.recipient)}</a>`
                    : `<span style="color: #d291ff; font-weight: bold;">${escapeHtml(g.recipient)}</span>`;
            }).join(', ');
        } else if (p.isGiftCard) {
            recipientTd = `<span style="color: #d291ff; font-size: 0.85em; font-style: italic;">${escapeHtml(t.giftCardRecipient)}</span>`;
        } else if (p.isGift) {
            recipientTd = `<span style="color: var(--text-muted); font-size: 0.85em; font-style: italic;">${escapeHtml(t.giftInventory)}</span>`;
        }

        const amtClass = p.isTechnical ? (p.isTopup ? 'amt-in' : '') : (p.isIncome || p.isRefund ? 'amt-in' : 'amt-out');
        const amtSign = p.isTechnical ? (p.isTopup ? '+' : '') : (p.isIncome || p.isRefund ? '+' : '-');
        const amtHtml = p.hasTotal
            ? `${amtSign}${fNum(p.amount)} <span style="font-size:0.8em">${escapeHtml(p.currency)}</span>`
            : '<span style="color:var(--text-dim);">—</span>';

        const wbAmt = parseAmountValue(item.wallet_balance?.amount);
        const wbHtml = wbAmt !== null
            ? `${fNum(wbAmt)} ${escapeHtml(normalizeCurrency(item.wallet_balance?.currency))}`
            : '—';

        const rowOpacity = (p.isConversion || p.isRefund || p.isRefundedPurchase) ? 'opacity:0.55;' : '';

        rowsHtml.push(`<tr style="${rowOpacity}">
            <td style="padding-left: 1rem; white-space: nowrap;">${escapeHtml(item.date || '—')}</td>
            <td><span class="tag" style="background:${tagColor}">${label}</span></td>
            <td><div class="op-cell-wrap">${mainContent}${histDlcBadgeHtml}${histSplitBtnHtml}${partialRefundHtml}${payBadgeHtml}${discountHtml}${inGameHtml}${emptyRefundHintHtml}${convHtml}${lineItemsHtml}</div></td>
            <td>${recipientTd}</td>
            <td class="${amtClass}" style="white-space:nowrap">${amtHtml}</td>
            <td class="tabular" style="color:var(--text-muted); font-size:0.86em; white-space:nowrap">${wbHtml}</td>
        </tr>`);
    });

    tbody.innerHTML = rowsHtml.join('') || `<tr><td colspan="6" style="text-align:center; color:var(--text-muted); padding:1.6rem;">${t.noData}</td></tr>`;
}
