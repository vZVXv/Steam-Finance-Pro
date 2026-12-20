// Инициализация интерфейса, обработчики событий и автовосстановление из памяти браузера

document.getElementById('app-version').innerText = APP_VERSION;
document.getElementById('pageTitle').innerText = "Steam Finance Pro " + APP_VERSION;
const exportCodeEl = document.getElementById('exportScriptCode');
if (exportCodeEl && typeof STEAM_EXPORT_SCRIPT === 'string') {
    exportCodeEl.textContent = STEAM_EXPORT_SCRIPT;
}
const licensesCodeEl = document.getElementById('licensesExportScriptCode');
if (licensesCodeEl && typeof STEAM_LICENSES_EXPORT_SCRIPT === 'string') {
    licensesCodeEl.textContent = STEAM_LICENSES_EXPORT_SCRIPT;
}

const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');

dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
});
fileInput.addEventListener('change', (e) => {
    if (e.target.files.length) handleFile(e.target.files[0]);
});
document.body.addEventListener('dragover', (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
        e.preventDefault();
    }
});
document.body.addEventListener('drop', (e) => {
    if (e.target && dropZone.contains(e.target)) return;
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        e.preventDefault();
        handleFile(e.dataTransfer.files[0]);
    }
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (document.getElementById('itemPricesModal')?.classList.contains('open')) {
            closeAllModals();
        } else if (typeof activeMainView !== 'undefined' && activeMainView !== 'dashboard' && typeof showMainView === 'function') {
            showMainView('dashboard');
        } else {
            closeAllModals();
        }
    }
});

// Синхронизация шрифтов Chart.js при изменении размера экрана (1080p <-> 2K <-> 4K)
let resizeTimer = null;
window.addEventListener('resize', () => {
    if (!allData || allData.length === 0) return;
    if (typeof activeMainView !== 'undefined' && activeMainView !== 'dashboard') return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        renderCharts();
        if (typeof renderExtrasCharts === 'function') renderExtrasCharts();
    }, 150);
});

// Восстановление настроек, языка и JSON из памяти браузера при открытии/обновлении страницы
(async () => {
    loadUserSettingsFromStorage();
    applyAllSettings(true);

    try {
        const savedLang = localStorage.getItem(SFP_LS_LANG_KEY);
        if (savedLang === 'en' || savedLang === 'ru') {
            setLanguage(savedLang);
        }
    } catch (e) {}

    try {
        if (typeof loadExtrasFromStorage === 'function') {
            await loadExtrasFromStorage();
        }
    } catch (e) {}

    try {
        const saved = await loadDatasetFromStorage();
        if (saved && Array.isArray(saved.transactions) && saved.transactions.length > 0) {
            currentFileName = saved.fileName || null;
            isDatasetPersisted = true;
            analyze(saved.transactions, saved.meta || null);
        } else {
            updateSettingsDataStatus();
        }
    } catch (err) {
        console.warn('[Steam Finance Pro] Failed to restore saved dataset:', err);
        updateSettingsDataStatus();
    }
})();
