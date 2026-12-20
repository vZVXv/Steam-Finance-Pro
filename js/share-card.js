// ==================== ГЕНЕРАТОР ВЕРТИКАЛЬНОЙ PNG-КАРТОЧКИ ДЛЯ STEAM ====================
let customAvatarImg = null;
let customAvatarDataUrl = null;
let customAvatarLoaded = false;
let customAvatarLoadPromise = null;
let cachedRemoteAvatarUrl = null;
let cachedRemoteAvatarImg = null;
let shareRenderSeq = 0;
let draggedShareBlockId = null;
let draggedShareKpiId = null;
const SHARE_CARD_SITE_URL = 'https://vzvxv.github.io/Steam-Finance-Pro/';

const DEFAULT_SHARE_BLOCK_ORDER = [
    'profile',
    'hero',
    'kpi',
    'breakdown',
    'chart',
    'market',
    'gamesCount',
    'dlcStats',
    'extras',
    'yearTable',
    'topPurchases',
    'topGifts'
];

function normalizeShareBlockOrder(arr) {
    const validSet = new Set(DEFAULT_SHARE_BLOCK_ORDER);
    const seen = new Set();
    const out = [];
    if (Array.isArray(arr)) {
        arr.forEach(id => {
            if (validSet.has(id) && !seen.has(id)) {
                seen.add(id);
                out.push(id);
            }
        });
    }
    DEFAULT_SHARE_BLOCK_ORDER.forEach(id => {
        if (!seen.has(id)) out.push(id);
    });
    return out;
}

const ALL_SHARE_KPI_IDS = [
    'games',
    'saved',
    'gifts',
    'marketIn',
    'topups',
    'refunds',
    'inGame',
    'marketBuy',
    'marketNet',
    'gamesCount',
    'txCount',
    'keys',
    'receivedGifts',
    'dlc',
    'dlcCount'
];

const DEFAULT_SHARE_KPI_IDS = [
    'games',
    'saved',
    'gifts',
    'marketIn',
    'topups',
    'refunds'
];

function normalizeShareKpiOrder(arr) {
    const valid = new Set(ALL_SHARE_KPI_IDS);
    const seen = new Set();
    const out = [];
    if (Array.isArray(arr)) {
        arr.forEach(id => {
            if (id === 'keysGifts') {
                ['keys', 'receivedGifts'].forEach(k => {
                    if (!seen.has(k)) { seen.add(k); out.push(k); }
                });
            } else if (valid.has(id) && !seen.has(id)) {
                seen.add(id);
                out.push(id);
            }
        });
    }
    ALL_SHARE_KPI_IDS.forEach(id => {
        if (!seen.has(id)) out.push(id);
    });
    return out;
}

function normalizeShareKpiMetrics(arr) {
    if (!Array.isArray(arr)) return [...DEFAULT_SHARE_KPI_IDS];
    const valid = new Set(ALL_SHARE_KPI_IDS);
    const picked = new Set();
    arr.forEach(id => {
        if (id === 'keysGifts') {
            picked.add('keys');
            picked.add('receivedGifts');
        } else if (valid.has(id)) {
            picked.add(id);
        }
    });
    return normalizeShareKpiOrder(shareCfg?.kpiOrder).filter(id => picked.has(id));
}

function getOrderedSelectedShareKpis() {
    const order = normalizeShareKpiOrder(shareCfg.kpiOrder);
    shareCfg.kpiOrder = order;
    const picked = new Set(normalizeShareKpiMetrics(shareCfg.kpiMetrics));
    return order.filter(id => picked.has(id));
}

const DEFAULT_SHARE_CFG = {
    bgColor: '#000000',
    transparentBg: false,
    cardAlpha: 84,
    accentColor: '#66c0f4',
    fontScale: 100,
    previewFit: 'width',
    bgDecor: false,
    showProfile: true,
    showKpi: true,
    kpiMetrics: [...DEFAULT_SHARE_KPI_IDS],
    kpiOrder: [...ALL_SHARE_KPI_IDS],
    kpiColumns: 3,
    showBreakdown: true,
    showChart: true,
    chartOrientation: 'vertical',
    chartShowSpend: true,
    chartAddGamesSpend: false,
    chartAddDlcSpend: false,
    chartAddGiftsSpend: false,
    chartAddInGameSpend: false,
    chartAddMarket: false,
    chartAddMarketBuy: false,
    chartAddSaved: false,
    chartAddGames: false,
    chartAddDlcCount: false,
    chartAddKeys: false,
    chartAddRecGifts: false,
    showMarket: true,
    showGamesCount: true,
    showDlc: true,
    showExtras: true,
    showYearTable: false,
    showTopPurchases: true,
    topPurchasesMode: 'by_year',
    topPurchasesCount: 3,
    topPurchasesHideDlc: false,
    showTopGifts: true,
    topGiftsCount: '5',
    hiddenGiftKeys: [],
    showMeta: true,
    maskAmounts: false,
    showFooterPromo: true,
    blockOrder: [...DEFAULT_SHARE_BLOCK_ORDER]
};

let shareCfg = { ...DEFAULT_SHARE_CFG, kpiMetrics: [...DEFAULT_SHARE_KPI_IDS], kpiOrder: [...ALL_SHARE_KPI_IDS], hiddenGiftKeys: [], blockOrder: [...DEFAULT_SHARE_BLOCK_ORDER] };

function isShareCardOpen() {
    return Boolean(document.getElementById('shareCardView')?.classList.contains('open'));
}

function loadShareSettingsFromStorage() {
    try {
        const raw = localStorage.getItem(SFP_LS_SHARE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return;
        if (typeof parsed.bgColor === 'string' && /^#[0-9a-f]{6}$/i.test(parsed.bgColor)) shareCfg.bgColor = parsed.bgColor.toLowerCase();
        if (typeof parsed.transparentBg === 'boolean') shareCfg.transparentBg = parsed.transparentBg;
        const alpha = parseInt(parsed.cardAlpha, 10);
        if (Number.isFinite(alpha) && alpha >= 35 && alpha <= 100) shareCfg.cardAlpha = alpha;
        if (typeof parsed.accentColor === 'string' && /^#[0-9a-f]{6}$/i.test(parsed.accentColor)) shareCfg.accentColor = parsed.accentColor.toLowerCase();
        const fsVal = parseInt(parsed.fontScale, 10);
        if (Number.isFinite(fsVal) && fsVal >= 80 && fsVal <= 140) shareCfg.fontScale = fsVal;
        if (parsed.previewFit === 'width' || parsed.previewFit === 'fit') shareCfg.previewFit = parsed.previewFit;
        if (typeof parsed.bgDecor === 'boolean') shareCfg.bgDecor = parsed.bgDecor;
        if (typeof parsed.showProfile === 'boolean') shareCfg.showProfile = parsed.showProfile;
        if (typeof parsed.showKpi === 'boolean') shareCfg.showKpi = parsed.showKpi;
        if (Array.isArray(parsed.kpiOrder)) shareCfg.kpiOrder = normalizeShareKpiOrder(parsed.kpiOrder);
        if ([2, 3, 4].includes(parseInt(parsed.kpiColumns, 10))) shareCfg.kpiColumns = parseInt(parsed.kpiColumns, 10);
        if (Array.isArray(parsed.kpiMetrics)) shareCfg.kpiMetrics = normalizeShareKpiMetrics(parsed.kpiMetrics);
        if (typeof parsed.showBreakdown === 'boolean') shareCfg.showBreakdown = parsed.showBreakdown;
        if (typeof parsed.showChart === 'boolean') shareCfg.showChart = parsed.showChart;
        if (parsed.chartOrientation === 'vertical' || parsed.chartOrientation === 'horizontal') shareCfg.chartOrientation = parsed.chartOrientation;
        if (typeof parsed.chartShowSpend === 'boolean') shareCfg.chartShowSpend = parsed.chartShowSpend;
        if (typeof parsed.chartAddGamesSpend === 'boolean') shareCfg.chartAddGamesSpend = parsed.chartAddGamesSpend;
        if (typeof parsed.chartAddDlcSpend === 'boolean') shareCfg.chartAddDlcSpend = parsed.chartAddDlcSpend;
        if (typeof parsed.chartAddGiftsSpend === 'boolean') shareCfg.chartAddGiftsSpend = parsed.chartAddGiftsSpend;
        if (typeof parsed.chartAddInGameSpend === 'boolean') shareCfg.chartAddInGameSpend = parsed.chartAddInGameSpend;
        if (typeof parsed.chartAddMarket === 'boolean') shareCfg.chartAddMarket = parsed.chartAddMarket;
        if (typeof parsed.chartAddMarketBuy === 'boolean') shareCfg.chartAddMarketBuy = parsed.chartAddMarketBuy;
        if (typeof parsed.chartAddSaved === 'boolean') shareCfg.chartAddSaved = parsed.chartAddSaved;
        if (typeof parsed.chartAddGames === 'boolean') shareCfg.chartAddGames = parsed.chartAddGames;
        if (typeof parsed.chartAddDlcCount === 'boolean') shareCfg.chartAddDlcCount = parsed.chartAddDlcCount;
        if (typeof parsed.chartAddKeys === 'boolean') shareCfg.chartAddKeys = parsed.chartAddKeys;
        if (typeof parsed.chartAddRecGifts === 'boolean') shareCfg.chartAddRecGifts = parsed.chartAddRecGifts;
        if (typeof parsed.showMarket === 'boolean') shareCfg.showMarket = parsed.showMarket;
        if (typeof parsed.showGamesCount === 'boolean') shareCfg.showGamesCount = parsed.showGamesCount;
        if (typeof parsed.showDlc === 'boolean') shareCfg.showDlc = parsed.showDlc;
        if (typeof parsed.showExtras === 'boolean') shareCfg.showExtras = parsed.showExtras;
        if (typeof parsed.showYearTable === 'boolean') shareCfg.showYearTable = parsed.showYearTable;
        if (typeof parsed.showTopPurchases === 'boolean') shareCfg.showTopPurchases = parsed.showTopPurchases;
        if (parsed.topPurchasesMode === 'by_year' || parsed.topPurchasesMode === 'overall') shareCfg.topPurchasesMode = parsed.topPurchasesMode;
        const tpCnt = parseInt(parsed.topPurchasesCount, 10);
        if ([1, 2, 3, 5, 10].includes(tpCnt)) shareCfg.topPurchasesCount = tpCnt;
        if (typeof parsed.topPurchasesHideDlc === 'boolean') shareCfg.topPurchasesHideDlc = parsed.topPurchasesHideDlc;
        if (typeof parsed.showTopGifts === 'boolean') shareCfg.showTopGifts = parsed.showTopGifts;
        if (['3', '5', '10', '15', 'all'].includes(String(parsed.topGiftsCount))) shareCfg.topGiftsCount = String(parsed.topGiftsCount);
        if (Array.isArray(parsed.hiddenGiftKeys)) {
            shareCfg.hiddenGiftKeys = Array.from(new Set(parsed.hiddenGiftKeys.filter(k => typeof k === 'string' && k.length > 0)));
        }
        if (typeof parsed.showMeta === 'boolean') shareCfg.showMeta = parsed.showMeta;
        if (typeof parsed.maskAmounts === 'boolean') shareCfg.maskAmounts = parsed.maskAmounts;
        if (typeof parsed.showFooterPromo === 'boolean') shareCfg.showFooterPromo = parsed.showFooterPromo;
        if (Array.isArray(parsed.blockOrder)) shareCfg.blockOrder = normalizeShareBlockOrder(parsed.blockOrder);
    } catch (e) {}
}

function persistShareSettings() {
    try {
        localStorage.setItem(SFP_LS_SHARE_KEY, JSON.stringify(shareCfg));
    } catch (e) {}
}

function setShareFeedback(msg, isWarn = false) {
    const el = document.getElementById('shareFeedback');
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('warn', Boolean(isWarn));
}

function syncShareModalControls() {
    const bgInp = document.getElementById('shareBgColorInput');
    const bgHex = document.getElementById('shareBgHexLabel');
    if (bgInp) bgInp.value = shareCfg.bgColor;
    if (bgHex) bgHex.textContent = shareCfg.transparentBg ? 'ALPHA' : shareCfg.bgColor.toUpperCase();

    const bgLow = shareCfg.bgColor.toLowerCase();
    document.getElementById('bgPresetBlack')?.classList.toggle('active', !shareCfg.transparentBg && bgLow === '#000000');
    document.getElementById('bgPresetSteam')?.classList.toggle('active', !shareCfg.transparentBg && bgLow === '#0d1824');
    document.getElementById('bgPresetWhite')?.classList.toggle('active', !shareCfg.transparentBg && bgLow === '#ffffff');
    document.getElementById('bgPresetTransparent')?.classList.toggle('active', Boolean(shareCfg.transparentBg));

    const alphaRow = document.getElementById('shareCardAlphaRow');
    if (alphaRow) alphaRow.style.display = shareCfg.transparentBg ? 'flex' : 'none';
    const alphaRange = document.getElementById('shareCardAlphaRange');
    const alphaVal = document.getElementById('shareCardAlphaVal');
    if (alphaRange) alphaRange.value = String(shareCfg.cardAlpha);
    if (alphaVal) alphaVal.textContent = `${shareCfg.cardAlpha}%`;

    const stageBox = document.getElementById('sharePreviewScroll');
    if (stageBox) {
        stageBox.classList.toggle('checker-bg', Boolean(shareCfg.transparentBg));
        stageBox.classList.toggle('fit-screen', shareCfg.previewFit === 'fit');
    }
    document.getElementById('sharePreviewWidthBtn')?.classList.toggle('active', shareCfg.previewFit !== 'fit');
    document.getElementById('sharePreviewFitBtn')?.classList.toggle('active', shareCfg.previewFit === 'fit');

    const accInp = document.getElementById('shareAccentColorInput');
    const accHex = document.getElementById('shareAccentHexLabel');
    if (accInp) accInp.value = shareCfg.accentColor;
    if (accHex) accHex.textContent = shareCfg.accentColor.toUpperCase();
    const accLow = shareCfg.accentColor.toLowerCase();
    document.querySelectorAll('#shareAccentSwatches .accent-dot-btn').forEach(btn => {
        btn.classList.toggle('active', (btn.getAttribute('data-color') || '').toLowerCase() === accLow);
    });

    const fsRange = document.getElementById('shareFontScaleRange');
    const fsVal = document.getElementById('shareFontScaleVal');
    if (fsRange) fsRange.value = String(shareCfg.fontScale);
    if (fsVal) fsVal.textContent = `${shareCfg.fontScale}%`;
    document.querySelectorAll('#shareFontScalePresets .preset-btn').forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.getAttribute('data-scale'), 10) === shareCfg.fontScale);
    });

    const decorRow = document.getElementById('shareBgDecorRow');
    if (decorRow) decorRow.classList.toggle('is-disabled', Boolean(shareCfg.transparentBg));

    const setChk = (id, val) => { const el = document.getElementById(id); if (el) el.checked = Boolean(val); };
    setChk('shareOptBgDecor', shareCfg.bgDecor);
    setChk('shareOptProfile', shareCfg.showProfile);
    setChk('shareOptKpi', shareCfg.showKpi);
    setChk('shareOptBreakdown', shareCfg.showBreakdown);
    setChk('shareOptChart', shareCfg.showChart);
    setChk('shareChartShowSpend', shareCfg.chartShowSpend !== false);
    setChk('shareChartAddGamesSpend', shareCfg.chartAddGamesSpend);
    setChk('shareChartAddDlcSpend', shareCfg.chartAddDlcSpend);
    setChk('shareChartAddGiftsSpend', shareCfg.chartAddGiftsSpend);
    setChk('shareChartAddInGameSpend', shareCfg.chartAddInGameSpend);
    setChk('shareChartAddMarket', shareCfg.chartAddMarket);
    setChk('shareChartAddMarketBuy', shareCfg.chartAddMarketBuy);
    setChk('shareChartAddSaved', shareCfg.chartAddSaved);
    setChk('shareChartAddGames', shareCfg.chartAddGames);
    setChk('shareChartAddDlcCount', shareCfg.chartAddDlcCount);
    setChk('shareChartAddKeys', shareCfg.chartAddKeys);
    setChk('shareChartAddRecGifts', shareCfg.chartAddRecGifts);

    const chartCombineKeys = [
        'chartShowSpend', 'chartAddGamesSpend', 'chartAddDlcSpend', 'chartAddGiftsSpend',
        'chartAddInGameSpend', 'chartAddMarket', 'chartAddMarketBuy', 'chartAddSaved',
        'chartAddGames', 'chartAddDlcCount', 'chartAddKeys', 'chartAddRecGifts'
    ];
    const activeChartSeriesCnt = chartCombineKeys.filter(k => Boolean(shareCfg[k])).length;
    const combineBadgeEl = document.getElementById('shareChartCombineBadge');
    if (combineBadgeEl) combineBadgeEl.textContent = String(activeChartSeriesCnt);
    const hasDupBlocks = (shareCfg.chartAddMarket && shareCfg.showMarket)
        || (shareCfg.chartAddGames && shareCfg.showGamesCount)
        || ((shareCfg.chartAddDlcSpend || shareCfg.chartAddDlcCount) && shareCfg.showDlc)
        || ((shareCfg.chartAddKeys || shareCfg.chartAddRecGifts) && shareCfg.showExtras);
    const hideDupBtn = document.getElementById('shareChartHideDupBtn');
    if (hideDupBtn) hideDupBtn.style.display = hasDupBlocks ? 'inline-block' : 'none';
    setChk('shareOptMarket', shareCfg.showMarket);
    setChk('shareOptGamesCount', shareCfg.showGamesCount);
    setChk('shareOptDlc', shareCfg.showDlc);
    setChk('shareOptExtras', shareCfg.showExtras);
    setChk('shareOptYearTable', shareCfg.showYearTable);
    setChk('shareOptTopPurchases', shareCfg.showTopPurchases);
    setChk('shareTopPurchasesHideDlc', shareCfg.topPurchasesHideDlc);
    setChk('shareOptTopGifts', shareCfg.showTopGifts);
    setChk('shareOptShowMeta', shareCfg.showMeta);
    setChk('shareOptMaskAmounts', shareCfg.maskAmounts);
    setChk('shareOptFooterPromo', shareCfg.showFooterPromo);

    const tpModeEl = document.getElementById('shareTopPurchasesMode');
    const tpCntEl = document.getElementById('shareTopPurchasesCount');
    const tgCntEl = document.getElementById('shareTopGiftsCount');
    if (tpModeEl) tpModeEl.value = shareCfg.topPurchasesMode;
    if (tpCntEl) tpCntEl.value = String(shareCfg.topPurchasesCount);
    if (tgCntEl) tgCntEl.value = String(shareCfg.topGiftsCount);

    const kpiOpts = document.getElementById('shareKpiOpts');
    if (kpiOpts) kpiOpts.style.display = shareCfg.showKpi ? 'flex' : 'none';
    const curKpiCols = [2, 3, 4].includes(shareCfg.kpiColumns) ? shareCfg.kpiColumns : 3;
    document.getElementById('shareKpiCols2Btn')?.classList.toggle('active', curKpiCols === 2);
    document.getElementById('shareKpiCols3Btn')?.classList.toggle('active', curKpiCols === 3);
    document.getElementById('shareKpiCols4Btn')?.classList.toggle('active', curKpiCols === 4);
    renderShareKpiPicker();

    const chartOpts = document.getElementById('shareChartOpts');
    if (chartOpts) chartOpts.style.display = shareCfg.showChart ? 'flex' : 'none';
    document.getElementById('shareChartOrientVertBtn')?.classList.toggle('active', shareCfg.chartOrientation !== 'horizontal');
    document.getElementById('shareChartOrientHorizBtn')?.classList.toggle('active', shareCfg.chartOrientation === 'horizontal');

    const tpOpts = document.getElementById('shareTopPurchasesOpts');
    if (tpOpts) tpOpts.style.display = shareCfg.showTopPurchases ? 'flex' : 'none';
    const tgOpts = document.getElementById('shareTopGiftsOpts');
    if (tgOpts) tgOpts.style.display = shareCfg.showTopGifts ? 'flex' : 'none';

    const period = document.getElementById('sharePeriodSelect')?.value || 'all';
    const isAllPeriod = period === 'all';
    const yearTableRow = document.getElementById('shareOptYearTableRow');
    if (yearTableRow) yearTableRow.classList.toggle('is-disabled', !isAllPeriod);
    if (tpModeEl) tpModeEl.disabled = !isAllPeriod;

    syncCustomAvatarUi();
    renderShareBlockOrderList();
}

function readShareControlsIntoCfg() {
    const getChk = (id, fb) => {
        const el = document.getElementById(id);
        return el ? Boolean(el.checked) : fb;
    };
    shareCfg.bgDecor = getChk('shareOptBgDecor', shareCfg.bgDecor);
    shareCfg.showProfile = getChk('shareOptProfile', shareCfg.showProfile);
    shareCfg.showKpi = getChk('shareOptKpi', shareCfg.showKpi);
    shareCfg.showBreakdown = getChk('shareOptBreakdown', shareCfg.showBreakdown);
    shareCfg.showChart = getChk('shareOptChart', shareCfg.showChart);
    shareCfg.chartShowSpend = getChk('shareChartShowSpend', shareCfg.chartShowSpend);
    shareCfg.chartAddGamesSpend = getChk('shareChartAddGamesSpend', shareCfg.chartAddGamesSpend);
    shareCfg.chartAddDlcSpend = getChk('shareChartAddDlcSpend', shareCfg.chartAddDlcSpend);
    shareCfg.chartAddGiftsSpend = getChk('shareChartAddGiftsSpend', shareCfg.chartAddGiftsSpend);
    shareCfg.chartAddInGameSpend = getChk('shareChartAddInGameSpend', shareCfg.chartAddInGameSpend);
    shareCfg.chartAddMarket = getChk('shareChartAddMarket', shareCfg.chartAddMarket);
    shareCfg.chartAddMarketBuy = getChk('shareChartAddMarketBuy', shareCfg.chartAddMarketBuy);
    shareCfg.chartAddSaved = getChk('shareChartAddSaved', shareCfg.chartAddSaved);
    shareCfg.chartAddGames = getChk('shareChartAddGames', shareCfg.chartAddGames);
    shareCfg.chartAddDlcCount = getChk('shareChartAddDlcCount', shareCfg.chartAddDlcCount);
    shareCfg.chartAddKeys = getChk('shareChartAddKeys', shareCfg.chartAddKeys);
    shareCfg.chartAddRecGifts = getChk('shareChartAddRecGifts', shareCfg.chartAddRecGifts);
    if (!shareCfg.chartShowSpend && !shareCfg.chartAddGamesSpend && !shareCfg.chartAddDlcSpend && !shareCfg.chartAddGiftsSpend
        && !shareCfg.chartAddInGameSpend && !shareCfg.chartAddMarket && !shareCfg.chartAddMarketBuy && !shareCfg.chartAddSaved
        && !shareCfg.chartAddGames && !shareCfg.chartAddDlcCount && !shareCfg.chartAddKeys && !shareCfg.chartAddRecGifts) {
        shareCfg.chartShowSpend = true;
    }
    shareCfg.showMarket = getChk('shareOptMarket', shareCfg.showMarket);
    shareCfg.showGamesCount = getChk('shareOptGamesCount', shareCfg.showGamesCount);
    shareCfg.showDlc = getChk('shareOptDlc', shareCfg.showDlc);
    shareCfg.showExtras = getChk('shareOptExtras', shareCfg.showExtras);
    shareCfg.showYearTable = getChk('shareOptYearTable', shareCfg.showYearTable);
    shareCfg.showTopPurchases = getChk('shareOptTopPurchases', shareCfg.showTopPurchases);
    shareCfg.topPurchasesHideDlc = getChk('shareTopPurchasesHideDlc', shareCfg.topPurchasesHideDlc);
    shareCfg.showTopGifts = getChk('shareOptTopGifts', shareCfg.showTopGifts);
    shareCfg.showMeta = getChk('shareOptShowMeta', shareCfg.showMeta);
    shareCfg.maskAmounts = getChk('shareOptMaskAmounts', shareCfg.maskAmounts);
    shareCfg.showFooterPromo = getChk('shareOptFooterPromo', shareCfg.showFooterPromo);

    const tpModeEl = document.getElementById('shareTopPurchasesMode');
    if (tpModeEl && (tpModeEl.value === 'by_year' || tpModeEl.value === 'overall')) {
        shareCfg.topPurchasesMode = tpModeEl.value;
    }
    const tpCntEl = document.getElementById('shareTopPurchasesCount');
    if (tpCntEl) {
        const n = parseInt(tpCntEl.value, 10);
        if (Number.isFinite(n) && n >= 1 && n <= 20) shareCfg.topPurchasesCount = n;
    }
    const tgCntEl = document.getElementById('shareTopGiftsCount');
    if (tgCntEl) {
        shareCfg.topGiftsCount = tgCntEl.value || '5';
    }
}

function populateSharePeriodOptions() {
    const sel = document.getElementById('sharePeriodSelect');
    if (!sel) return;
    const t = i18n[currentLang];
    const prevVal = sel.value || 'all';
    const years = Object.keys(globalYearly)
        .filter(y => y !== '??')
        .sort((a, b) => Number(b) - Number(a));

    const opts = [`<option value="all">${escapeHtml(t.shareAllTimeOpt)}</option>`];
    years.forEach(y => {
        opts.push(`<option value="${escapeHtml(y)}">${escapeHtml(t.shareYearOpt.replace('{year}', y))}</option>`);
    });
    sel.innerHTML = opts.join('');
    if (prevVal === 'all' || years.includes(prevVal)) {
        sel.value = prevVal;
    } else {
        sel.value = 'all';
    }
    renderShareGiftFilterList();
    renderShareBlockOrderList();
}

function openShareCardView() {
    if (!allData || allData.length === 0) return;
    if (typeof showMainView === 'function') {
        showMainView('share');
    }
}

function closeShareCardView() {
    if (typeof showMainView === 'function') {
        showMainView('dashboard');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function toggleShareCard() {
    if (!allData || allData.length === 0) return;
    if (isShareCardOpen()) closeShareCardView();
    else openShareCardView();
}

function onShareBgColorInput(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
    shareCfg.bgColor = hex.toLowerCase();
    shareCfg.transparentBg = false;
    persistShareSettings();
    syncShareModalControls();
    setShareFeedback('');
    renderShareCard();
}

function setShareBgPreset(hex, isTransparent) {
    if (hex && /^#[0-9a-f]{6}$/i.test(hex)) {
        shareCfg.bgColor = hex.toLowerCase();
    }
    shareCfg.transparentBg = Boolean(isTransparent);
    if (!isTransparent && hex === '#0d1824') {
        shareCfg.bgDecor = true;
    } else if (!isTransparent && (hex === '#000000' || hex === '#ffffff')) {
        shareCfg.bgDecor = false;
    }
    persistShareSettings();
    syncShareModalControls();
    setShareFeedback('');
    renderShareCard();
}

function toggleShareTransparentBg() {
    shareCfg.transparentBg = !shareCfg.transparentBg;
    persistShareSettings();
    syncShareModalControls();
    setShareFeedback('');
    renderShareCard();
}

function onShareCardAlphaInput(val) {
    const n = Math.max(35, Math.min(100, parseInt(val, 10) || 84));
    shareCfg.cardAlpha = n;
    persistShareSettings();
    syncShareModalControls();
    renderShareCard();
}

function onShareAccentColorInput(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
    shareCfg.accentColor = hex.toLowerCase();
    persistShareSettings();
    syncShareModalControls();
    setShareFeedback('');
    renderShareCard();
}

function setShareAccent(hex) {
    onShareAccentColorInput(hex);
}

function setShareFontScale(val) {
    const n = Math.max(80, Math.min(140, parseInt(val, 10) || 100));
    shareCfg.fontScale = n;
    persistShareSettings();
    syncShareModalControls();
    setShareFeedback('');
    renderShareCard();
}

function onShareFontScaleInput(val) {
    setShareFontScale(val);
}

function setSharePreviewFit(mode) {
    if (mode !== 'width' && mode !== 'fit') return;
    shareCfg.previewFit = mode;
    persistShareSettings();
    syncShareModalControls();
}

function onShareOptionChange() {
    readShareControlsIntoCfg();
    persistShareSettings();
    syncShareModalControls();
    renderShareGiftFilterList();
    setShareFeedback('');
    renderShareCard();
}

function setShareChartOrientation(orient) {
    if (orient !== 'vertical' && orient !== 'horizontal') return;
    if (shareCfg.chartOrientation === orient) return;
    shareCfg.chartOrientation = orient;
    persistShareSettings();
    syncShareModalControls();
    setShareFeedback('');
    renderShareCard();
}

function resetShareChartCombine() {
    shareCfg.chartShowSpend = true;
    shareCfg.chartAddGamesSpend = false;
    shareCfg.chartAddDlcSpend = false;
    shareCfg.chartAddGiftsSpend = false;
    shareCfg.chartAddInGameSpend = false;
    shareCfg.chartAddMarket = false;
    shareCfg.chartAddMarketBuy = false;
    shareCfg.chartAddSaved = false;
    shareCfg.chartAddGames = false;
    shareCfg.chartAddDlcCount = false;
    shareCfg.chartAddKeys = false;
    shareCfg.chartAddRecGifts = false;
    persistShareSettings();
    syncShareModalControls();
    setShareFeedback('');
    renderShareCard();
}

function hideCombinedDuplicateBlocks() {
    let changed = false;
    if (shareCfg.chartAddMarket && shareCfg.showMarket) { shareCfg.showMarket = false; changed = true; }
    if (shareCfg.chartAddGames && shareCfg.showGamesCount) { shareCfg.showGamesCount = false; changed = true; }
    if ((shareCfg.chartAddDlcSpend || shareCfg.chartAddDlcCount) && shareCfg.showDlc) { shareCfg.showDlc = false; changed = true; }
    if ((shareCfg.chartAddKeys || shareCfg.chartAddRecGifts) && shareCfg.showExtras) { shareCfg.showExtras = false; changed = true; }
    if (!changed) return;
    persistShareSettings();
    syncShareModalControls();
    setShareFeedback(i18n[currentLang].shareChartDupHiddenMsg || '', false);
    renderShareCard();
}

function renderShareGiftFilterList() {
    const listEl = document.getElementById('shareGiftFilterList');
    const badgeEl = document.getElementById('shareHiddenGiftsBadge');
    if (!listEl) return;

    const t = i18n[currentLang];
    const period = document.getElementById('sharePeriodSelect')?.value || 'all';
    const st = computeShareStats(period);
    const allRecipients = st.allTopGifts || [];
    const hiddenSet = new Set(Array.isArray(shareCfg.hiddenGiftKeys) ? shareCfg.hiddenGiftKeys : []);

    const hiddenInPeriod = allRecipients.filter(g => hiddenSet.has(g.key)).length;
    if (badgeEl) {
        if (hiddenInPeriod > 0) {
            badgeEl.textContent = t.shareTgHiddenCount.replace('{n}', hiddenInPeriod);
            badgeEl.style.display = 'inline-block';
        } else {
            badgeEl.style.display = 'none';
        }
    }

    if (allRecipients.length === 0) {
        listEl.innerHTML = `<div class="setting-desc" style="padding:0.2rem 0.1rem;">${escapeHtml(t.shareTgEmptyPeriod)}</div>`;
        return;
    }

    listEl.innerHTML = allRecipients.map(g => {
        const isHidden = hiddenSet.has(g.key);
        const amtText = formatCardMoney(g.amount, st.currency, shareCfg.maskAmounts);
        const metaText = `${g.count} ${t.pcs} · ${amtText}`;
        return `<label class="share-gift-item-toggle${isHidden ? ' is-hidden' : ''}">
            <input type="checkbox" ${isHidden ? '' : 'checked'} data-gift-key="${escapeHtml(g.key)}" onchange="toggleShareGiftRecipient(this)">
            <span class="sg-name" title="${escapeHtml(g.name)}">${escapeHtml(g.name)}</span>
            <span class="sg-meta">${escapeHtml(metaText)}</span>
        </label>`;
    }).join('');
}

function toggleShareGiftRecipient(checkboxEl) {
    const key = checkboxEl?.getAttribute('data-gift-key');
    if (!key) return;
    const hiddenSet = new Set(Array.isArray(shareCfg.hiddenGiftKeys) ? shareCfg.hiddenGiftKeys : []);
    if (checkboxEl.checked) hiddenSet.delete(key);
    else hiddenSet.add(key);
    shareCfg.hiddenGiftKeys = Array.from(hiddenSet);
    persistShareSettings();
    renderShareGiftFilterList();
    setShareFeedback('');
    renderShareCard();
}

function showAllShareGifts() {
    const period = document.getElementById('sharePeriodSelect')?.value || 'all';
    const st = computeShareStats(period);
    const periodKeys = new Set((st.allTopGifts || []).map(g => g.key));
    shareCfg.hiddenGiftKeys = (shareCfg.hiddenGiftKeys || []).filter(k => !periodKeys.has(k));
    persistShareSettings();
    renderShareGiftFilterList();
    setShareFeedback('');
    renderShareCard();
}

function hideAllShareGifts() {
    const period = document.getElementById('sharePeriodSelect')?.value || 'all';
    const st = computeShareStats(period);
    const hiddenSet = new Set(Array.isArray(shareCfg.hiddenGiftKeys) ? shareCfg.hiddenGiftKeys : []);
    (st.allTopGifts || []).forEach(g => hiddenSet.add(g.key));
    shareCfg.hiddenGiftKeys = Array.from(hiddenSet);
    persistShareSettings();
    renderShareGiftFilterList();
    setShareFeedback('');
    renderShareCard();
}

function getShareKpiPickerMeta(kpiId) {
    const t = i18n[currentLang];
    const map = {
        games: { label: t.kpiPickGames, color: '#66c0f4' },
        saved: { label: t.kpiPickSaved, color: '#2dd4bf' },
        gifts: { label: t.kpiPickGifts, color: '#c084fc' },
        marketIn: { label: t.kpiPickMarketIn, color: '#a4d007' },
        topups: { label: t.kpiPickTopups, color: '#7cb342' },
        refunds: { label: t.kpiPickRefunds, color: '#90a4ae' },
        inGame: { label: t.kpiPickInGame, color: '#3d8bc2' },
        marketBuy: { label: t.kpiPickMarketBuy, color: '#ffb01f' },
        marketNet: { label: t.kpiPickMarketNet, color: '#a4d007' },
        gamesCount: { label: t.kpiPickGamesCount, color: '#66c0f4' },
        txCount: { label: t.kpiPickTxCount, color: '#7ea6cc' },
        keys: { label: t.kpiPickKeys, color: '#ffb01f' },
        receivedGifts: { label: t.kpiPickReceivedGifts, color: '#c084fc' },
        dlc: { label: t.kpiPickDlc, color: '#e879f9' },
        dlcCount: { label: t.kpiPickDlcCount, color: '#f0abfc' }
    };
    return map[kpiId] || { label: kpiId, color: '#66c0f4' };
}

function buildShareKpiCatalog(st, pal) {
    const t = i18n[currentLang];
    const loc = currentLang === 'ru' ? 'ru-RU' : 'en-US';
    const gamesSharePct = st.totalOut > 0 ? Math.round((st.gamesSpend / st.totalOut) * 100) : 0;
    const inGameSharePct = st.totalOut > 0 ? Math.round((st.inGameSpend / st.totalOut) * 100) : 0;
    const mktBuySharePct = st.totalOut > 0 ? Math.round((st.marketSpend / st.totalOut) * 100) : 0;
    const marketNetStr = formatCardMoney(st.marketNet, st.currency, shareCfg.maskAmounts, true);
    const mktItemsSub = st.marketItemsCount > 0
        ? t.cardMarketItemsSub.replace('{n}', st.marketItemsCount.toLocaleString(loc))
        : '—';

    let topupVal = '—';
    let topupSub = '—';
    if (st.topupCount > 0 && (st.topupRUB > 0 || st.topupUSD > 0)) {
        if (st.topupRUB > 0 && st.topupUSD > 0) {
            topupVal = formatCardMoney(st.topupRUB, 'RUB', shareCfg.maskAmounts);
            topupSub = `+ ${formatCardMoney(st.topupUSD, 'USD', shareCfg.maskAmounts)} · ${t.cardTopupsSub.replace('{n}', st.topupCount)}`;
        } else if (st.topupUSD > 0) {
            topupVal = formatCardMoney(st.topupUSD, 'USD', shareCfg.maskAmounts);
            topupSub = t.cardTopupsSub.replace('{n}', st.topupCount);
        } else {
            topupVal = formatCardMoney(st.topupRUB, 'RUB', shareCfg.maskAmounts);
            topupSub = t.cardTopupsSub.replace('{n}', st.topupCount);
        }
    } else if (st.topupCount > 0) {
        topupSub = t.cardTopupsSub.replace('{n}', st.topupCount);
    }

    const semBlue = pal?.semBlue || '#66c0f4';
    const semTeal = pal?.semTeal || '#2dd4bf';
    const semPurple = pal?.semPurple || '#c084fc';
    const semGreen = pal?.semGreen || '#a4d007';
    const semOlive = pal?.semOlive || '#7cb342';
    const semSlate = pal?.semSlate || '#90a4ae';
    const semOrange = pal?.semOrange || '#ffb01f';
    const semRed = pal?.semRed || '#e05260';
    const semDlc = pal?.semDlc || '#e879f9';

    return {
        games: {
            title: t.cardKpiGames,
            value: formatCardMoney(st.gamesSpend, st.currency, shareCfg.maskAmounts),
            sub: t.cardShareOfSpend.replace('{pct}', gamesSharePct),
            accent: semBlue
        },
        saved: {
            title: t.cardKpiSaved,
            value: st.saved > 0 ? formatCardMoney(st.saved, st.currency, shareCfg.maskAmounts) : '—',
            sub: st.discountedOrders > 0 ? t.cardDiscOrders.replace('{n}', st.discountedOrders) : '—',
            accent: semTeal
        },
        gifts: {
            title: t.cardKpiGifts,
            value: formatCardMoney(st.giftsSpend, st.currency, shareCfg.maskAmounts),
            sub: st.totalGiftItems > 0
                ? t.cardGiftsSub.replace('{pcs}', st.totalGiftItems).replace('{users}', st.giftRecipientsCount)
                : '—',
            accent: semPurple
        },
        marketIn: {
            title: t.cardKpiMarket,
            value: formatCardMoney(st.marketIn, st.currency, shareCfg.maskAmounts),
            sub: t.cardMarketNet.replace('{net}', marketNetStr),
            accent: semGreen
        },
        topups: {
            title: t.cardKpiTopups,
            value: topupVal,
            sub: topupSub,
            accent: semOlive
        },
        refunds: {
            title: t.cardKpiRefunds,
            value: formatCardMoney(st.refundSum, st.currency, shareCfg.maskAmounts),
            sub: t.cardRefundsSub.replace('{n}', st.refundCount),
            accent: semSlate
        },
        inGame: {
            title: t.cardKpiInGame,
            value: formatCardMoney(st.inGameSpend, st.currency, shareCfg.maskAmounts),
            sub: t.cardShareOfSpend.replace('{pct}', inGameSharePct),
            accent: '#3d8bc2'
        },
        marketBuy: {
            title: t.cardKpiMarketBuy,
            value: formatCardMoney(st.marketSpend, st.currency, shareCfg.maskAmounts),
            sub: t.cardShareOfSpend.replace('{pct}', mktBuySharePct),
            accent: semOrange
        },
        marketNet: {
            title: t.cardKpiMarketNet,
            value: marketNetStr,
            sub: mktItemsSub,
            accent: st.marketNet >= 0 ? semGreen : semRed
        },
        gamesCount: {
            title: t.cardKpiGamesCount,
            value: `~${st.gamesCount.toLocaleString(loc)} ${t.pcs}`,
            sub: st.gamesAvg > 0
                ? (st.isAll ? t.cardKpiAvgYrSub : t.cardKpiAvgMoSub).replace('{avg}', st.gamesAvg)
                : '—',
            accent: semBlue
        },
        txCount: {
            title: t.cardKpiTxCount,
            value: st.txCount.toLocaleString(loc),
            sub: st.isAll
                ? (st.yearsRange ? t.cardKpiTxAllSub.replace('{range}', st.yearsRange) : '—')
                : t.cardKpiTxYearSub.replace('{year}', st.period),
            accent: '#648db5'
        },
        keys: {
            title: t.cardKpiKeys,
            value: st.extrasKeysCount > 0 ? `${st.extrasKeysCount.toLocaleString(loc)} ${t.pcs}` : '—',
            sub: st.extrasKeysPeakVal > 0
                ? t.cardKpiPeakSub.replace('{label}', st.extrasKeysPeakLabel).replace('{n}', st.extrasKeysPeakVal)
                : '—',
            accent: semOrange
        },
        receivedGifts: {
            title: t.cardKpiReceivedGifts,
            value: st.extrasReceivedGiftsCount > 0 ? `${st.extrasReceivedGiftsCount.toLocaleString(loc)} ${t.pcs}` : '—',
            sub: st.extrasGiftsPeakVal > 0
                ? t.cardKpiPeakSub.replace('{label}', st.extrasGiftsPeakLabel).replace('{n}', st.extrasGiftsPeakVal)
                : '—',
            accent: semPurple
        },
        dlc: {
            title: t.cardKpiDlc,
            value: st.dlcSpend > 0.005
                ? formatCardMoney(st.dlcSpend, st.currency, shareCfg.maskAmounts)
                : (st.dlcCount > 0 ? `${st.dlcCount.toLocaleString(loc)} ${t.pcs}` : '—'),
            sub: st.dlcCount > 0
                ? (st.dlcSpend > 0.005 && st.totalOut > 0
                    ? t.cardKpiDlcSub.replace('{n}', st.dlcCount.toLocaleString(loc)).replace('{pct}', Math.round((st.dlcSpend / st.totalOut) * 100))
                    : t.cardKpiDlcCntOnlySub.replace('{n}', st.dlcCount.toLocaleString(loc)))
                : '—',
            accent: semDlc
        },
        dlcCount: {
            title: t.cardKpiDlcCount,
            value: st.dlcCount > 0 ? `${st.dlcCount.toLocaleString(loc)} ${t.pcs}` : '—',
            sub: st.dlcAvg > 0
                ? (st.isAll ? t.cardKpiAvgYrSub : t.cardKpiAvgMoSub).replace('{avg}', st.dlcAvg)
                : '—',
            accent: semDlc
        }
    };
}

function renderShareKpiMiniPreview(precomputedSt = null) {
    const gridEl = document.getElementById('shareKpiMiniPreview');
    const infoEl = document.getElementById('shareKpiPreviewLayoutInfo');
    if (!gridEl) return;

    const t = i18n[currentLang];
    const selectedIds = getOrderedSelectedShareKpis();
    const cols = [2, 3, 4].includes(shareCfg.kpiColumns) ? shareCfg.kpiColumns : 3;
    const rowsCount = Math.ceil(selectedIds.length / cols);

    if (infoEl) {
        infoEl.textContent = selectedIds.length > 0
            ? t.shareKpiPreviewMeta.replace('{rows}', rowsCount).replace('{cols}', cols)
            : '0';
    }

    if (selectedIds.length === 0) {
        gridEl.innerHTML = `<div class="share-kpi-mini-empty">${escapeHtml(t.noData)}</div>`;
        return;
    }

    const period = document.getElementById('sharePeriodSelect')?.value || 'all';
    const hasData = Array.isArray(allData) && allData.length > 0;
    const stObj = precomputedSt || (hasData ? computeShareStats(period) : null);
    const catalog = stObj ? buildShareKpiCatalog(stObj, null) : null;

    const rowsHtml = [];
    for (let r = 0; r < rowsCount; r++) {
        const slice = selectedIds.slice(r * cols, r * cols + cols);
        const cardsHtml = slice.map((id, cIdx) => {
            const posNum = r * cols + cIdx + 1;
            const meta = getShareKpiPickerMeta(id);
            const item = catalog?.[id];
            const title = item ? item.title : meta.label;
            const val = item ? item.value : '—';
            const accent = item ? item.accent : meta.color;
            return `<div class="share-kpi-mini-card" style="--kpi-accent:${escapeHtml(accent)};" draggable="true" data-kpi-id="${escapeHtml(id)}" ondragstart="onShareKpiDragStart(event, '${escapeHtml(id)}')" ondragover="onShareKpiDragOver(event)" ondragleave="onShareKpiDragLeave(event)" ondrop="onShareKpiDrop(event, '${escapeHtml(id)}')" ondragend="onShareKpiDragEnd(event)" title="${escapeHtml(title)}: ${escapeHtml(val)}">
                <div class="share-kpi-mini-top">
                    <span class="share-kpi-mini-num">${posNum}</span>
                    <span class="share-kpi-mini-title">${escapeHtml(title)}</span>
                </div>
                <div class="share-kpi-mini-val">${escapeHtml(val)}</div>
            </div>`;
        }).join('');
        rowsHtml.push(`<div class="share-kpi-mini-row">${cardsHtml}</div>`);
    }
    gridEl.innerHTML = rowsHtml.join('');
}

function renderShareKpiPicker() {
    const listEl = document.getElementById('shareKpiPickerList');
    const badgeEl = document.getElementById('shareKpiCountBadge');
    if (!listEl) return;
    const t = i18n[currentLang];
    const order = normalizeShareKpiOrder(shareCfg.kpiOrder);
    shareCfg.kpiOrder = order;
    const picked = new Set(normalizeShareKpiMetrics(shareCfg.kpiMetrics));
    shareCfg.kpiMetrics = order.filter(id => picked.has(id));

    if (badgeEl) {
        badgeEl.textContent = `${shareCfg.kpiMetrics.length} / ${ALL_SHARE_KPI_IDS.length}`;
    }

    let activePos = 0;
    listEl.innerHTML = order.map((id, idx) => {
        const meta = getShareKpiPickerMeta(id);
        const on = picked.has(id);
        const posLabel = on ? String(++activePos) : '·';
        return `<div class="share-kpi-order-item${on ? '' : ' is-off'}" draggable="true" data-kpi-id="${escapeHtml(id)}" ondragstart="onShareKpiDragStart(event, '${escapeHtml(id)}')" ondragover="onShareKpiDragOver(event)" ondragleave="onShareKpiDragLeave(event)" ondrop="onShareKpiDrop(event, '${escapeHtml(id)}')" ondragend="onShareKpiDragEnd(event)">
            <span class="share-order-handle" aria-hidden="true">⋮⋮</span>
            <span class="share-kpi-pos">${posLabel}</span>
            <label class="share-kpi-check-wrap" title="${escapeHtml(meta.label)}">
                <input type="checkbox" ${on ? 'checked' : ''} data-kpi-id="${escapeHtml(id)}" onchange="toggleShareKpiMetric(this)">
                <span class="mini-dot" style="background:${meta.color};"></span>
                <span class="share-kpi-toggle-lbl">${escapeHtml(meta.label)}</span>
            </label>
            <div class="share-order-btns">
                <button type="button" class="share-order-btn" onclick="moveShareKpiMetric('${escapeHtml(id)}', -1)" ${idx === 0 ? 'disabled' : ''} title="${escapeHtml(t.shareOrderMoveUp)}">▲</button>
                <button type="button" class="share-order-btn" onclick="moveShareKpiMetric('${escapeHtml(id)}', 1)" ${idx === order.length - 1 ? 'disabled' : ''} title="${escapeHtml(t.shareOrderMoveDown)}">▼</button>
            </div>
        </div>`;
    }).join('');
    renderShareKpiMiniPreview();
}

function toggleShareKpiMetric(checkboxEl) {
    const id = checkboxEl?.getAttribute('data-kpi-id');
    if (!id || !ALL_SHARE_KPI_IDS.includes(id)) return;
    const order = normalizeShareKpiOrder(shareCfg.kpiOrder);
    const picked = new Set(normalizeShareKpiMetrics(shareCfg.kpiMetrics));
    if (checkboxEl.checked) picked.add(id);
    else picked.delete(id);
    shareCfg.kpiMetrics = order.filter(k => picked.has(k));
    persistShareSettings();
    renderShareKpiPicker();
    renderShareBlockOrderList();
    setShareFeedback('');
    renderShareCard();
}

function selectAllShareKpis() {
    shareCfg.kpiMetrics = [...normalizeShareKpiOrder(shareCfg.kpiOrder)];
    persistShareSettings();
    renderShareKpiPicker();
    renderShareBlockOrderList();
    setShareFeedback('');
    renderShareCard();
}

function selectDefaultShareKpis() {
    const order = normalizeShareKpiOrder(shareCfg.kpiOrder);
    const defSet = new Set(DEFAULT_SHARE_KPI_IDS);
    shareCfg.kpiMetrics = order.filter(id => defSet.has(id));
    persistShareSettings();
    renderShareKpiPicker();
    renderShareBlockOrderList();
    setShareFeedback('');
    renderShareCard();
}

function setShareKpiColumns(cols) {
    const n = parseInt(cols, 10);
    if (![2, 3, 4].includes(n)) return;
    shareCfg.kpiColumns = n;
    persistShareSettings();
    syncShareModalControls();
    setShareFeedback('');
    renderShareCard();
}

function moveShareKpiMetric(kpiId, delta) {
    const order = normalizeShareKpiOrder(shareCfg.kpiOrder);
    const idx = order.indexOf(kpiId);
    const nextIdx = idx + delta;
    if (idx === -1 || nextIdx < 0 || nextIdx >= order.length) return;
    const [moved] = order.splice(idx, 1);
    order.splice(nextIdx, 0, moved);
    shareCfg.kpiOrder = order;
    const picked = new Set(normalizeShareKpiMetrics(shareCfg.kpiMetrics));
    shareCfg.kpiMetrics = order.filter(id => picked.has(id));
    persistShareSettings();
    renderShareKpiPicker();
    setShareFeedback('');
    renderShareCard();
}

function resetShareKpiOrder() {
    shareCfg.kpiOrder = [...ALL_SHARE_KPI_IDS];
    shareCfg.kpiColumns = 3;
    const picked = new Set(normalizeShareKpiMetrics(shareCfg.kpiMetrics));
    shareCfg.kpiMetrics = ALL_SHARE_KPI_IDS.filter(id => picked.has(id));
    persistShareSettings();
    syncShareModalControls();
    setShareFeedback('');
    renderShareCard();
}

function onShareKpiDragStart(event, kpiId) {
    if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'BUTTON')) {
        event.preventDefault();
        return;
    }
    draggedShareKpiId = kpiId;
    if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
        try { event.dataTransfer.setData('text/plain', kpiId); } catch (e) {}
    }
    event.currentTarget?.classList.add('dragging');
}

function onShareKpiDragOver(event) {
    if (!draggedShareKpiId) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    event.currentTarget?.classList.add('drag-over');
}

function onShareKpiDragLeave(event) {
    event.currentTarget?.classList.remove('drag-over');
}

function onShareKpiDrop(event, targetKpiId) {
    if (!draggedShareKpiId) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget?.classList.remove('drag-over');
    if (draggedShareKpiId === targetKpiId) return;

    const order = normalizeShareKpiOrder(shareCfg.kpiOrder);
    const fromIdx = order.indexOf(draggedShareKpiId);
    const toIdx = order.indexOf(targetKpiId);
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = order.splice(fromIdx, 1);
    order.splice(toIdx, 0, moved);
    shareCfg.kpiOrder = order;
    const picked = new Set(normalizeShareKpiMetrics(shareCfg.kpiMetrics));
    shareCfg.kpiMetrics = order.filter(id => picked.has(id));
    draggedShareKpiId = null;
    persistShareSettings();
    renderShareKpiPicker();
    setShareFeedback('');
    renderShareCard();
}

function onShareKpiDragEnd() {
    draggedShareKpiId = null;
    document.querySelectorAll('#shareKpiPickerList .share-kpi-order-item, #shareKpiMiniPreview .share-kpi-mini-card').forEach(el => {
        el.classList.remove('dragging', 'drag-over');
    });
}

function getShareBlockMeta(blockId, isAllPeriod) {
    const t = i18n[currentLang];
    switch (blockId) {
        case 'profile': return { label: t.shareBlockProfile, enabled: Boolean(shareCfg.showProfile) };
        case 'hero': return { label: t.shareBlockHero, enabled: true };
        case 'kpi': return { label: t.shareBlockKpi, enabled: Boolean(shareCfg.showKpi && normalizeShareKpiMetrics(shareCfg.kpiMetrics).length > 0) };
        case 'breakdown': return { label: t.shareBlockBreakdown, enabled: Boolean(shareCfg.showBreakdown) };
        case 'chart': return { label: t.shareBlockChart, enabled: Boolean(shareCfg.showChart) };
        case 'market': return { label: t.shareBlockMarket, enabled: Boolean(shareCfg.showMarket) };
        case 'gamesCount': return { label: t.shareBlockGamesCount, enabled: Boolean(shareCfg.showGamesCount) };
        case 'dlcStats': return { label: t.shareBlockDlc, enabled: Boolean(shareCfg.showDlc) };
        case 'extras': {
            const hasEx = typeof getExtrasCounts === 'function' && (getExtrasCounts('all').keys + getExtrasCounts('all').receivedGifts) > 0;
            return { label: t.shareBlockExtras, enabled: Boolean(shareCfg.showExtras && hasEx) };
        }
        case 'yearTable': return { label: t.shareBlockYearTable, enabled: Boolean(shareCfg.showYearTable && isAllPeriod) };
        case 'topPurchases': return { label: t.shareBlockTopPurchases, enabled: Boolean(shareCfg.showTopPurchases) };
        case 'topGifts': return { label: t.shareBlockTopGifts, enabled: Boolean(shareCfg.showTopGifts) };
        default: return { label: blockId, enabled: true };
    }
}

function renderShareBlockOrderList() {
    const listEl = document.getElementById('shareBlockOrderList');
    if (!listEl) return;
    const t = i18n[currentLang];
    const order = normalizeShareBlockOrder(shareCfg.blockOrder);
    shareCfg.blockOrder = order;
    const period = document.getElementById('sharePeriodSelect')?.value || 'all';
    const isAllPeriod = period === 'all';

    listEl.innerHTML = order.map((blockId, idx) => {
        const meta = getShareBlockMeta(blockId, isAllPeriod);
        const offHtml = meta.enabled
            ? ''
            : `<span class="share-order-off-pill">${escapeHtml(t.shareOrderOffTag)}</span>`;
        return `<div class="share-order-item${meta.enabled ? '' : ' is-off'}" draggable="true" data-block-id="${escapeHtml(blockId)}" ondragstart="onShareBlockDragStart(event, '${escapeHtml(blockId)}')" ondragover="onShareBlockDragOver(event)" ondragleave="onShareBlockDragLeave(event)" ondrop="onShareBlockDrop(event, '${escapeHtml(blockId)}')" ondragend="onShareBlockDragEnd(event)">
            <span class="share-order-handle" aria-hidden="true">⋮⋮</span>
            <span class="share-order-num">${idx + 1}</span>
            <span class="share-order-name" title="${escapeHtml(meta.label)}">${escapeHtml(meta.label)}</span>
            ${offHtml}
            <div class="share-order-btns">
                <button type="button" class="share-order-btn" onclick="moveShareBlock('${escapeHtml(blockId)}', -1)" ${idx === 0 ? 'disabled' : ''} title="${escapeHtml(t.shareOrderMoveUp)}">▲</button>
                <button type="button" class="share-order-btn" onclick="moveShareBlock('${escapeHtml(blockId)}', 1)" ${idx === order.length - 1 ? 'disabled' : ''} title="${escapeHtml(t.shareOrderMoveDown)}">▼</button>
            </div>
        </div>`;
    }).join('');
}

function moveShareBlock(blockId, delta) {
    const order = normalizeShareBlockOrder(shareCfg.blockOrder);
    const idx = order.indexOf(blockId);
    const nextIdx = idx + delta;
    if (idx === -1 || nextIdx < 0 || nextIdx >= order.length) return;
    const [moved] = order.splice(idx, 1);
    order.splice(nextIdx, 0, moved);
    shareCfg.blockOrder = order;
    persistShareSettings();
    renderShareBlockOrderList();
    setShareFeedback('');
    renderShareCard();
}

function resetShareBlockOrder() {
    shareCfg.blockOrder = [...DEFAULT_SHARE_BLOCK_ORDER];
    persistShareSettings();
    renderShareBlockOrderList();
    setShareFeedback('');
    renderShareCard();
}

function onShareBlockDragStart(event, blockId) {
    draggedShareBlockId = blockId;
    if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
        try { event.dataTransfer.setData('text/plain', blockId); } catch (e) {}
    }
    event.currentTarget?.classList.add('dragging');
}

function onShareBlockDragOver(event) {
    if (!draggedShareBlockId) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    event.currentTarget?.classList.add('drag-over');
}

function onShareBlockDragLeave(event) {
    event.currentTarget?.classList.remove('drag-over');
}

function onShareBlockDrop(event, targetBlockId) {
    if (!draggedShareBlockId) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget?.classList.remove('drag-over');
    if (draggedShareBlockId === targetBlockId) return;

    const order = normalizeShareBlockOrder(shareCfg.blockOrder);
    const fromIdx = order.indexOf(draggedShareBlockId);
    const toIdx = order.indexOf(targetBlockId);
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = order.splice(fromIdx, 1);
    order.splice(toIdx, 0, moved);
    shareCfg.blockOrder = order;
    draggedShareBlockId = null;
    persistShareSettings();
    renderShareBlockOrderList();
    setShareFeedback('');
    renderShareCard();
}

function onShareBlockDragEnd() {
    draggedShareBlockId = null;
    document.querySelectorAll('#shareBlockOrderList .share-order-item').forEach(el => {
        el.classList.remove('dragging', 'drag-over');
    });
}

function resetShareSettings() {
    shareCfg = { ...DEFAULT_SHARE_CFG, kpiMetrics: [...DEFAULT_SHARE_KPI_IDS], kpiOrder: [...ALL_SHARE_KPI_IDS], hiddenGiftKeys: [], blockOrder: [...DEFAULT_SHARE_BLOCK_ORDER] };
    persistShareSettings();
    const periodSel = document.getElementById('sharePeriodSelect');
    if (periodSel) periodSel.value = 'all';
    syncShareModalControls();
    renderShareGiftFilterList();
    setShareFeedback('');
    renderShareCard();
}

function triggerCustomAvatarSelect() {
    const inp = document.getElementById('shareAvatarInput');
    if (!inp) return;
    inp.value = '';
    inp.click();
}

function syncCustomAvatarUi() {
    const resetBtn = document.getElementById('shareResetAvatarBtn');
    const thumbEl = document.getElementById('shareAvatarThumb');
    const hasCustom = Boolean(customAvatarImg);
    if (resetBtn) resetBtn.style.display = hasCustom ? 'inline-flex' : 'none';
    if (thumbEl) {
        if (hasCustom && customAvatarDataUrl) {
            thumbEl.src = customAvatarDataUrl;
            thumbEl.style.display = 'block';
        } else {
            thumbEl.style.display = 'none';
            thumbEl.removeAttribute('src');
        }
    }
}

function decodeDataUrlToImage(dataUrl) {
    return new Promise((resolve) => {
        if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
            resolve(null);
            return;
        }
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = dataUrl;
    });
}

function prepareSquareAvatarDataUrl(img) {
    const targetSize = 256;
    const sw = img.naturalWidth || img.width || targetSize;
    const sh = img.naturalHeight || img.height || targetSize;
    const side = Math.min(sw, sh);
    const sx = Math.max(0, (sw - side) / 2);
    const sy = Math.max(0, (sh - side) / 2);
    const outSize = Math.min(targetSize, Math.max(64, side));

    const c = document.createElement('canvas');
    c.width = outSize;
    c.height = outSize;
    const cctx = c.getContext('2d');
    cctx.imageSmoothingEnabled = true;
    cctx.imageSmoothingQuality = 'high';
    cctx.drawImage(img, sx, sy, side, side, 0, 0, outSize, outSize);

    let dataUrl = c.toDataURL('image/png');
    if (dataUrl.length > 350000) {
        try {
            const webp = c.toDataURL('image/webp', 0.92);
            if (webp.startsWith('data:image/webp') && webp.length < dataUrl.length) {
                dataUrl = webp;
            }
        } catch (e) {}
    }
    if (dataUrl.length > 450000) {
        dataUrl = c.toDataURL('image/jpeg', 0.9);
    }
    return dataUrl;
}

async function saveCustomAvatarDataUrl(dataUrl) {
    if (!dataUrl) return false;
    try {
        localStorage.setItem(SFP_LS_SHARE_AVATAR_KEY, dataUrl);
        try {
            if (typeof openStorageDb === 'function') {
                const db = await openStorageDb();
                await new Promise((resolve, reject) => {
                    const tx = db.transaction(SFP_STORE_NAME, 'readwrite');
                    tx.objectStore(SFP_STORE_NAME).delete(SFP_AVATAR_IDB_KEY);
                    tx.oncomplete = () => resolve();
                    tx.onerror = () => reject(tx.error);
                    tx.onabort = () => reject(tx.error);
                });
                db.close();
            }
        } catch (e) {}
        return true;
    } catch (lsErr) {
        console.warn('[Steam Finance Pro] localStorage avatar save failed, trying IndexedDB:', lsErr);
    }

    try {
        if (typeof openStorageDb === 'function') {
            const db = await openStorageDb();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(SFP_STORE_NAME, 'readwrite');
                tx.objectStore(SFP_STORE_NAME).put(dataUrl, SFP_AVATAR_IDB_KEY);
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error || new Error('IDB avatar write error'));
                tx.onabort = () => reject(tx.error || new Error('IDB avatar write aborted'));
            });
            db.close();
            return true;
        }
    } catch (idbErr) {
        console.warn('[Steam Finance Pro] IndexedDB avatar save failed:', idbErr);
    }
    return false;
}

async function loadSavedCustomAvatar() {
    if (customAvatarLoaded) return customAvatarImg;
    if (customAvatarLoadPromise) return customAvatarLoadPromise;

    customAvatarLoadPromise = (async () => {
        let savedUrl = null;
        try {
            const lsVal = localStorage.getItem(SFP_LS_SHARE_AVATAR_KEY);
            if (lsVal && lsVal.startsWith('data:image/')) savedUrl = lsVal;
        } catch (e) {}

        if (!savedUrl && typeof openStorageDb === 'function') {
            try {
                const db = await openStorageDb();
                const idbVal = await new Promise((resolve, reject) => {
                    const tx = db.transaction(SFP_STORE_NAME, 'readonly');
                    const req = tx.objectStore(SFP_STORE_NAME).get(SFP_AVATAR_IDB_KEY);
                    req.onsuccess = () => resolve(req.result || null);
                    req.onerror = () => reject(req.error);
                });
                db.close();
                if (typeof idbVal === 'string' && idbVal.startsWith('data:image/')) {
                    savedUrl = idbVal;
                }
            } catch (e) {}
        }

        if (savedUrl) {
            const decoded = await decodeDataUrlToImage(savedUrl);
            if (decoded) {
                customAvatarImg = decoded;
                customAvatarDataUrl = savedUrl;
            }
        }
        customAvatarLoaded = true;
        customAvatarLoadPromise = null;
        return customAvatarImg;
    })();

    return customAvatarLoadPromise;
}

async function clearSavedCustomAvatar() {
    try { localStorage.removeItem(SFP_LS_SHARE_AVATAR_KEY); } catch (e) {}
    if (typeof openStorageDb === 'function') {
        try {
            const db = await openStorageDb();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(SFP_STORE_NAME, 'readwrite');
                tx.objectStore(SFP_STORE_NAME).delete(SFP_AVATAR_IDB_KEY);
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
                tx.onabort = () => reject(tx.error);
            });
            db.close();
        } catch (e) {}
    }
}

function handleCustomAvatarFile(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        const rawImg = new Image();
        rawImg.onload = async () => {
            let finalDataUrl = e.target.result;
            let finalImg = rawImg;
            try {
                finalDataUrl = prepareSquareAvatarDataUrl(rawImg);
                const croppedImg = await decodeDataUrlToImage(finalDataUrl);
                if (croppedImg) finalImg = croppedImg;
            } catch (err) {
                console.warn('[Steam Finance Pro] Avatar resize fallback:', err);
            }

            customAvatarImg = finalImg;
            customAvatarDataUrl = finalDataUrl;
            customAvatarLoaded = true;
            syncCustomAvatarUi();
            renderShareCard();

            const savedOk = await saveCustomAvatarDataUrl(finalDataUrl);
            const t = i18n[currentLang];
            setShareFeedback(savedOk ? t.shareAvatarSavedOk : t.shareAvatarSaveWarn, !savedOk);
        };
        rawImg.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

async function resetCustomAvatar() {
    customAvatarImg = null;
    customAvatarDataUrl = null;
    customAvatarLoaded = true;
    await clearSavedCustomAvatar();
    syncCustomAvatarUi();
    setShareFeedback('');
    renderShareCard();
}

function loadSafeCorsAvatar(url) {
    if (!url) return Promise.resolve(null);
    if (cachedRemoteAvatarUrl === url) return Promise.resolve(cachedRemoteAvatarImg);
    return new Promise((resolve) => {
        const img = new Image();
        let settled = false;
        const finish = (res) => {
            if (settled) return;
            settled = true;
            cachedRemoteAvatarUrl = url;
            cachedRemoteAvatarImg = res;
            resolve(res);
        };
        const timer = setTimeout(() => finish(null), 2200);
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            clearTimeout(timer);
            try {
                const probe = document.createElement('canvas');
                probe.width = 4;
                probe.height = 4;
                const pctx = probe.getContext('2d');
                pctx.drawImage(img, 0, 0, 4, 4);
                probe.toDataURL('image/png');
                finish(img);
            } catch (err) {
                finish(null);
            }
        };
        img.onerror = () => {
            clearTimeout(timer);
            finish(null);
        };
        img.src = url;
    });
}

// ==================== ПАЛИТРА И АВТОКОНТРАСТ ПОД ЛЮБОЙ ЦВЕТ СПЕКТРА ====================
function hexToRgb(hex) {
    const clean = String(hex || '#000000').replace('#', '');
    if (clean.length !== 6) return { r: 0, g: 0, b: 0 };
    return {
        r: parseInt(clean.slice(0, 2), 16) || 0,
        g: parseInt(clean.slice(2, 4), 16) || 0,
        b: parseInt(clean.slice(4, 6), 16) || 0
    };
}

function rgbToHex({ r, g, b }) {
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    return '#' + [clamp(r), clamp(g), clamp(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}

function rgbToRgba({ r, g, b }, a) {
    return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a})`;
}

function mixRgb(c1, c2, t) {
    return {
        r: c1.r + (c2.r - c1.r) * t,
        g: c1.g + (c2.g - c1.g) * t,
        b: c1.b + (c2.b - c1.b) * t
    };
}

function getRelativeLuminance({ r, g, b }) {
    const ch = [r, g, b].map(v => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

function buildSharePalette(bgHex, accentHex, transparentBg, cardAlphaPct) {
    const bgRgb = hexToRgb(bgHex);
    const accRgb = hexToRgb(accentHex);
    const bgLum = getRelativeLuminance(bgRgb);
    const accLum = getRelativeLuminance(accRgb);
    const isLight = bgLum > 0.44;
    const isNearBlack = !isLight && bgLum < 0.015;
    const isNearWhite = isLight && bgLum > 0.88;
    const alpha = Math.max(0.35, Math.min(1, (cardAlphaPct || 84) / 100));

    if (isLight) {
        const accTextRgb = accLum > 0.34 ? mixRgb(accRgb, { r: 15, g: 23, b: 42 }, 0.46) : accRgb;
        const cardSurfaceRgb = isNearWhite ? { r: 243, g: 246, b: 250 } : { r: 255, g: 255, b: 255 };
        return {
            isLight: true,
            transparentBg,
            bgTop: rgbToHex(mixRgb(bgRgb, { r: 255, g: 255, b: 255 }, 0.08)),
            bgMid: bgHex,
            bgBot: rgbToHex(mixRgb(bgRgb, { r: 15, g: 23, b: 42 }, 0.05)),
            glowA: rgbToRgba(accRgb, 0.16),
            glowB: rgbToRgba(mixRgb(accRgb, { r: 45, g: 212, b: 191 }, 0.5), 0.11),
            gridLine: 'rgba(15, 23, 42, 0.038)',
            plotGrid: 'rgba(15, 23, 42, 0.09)',
            outerBorder: 'rgba(15, 23, 42, 0.14)',
            cardBg: transparentBg
                ? rgbToRgba(cardSurfaceRgb, alpha)
                : (isNearWhite ? 'rgba(243, 246, 250, 0.96)' : 'rgba(255, 255, 255, 0.78)'),
            cardBgAlt: transparentBg
                ? rgbToRgba({ r: 255, g: 255, b: 255 }, Math.min(0.95, alpha * 0.86))
                : (isNearWhite ? '#ffffff' : 'rgba(15, 23, 42, 0.045)'),
            rowBorder: 'rgba(15, 23, 42, 0.08)',
            border: 'rgba(15, 23, 42, 0.12)',
            borderStrong: rgbToRgba(accTextRgb, 0.48),
            heroGradA: transparentBg
                ? rgbToRgba(mixRgb(cardSurfaceRgb, accRgb, 0.14), alpha)
                : rgbToHex(mixRgb(bgRgb, accRgb, 0.14)),
            heroGradB: transparentBg
                ? rgbToRgba(mixRgb(cardSurfaceRgb, accRgb, 0.05), alpha)
                : rgbToHex(mixRgb(bgRgb, accRgb, 0.05)),
            accent: accentHex,
            accentText: rgbToHex(accTextRgb),
            accentSoftBg: rgbToRgba(accRgb, 0.16),
            barFill: rgbToHex(accTextRgb),
            barFillBot: rgbToRgba(accRgb, 0.45),
            barPeak: '#4d7c0f',
            textMain: '#0f172a',
            textHero: '#0f172a',
            textMuted: '#475569',
            textDim: '#64748b',
            pillBg: 'rgba(15, 23, 42, 0.065)',
            pillBorder: 'rgba(15, 23, 42, 0.12)',
            semRed: '#dc2626',
            semBlue: '#0284c7',
            semGreen: '#4d7c0f',
            semTeal: '#0f766e',
            semPurple: '#7e22ce',
            semDlc: '#c026d3',
            semOrange: '#d97706',
            semOlive: '#4d7c0f',
            semSlate: '#475569',
            giftName: '#6b21a8',
            giftFillA: 'rgba(147, 51, 234, 0.14)',
            giftFillB: 'rgba(2, 132, 199, 0.04)',
            rankColors: [
                { bg: 'rgba(217, 119, 6, 0.16)', fg: '#b45309' },
                { bg: 'rgba(71, 85, 105, 0.14)', fg: '#334155' },
                { bg: 'rgba(180, 83, 9, 0.14)', fg: '#9a3412' }
            ],
            rankOtherBg: 'rgba(15, 23, 42, 0.07)'
        };
    }

    const accTextRgb = accLum < 0.12 ? mixRgb(accRgb, { r: 255, g: 255, b: 255 }, 0.45) : accRgb;
    const baseCardRgb = isNearBlack ? { r: 16, g: 19, b: 25 } : mixRgb(bgRgb, { r: 255, g: 255, b: 255 }, 0.06);
    const baseRowRgb = isNearBlack ? { r: 26, g: 31, b: 40 } : mixRgb(bgRgb, { r: 0, g: 0, b: 0 }, 0.22);

    return {
        isLight: false,
        transparentBg,
        bgTop: isNearBlack ? '#000000' : rgbToHex(mixRgb(bgRgb, { r: 255, g: 255, b: 255 }, 0.03)),
        bgMid: bgHex,
        bgBot: isNearBlack ? '#000000' : rgbToHex(mixRgb(bgRgb, { r: 0, g: 0, b: 0 }, 0.25)),
        glowA: rgbToRgba(accRgb, isNearBlack ? 0.18 : 0.24),
        glowB: rgbToRgba(mixRgb(accRgb, { r: 45, g: 212, b: 191 }, 0.5), isNearBlack ? 0.11 : 0.15),
        gridLine: 'rgba(255, 255, 255, 0.028)',
        plotGrid: 'rgba(255, 255, 255, 0.07)',
        outerBorder: rgbToRgba(accRgb, 0.26),
        cardBg: transparentBg
            ? rgbToRgba(baseCardRgb, alpha)
            : rgbToRgba(baseCardRgb, 0.94),
        cardBgAlt: transparentBg
            ? rgbToRgba(baseRowRgb, Math.min(0.95, alpha * 0.8))
            : (isNearBlack ? 'rgba(255, 255, 255, 0.048)' : 'rgba(0, 0, 0, 0.28)'),
        rowBorder: isNearBlack ? 'rgba(255, 255, 255, 0.07)' : 'rgba(255, 255, 255, 0.05)',
        border: isNearBlack ? 'rgba(255, 255, 255, 0.13)' : rgbToRgba(accRgb, 0.24),
        borderStrong: rgbToRgba(accRgb, 0.56),
        heroGradA: transparentBg
            ? rgbToRgba(mixRgb(baseCardRgb, accRgb, 0.2), alpha)
            : rgbToHex(mixRgb(baseCardRgb, accRgb, isNearBlack ? 0.16 : 0.22)),
        heroGradB: transparentBg
            ? rgbToRgba(baseCardRgb, alpha)
            : rgbToHex(baseCardRgb),
        accent: accentHex,
        accentText: rgbToHex(accTextRgb),
        accentSoftBg: rgbToRgba(accRgb, 0.18),
        barFill: accentHex,
        barFillBot: rgbToRgba(accRgb, 0.35),
        barPeak: '#a4d007',
        textMain: '#eef5fb',
        textHero: '#ffffff',
        textMuted: '#94a6b8',
        textDim: '#647687',
        pillBg: 'rgba(0, 0, 0, 0.52)',
        pillBorder: 'rgba(255, 255, 255, 0.14)',
        semRed: '#e05260',
        semBlue: '#66c0f4',
        semGreen: '#a4d007',
        semTeal: '#2dd4bf',
        semPurple: '#c084fc',
        semDlc: '#e879f9',
        semOrange: '#ffb01f',
        semOlive: '#7cb342',
        semSlate: '#90a4ae',
        giftName: '#e5b8ff',
        giftFillA: 'rgba(181, 101, 217, 0.24)',
        giftFillB: 'rgba(102, 192, 244, 0.06)',
        rankColors: [
            { bg: 'rgba(255, 193, 7, 0.24)', fg: '#ffd54f' },
            { bg: 'rgba(207, 216, 220, 0.22)', fg: '#eceff1' },
            { bg: 'rgba(217, 130, 68, 0.24)', fg: '#ffab70' }
        ],
        rankOtherBg: 'rgba(255, 255, 255, 0.08)'
    };
}

function computeShareStats(period) {
    const curr = mainCurrency || 'RUB';
    const isAll = !period || period === 'all';
    const bucket = isAll ? globalOverall : (globalYearly[period] || makeEmptyBucket());

    const yearsSorted = Object.keys(globalYearly)
        .filter(y => y !== '??')
        .sort((a, b) => Number(a) - Number(b));

    const filteredTx = isAll
        ? allData
        : allData.filter(tx => tx._parsed && tx._parsed.year === period);

    let refundCount = 0;
    let refundSum = 0;
    let topupRUB = 0;
    let topupUSD = 0;
    let topupCount = 0;
    let discOrders = 0;
    let eligOrders = 0;
    let pctSum = 0;
    let marketItemsCount = 0;
    let giftRecipientsMap = {};

    if (isAll) {
        refundCount = trackRefundCount;
        refundSum = trackRefundsByCurrency[curr] || 0;
        topupRUB = trackTopupRUB;
        topupUSD = trackTopupUSD;
        topupCount = trackTopupCount;
        discOrders = discountStats.discountedOrders;
        eligOrders = discountStats.eligibleOrders;
        pctSum = discountStats.totalPctSum;
        marketItemsCount = trackMarketItemsCount || 0;
        giftRecipientsMap = giftRecipients;
    } else {
        const origRefundStatusByKey = {};
        filteredTx.forEach(item => {
            const p = item._parsed;
            if (!p) return;
            const key = item.trans_id || item.transaction_link || null;
            if (!p.isRefund && key) {
                origRefundStatusByKey[key] = p.isRefundedPurchase;
            }
        });

        filteredTx.forEach(item => {
            const p = item._parsed;
            if (!p) return;

            if (p.isRefund) {
                refundCount++;
                if (p.currency === curr) refundSum += p.amount;
            }
            if (p.isTopup) {
                topupCount++;
                if (p.currency === 'RUB') topupRUB += p.amount;
                else if (p.currency === 'USD') topupUSD += p.amount;
            }
            if (p.isMarket && !p.isTechnical) {
                if (typeof item.market_items_count === 'number' && item.market_items_count > 0) {
                    marketItemsCount += item.market_items_count;
                } else {
                    const mm = String(item.type || '').match(/(\d+)/);
                    if (mm) marketItemsCount += parseInt(mm[1], 10) || 0;
                }
            }
            if (!p.isTechnical && !p.isRefund && !p.isIncome && !p.isRefundedPurchase && !p.isMarket && !p.isGiftCard && !p.isInGame) {
                if (item.original_price !== undefined || item.base_price !== undefined || item.discount_pct !== undefined) {
                    eligOrders++;
                    if (p.savedAmount > 0 && p.discountPct > 0) {
                        discOrders++;
                        pctSum += p.discountPct;
                    }
                }
            }
            if (p.gifts && p.gifts.length > 0) {
                const key = item.trans_id || item.transaction_link || null;
                const sign = (!p.isRefund && !p.isRefundedPurchase)
                    ? 1
                    : (p.isRefund && key && !origRefundStatusByKey[key] ? -1 : 0);
                if (sign !== 0) {
                    const uniq = new Map();
                    p.gifts.forEach(g => {
                        const rKey = g.account_id ? ('id:' + g.account_id) : ('name:' + g.recipient.toLowerCase());
                        const cnt = (Array.isArray(g.items) && g.items.length > 0) ? g.items.length : 1;
                        if (!uniq.has(rKey)) uniq.set(rKey, { ...g, cnt });
                        else uniq.get(rKey).cnt += cnt;
                    });
                    const splitAmt = (p.hasTotal && uniq.size > 0) ? (p.amount / uniq.size) : 0;
                    uniq.forEach((info, rKey) => {
                        if (!giftRecipientsMap[rKey]) {
                            giftRecipientsMap[rKey] = { key: rKey, name: info.recipient, count: 0, amounts: {}, isApprox: false };
                        }
                        giftRecipientsMap[rKey].count += sign * info.cnt;
                        if (splitAmt > 0) {
                            giftRecipientsMap[rKey].amounts[p.currency] = (giftRecipientsMap[rKey].amounts[p.currency] || 0) + sign * splitAmt;
                            if (uniq.size > 1) giftRecipientsMap[rKey].isApprox = true;
                        }
                    });
                }
            }
        });
    }

    const allTopGifts = Object.values(giftRecipientsMap)
        .map(g => ({
            key: g.key || ('name:' + String(g.name || '').toLowerCase()),
            name: g.name,
            count: Math.max(0, g.count || 0),
            amount: Math.max(0, g.amounts?.[curr] || 0),
            isApprox: Boolean(g.isApprox)
        }))
        .filter(g => g.count > 0 || g.amount > 0.005)
        .sort((a, b) => (b.amount !== a.amount ? b.amount - a.amount : b.count - a.count));

    const hiddenGiftSet = new Set(Array.isArray(shareCfg.hiddenGiftKeys) ? shareCfg.hiddenGiftKeys : []);
    const topGifts = allTopGifts.filter(g => !hiddenGiftSet.has(g.key));
    const totalGiftItems = allTopGifts.reduce((acc, g) => acc + g.count, 0);

    const sortPurchaseFn = (a, b) => {
        const aM = a.currency === curr ? 1 : 0;
        const bM = b.currency === curr ? 1 : 0;
        if (aM !== bM) return bM - aM;
        return b.amount - a.amount;
    };

    const allowTpItem = (it) => !(shareCfg.topPurchasesHideDlc && it.isDlc);
    const purchasePool = (isAll
        ? Object.keys(topPurchasesByYear).filter(y => y !== '??').flatMap(y => topPurchasesByYear[y])
        : (topPurchasesByYear[period] || [])
    ).filter(allowTpItem);
    const topPurchases = [...purchasePool].sort(sortPurchaseFn);

    const purchasesByYearList = [...yearsSorted]
        .reverse()
        .map(y => {
            const gSp = Math.max(0, globalYearly[y]?.games?.[curr] || 0);
            const dSp = Math.max(0, globalYearly[y]?.dlc?.[curr] || 0);
            return {
                year: y,
                gamesSpend: shareCfg.topPurchasesHideDlc ? gSp : (gSp + dSp),
                gamesCount: Math.max(0, globalYearly[y]?.gamesCount || 0),
                items: [...(topPurchasesByYear[y] || [])].filter(allowTpItem).sort(sortPurchaseFn)
            };
        })
        .filter(yb => yb.items.length > 0);

    const yearlyTableRows = [...yearsSorted].reverse().map(y => {
        const storeGames = Math.max(0, globalYearly[y]?.gamesCount || 0);
        const storeDlc = Math.max(0, globalYearly[y]?.dlcCount || 0);
        const exYr = typeof getExtrasPeriodCount === 'function'
            ? getExtrasPeriodCount(y, null)
            : { keys: 0, gifts: 0, total: 0, keysDlc: 0, giftsDlc: 0, dlcTotal: 0 };
        return {
            year: y,
            storeGamesCount: storeGames,
            keysCount: exYr.keys,
            giftsCount: exYr.gifts,
            gamesCount: storeGames + exYr.total,
            dlcCount: storeDlc + (exYr.dlcTotal || 0),
            out: Math.max(0, globalYearly[y]?.out?.[curr] || 0),
            games: Math.max(0, globalYearly[y]?.games?.[curr] || 0),
            dlc: Math.max(0, globalYearly[y]?.dlc?.[curr] || 0),
            gifts: Math.max(0, globalYearly[y]?.gifts?.[curr] || 0),
            marketIn: Math.max(0, globalYearly[y]?.marketIn?.[curr] || 0)
        };
    });

    const extrasCounts = typeof getExtrasCounts === 'function' ? getExtrasCounts(period) : { keys: 0, receivedGifts: 0, store: 0, total: 0 };
    const extrasTl = typeof getExtrasTimelineStats === 'function'
        ? getExtrasTimelineStats(period)
        : { years: [], byYear: {}, series: [], seriesHorizontal: [] };
    const getExSlot = (yr, mo) => typeof getExtrasPeriodCount === 'function'
        ? getExtrasPeriodCount(yr, mo)
        : { keys: 0, gifts: 0, total: 0 };

    let chartSeries = [];
    let chartSeriesHorizontal = [];
    let marketSeries = [];
    let marketSeriesHorizontal = [];
    let gamesSeries = [];
    let gamesSeriesHorizontal = [];
    let dlcSeries = [];
    let dlcSeriesHorizontal = [];

    if (isAll) {
        const hasAnyCountCombine = Boolean(shareCfg.chartAddGames || shareCfg.chartAddDlcCount || shareCfg.chartAddKeys || shareCfg.chartAddRecGifts);
        const chartYearsAll = hasAnyCountCombine
            ? Array.from(new Set([...yearsSorted, ...(extrasTl.years || [])])).filter(y => y && y !== '??').sort((a, b) => Number(a) - Number(b))
            : yearsSorted;
        const sliceYears = chartYearsAll.slice(-16);
        const buildYearChartEntry = (y, compactLbl) => {
            const yb = globalYearly[y];
            const storeG = Math.max(0, yb?.gamesCount || 0);
            const storeD = Math.max(0, yb?.dlcCount || 0);
            const exY = getExSlot(y, null);
            return {
                label: compactLbl,
                fullLabel: y,
                value: Math.max(0, yb?.out?.[curr] || 0),
                gamesSpend: Math.max(0, yb?.games?.[curr] || 0),
                dlcSpend: Math.max(0, yb?.dlc?.[curr] || 0),
                giftsSpend: Math.max(0, yb?.gifts?.[curr] || 0),
                inGameSpend: Math.max(0, yb?.inGame?.[curr] || 0),
                marketVal: Math.max(0, yb?.marketIn?.[curr] || 0),
                marketBuyVal: Math.max(0, yb?.market?.[curr] || 0),
                savedVal: Math.max(0, yb?.saved?.[curr] || 0),
                gamesCount: storeG + exY.total,
                dlcCount: storeD + (exY.dlcTotal || 0),
                keysCount: exY.keysAll !== undefined ? exY.keysAll : (exY.keys || 0),
                recGiftsCount: exY.giftsAll !== undefined ? exY.giftsAll : (exY.gifts || 0)
            };
        };
        chartSeries = sliceYears.map(y => buildYearChartEntry(y, sliceYears.length > 10 ? ("'" + y.slice(-2)) : y));
        chartSeriesHorizontal = [...chartYearsAll].reverse().map(y => buildYearChartEntry(y, y));
        marketSeries = chartSeries.map(s => ({ label: s.label, fullLabel: s.fullLabel, value: s.marketVal }));
        marketSeriesHorizontal = chartSeriesHorizontal.map(s => ({ label: s.label, fullLabel: s.fullLabel, value: s.marketVal }));

        const gamesYears = Array.from(new Set([...yearsSorted, ...(extrasTl.years || [])]))
            .filter(y => y && y !== '??')
            .sort((a, b) => Number(a) - Number(b));
        const gSlice = gamesYears.slice(-16);
        gamesSeries = gSlice.map(y => {
            const storeG = Math.max(0, globalYearly[y]?.gamesCount || 0);
            const exY = getExSlot(y, null);
            return {
                label: gSlice.length > 10 ? ("'" + y.slice(-2)) : y,
                fullLabel: y,
                storeValue: storeG,
                keys: exY.keys,
                gifts: exY.gifts,
                value: storeG + exY.total
            };
        });
        gamesSeriesHorizontal = [...gamesYears].reverse().map(y => {
            const storeG = Math.max(0, globalYearly[y]?.gamesCount || 0);
            const exY = getExSlot(y, null);
            return {
                label: y,
                fullLabel: y,
                storeValue: storeG,
                keys: exY.keys,
                gifts: exY.gifts,
                value: storeG + exY.total
            };
        });

        dlcSeries = gSlice.map(y => {
            const storeD = Math.max(0, globalYearly[y]?.dlcCount || 0);
            const exY = getExSlot(y, null);
            const spendD = Math.max(0, globalYearly[y]?.dlc?.[curr] || 0);
            return {
                label: gSlice.length > 10 ? ("'" + y.slice(-2)) : y,
                fullLabel: y,
                storeValue: storeD,
                keysDlc: exY.keysDlc || 0,
                giftsDlc: exY.giftsDlc || 0,
                value: storeD + (exY.dlcTotal || 0),
                spend: spendD
            };
        });
        dlcSeriesHorizontal = [...gamesYears].reverse().map(y => {
            const storeD = Math.max(0, globalYearly[y]?.dlcCount || 0);
            const exY = getExSlot(y, null);
            const spendD = Math.max(0, globalYearly[y]?.dlc?.[curr] || 0);
            return {
                label: y,
                fullLabel: y,
                storeValue: storeD,
                keysDlc: exY.keysDlc || 0,
                giftsDlc: exY.giftsDlc || 0,
                value: storeD + (exY.dlcTotal || 0),
                spend: spendD
            };
        });
    } else {
        const mBucket = globalYearly[period]?.months || {};
        for (let m = 1; m <= 12; m++) {
            const mKey = String(m).padStart(2, '0');
            const lbl = getMonthLabel(mKey, currentLang).replace('.', '');
            const storeG = Math.max(0, mBucket[mKey]?.gamesCount || 0);
            const exM = getExSlot(period, mKey);
            const storeD_mo = Math.max(0, mBucket[mKey]?.dlcCount || 0);
            const entry = {
                label: lbl,
                fullLabel: lbl,
                value: Math.max(0, mBucket[mKey]?.out?.[curr] || 0),
                gamesSpend: Math.max(0, mBucket[mKey]?.games?.[curr] || 0),
                dlcSpend: Math.max(0, mBucket[mKey]?.dlc?.[curr] || 0),
                giftsSpend: Math.max(0, mBucket[mKey]?.gifts?.[curr] || 0),
                inGameSpend: Math.max(0, mBucket[mKey]?.inGame?.[curr] || 0),
                marketVal: Math.max(0, mBucket[mKey]?.marketIn?.[curr] || 0),
                marketBuyVal: Math.max(0, mBucket[mKey]?.market?.[curr] || 0),
                savedVal: Math.max(0, mBucket[mKey]?.saved?.[curr] || 0),
                gamesCount: storeG + exM.total,
                dlcCount: storeD_mo + (exM.dlcTotal || 0),
                keysCount: exM.keysAll !== undefined ? exM.keysAll : (exM.keys || 0),
                recGiftsCount: exM.giftsAll !== undefined ? exM.giftsAll : (exM.gifts || 0)
            };
            chartSeries.push(entry);
            chartSeriesHorizontal.push(entry);
            marketSeries.push({ label: lbl, fullLabel: lbl, value: entry.marketVal });
            marketSeriesHorizontal.push({ label: lbl, fullLabel: lbl, value: entry.marketVal });
            const gEntry = {
                label: lbl,
                fullLabel: lbl,
                storeValue: storeG,
                keys: exM.keys,
                gifts: exM.gifts,
                value: storeG + exM.total
            };
            gamesSeries.push(gEntry);
            gamesSeriesHorizontal.push(gEntry);
            const storeD = Math.max(0, mBucket[mKey]?.dlcCount || 0);
            const dEntry = {
                label: lbl,
                fullLabel: lbl,
                storeValue: storeD,
                keysDlc: exM.keysDlc || 0,
                giftsDlc: exM.giftsDlc || 0,
                value: storeD + (exM.dlcTotal || 0),
                spend: Math.max(0, mBucket[mKey]?.dlc?.[curr] || 0)
            };
            dlcSeries.push(dEntry);
            dlcSeriesHorizontal.push(dEntry);
        }
    }

    const storeGamesCount = Math.max(0, bucket.gamesCount || 0);
    const exKeysGames = extrasCounts.keysGames !== undefined ? extrasCounts.keysGames : (extrasCounts.keys || 0);
    const exGiftsGames = extrasCounts.giftsGames !== undefined ? extrasCounts.giftsGames : (extrasCounts.receivedGifts || 0);
    const totalGamesCount = storeGamesCount + exKeysGames + exGiftsGames;
    const activeGamesSlots = gamesSeriesHorizontal.filter(s => s.value > 0);
    const gamesAvg = activeGamesSlots.length > 0
        ? Math.round((totalGamesCount / activeGamesSlots.length) * 10) / 10
        : 0;
    let gamesPeakLabel = '—';
    let gamesPeakVal = 0;
    gamesSeriesHorizontal.forEach(s => {
        if (s.value > gamesPeakVal) {
            gamesPeakVal = s.value;
            gamesPeakLabel = s.fullLabel || s.label;
        }
    });

    const storeDlcCount = Math.max(0, bucket.dlcCount || 0);
    const exKeysDlc = extrasCounts.keysDlc || 0;
    const exGiftsDlc = extrasCounts.giftsDlc || 0;
    const totalDlcCount = storeDlcCount + exKeysDlc + exGiftsDlc;
    const activeDlcSlots = dlcSeriesHorizontal.filter(s => s.value > 0);
    const dlcAvg = activeDlcSlots.length > 0
        ? Math.round((totalDlcCount / activeDlcSlots.length) * 10) / 10
        : 0;
    let dlcPeakLabel = '—';
    let dlcPeakVal = 0;
    dlcSeriesHorizontal.forEach(s => {
        if (s.value > dlcPeakVal) {
            dlcPeakVal = s.value;
            dlcPeakLabel = s.fullLabel || s.label;
        }
    });
    let extrasPeakLabel = '—';
    let extrasPeakVal = 0;
    let extrasKeysPeakLabel = '—';
    let extrasKeysPeakVal = 0;
    let extrasGiftsPeakLabel = '—';
    let extrasGiftsPeakVal = 0;
    (extrasTl.seriesHorizontal || []).forEach(s => {
        const kv = s.keys || 0;
        const gv = s.gifts || 0;
        const sum = kv + gv;
        if (sum > extrasPeakVal) {
            extrasPeakVal = sum;
            extrasPeakLabel = s.fullLabel || s.label;
        }
        if (kv > extrasKeysPeakVal) {
            extrasKeysPeakVal = kv;
            extrasKeysPeakLabel = s.fullLabel || s.label;
        }
        if (gv > extrasGiftsPeakVal) {
            extrasGiftsPeakVal = gv;
            extrasGiftsPeakLabel = s.fullLabel || s.label;
        }
    });

    return {
        isAll,
        period,
        yearsRange: yearsSorted.length > 0 ? `${yearsSorted[0]}–${yearsSorted[yearsSorted.length - 1]}` : '',
        currency: curr,
        totalOut: Math.max(0, bucket.out?.[curr] || 0),
        gamesSpend: Math.max(0, bucket.games?.[curr] || 0),
        inGameSpend: Math.max(0, bucket.inGame?.[curr] || 0),
        marketSpend: Math.max(0, bucket.market?.[curr] || 0),
        giftsSpend: Math.max(0, bucket.gifts?.[curr] || 0),
        saved: Math.max(0, bucket.saved?.[curr] || 0),
        marketIn: Math.max(0, bucket.marketIn?.[curr] || 0),
        marketNet: (bucket.marketIn?.[curr] || 0) - (bucket.market?.[curr] || 0),
        storeGamesCount,
        gamesCount: totalGamesCount,
        extrasKeysGamesCount: exKeysGames,
        extrasGiftsGamesCount: exGiftsGames,
        storeDlcCount,
        extrasKeysDlcCount: exKeysDlc,
        extrasGiftsDlcCount: exGiftsDlc,
        dlcCount: totalDlcCount,
        dlcSpend: Math.max(0, bucket.dlc?.[curr] || 0),
        dlcSeries,
        dlcSeriesHorizontal,
        dlcAvg,
        dlcPeakLabel,
        dlcPeakVal,
        txCount: filteredTx.length,
        avgDiscount: discOrders > 0 ? Math.round(pctSum / discOrders) : 0,
        discountedOrders: discOrders,
        eligibleOrders: eligOrders,
        refundCount,
        refundSum,
        topupRUB,
        topupUSD,
        topupCount,
        totalGiftItems,
        giftRecipientsCount: allTopGifts.length,
        allTopGifts,
        topGifts,
        topPurchases,
        purchasesByYearList,
        yearlyTableRows,
        marketItemsCount,
        marketSeries,
        marketSeriesHorizontal,
        gamesSeries,
        gamesSeriesHorizontal,
        gamesAvg,
        gamesPeakLabel,
        gamesPeakVal,
        extrasKeysCount: extrasCounts.keys || 0,
        extrasReceivedGiftsCount: extrasCounts.receivedGifts || 0,
        extrasSeries: extrasTl.series || [],
        extrasSeriesHorizontal: extrasTl.seriesHorizontal || [],
        extrasPeakLabel,
        extrasPeakVal,
        extrasKeysPeakLabel,
        extrasKeysPeakVal,
        extrasGiftsPeakLabel,
        extrasGiftsPeakVal,
        chartSeries,
        chartSeriesHorizontal
    };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}

function fitCanvasText(ctx, text, maxWidth) {
    const str = String(text || '');
    if (ctx.measureText(str).width <= maxWidth) return str;
    let lo = 0, hi = str.length;
    while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (ctx.measureText(str.slice(0, mid) + '…').width <= maxWidth) lo = mid;
        else hi = mid - 1;
    }
    return str.slice(0, Math.max(1, lo)) + '…';
}

function drawAutoSizedText(ctx, text, x, y, maxWidth, maxFontPx, minFontPx, weight = 700, align = 'left') {
    const fontFamily = "'Segoe UI', system-ui, -apple-system, Roboto, sans-serif";
    let size = maxFontPx;
    while (size > minFontPx) {
        ctx.font = `${weight} ${size}px ${fontFamily}`;
        if (ctx.measureText(text).width <= maxWidth) break;
        size -= 2;
    }
    ctx.font = `${weight} ${size}px ${fontFamily}`;
    ctx.textAlign = align;
    ctx.fillText(fitCanvasText(ctx, text, maxWidth), x, y);
    return size;
}

function formatCardMoney(val, curr, maskAmounts, showPlus = false, compactDecimals = true) {
    if (maskAmounts) return `••• ${curr}`;
    const num = Number(val) || 0;
    const sign = showPlus && num > 0 ? '+' : (num < 0 ? '-' : '');
    const abs = Math.abs(num);
    const useZeroDec = compactDecimals && abs >= 10000;
    const formatted = abs.toLocaleString(currentLang === 'ru' ? 'ru-RU' : 'en-US', {
        minimumFractionDigits: useZeroDec ? 0 : 2,
        maximumFractionDigits: useZeroDec ? 0 : 2
    });
    return `${sign}${formatted} ${curr}`;
}

function formatTableMoney(val, maskAmounts) {
    if (maskAmounts) return '•••';
    const abs = Math.abs(Number(val) || 0);
    if (abs < 0.005) return '—';
    return Math.round(abs).toLocaleString(currentLang === 'ru' ? 'ru-RU' : 'en-US');
}

async function renderShareCard() {
    const canvas = document.getElementById('shareCardCanvas');
    if (!canvas || !allData || allData.length === 0) return;

    const seq = ++shareRenderSeq;
    const t = i18n[currentLang];
    const period = document.getElementById('sharePeriodSelect')?.value || 'all';

    if (!customAvatarLoaded) {
        await loadSavedCustomAvatar();
        if (seq !== shareRenderSeq) return;
        syncCustomAvatarUi();
    }

    let avatarImg = null;
    if (shareCfg.showProfile) {
        if (customAvatarImg) {
            avatarImg = customAvatarImg;
        } else if (accountMeta?.avatar_url) {
            avatarImg = await loadSafeCorsAvatar(accountMeta.avatar_url);
        }
    }
    if (seq !== shareRenderSeq) return;

    const st = computeShareStats(period);
    renderShareKpiMiniPreview(st);
    const pal = buildSharePalette(shareCfg.bgColor, shareCfg.accentColor, shareCfg.transparentBg, shareCfg.cardAlpha);

    // Масштаб шрифтов карточки (80%..140%) и пропорциональный масштаб высот блоков
    const fs = Math.max(0.8, Math.min(1.4, (shareCfg.fontScale || 100) / 100));
    const sp = (px) => Math.max(10, Math.round(px * fs));
    const hs = Math.max(0.9, fs); // масштаб высот строк/карточек

    const W = 1080;
    const PX = 54;
    const CW = W - PX * 2;
    const GAP = Math.round(22 * Math.max(0.95, Math.min(1.2, fs)));
    const FONT = "'Segoe UI', system-ui, -apple-system, Roboto, sans-serif";

    const showYearTable = Boolean(shareCfg.showYearTable && st.isAll && st.yearlyTableRows.length > 0);
    const tpMode = st.isAll ? shareCfg.topPurchasesMode : 'overall';
    const tpCount = shareCfg.topPurchasesCount || 3;

    // Измерение строк легенды структуры расходов (чтобы переносилась на 2 строки при крупном шрифте)
    const measureCtx = canvas.getContext('2d');
    const segs = [
        { label: t.pieGames, val: st.gamesSpend, color: pal.semBlue },
        { label: t.pieDlc, val: st.dlcSpend, color: pal.semDlc },
        { label: t.pieInGame, val: st.inGameSpend, color: '#3d6b8d' },
        { label: t.pieMarket, val: st.marketSpend, color: pal.semOrange },
        { label: t.pieGifts, val: st.giftsSpend, color: pal.semPurple }
    ];
    const segTotal = segs.reduce((s, x) => s + x.val, 0);
    const legFontPx = sp(18);
    const legLineH = Math.round(28 * hs);
    const legMaxW = CW - 48;
    const legLines = [[]];
    if (shareCfg.showBreakdown) {
        measureCtx.font = `600 ${legFontPx}px ${FONT}`;
        let curW = 0;
        segs.forEach(s => {
            const pct = segTotal > 0 ? Math.round((s.val / segTotal) * 100) : 0;
            const txt = `${s.label} ${pct}%`;
            const itemW = measureCtx.measureText(txt).width + Math.round(34 * Math.max(0.95, fs));
            if (curW > 0 && curW + itemW > legMaxW) {
                legLines.push([]);
                curW = 0;
            }
            legLines[legLines.length - 1].push({ ...s, txt, itemW });
            curW += itemW + 14;
        });
    }

    // 1. Динамический расчёт точной высоты полотна
    let totalH = 48;
    const headH = Math.round(146 * hs);
    const heroH = Math.round(212 * hs);
    const selectedKpiIds = getOrderedSelectedShareKpis();
    const showKpiBlock = Boolean(shareCfg.showKpi && selectedKpiIds.length > 0);
    const kpiCols = [2, 3, 4].includes(shareCfg.kpiColumns) ? shareCfg.kpiColumns : 3;
    const kpiGap = kpiCols === 4 ? 14 : 18;
    const kpiH = Math.round((kpiCols === 4 ? 136 : 148) * hs);
    const kpiRowsCount = Math.ceil(selectedKpiIds.length / kpiCols);
    const kpiBlockH = showKpiBlock ? (kpiH * kpiRowsCount + Math.max(0, kpiRowsCount - 1) * kpiGap) : 0;
    const breakBarTop = Math.round(44 * hs);
    const breakBarH = Math.round(22 * Math.max(0.95, Math.min(1.2, fs)));
    const breakH = breakBarTop + breakBarH + Math.round(16 * hs) + legLines.length * legLineH + 14;

    const isHorizChart = shareCfg.chartOrientation === 'horizontal';

    // Собираем активные денежные серии и счётчики для универсального графика
    const moneyBarDefs = [];
    const spendColor = shareCfg.chartAddGamesSpend ? pal.semRed : pal.barFill;
    const spendColorBot = shareCfg.chartAddGamesSpend ? 'rgba(224, 82, 96, 0.35)' : pal.barFillBot;
    if (shareCfg.chartShowSpend !== false) {
        moneyBarDefs.push({ id: 'spend', key: 'value', label: `${t.lblSpend} (${st.currency})`, color: spendColor, colorBot: spendColorBot, isPeakAware: true, showPlus: false });
    }
    if (shareCfg.chartAddGamesSpend) {
        moneyBarDefs.push({ id: 'gamesSpend', key: 'gamesSpend', label: `${t.lblGames} (${st.currency})`, color: pal.semBlue, colorBot: 'rgba(102, 192, 244, 0.35)', isPeakAware: false, showPlus: false });
    }
    if (shareCfg.chartAddDlcSpend) {
        moneyBarDefs.push({ id: 'dlcSpend', key: 'dlcSpend', label: `${t.lblDlc} (${st.currency})`, color: pal.semDlc, colorBot: 'rgba(232, 121, 249, 0.32)', isPeakAware: false, showPlus: false });
    }
    if (shareCfg.chartAddGiftsSpend) {
        moneyBarDefs.push({ id: 'giftsSpend', key: 'giftsSpend', label: `${t.lblGifts} (${st.currency})`, color: pal.semPurple, colorBot: 'rgba(192, 132, 252, 0.32)', isPeakAware: false, showPlus: false });
    }
    if (shareCfg.chartAddInGameSpend) {
        moneyBarDefs.push({ id: 'inGameSpend', key: 'inGameSpend', label: `${t.labelInGame} (${st.currency})`, color: '#3d8bc2', colorBot: 'rgba(61, 139, 194, 0.32)', isPeakAware: false, showPlus: false });
    }
    if (shareCfg.chartAddMarket) {
        moneyBarDefs.push({ id: 'marketIn', key: 'marketVal', label: `${t.lblMarketIn} (${st.currency})`, color: pal.semGreen, colorBot: 'rgba(164, 208, 7, 0.32)', isPeakAware: false, showPlus: true });
    }
    if (shareCfg.chartAddMarketBuy) {
        moneyBarDefs.push({ id: 'marketBuy', key: 'marketBuyVal', label: `${t.pieMarket} (${st.currency})`, color: pal.semOrange, colorBot: 'rgba(255, 176, 31, 0.32)', isPeakAware: false, showPlus: false });
    }
    if (shareCfg.chartAddSaved) {
        moneyBarDefs.push({ id: 'saved', key: 'savedVal', label: `${t.lblSaved} (${st.currency})`, color: pal.semTeal, colorBot: 'rgba(45, 212, 191, 0.32)', isPeakAware: false, showPlus: false });
    }

    const countSeriesDefs = [];
    if (shareCfg.chartAddGames) {
        countSeriesDefs.push({ id: 'gamesCount', key: 'gamesCount', label: t.lblGamesCount, color: pal.semBlue, lineColor: pal.isLight ? pal.semBlue : '#ffffff', fmt: (v) => `~${v} ${t.pcs}`, shortFmt: (v) => `🎮 ~${v}` });
    }
    if (shareCfg.chartAddDlcCount) {
        countSeriesDefs.push({ id: 'dlcCount', key: 'dlcCount', label: t.lblDlcCount, color: pal.semDlc, lineColor: pal.semDlc, fmt: (v) => `DLC ${v}`, shortFmt: (v) => `DLC ${v}` });
    }
    if (shareCfg.chartAddKeys) {
        countSeriesDefs.push({ id: 'keysCount', key: 'keysCount', label: t.lblKeysCount, color: pal.semOrange, lineColor: pal.semOrange, fmt: (v) => `🔑 ${v}`, shortFmt: (v) => `🔑 ${v}` });
    }
    if (shareCfg.chartAddRecGifts) {
        countSeriesDefs.push({ id: 'recGiftsCount', key: 'recGiftsCount', label: t.lblRecGiftsCount, color: pal.semPurple, lineColor: pal.semPurple, fmt: (v) => `🎁 ${v}`, shortFmt: (v) => `🎁 ${v}` });
    }

    // Если пользователь снял все галки — оставляем Все траты
    if (moneyBarDefs.length === 0 && countSeriesDefs.length === 0) {
        moneyBarDefs.push({ id: 'spend', key: 'value', label: `${t.lblSpend} (${st.currency})`, color: pal.barFill, colorBot: pal.barFillBot, isPeakAware: true, showPlus: false });
    }

    const isCountOnlyChart = moneyBarDefs.length === 0 && countSeriesDefs.length > 0;
    const primaryBarDefs = isCountOnlyChart ? countSeriesDefs : moneyBarDefs;
    const overlayCountDefs = isCountOnlyChart ? [] : countSeriesDefs;
    const isDefaultSpendOnly = (moneyBarDefs.length === 1 && moneyBarDefs[0].id === 'spend' && overlayCountDefs.length === 0);
    const showChartLegend = !isDefaultSpendOnly;

    // Многострочная автопереносимая легенда графика
    const chartLegFontPx = Math.min(20, sp(15));
    const chartLegLineH = Math.round(26 * hs);
    const chartLegLines = [[]];
    if (shareCfg.showChart && showChartLegend) {
        const allLegItems = [
            ...primaryBarDefs.map(d => ({ label: d.label, color: d.color, isLine: false })),
            ...overlayCountDefs.map(d => ({ label: d.label, color: isHorizChart ? d.color : d.lineColor, isLine: !isHorizChart }))
        ];
        measureCtx.font = `600 ${chartLegFontPx}px ${FONT}`;
        let curW = 0;
        const maxLW = CW - 52;
        allLegItems.forEach(li => {
            const iconW = li.isLine ? 24 : 18;
            const itemW = iconW + measureCtx.measureText(li.label).width;
            if (curW > 0 && curW + itemW > maxLW) {
                chartLegLines.push([]);
                curW = 0;
            }
            chartLegLines[chartLegLines.length - 1].push({ ...li, itemW, iconW });
            curW += itemW + 20;
        });
    }
    const chartLegBlockH = showChartLegend ? (chartLegLines.length * chartLegLineH + Math.round(12 * hs)) : 0;
    const chartHeadOffset = Math.round(58 * hs) + chartLegBlockH;

    const horizSeries = st.chartSeriesHorizontal || [];
    const primaryBarCnt = primaryBarDefs.length;
    const useRightSinglePill = isHorizChart && primaryBarCnt === 1 && overlayCountDefs.length === 1;
    const useBottomCountStrip = isHorizChart && overlayCountDefs.length > 0 && !useRightSinglePill;
    const horizBarH = primaryBarCnt === 1
        ? Math.round(24 * Math.max(0.92, Math.min(1.22, fs)))
        : (primaryBarCnt <= 3
            ? Math.round(20 * Math.max(0.92, Math.min(1.2, fs)))
            : Math.round(18 * Math.max(0.92, Math.min(1.18, fs))));
    const horizBarGap = primaryBarCnt <= 3 ? 6 : 5;
    const horizBarsStackH = primaryBarCnt * horizBarH + Math.max(0, primaryBarCnt - 1) * horizBarGap;
    const horizCountStripH = useBottomCountStrip ? Math.round(30 * hs) : 0;
    const horizRowPadY = (primaryBarCnt >= 2 || useBottomCountStrip) ? Math.round(11 * hs) : Math.round(8 * hs);
    const horizRowBoxH = horizRowPadY * 2 + horizBarsStackH + horizCountStripH;
    const horizRowGap = (primaryBarCnt >= 2 || useBottomCountStrip) ? 4 : 2;
    const horizRowStep = horizRowBoxH + horizRowGap;

    const chartH = isHorizChart
        ? (horizSeries.length > 0 ? (chartHeadOffset + horizSeries.length * horizRowStep + 18) : Math.round(160 * hs))
        : Math.round((showChartLegend ? 364 : 336) * Math.max(0.95, Math.min(1.25, fs))) + (chartLegLines.length > 1 ? (chartLegLines.length - 1) * chartLegLineH : 0);

    const subKpiH = Math.round(92 * hs);
    const simpleHorizStep = Math.round(40 * hs);
    const simpleHorizBarH = Math.round(22 * Math.max(0.92, Math.min(1.2, fs)));

    const mHorizSeries = st.marketSeriesHorizontal || [];
    const marketChartBodyH = isHorizChart
        ? (mHorizSeries.length > 0 ? (mHorizSeries.length * simpleHorizStep + 18) : Math.round(90 * hs))
        : Math.round(240 * Math.max(0.95, Math.min(1.22, fs)));
    const marketBlockH = Math.round(58 * hs) + subKpiH + Math.round(20 * hs) + marketChartBodyH + 18;

    const gHorizSeries = st.gamesSeriesHorizontal || [];
    const gamesChartBodyH = isHorizChart
        ? (gHorizSeries.length > 0 ? (gHorizSeries.length * simpleHorizStep + 18) : Math.round(90 * hs))
        : Math.round(240 * Math.max(0.95, Math.min(1.22, fs)));
    const gamesBlockH = Math.round(58 * hs) + subKpiH + Math.round(20 * hs) + gamesChartBodyH + 18;

    const dHorizSeries = (st.dlcSeriesHorizontal || []).filter(s => s.value > 0 || s.spend > 0.005);
    const dlcHorizRows = dHorizSeries.length > 0 ? dHorizSeries : (st.dlcSeriesHorizontal || []);
    const dlcChartBodyH = isHorizChart
        ? (dlcHorizRows.length > 0 ? (dlcHorizRows.length * simpleHorizStep + 18) : Math.round(90 * hs))
        : Math.round(240 * Math.max(0.95, Math.min(1.22, fs)));
    const dlcBlockH = Math.round(58 * hs) + subKpiH + Math.round(20 * hs) + dlcChartBodyH + 18;

    if (shareCfg.showProfile) totalH += headH + GAP;
    totalH += heroH + GAP;
    if (showKpiBlock) totalH += kpiBlockH + GAP;
    if (shareCfg.showBreakdown) totalH += breakH + GAP;
    if (shareCfg.showChart) totalH += chartH + GAP;
    if (shareCfg.showMarket) totalH += marketBlockH + GAP;
    if (shareCfg.showGamesCount) totalH += gamesBlockH + GAP;
    if (shareCfg.showDlc) totalH += dlcBlockH + GAP;

    const showExtrasBlock = Boolean(shareCfg.showExtras && (st.extrasKeysCount > 0 || st.extrasReceivedGiftsCount > 0));
    const exHorizSeries = st.extrasSeriesHorizontal || [];
    const exLegendH = Math.round(28 * hs);
    const exHorizStep = Math.round(60 * hs);
    const exHorizBarH = Math.round(19 * Math.max(0.92, Math.min(1.2, fs)));
    const extrasChartBodyH = isHorizChart
        ? (exHorizSeries.length > 0 ? (exLegendH + exHorizSeries.length * exHorizStep + 16) : Math.round(90 * hs))
        : (exLegendH + Math.round(240 * Math.max(0.95, Math.min(1.22, fs))));
    const extrasBlockH = Math.round(58 * hs) + subKpiH + Math.round(18 * hs) + extrasChartBodyH + 18;
    if (showExtrasBlock) totalH += extrasBlockH + GAP;

    const ytHeadH = Math.round(92 * hs);
    const ytRowH = Math.round(46 * hs);
    let yearTableH = 0;
    if (showYearTable) {
        yearTableH = ytHeadH + st.yearlyTableRows.length * ytRowH + 22;
        totalH += yearTableH + GAP;
    }

    const secHeadH = Math.round(62 * hs);
    const yrSubHeadH = Math.round(44 * hs);
    const byYearRowH = Math.round(56 * hs);
    const overallRowH = Math.round(62 * hs);
    let topPurchasesH = 0;
    let byYearBlocks = [];
    let flatPurchasesShown = [];
    if (shareCfg.showTopPurchases) {
        if (tpMode === 'by_year' && st.isAll) {
            byYearBlocks = st.purchasesByYearList.map(yb => {
                const items = yb.items.slice(0, tpCount);
                const blockH = yrSubHeadH + items.length * byYearRowH + Math.max(0, items.length - 1) * 8 + 18;
                return { ...yb, items, blockH };
            });
            if (byYearBlocks.length === 0) {
                topPurchasesH = Math.round(140 * hs);
            } else {
                const sumSub = byYearBlocks.reduce((s, b) => s + b.blockH, 0);
                topPurchasesH = secHeadH + sumSub + Math.max(0, byYearBlocks.length - 1) * 16 + 22;
            }
        } else {
            flatPurchasesShown = st.topPurchases.slice(0, tpCount);
            if (flatPurchasesShown.length === 0) {
                topPurchasesH = Math.round(140 * hs);
            } else {
                topPurchasesH = secHeadH + flatPurchasesShown.length * overallRowH + Math.max(0, flatPurchasesShown.length - 1) * 10 + 24;
            }
        }
        totalH += topPurchasesH + GAP;
    }

    const giftRowH = Math.round(60 * hs);
    let topGiftsH = 0;
    let giftsShown = [];
    if (shareCfg.showTopGifts) {
        const limit = shareCfg.topGiftsCount === 'all'
            ? st.topGifts.length
            : (parseInt(shareCfg.topGiftsCount, 10) || 5);
        giftsShown = st.topGifts.slice(0, limit);
        if (giftsShown.length === 0) {
            topGiftsH = Math.round(140 * hs);
        } else {
            topGiftsH = secHeadH + giftsShown.length * giftRowH + Math.max(0, giftsShown.length - 1) * 10 + 24;
        }
        totalH += topGiftsH + GAP;
    }

    const showPromoFooter = shareCfg.showFooterPromo !== false;
    const footerH = Math.round((showPromoFooter ? 98 : 64) * hs);
    totalH += footerH + 34;

    const H = Math.min(16000, Math.max(640, Math.ceil(totalH)));
    canvas.width = W;
    canvas.height = H;

    const metaEl = document.getElementById('sharePreviewMeta');
    if (metaEl) {
        const modeTxt = shareCfg.transparentBg ? t.shareMetaTransparent : 'PNG';
        metaEl.textContent = `${W} × ${H} px · ${modeTxt}`;
    }

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    ctx.textBaseline = 'alphabetic';

    // 2. Фон и опциональный декор
    if (!pal.transparentBg) {
        if (shareCfg.bgDecor) {
            const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
            bgGrad.addColorStop(0, pal.bgTop);
            bgGrad.addColorStop(0.5, pal.bgMid);
            bgGrad.addColorStop(1, pal.bgBot);
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, W, H);

            const glow1 = ctx.createRadialGradient(W * 0.2, 180, 20, W * 0.2, 180, 620);
            glow1.addColorStop(0, pal.glowA);
            glow1.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = glow1;
            ctx.fillRect(0, 0, W, Math.min(H, 1200));

            const glow2 = ctx.createRadialGradient(W * 0.85, H - 300, 20, W * 0.85, H - 300, 600);
            glow2.addColorStop(0, pal.glowB);
            glow2.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = glow2;
            ctx.fillRect(0, Math.max(0, H - 1200), W, 1200);

            ctx.strokeStyle = pal.gridLine;
            ctx.lineWidth = 1;
            for (let gx = 0; gx < W; gx += 72) {
                ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
            }
            for (let gy = 0; gy < H; gy += 72) {
                ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
            }
        } else {
            ctx.fillStyle = shareCfg.bgColor;
            ctx.fillRect(0, 0, W, H);
        }

        drawRoundedRect(ctx, 22, 22, W - 44, H - 44, 30);
        ctx.strokeStyle = pal.outerBorder;
        ctx.lineWidth = 2;
        ctx.stroke();
    }

    const drawCardPanel = (x, yPos, w, h, r = 20) => {
        drawRoundedRect(ctx, x, yPos, w, h, r);
        ctx.fillStyle = pal.cardBg;
        ctx.fill();
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 1.5;
        ctx.stroke();
    };

    const drawRowBox = (x, yPos, w, h, r = 12) => {
        drawRoundedRect(ctx, x, yPos, w, h, r);
        ctx.fillStyle = pal.cardBgAlt;
        ctx.fill();
        if (pal.rowBorder) {
            ctx.strokeStyle = pal.rowBorder;
            ctx.lineWidth = 1;
            ctx.stroke();
        }
    };

    const measureMaxTextW = (texts, fontStr, minW, maxW, pad = 6) => {
        ctx.font = fontStr;
        let mx = 0;
        texts.forEach(txt => {
            if (!txt) return;
            const w = ctx.measureText(String(txt)).width;
            if (w > mx) mx = w;
        });
        return Math.round(Math.max(minW, Math.min(maxW, Math.ceil(mx) + pad)));
    };

    let y = 48;

    // Хелпер отрисовки строки покупки (идеальное вертикальное центрирование при любом fontScale)
    const drawPurchaseRow = (rx, ry, rw, rowH, item, idx, showYearTag) => {
        drawRowBox(rx, ry, rw, rowH, 11);

        const midY = ry + rowH / 2;
        const badgeSize = Math.min(Math.round(36 * hs), rowH - 14);
        const bX = rx + 13;
        const bY = midY - badgeSize / 2;
        const rc = pal.rankColors[idx] || { bg: pal.rankOtherBg, fg: pal.textMuted };

        drawRoundedRect(ctx, bX, bY, badgeSize, badgeSize, 8);
        ctx.fillStyle = rc.bg;
        ctx.fill();

        ctx.textBaseline = 'middle';
        ctx.fillStyle = rc.fg;
        ctx.font = `800 ${sp(17)}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(String(idx + 1), bX + badgeSize / 2, midY + 1);

        const amtStr = formatCardMoney(item.amount, item.currency || st.currency, shareCfg.maskAmounts);
        ctx.font = `800 ${sp(21)}px ${FONT}`;
        const amtW = ctx.measureText(amtStr).width;
        ctx.fillStyle = pal.semRed;
        ctx.textAlign = 'right';
        ctx.fillText(amtStr, rx + rw - 16, midY + 1);

        let extraTotalW = 0;
        if (shareCfg.showMeta) {
            const tags = [];
            if (item.isDlc) tags.push({ txt: 'DLC', color: pal.semPurple });
            if (item.discountPct > 0) tags.push({ txt: `-${item.discountPct}%`, color: pal.semGreen });
            if (showYearTag && item.year && item.year !== '??') tags.push({ txt: item.year, color: pal.semOrange });
            else if (item.bundleName) tags.push({ txt: fitCanvasText(ctx, item.bundleName, 140), color: pal.semBlue });

            const tagFontPx = sp(16);
            const tagH = Math.min(rowH - 12, Math.round(26 * hs));
            let cursorRight = rx + rw - 16 - amtW - 12;
            tags.forEach(tg => {
                ctx.font = `700 ${tagFontPx}px ${FONT}`;
                const tw = ctx.measureText(tg.txt).width + 20;
                const tx = cursorRight - tw;
                drawRoundedRect(ctx, tx, midY - tagH / 2, tw, tagH, tagH / 2);
                ctx.fillStyle = pal.pillBg;
                ctx.fill();
                ctx.fillStyle = tg.color;
                ctx.textAlign = 'center';
                ctx.fillText(tg.txt, tx + tw / 2, midY + 1);
                cursorRight = tx - 8;
                extraTotalW += tw + 8;
            });
        }

        const titleX = bX + badgeSize + 15;
        const titleMaxW = rw - (titleX - rx) - amtW - extraTotalW - 36;
        ctx.fillStyle = pal.textMain;
        ctx.font = `600 ${sp(20)}px ${FONT}`;
        ctx.textAlign = 'left';
        ctx.fillText(fitCanvasText(ctx, item.desc || t.noTitle, Math.max(120, titleMaxW)), titleX, midY + 1);
        ctx.textBaseline = 'alphabetic';
    };

    const blockRenderers = {
        profile: () => {
            if (!shareCfg.showProfile) return;
            drawCardPanel(PX, y, CW, headH, 22);

            const avSize = Math.round(96 * Math.max(0.92, Math.min(1.16, fs)));
            const avX = PX + 26;
            const avY = y + (headH - avSize) / 2;
            const rawName = decodeEntities(accountMeta?.persona_name || accountMeta?.account_name || '') || t.cardAnonymousName;

            ctx.save();
            drawRoundedRect(ctx, avX, avY, avSize, avSize, 18);
            ctx.clip();
            if (avatarImg) {
                ctx.drawImage(avatarImg, avX, avY, avSize, avSize);
            } else {
                const avGrad = ctx.createLinearGradient(avX, avY, avX + avSize, avY + avSize);
                avGrad.addColorStop(0, pal.heroGradA);
                avGrad.addColorStop(1, pal.heroGradB);
                ctx.fillStyle = avGrad;
                ctx.fillRect(avX, avY, avSize, avSize);

                const initials = rawName
                    .split(/[\s_-]+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map(s => s[0].toUpperCase())
                    .join('') || 'S';
                ctx.fillStyle = pal.accentText;
                ctx.font = `800 ${sp(38)}px ${FONT}`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(initials, avX + avSize / 2, avY + avSize / 2 + 2);
                ctx.textBaseline = 'alphabetic';
            }
            ctx.restore();

            drawRoundedRect(ctx, avX, avY, avSize, avSize, 18);
            ctx.strokeStyle = pal.borderStrong;
            ctx.lineWidth = 3;
            ctx.stroke();

            const textX = avX + avSize + 24;
            const brandW = Math.round(248 * Math.max(0.95, Math.min(1.22, fs)));
            const brandH = Math.round(74 * Math.max(0.95, Math.min(1.2, fs)));
            const nameMaxW = CW - (textX - PX) - brandW - 24;

            ctx.fillStyle = pal.textMain;
            drawAutoSizedText(ctx, rawName, textX, y + Math.round(headH * 0.44), nameMaxW, sp(38), sp(22), 800, 'left');

            const periodText = st.isAll
                ? (st.yearsRange ? `${t.cardPeriodAllTime} ${st.yearsRange}` : t.cardPeriodAllTime)
                : t.cardPeriodYear.replace('{year}', st.period);

            let badgeX = textX;
            const subMidY = y + Math.round(headH * 0.72);
            const cBadgeH = Math.round(32 * Math.max(0.92, Math.min(1.22, fs)));
            if (accountMeta?.country) {
                const cText = String(accountMeta.country).toUpperCase();
                ctx.font = `700 ${sp(19)}px ${FONT}`;
                const cw = ctx.measureText(cText).width + 24;
                drawRoundedRect(ctx, badgeX, subMidY - cBadgeH / 2, cw, cBadgeH, 8);
                ctx.fillStyle = pal.accentSoftBg;
                ctx.fill();
                ctx.strokeStyle = pal.borderStrong;
                ctx.lineWidth = 1.2;
                ctx.stroke();
                ctx.fillStyle = pal.accentText;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillText(cText, badgeX + 12, subMidY + 1);
                ctx.textBaseline = 'alphabetic';
                badgeX += cw + 12;
            }

            ctx.fillStyle = pal.textMuted;
            ctx.font = `700 ${sp(20)}px ${FONT}`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(fitCanvasText(ctx, periodText, Math.max(80, CW - (badgeX - PX) - brandW - 14)), badgeX, subMidY + 1);
            ctx.textBaseline = 'alphabetic';

            const bx = PX + CW - brandW - 22;
            const byBrand = y + (headH - brandH) / 2;
            drawRowBox(bx, byBrand, brandW, brandH, 14);
            ctx.fillStyle = pal.accentText;
            ctx.textBaseline = 'middle';
            drawAutoSizedText(ctx, 'STEAM FINANCE PRO', bx + brandW / 2, byBrand + brandH * 0.36, brandW - 20, sp(18), 13, 800, 'center');
            ctx.fillStyle = pal.textMuted;
            drawAutoSizedText(ctx, `VERSION ${APP_VERSION}`, bx + brandW / 2, byBrand + brandH * 0.72, brandW - 20, sp(16), 12, 600, 'center');
            ctx.textBaseline = 'alphabetic';

            y += headH + GAP;
        },
        hero: () => {
            const heroGrad = ctx.createLinearGradient(PX, y, PX + CW, y + heroH);
            heroGrad.addColorStop(0, pal.heroGradA);
            heroGrad.addColorStop(1, pal.heroGradB);
            drawRoundedRect(ctx, PX, y, CW, heroH, 24);
            ctx.fillStyle = heroGrad;
            ctx.fill();
            ctx.strokeStyle = pal.borderStrong;
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.save();
            drawRoundedRect(ctx, PX, y, CW, heroH, 24);
            ctx.clip();
            const topStripe = ctx.createLinearGradient(PX, y, PX + CW, y);
            topStripe.addColorStop(0, pal.semRed);
            topStripe.addColorStop(0.5, pal.accent);
            topStripe.addColorStop(1, pal.semTeal);
            ctx.fillStyle = topStripe;
            ctx.fillRect(PX, y, CW, 6);
            ctx.restore();

            ctx.fillStyle = pal.textMuted;
            ctx.font = `700 ${sp(22)}px ${FONT}`;
            ctx.textAlign = 'left';
            const heroPeriodLabel = st.isAll
                ? (st.yearsRange ? `${t.cardPeriodAllTime} ${st.yearsRange}` : '')
                : st.period;
            const heroTitle = (!shareCfg.showProfile && heroPeriodLabel)
                ? `${t.cardHeroSpent} · ${heroPeriodLabel}`
                : t.cardHeroSpent;
            ctx.fillText(fitCanvasText(ctx, heroTitle, CW - 68), PX + 34, y + Math.round(heroH * 0.23));

            ctx.fillStyle = pal.textHero;
            const heroValText = formatCardMoney(st.totalOut, st.currency, shareCfg.maskAmounts);
            drawAutoSizedText(ctx, heroValText, PX + 34, y + Math.round(heroH * 0.59), CW - 68, sp(72), sp(36), 800, 'left');

            const heroPills = [
                { text: t.cardPillGames.replace('{n}', st.gamesCount.toLocaleString(currentLang === 'ru' ? 'ru-RU' : 'en-US')), color: pal.accentText }
            ];
            if (st.dlcCount > 0) {
                heroPills.push({ text: t.cardPillDlc.replace('{n}', st.dlcCount.toLocaleString(currentLang === 'ru' ? 'ru-RU' : 'en-US')), color: pal.semDlc });
            }
            heroPills.push({ text: t.cardPillTx.replace('{n}', st.txCount.toLocaleString(currentLang === 'ru' ? 'ru-RU' : 'en-US')), color: pal.textMain });
            if (st.avgDiscount > 0) {
                heroPills.push({ text: t.cardPillAvgDisc.replace('{n}', st.avgDiscount), color: pal.semGreen });
            } else if (st.refundCount > 0) {
                heroPills.push({ text: t.cardRefundsSub.replace('{n}', st.refundCount), color: pal.semSlate });
            }

            const pillH = Math.round(40 * Math.max(0.92, Math.min(1.24, fs)));
            const pillFontPx = Math.min(25, sp(20));
            let pillX = PX + 34;
            const pillY = y + heroH - pillH - Math.round(18 * hs);
            heroPills.forEach(p => {
                ctx.font = `700 ${pillFontPx}px ${FONT}`;
                const pw = ctx.measureText(p.text).width + 32;
                if (pillX + pw > PX + CW - 24) return;
                drawRoundedRect(ctx, pillX, pillY, pw, pillH, pillH / 2);
                ctx.fillStyle = pal.pillBg;
                ctx.fill();
                ctx.strokeStyle = pal.pillBorder;
                ctx.lineWidth = 1.2;
                ctx.stroke();
                ctx.fillStyle = p.color;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillText(p.text, pillX + 16, pillY + pillH / 2 + 1);
                ctx.textBaseline = 'alphabetic';
                pillX += pw + 12;
            });

            y += heroH + GAP;
        },
        kpi: () => {
            if (!showKpiBlock) return;
            const kpiCatalog = buildShareKpiCatalog(st, pal);
            const selectedItems = selectedKpiIds.map(id => kpiCatalog[id]).filter(Boolean);
            for (let row = 0; row < kpiRowsCount; row++) {
                const rowItems = selectedItems.slice(row * kpiCols, row * kpiCols + kpiCols);
                const rowCols = rowItems.length;
                if (rowCols === 0) continue;
                const kpiW = (CW - kpiGap * (rowCols - 1)) / rowCols;
                const cy = y + row * (kpiH + kpiGap);
                const isDense = rowCols >= 4;
                const padX = isDense ? 14 : 20;
                const titlePx = sp(isDense ? 15 : 17);
                const valMaxPx = sp(isDense ? 27 : 33);
                const valMinPx = sp(isDense ? 16 : 19);
                const subPx = sp(isDense ? 14 : 17);

                rowItems.forEach((k, col) => {
                    const cx = PX + col * (kpiW + kpiGap);
                    drawCardPanel(cx, cy, kpiW, kpiH, 18);

                    ctx.save();
                    drawRoundedRect(ctx, cx, cy, kpiW, kpiH, 18);
                    ctx.clip();
                    ctx.fillStyle = k.accent;
                    ctx.fillRect(cx, cy, kpiW, 5);
                    ctx.restore();

                    const textMaxW = kpiW - padX * 2;
                    ctx.fillStyle = pal.textMuted;
                    ctx.font = `700 ${titlePx}px ${FONT}`;
                    ctx.textAlign = 'left';
                    ctx.fillText(fitCanvasText(ctx, k.title, textMaxW), cx + padX, cy + Math.round(kpiH * 0.27));

                    ctx.fillStyle = pal.textMain;
                    drawAutoSizedText(ctx, k.value, cx + padX, cy + Math.round(kpiH * 0.62), textMaxW, valMaxPx, valMinPx, 800, 'left');

                    ctx.fillStyle = pal.textMuted;
                    ctx.font = `600 ${subPx}px ${FONT}`;
                    ctx.textAlign = 'left';
                    ctx.fillText(fitCanvasText(ctx, k.sub, textMaxW), cx + padX, cy + Math.round(kpiH * 0.86));
                });
            }

            y += kpiBlockH + GAP;
        },
        breakdown: () => {
            if (!shareCfg.showBreakdown) return;
            drawCardPanel(PX, y, CW, breakH, 18);

            ctx.fillStyle = pal.textMuted;
            ctx.font = `700 ${sp(17)}px ${FONT}`;
            ctx.textAlign = 'left';
            ctx.fillText(t.cardBreakdownTitle, PX + 24, y + Math.round(30 * hs));

            const barX = PX + 24;
            const barY = y + breakBarTop;
            const barW = CW - 48;

            ctx.save();
            drawRoundedRect(ctx, barX, barY, barW, breakBarH, breakBarH / 2);
            ctx.clip();
            ctx.fillStyle = pal.plotGrid;
            ctx.fillRect(barX, barY, barW, breakBarH);
            if (segTotal > 0) {
                let sx = barX;
                segs.forEach(s => {
                    if (s.val <= 0) return;
                    const sw = (s.val / segTotal) * barW;
                    ctx.fillStyle = s.color;
                    ctx.fillRect(sx, barY, sw + 0.5, breakBarH);
                    sx += sw;
                });
            }
            ctx.restore();

            const dotR = Math.round(6 * Math.max(0.95, Math.min(1.25, fs)));
            let legRowY = barY + breakBarH + Math.round(16 * hs) + legLineH / 2;
            ctx.font = `600 ${legFontPx}px ${FONT}`;
            ctx.textBaseline = 'middle';
            legLines.forEach(lineItems => {
                let legX = barX;
                lineItems.forEach(s => {
                    ctx.beginPath();
                    ctx.arc(legX + dotR, legRowY, dotR, 0, Math.PI * 2);
                    ctx.fillStyle = s.color;
                    ctx.fill();

                    ctx.fillStyle = pal.textMain;
                    ctx.textAlign = 'left';
                    ctx.fillText(s.txt, legX + dotR * 2 + 8, legRowY + 1);
                    legX += s.itemW + 14;
                });
                legRowY += legLineH;
            });
            ctx.textBaseline = 'alphabetic';

            y += breakH + GAP;
        },
        chart: () => {
            if (!shareCfg.showChart) return;
            drawCardPanel(PX, y, CW, chartH, 20);

            const chartTitle = !isDefaultSpendOnly
                ? (st.isAll ? t.cardChartCombinedYearsTitle : t.cardChartCombinedMonthsTitle.replace('{year}', st.period))
                : (st.isAll ? t.cardChartYearsTitle : t.cardChartMonthsTitle.replace('{year}', st.period));
            ctx.fillStyle = pal.accentText;
            ctx.font = `700 ${sp(19)}px ${FONT}`;
            ctx.textAlign = 'left';
            ctx.fillText(fitCanvasText(ctx, chartTitle, CW - 52), PX + 26, y + Math.round(38 * hs));

            if (showChartLegend) {
                ctx.font = `600 ${chartLegFontPx}px ${FONT}`;
                ctx.textBaseline = 'middle';
                let ly = y + Math.round(64 * hs);
                chartLegLines.forEach(lineArr => {
                    let lx = PX + 26;
                    lineArr.forEach(li => {
                        if (li.isLine) {
                            ctx.strokeStyle = li.color;
                            ctx.lineWidth = 3;
                            ctx.beginPath();
                            ctx.moveTo(lx, ly);
                            ctx.lineTo(lx + 18, ly);
                            ctx.stroke();
                            ctx.beginPath();
                            ctx.arc(lx + 9, ly, 4.5, 0, Math.PI * 2);
                            ctx.fillStyle = li.color;
                            ctx.fill();
                        } else {
                            drawRoundedRect(ctx, lx, ly - 6, 12, 12, 3);
                            ctx.fillStyle = li.color;
                            ctx.fill();
                        }
                        ctx.fillStyle = pal.textMuted;
                        ctx.textAlign = 'left';
                        ctx.fillText(li.label, lx + li.iconW, ly + 1);
                        lx += li.itemW + 20;
                    });
                    ly += chartLegLineH;
                });
                ctx.textBaseline = 'alphabetic';
            }

            if (isHorizChart) {
                if (horizSeries.length > 0) {
                    const maxPrimary = Math.max(
                        1,
                        ...horizSeries.flatMap(s => primaryBarDefs.map(d => s[d.key] || 0))
                    );
                    let peakIdx = 0;
                    const peakKey = primaryBarDefs[0].key;
                    horizSeries.forEach((s, i) => {
                        if ((s[peakKey] || 0) > (horizSeries[peakIdx][peakKey] || 0)) peakIdx = i;
                    });

                    const vFont = Math.min(20, sp(primaryBarCnt >= 4 ? 16 : (primaryBarCnt >= 2 ? 17 : 18)));
                    const pillFont = Math.min(18, sp(14));
                    const pillH = Math.round(24 * Math.max(0.9, Math.min(1.18, fs)));

                    // Точный замер реальной ширины меток и значений, чтобы шкалы занимали максимум ширины
                    const labelW = measureMaxTextW(
                        horizSeries.map(s => s.label),
                        `800 ${sp(18)}px ${FONT}`,
                        Math.round(48 * Math.max(0.92, fs)),
                        Math.round(88 * Math.max(0.95, fs)),
                        6
                    );
                    const allValTexts = horizSeries.flatMap(s => primaryBarDefs.map(def => {
                        const v = s[def.key] || 0;
                        if (v <= 0) return '—';
                        return isCountOnlyChart
                            ? def.fmt(v)
                            : formatCardMoney(v, st.currency, shareCfg.maskAmounts, Boolean(def.showPlus));
                    }));
                    const valColW = measureMaxTextW(
                        allValTexts,
                        `800 ${vFont}px ${FONT}`,
                        Math.round(64 * Math.max(0.92, fs)),
                        Math.round(212 * Math.max(0.95, Math.min(1.28, fs))),
                        6
                    );
                    const rightPillColW = useRightSinglePill
                        ? measureMaxTextW(
                            horizSeries.map(s => {
                                const cd = overlayCountDefs[0];
                                const cv = s[cd.key] || 0;
                                return cv > 0 ? cd.fmt(cv) : '—';
                            }),
                            `700 ${pillFont}px ${FONT}`,
                            Math.round(68 * Math.max(0.92, fs)),
                            Math.round(130 * Math.max(0.95, Math.min(1.24, fs))),
                            24
                        )
                        : 0;

                    const showRowDividers = primaryBarCnt >= 2 || useBottomCountStrip;
                    const rowLeftX = PX + 26;
                    const rowRightX = PX + CW - 26;
                    const trackX = rowLeftX + labelW + 12;
                    const valRightX = rowRightX - (rightPillColW ? rightPillColW + 12 : 0);
                    const trackW = Math.max(200, valRightX - valColW - 16 - trackX);
                    const plotTop = y + chartHeadOffset;
                    const plotBottom = plotTop + horizSeries.length * horizRowStep - horizRowGap;

                    ctx.strokeStyle = pal.plotGrid;
                    ctx.lineWidth = 1;
                    for (let g = 1; g <= 4; g++) {
                        const gx = trackX + (trackW * g) / 4;
                        ctx.beginPath();
                        ctx.moveTo(gx, plotTop - 2);
                        ctx.lineTo(gx, plotBottom);
                        ctx.stroke();
                    }

                    ctx.textBaseline = 'middle';
                    horizSeries.forEach((s, i) => {
                        const boxY = plotTop + i * horizRowStep;
                        const boxMidY = boxY + horizRowBoxH / 2;
                        const isPeak = i === peakIdx && (s[peakKey] || 0) > 0;

                        if (showRowDividers && i > 0) {
                            const divY = boxY - Math.round(horizRowGap / 2);
                            ctx.fillStyle = pal.plotGrid;
                            ctx.fillRect(rowLeftX, divY, rowRightX - rowLeftX, 1);
                        }

                        ctx.fillStyle = isPeak ? pal.textMain : pal.textMuted;
                        ctx.font = `${isPeak ? 800 : 700} ${sp(18)}px ${FONT}`;
                        ctx.textAlign = 'left';
                        ctx.fillText(fitCanvasText(ctx, s.label, labelW), rowLeftX, boxMidY + 1);

                        const barsTopY = boxY + horizRowPadY;
                        primaryBarDefs.forEach((def, bIdx) => {
                            const barY = barsTopY + bIdx * (horizBarH + horizBarGap);
                            const barMidY = barY + horizBarH / 2;
                            const val = s[def.key] || 0;
                            const barRad = Math.min(8, horizBarH / 2);

                            drawRoundedRect(ctx, trackX, barY, trackW, horizBarH, barRad);
                            ctx.fillStyle = pal.cardBgAlt;
                            ctx.fill();

                            if (val > 0) {
                                const bw = Math.max(8, (val / maxPrimary) * trackW);
                                const bGrad = ctx.createLinearGradient(trackX, 0, trackX + bw, 0);
                                if (primaryBarCnt === 1 && def.isPeakAware && isPeak) {
                                    bGrad.addColorStop(0, pal.barFill);
                                    bGrad.addColorStop(1, pal.barPeak);
                                } else {
                                    bGrad.addColorStop(0, def.colorBot || 'rgba(102, 192, 244, 0.35)');
                                    bGrad.addColorStop(1, def.color);
                                }
                                drawRoundedRect(ctx, trackX, barY, bw, horizBarH, barRad);
                                ctx.fillStyle = bGrad;
                                ctx.fill();
                            }

                            let valTxt = '—';
                            if (val > 0) {
                                valTxt = isCountOnlyChart
                                    ? def.fmt(val)
                                    : formatCardMoney(val, st.currency, shareCfg.maskAmounts, Boolean(def.showPlus));
                            }
                            const valColor = val <= 0
                                ? pal.textDim
                                : (primaryBarCnt === 1 && def.isPeakAware && isPeak
                                    ? pal.semGreen
                                    : (def.id === 'spend' ? pal.textMain : def.color));
                            ctx.fillStyle = valColor;
                            ctx.font = `${(isPeak && bIdx === 0) ? 800 : 700} ${vFont}px ${FONT}`;
                            ctx.textAlign = 'right';
                            ctx.fillText(fitCanvasText(ctx, valTxt, valColW), valRightX, barMidY + 1);
                        });

                        if (useRightSinglePill) {
                            const cd = overlayCountDefs[0];
                            const cVal = s[cd.key] || 0;
                            const pX = rowRightX - rightPillColW;
                            const pY = boxMidY - pillH / 2;
                            drawRoundedRect(ctx, pX, pY, rightPillColW, pillH, pillH / 2);
                            ctx.fillStyle = pal.pillBg;
                            ctx.fill();
                            ctx.strokeStyle = pal.pillBorder;
                            ctx.lineWidth = 1;
                            ctx.stroke();
                            ctx.fillStyle = cVal > 0 ? cd.color : pal.textDim;
                            ctx.font = `700 ${pillFont}px ${FONT}`;
                            ctx.textAlign = 'center';
                            ctx.fillText(fitCanvasText(ctx, cVal > 0 ? cd.fmt(cVal) : '—', rightPillColW - 12), pX + rightPillColW / 2, boxMidY + 1);
                        } else if (useBottomCountStrip) {
                            let px = trackX;
                            const stripMidY = barsTopY + horizBarsStackH + horizCountStripH / 2 + 2;
                            ctx.font = `700 ${pillFont}px ${FONT}`;
                            overlayCountDefs.forEach(cd => {
                                const cVal = s[cd.key] || 0;
                                const pTxt = cVal > 0 ? cd.shortFmt(cVal) : `${cd.shortFmt(0).replace(/0$/, '—')}`;
                                const pw = Math.min(160, ctx.measureText(pTxt).width + 20);
                                if (px + pw > rowRightX) return;
                                drawRoundedRect(ctx, px, stripMidY - pillH / 2, pw, pillH, pillH / 2);
                                ctx.fillStyle = pal.pillBg;
                                ctx.fill();
                                ctx.strokeStyle = pal.pillBorder;
                                ctx.lineWidth = 1;
                                ctx.stroke();
                                ctx.fillStyle = cVal > 0 ? cd.color : pal.textDim;
                                ctx.textAlign = 'center';
                                ctx.fillText(pTxt, px + pw / 2, stripMidY + 1);
                                px += pw + 8;
                            });
                        }
                    });
                    ctx.textBaseline = 'alphabetic';
                } else {
                    ctx.fillStyle = pal.textMuted;
                    ctx.font = `600 ${sp(20)}px ${FONT}`;
                    ctx.textAlign = 'center';
                    ctx.fillText(t.noData, PX + CW / 2, y + chartH / 2 + 8);
                }
            } else {
                const series = st.chartSeries || [];
                const plotX = PX + 30;
                const plotY = y + chartHeadOffset;
                const plotW = CW - 60;
                const plotH = chartH - chartHeadOffset - Math.round(48 * hs);

                ctx.strokeStyle = pal.plotGrid;
                ctx.lineWidth = 1;
                for (let g = 0; g <= 3; g++) {
                    const gy = plotY + (plotH * g) / 3;
                    ctx.beginPath();
                    ctx.moveTo(plotX, gy);
                    ctx.lineTo(plotX + plotW, gy);
                    ctx.stroke();
                }

                if (series.length > 0) {
                    const maxPrimary = Math.max(
                        1,
                        ...series.flatMap(s => primaryBarDefs.map(d => s[d.key] || 0))
                    );
                    const slotW = plotW / series.length;
                    const peakKey = primaryBarDefs[0].key;
                    let peakIdx = 0;
                    series.forEach((s, i) => {
                        if ((s[peakKey] || 0) > (series[peakIdx][peakKey] || 0)) peakIdx = i;
                    });

                    const topPad = Math.round(30 * hs);
                    const availH = Math.max(40, plotH - topPad);

                    const clusterMaxW = slotW * (primaryBarCnt === 1 ? 0.62 : 0.78);
                    const barGap = primaryBarCnt > 1 ? Math.max(1.5, Math.min(4, clusterMaxW * 0.06)) : 0;
                    const maxBarCap = primaryBarCnt === 1 ? 58 : (primaryBarCnt === 2 ? 28 : 20);
                    const singleW = Math.max(3.5, Math.min(maxBarCap, (clusterMaxW - barGap * (primaryBarCnt - 1)) / primaryBarCnt));
                    const totalClusterW = singleW * primaryBarCnt + barGap * (primaryBarCnt - 1);

                    series.forEach((s, i) => {
                        const bxCenter = plotX + slotW * i + slotW / 2;
                        const isPeak = i === peakIdx && (s[peakKey] || 0) > 0;
                        const startX = bxCenter - totalClusterW / 2;
                        let highestBarY = plotY + plotH;

                        primaryBarDefs.forEach((def, bIdx) => {
                            const val = s[def.key] || 0;
                            const bh = val > 0 ? Math.max(primaryBarCnt === 1 ? 8 : 5, (val / maxPrimary) * availH) : 2;
                            const bx = startX + bIdx * (singleW + barGap);
                            const by = plotY + plotH - bh;
                            if (by < highestBarY) highestBarY = by;

                            const barGrad = ctx.createLinearGradient(0, by, 0, plotY + plotH);
                            if (primaryBarCnt === 1 && def.isPeakAware && isPeak) {
                                barGrad.addColorStop(0, pal.barPeak);
                                barGrad.addColorStop(1, pal.barFill);
                            } else {
                                barGrad.addColorStop(0, def.color);
                                barGrad.addColorStop(1, def.colorBot || 'rgba(102, 192, 244, 0.3)');
                            }

                            drawRoundedRect(ctx, bx, by, singleW, bh, Math.min(8, Math.max(2, singleW / 2)));
                            ctx.fillStyle = barGrad;
                            ctx.fill();
                        });

                        if (isPeak && overlayCountDefs.length === 0 && (isCountOnlyChart || !shareCfg.maskAmounts)) {
                            const pkVal = s[peakKey] || 0;
                            const peakTxt = isCountOnlyChart
                                ? String(pkVal)
                                : (pkVal >= 1000 ? `${Math.round(pkVal).toLocaleString(currentLang === 'ru' ? 'ru-RU' : 'en-US')}` : pkVal.toFixed(0));
                            ctx.fillStyle = pal.textMain;
                            ctx.font = `700 ${Math.min(22, sp(16))}px ${FONT}`;
                            ctx.textAlign = 'center';
                            ctx.fillText(peakTxt, bxCenter, highestBarY - 8);
                        }

                        const xFontPx = Math.min(series.length > 12 ? 18 : 22, sp(series.length > 12 ? 15 : 17));
                        ctx.fillStyle = isPeak ? pal.textMain : pal.textMuted;
                        ctx.font = `${isPeak ? 700 : 600} ${xFontPx}px ${FONT}`;
                        ctx.textAlign = 'center';
                        ctx.fillText(fitCanvasText(ctx, s.label, slotW - 4), bxCenter, plotY + plotH + Math.round(28 * hs));
                    });

                    if (overlayCountDefs.length > 0) {
                        const maxCount = Math.max(1, ...series.flatMap(s => overlayCountDefs.map(d => s[d.key] || 0)));
                        const multiLines = overlayCountDefs.length > 1;
                        const usedLabelPts = [];

                        overlayCountDefs.forEach(cd => {
                            const lineColor = cd.lineColor || cd.color;
                            const pts = series.map((s, i) => ({
                                x: plotX + slotW * i + slotW / 2,
                                y: plotY + plotH - ((s[cd.key] || 0) / maxCount) * (availH - 6) - 6,
                                cnt: s[cd.key] || 0
                            }));

                            ctx.save();
                            ctx.strokeStyle = lineColor;
                            ctx.lineWidth = multiLines ? 2.8 : 3.5;
                            ctx.lineJoin = 'round';
                            ctx.lineCap = 'round';
                            ctx.beginPath();
                            pts.forEach((pt, idx) => {
                                if (idx === 0) ctx.moveTo(pt.x, pt.y);
                                else ctx.lineTo(pt.x, pt.y);
                            });
                            ctx.stroke();

                            let peakLineIdx = 0;
                            pts.forEach((pt, idx) => { if (pt.cnt > pts[peakLineIdx].cnt) peakLineIdx = idx; });

                            pts.forEach((pt, idx) => {
                                ctx.beginPath();
                                ctx.arc(pt.x, pt.y, idx === peakLineIdx ? 6 : 4.2, 0, Math.PI * 2);
                                ctx.fillStyle = lineColor;
                                ctx.fill();
                                ctx.strokeStyle = pal.isLight ? '#ffffff' : '#0b1118';
                                ctx.lineWidth = 1.8;
                                ctx.stroke();

                                const shouldLabel = pt.cnt > 0 && (!multiLines ? (series.length <= 12 || idx === peakLineIdx) : (idx === peakLineIdx));
                                if (shouldLabel) {
                                    let lblY = pt.y - 11;
                                    while (usedLabelPts.some(u => Math.abs(u.x - pt.x) < 34 && Math.abs(u.y - lblY) < 16)) {
                                        lblY -= 16;
                                    }
                                    usedLabelPts.push({ x: pt.x, y: lblY });
                                    ctx.fillStyle = lineColor;
                                    ctx.font = `700 ${Math.min(18, sp(14))}px ${FONT}`;
                                    ctx.textAlign = 'center';
                                    ctx.fillText(String(pt.cnt), pt.x, Math.max(plotY + 12, lblY));
                                }
                            });
                            ctx.restore();
                        });
                    }
                } else {
                    ctx.fillStyle = pal.textMuted;
                    ctx.font = `600 ${sp(20)}px ${FONT}`;
                    ctx.textAlign = 'center';
                    ctx.fillText(t.noData, PX + CW / 2, y + chartH / 2 + 8);
                }
            }

            y += chartH + GAP;
        },
                market: () => {
            if (!shareCfg.showMarket) return;
            drawCardPanel(PX, y, CW, marketBlockH, 20);

            ctx.fillStyle = pal.semGreen;
            ctx.font = `700 ${sp(19)}px ${FONT}`;
            ctx.textAlign = 'left';
            ctx.fillText(fitCanvasText(ctx, t.cardMarketBlockTitle, CW - 52), PX + 26, y + Math.round(38 * hs));

            const mCardGap = 14;
            const mCardW = (CW - 48 - mCardGap * 2) / 3;
            const mCardY = y + Math.round(56 * hs);
            const mNetColor = st.marketNet >= 0 ? pal.semGreen : pal.semRed;
            const mItemsText = st.marketItemsCount > 0
                ? t.cardMarketItemsSub.replace('{n}', st.marketItemsCount.toLocaleString(currentLang === 'ru' ? 'ru-RU' : 'en-US'))
                : '';

            const mMiniCards = [
                { title: t.cardMarketSoldLbl, val: formatCardMoney(st.marketIn, st.currency, shareCfg.maskAmounts), color: pal.semGreen, sub: mItemsText },
                { title: t.cardMarketBoughtLbl, val: formatCardMoney(st.marketSpend, st.currency, shareCfg.maskAmounts), color: pal.semOrange, sub: '' },
                { title: t.cardMarketNetLbl, val: formatCardMoney(st.marketNet, st.currency, shareCfg.maskAmounts, true), color: mNetColor, sub: '' }
            ];

            mMiniCards.forEach((mc, idx) => {
                const mx = PX + 24 + idx * (mCardW + mCardGap);
                drawRowBox(mx, mCardY, mCardW, subKpiH, 12);
                ctx.fillStyle = pal.textMuted;
                ctx.font = `700 ${Math.min(18, sp(14))}px ${FONT}`;
                ctx.textAlign = 'left';
                ctx.fillText(fitCanvasText(ctx, mc.title, mCardW - 28), mx + 14, mCardY + Math.round(subKpiH * 0.30));

                ctx.fillStyle = mc.color;
                drawAutoSizedText(ctx, mc.val, mx + 14, mCardY + Math.round(subKpiH * (mc.sub ? 0.66 : 0.72)), mCardW - 28, sp(26), sp(16), 800, 'left');

                if (mc.sub) {
                    ctx.fillStyle = pal.textDim;
                    ctx.font = `600 ${Math.min(16, sp(13))}px ${FONT}`;
                    ctx.textAlign = 'left';
                    ctx.fillText(fitCanvasText(ctx, mc.sub, mCardW - 28), mx + 14, mCardY + Math.round(subKpiH * 0.90));
                }
            });

            const cTop = mCardY + subKpiH + Math.round(20 * hs);
            if (isHorizChart) {
                if (mHorizSeries.length > 0 && mHorizSeries.some(s => s.value > 0)) {
                    const maxV = Math.max(1, ...mHorizSeries.map(s => s.value));
                    let peakI = 0;
                    mHorizSeries.forEach((s, i) => { if (s.value > mHorizSeries[peakI].value) peakI = i; });
                    const labelW = measureMaxTextW(mHorizSeries.map(s => s.label), `800 ${sp(18)}px ${FONT}`, Math.round(48 * Math.max(0.92, fs)), Math.round(88 * Math.max(0.95, fs)), 6);
                    const valW = measureMaxTextW(
                        mHorizSeries.map(s => s.value > 0 ? formatCardMoney(s.value, st.currency, shareCfg.maskAmounts) : '—'),
                        `800 ${sp(17)}px ${FONT}`,
                        Math.round(64 * Math.max(0.92, fs)),
                        Math.round(212 * Math.max(0.95, Math.min(1.28, fs))),
                        6
                    );
                    const trX = PX + 28 + labelW + 12;
                    const trW = Math.max(200, CW - 56 - labelW - 12 - valW - 16);

                    ctx.textBaseline = 'middle';
                    mHorizSeries.forEach((s, i) => {
                        const midY = cTop + i * simpleHorizStep + simpleHorizStep / 2;
                        const isPk = i === peakI && s.value > 0;

                        ctx.fillStyle = isPk ? pal.textMain : pal.textMuted;
                        ctx.font = `${isPk ? 800 : 700} ${sp(18)}px ${FONT}`;
                        ctx.textAlign = 'left';
                        ctx.fillText(fitCanvasText(ctx, s.label, labelW), PX + 28, midY + 1);

                        drawRoundedRect(ctx, trX, midY - simpleHorizBarH / 2, trW, simpleHorizBarH, Math.min(8, simpleHorizBarH / 2));
                        ctx.fillStyle = pal.cardBgAlt;
                        ctx.fill();

                        if (s.value > 0) {
                            const bw = Math.max(8, (s.value / maxV) * trW);
                            const gGrad = ctx.createLinearGradient(trX, 0, trX + bw, 0);
                            gGrad.addColorStop(0, 'rgba(164, 208, 7, 0.45)');
                            gGrad.addColorStop(1, pal.semGreen);
                            drawRoundedRect(ctx, trX, midY - simpleHorizBarH / 2, bw, simpleHorizBarH, Math.min(8, simpleHorizBarH / 2));
                            ctx.fillStyle = gGrad;
                            ctx.fill();
                        }

                        ctx.fillStyle = isPk ? pal.semGreen : (s.value > 0 ? pal.textMain : pal.textDim);
                        ctx.font = `${isPk ? 800 : 600} ${sp(17)}px ${FONT}`;
                        ctx.textAlign = 'right';
                        const txt = s.value > 0 ? formatCardMoney(s.value, st.currency, shareCfg.maskAmounts) : '—';
                        ctx.fillText(fitCanvasText(ctx, txt, valW), PX + CW - 28, midY + 1);
                    });
                    ctx.textBaseline = 'alphabetic';
                } else {
                    ctx.fillStyle = pal.textMuted;
                    ctx.font = `600 ${sp(18)}px ${FONT}`;
                    ctx.textAlign = 'center';
                    ctx.fillText(t.noData, PX + CW / 2, cTop + marketChartBodyH / 2);
                }
            } else {
                const mSeries = st.marketSeries || [];
                const pX = PX + 30;
                const pY = cTop + 10;
                const pW = CW - 60;
                const pH = marketChartBodyH - Math.round(46 * hs);

                ctx.strokeStyle = pal.plotGrid;
                ctx.lineWidth = 1;
                for (let g = 0; g <= 2; g++) {
                    const gy = pY + (pH * g) / 2;
                    ctx.beginPath(); ctx.moveTo(pX, gy); ctx.lineTo(pX + pW, gy); ctx.stroke();
                }

                if (mSeries.length > 0 && mSeries.some(s => s.value > 0)) {
                    const maxV = Math.max(1, ...mSeries.map(s => s.value));
                    const slotW = pW / mSeries.length;
                    const bw = Math.min(54, Math.max(14, slotW * 0.62));
                    let peakI = 0;
                    mSeries.forEach((s, i) => { if (s.value > mSeries[peakI].value) peakI = i; });
                    const availH = Math.max(36, pH - Math.round(24 * hs));

                    mSeries.forEach((s, i) => {
                        const cx = pX + slotW * i + slotW / 2;
                        const bh = s.value > 0 ? Math.max(7, (s.value / maxV) * availH) : 2;
                        const by = pY + pH - bh;
                        const isPk = i === peakI && s.value > 0;

                        const gGrad = ctx.createLinearGradient(0, by, 0, pY + pH);
                        gGrad.addColorStop(0, pal.semGreen);
                        gGrad.addColorStop(1, 'rgba(164, 208, 7, 0.32)');
                        drawRoundedRect(ctx, cx - bw / 2, by, bw, bh, 7);
                        ctx.fillStyle = gGrad;
                        ctx.fill();

                        if (isPk && !shareCfg.maskAmounts) {
                            const pkTxt = s.value >= 1000
                                ? `${Math.round(s.value).toLocaleString(currentLang === 'ru' ? 'ru-RU' : 'en-US')}`
                                : s.value.toFixed(0);
                            ctx.fillStyle = pal.semGreen;
                            ctx.font = `700 ${Math.min(21, sp(16))}px ${FONT}`;
                            ctx.textAlign = 'center';
                            ctx.fillText(pkTxt, cx, by - 8);
                        }

                        const xf = Math.min(mSeries.length > 12 ? 17 : 21, sp(mSeries.length > 12 ? 14 : 16));
                        ctx.fillStyle = isPk ? pal.textMain : pal.textMuted;
                        ctx.font = `${isPk ? 700 : 600} ${xf}px ${FONT}`;
                        ctx.textAlign = 'center';
                        ctx.fillText(fitCanvasText(ctx, s.label, slotW - 4), cx, pY + pH + Math.round(24 * hs));
                    });
                } else {
                    ctx.fillStyle = pal.textMuted;
                    ctx.font = `600 ${sp(18)}px ${FONT}`;
                    ctx.textAlign = 'center';
                    ctx.fillText(t.noData, PX + CW / 2, pY + pH / 2 + 6);
                }
            }

            y += marketBlockH + GAP;
        },
        gamesCount: () => {
            if (!shareCfg.showGamesCount) return;
            drawCardPanel(PX, y, CW, gamesBlockH, 20);

            const gTitle = st.isAll
                ? t.cardGamesBlockYearsTitle
                : t.cardGamesBlockMonthsTitle.replace('{year}', st.period);
            ctx.fillStyle = pal.semBlue;
            ctx.font = `700 ${sp(19)}px ${FONT}`;
            ctx.textAlign = 'left';
            ctx.fillText(fitCanvasText(ctx, gTitle, CW - 52), PX + 26, y + Math.round(38 * hs));

            const loc = currentLang === 'ru' ? 'ru-RU' : 'en-US';
            const gCardGap = 14;
            const gCardW = (CW - 48 - gCardGap * 2) / 3;
            const gCardY = y + Math.round(56 * hs);
            const kGamesCnt = st.extrasKeysGamesCount !== undefined ? st.extrasKeysGamesCount : st.extrasKeysCount;
            const gGamesCnt = st.extrasGiftsGamesCount !== undefined ? st.extrasGiftsGamesCount : st.extrasReceivedGiftsCount;
            const hasExtras = (kGamesCnt > 0 || gGamesCnt > 0);
            const extrasLine = hasExtras
                ? t.cardGamesBreakdownSub
                    .replace('{store}', (st.storeGamesCount || 0).toLocaleString(loc))
                    .replace('{keys}', kGamesCnt)
                    .replace('{gifts}', gGamesCnt)
                : '';

            const gMiniCards = [
                {
                    title: hasExtras ? t.cardGamesTotalAllLbl : t.cardGamesTotalLbl,
                    val: `~${st.gamesCount.toLocaleString(loc)} ${t.pcs}`,
                    color: pal.semBlue,
                    sub: extrasLine
                },
                {
                    title: st.isAll ? t.cardGamesAvgYearLbl : t.cardGamesAvgMonthLbl,
                    val: st.gamesAvg > 0 ? `~${st.gamesAvg} ${t.pcs}` : '—',
                    color: pal.textMain,
                    sub: ''
                },
                {
                    title: st.isAll ? t.cardGamesPeakYearLbl : t.cardGamesPeakMonthLbl,
                    val: st.gamesPeakVal > 0 ? `${st.gamesPeakLabel} (~${st.gamesPeakVal})` : '—',
                    color: pal.semTeal,
                    sub: ''
                }
            ];

            gMiniCards.forEach((gc, idx) => {
                const gx = PX + 24 + idx * (gCardW + gCardGap);
                drawRowBox(gx, gCardY, gCardW, subKpiH, 12);
                ctx.fillStyle = pal.textMuted;
                ctx.font = `700 ${Math.min(18, sp(14))}px ${FONT}`;
                ctx.textAlign = 'left';
                ctx.fillText(fitCanvasText(ctx, gc.title, gCardW - 28), gx + 14, gCardY + Math.round(subKpiH * 0.30));

                ctx.fillStyle = gc.color;
                drawAutoSizedText(ctx, gc.val, gx + 14, gCardY + Math.round(subKpiH * (gc.sub ? 0.66 : 0.72)), gCardW - 28, sp(26), sp(16), 800, 'left');

                if (gc.sub) {
                    ctx.fillStyle = pal.textDim;
                    ctx.font = `600 ${Math.min(16, sp(13))}px ${FONT}`;
                    ctx.textAlign = 'left';
                    ctx.fillText(fitCanvasText(ctx, gc.sub, gCardW - 28), gx + 14, gCardY + Math.round(subKpiH * 0.90));
                }
            });

            const cTop = gCardY + subKpiH + Math.round(20 * hs);
            if (isHorizChart) {
                if (gHorizSeries.length > 0 && gHorizSeries.some(s => s.value > 0)) {
                    const maxV = Math.max(1, ...gHorizSeries.map(s => s.value));
                    let peakI = 0;
                    gHorizSeries.forEach((s, i) => { if (s.value > gHorizSeries[peakI].value) peakI = i; });
                    const labelW = measureMaxTextW(gHorizSeries.map(s => s.label), `800 ${sp(18)}px ${FONT}`, Math.round(48 * Math.max(0.92, fs)), Math.round(88 * Math.max(0.95, fs)), 6);
                    let maxGcValW = Math.round(70 * Math.max(0.92, fs));
                    gHorizSeries.forEach(s => {
                        const mainTxt = s.value > 0 ? `~${s.value} ${t.pcs}` : '—';
                        ctx.font = `800 ${sp(17)}px ${FONT}`;
                        let w = ctx.measureText(mainTxt).width;
                        const kCnt = s.keys || 0;
                        const gCnt = s.gifts || 0;
                        if (s.value > 0 && (kCnt > 0 || gCnt > 0)) {
                            const exParts = [];
                            if (kCnt > 0) exParts.push(`🔑${kCnt}`);
                            if (gCnt > 0) exParts.push(`🎁${gCnt}`);
                            ctx.font = `600 ${Math.min(16, sp(13))}px ${FONT}`;
                            w += 7 + ctx.measureText(`(${exParts.join(' ')})`).width;
                        }
                        if (w > maxGcValW) maxGcValW = w;
                    });
                    const valW = Math.round(Math.min(Math.round(230 * Math.max(0.95, Math.min(1.22, fs))), Math.ceil(maxGcValW) + 8));
                    const trX = PX + 28 + labelW + 12;
                    const trW = Math.max(200, CW - 56 - labelW - 12 - valW - 16);

                    ctx.textBaseline = 'middle';
                    gHorizSeries.forEach((s, i) => {
                        const midY = cTop + i * simpleHorizStep + simpleHorizStep / 2;
                        const isPk = i === peakI && s.value > 0;

                        ctx.fillStyle = isPk ? pal.textMain : pal.textMuted;
                        ctx.font = `${isPk ? 800 : 700} ${sp(18)}px ${FONT}`;
                        ctx.textAlign = 'left';
                        ctx.fillText(fitCanvasText(ctx, s.label, labelW), PX + 28, midY + 1);

                        drawRoundedRect(ctx, trX, midY - simpleHorizBarH / 2, trW, simpleHorizBarH, Math.min(8, simpleHorizBarH / 2));
                        ctx.fillStyle = pal.cardBgAlt;
                        ctx.fill();

                        if (s.value > 0) {
                            const bw = Math.max(8, (s.value / maxV) * trW);
                            const bGrad = ctx.createLinearGradient(trX, 0, trX + bw, 0);
                            bGrad.addColorStop(0, 'rgba(102, 192, 244, 0.38)');
                            bGrad.addColorStop(1, isPk ? pal.semTeal : pal.semBlue);
                            drawRoundedRect(ctx, trX, midY - simpleHorizBarH / 2, bw, simpleHorizBarH, Math.min(8, simpleHorizBarH / 2));
                            ctx.fillStyle = bGrad;
                            ctx.fill();
                        }

                        const kCnt = s.keys || 0;
                        const gCnt = s.gifts || 0;
                        const rightX = PX + CW - 28;
                        if (s.value > 0 && (kCnt > 0 || gCnt > 0)) {
                            const exParts = [];
                            if (kCnt > 0) exParts.push(`🔑${kCnt}`);
                            if (gCnt > 0) exParts.push(`🎁${gCnt}`);
                            const exParen = `(${exParts.join(' ')})`;
                            const mainTxt = `~${s.value} ${t.pcs}`;

                            let pFont = Math.min(16, sp(13));
                            let mFont = sp(17);
                            ctx.font = `600 ${pFont}px ${FONT}`;
                            let pW = ctx.measureText(exParen).width;
                            ctx.font = `${isPk ? 800 : 700} ${mFont}px ${FONT}`;
                            let mW = ctx.measureText(mainTxt).width;
                            while ((mW + pW + 7) > valW && pFont > 10) {
                                pFont -= 1;
                                if (mFont > 13) mFont -= 1;
                                ctx.font = `600 ${pFont}px ${FONT}`;
                                pW = ctx.measureText(exParen).width;
                                ctx.font = `${isPk ? 800 : 700} ${mFont}px ${FONT}`;
                                mW = ctx.measureText(mainTxt).width;
                            }

                            ctx.textAlign = 'right';
                            ctx.font = `600 ${pFont}px ${FONT}`;
                            ctx.fillStyle = pal.textMuted;
                            ctx.fillText(exParen, rightX, midY + 1);

                            ctx.font = `${isPk ? 800 : 700} ${mFont}px ${FONT}`;
                            ctx.fillStyle = isPk ? pal.semTeal : pal.textMain;
                            ctx.fillText(mainTxt, rightX - pW - 7, midY + 1);
                        } else {
                            ctx.fillStyle = isPk ? pal.semTeal : (s.value > 0 ? pal.textMain : pal.textDim);
                            ctx.font = `${isPk ? 800 : 600} ${sp(17)}px ${FONT}`;
                            ctx.textAlign = 'right';
                            const txt = s.value > 0 ? `~${s.value} ${t.pcs}` : '—';
                            ctx.fillText(fitCanvasText(ctx, txt, valW), rightX, midY + 1);
                        }
                    });
                    ctx.textBaseline = 'alphabetic';
                } else {
                    ctx.fillStyle = pal.textMuted;
                    ctx.font = `600 ${sp(18)}px ${FONT}`;
                    ctx.textAlign = 'center';
                    ctx.fillText(t.noData, PX + CW / 2, cTop + gamesChartBodyH / 2);
                }
            } else {
                const gSeries = st.gamesSeries || [];
                const pX = PX + 30;
                const pY = cTop + 10;
                const pW = CW - 60;
                const pH = gamesChartBodyH - Math.round(46 * hs);

                ctx.strokeStyle = pal.plotGrid;
                ctx.lineWidth = 1;
                for (let g = 0; g <= 2; g++) {
                    const gy = pY + (pH * g) / 2;
                    ctx.beginPath(); ctx.moveTo(pX, gy); ctx.lineTo(pX + pW, gy); ctx.stroke();
                }

                if (gSeries.length > 0 && gSeries.some(s => s.value > 0)) {
                    const maxV = Math.max(1, ...gSeries.map(s => s.value));
                    const slotW = pW / gSeries.length;
                    const bw = Math.min(54, Math.max(14, slotW * 0.62));
                    let peakI = 0;
                    gSeries.forEach((s, i) => { if (s.value > gSeries[peakI].value) peakI = i; });
                    const availH = Math.max(36, pH - Math.round(24 * hs));

                    gSeries.forEach((s, i) => {
                        const cx = pX + slotW * i + slotW / 2;
                        const bh = s.value > 0 ? Math.max(7, (s.value / maxV) * availH) : 2;
                        const by = pY + pH - bh;
                        const isPk = i === peakI && s.value > 0;

                        const bGrad = ctx.createLinearGradient(0, by, 0, pY + pH);
                        bGrad.addColorStop(0, isPk ? pal.semTeal : pal.semBlue);
                        bGrad.addColorStop(1, 'rgba(102, 192, 244, 0.28)');
                        drawRoundedRect(ctx, cx - bw / 2, by, bw, bh, 7);
                        ctx.fillStyle = bGrad;
                        ctx.fill();

                        if (s.value > 0 && (gSeries.length <= 12 || isPk)) {
                            ctx.fillStyle = isPk ? pal.semTeal : pal.textMain;
                            ctx.font = `700 ${Math.min(19, sp(15))}px ${FONT}`;
                            ctx.textAlign = 'center';
                            ctx.fillText(String(s.value), cx, by - 7);
                        }

                        const xf = Math.min(gSeries.length > 12 ? 17 : 21, sp(gSeries.length > 12 ? 14 : 16));
                        ctx.fillStyle = isPk ? pal.textMain : pal.textMuted;
                        ctx.font = `${isPk ? 700 : 600} ${xf}px ${FONT}`;
                        ctx.textAlign = 'center';
                        ctx.fillText(fitCanvasText(ctx, s.label, slotW - 4), cx, pY + pH + Math.round(24 * hs));
                    });
                } else {
                    ctx.fillStyle = pal.textMuted;
                    ctx.font = `600 ${sp(18)}px ${FONT}`;
                    ctx.textAlign = 'center';
                    ctx.fillText(t.noData, PX + CW / 2, pY + pH / 2 + 6);
                }
            }

            y += gamesBlockH + GAP;
        },
        dlcStats: () => {
            if (!shareCfg.showDlc) return;
            drawCardPanel(PX, y, CW, dlcBlockH, 20);

            const dTitle = st.isAll
                ? t.cardDlcBlockYearsTitle
                : t.cardDlcBlockMonthsTitle.replace('{year}', st.period);
            ctx.fillStyle = pal.semDlc;
            ctx.font = `700 ${sp(19)}px ${FONT}`;
            ctx.textAlign = 'left';
            ctx.fillText(fitCanvasText(ctx, dTitle, CW - 52), PX + 26, y + Math.round(38 * hs));

            const loc = currentLang === 'ru' ? 'ru-RU' : 'en-US';
            const dCardGap = 14;
            const dCardW = (CW - 48 - dCardGap * 2) / 3;
            const dCardY = y + Math.round(56 * hs);
            const hasDlcExtras = (st.extrasKeysDlcCount > 0 || st.extrasGiftsDlcCount > 0);
            const dlcBreakSub = hasDlcExtras
                ? t.cardDlcBreakdownSub
                    .replace('{store}', (st.storeDlcCount || 0).toLocaleString(loc))
                    .replace('{keys}', st.extrasKeysDlcCount)
                    .replace('{gifts}', st.extrasGiftsDlcCount)
                : (st.dlcAvg > 0
                    ? (st.isAll ? t.cardKpiAvgYrSub : t.cardKpiAvgMoSub).replace('{avg}', st.dlcAvg)
                    : '');
            const dlcSharePct = st.totalOut > 0 && st.dlcSpend > 0.005
                ? Math.round((st.dlcSpend / st.totalOut) * 100)
                : 0;

            const dMiniCards = [
                {
                    title: t.cardDlcTotalLbl,
                    val: st.dlcCount > 0 ? `${st.dlcCount.toLocaleString(loc)} ${t.pcs}` : '0',
                    color: pal.semDlc,
                    sub: dlcBreakSub
                },
                {
                    title: t.cardDlcSpendLbl,
                    val: st.dlcSpend > 0.005 ? formatCardMoney(st.dlcSpend, st.currency, shareCfg.maskAmounts) : '—',
                    color: pal.textMain,
                    sub: dlcSharePct > 0 ? t.cardShareOfSpend.replace('{pct}', dlcSharePct) : ''
                },
                {
                    title: st.isAll ? t.cardGamesPeakYearLbl : t.cardGamesPeakMonthLbl,
                    val: st.dlcPeakVal > 0 ? `${st.dlcPeakLabel} (${st.dlcPeakVal})` : '—',
                    color: pal.semTeal,
                    sub: ''
                }
            ];

            dMiniCards.forEach((dc, idx) => {
                const dx = PX + 24 + idx * (dCardW + dCardGap);
                drawRowBox(dx, dCardY, dCardW, subKpiH, 12);
                ctx.fillStyle = pal.textMuted;
                ctx.font = `700 ${Math.min(18, sp(14))}px ${FONT}`;
                ctx.textAlign = 'left';
                ctx.fillText(fitCanvasText(ctx, dc.title, dCardW - 28), dx + 14, dCardY + Math.round(subKpiH * 0.30));

                ctx.fillStyle = dc.color;
                drawAutoSizedText(ctx, dc.val, dx + 14, dCardY + Math.round(subKpiH * (dc.sub ? 0.66 : 0.72)), dCardW - 28, sp(26), sp(16), 800, 'left');

                if (dc.sub) {
                    ctx.fillStyle = pal.textDim;
                    ctx.font = `600 ${Math.min(16, sp(13))}px ${FONT}`;
                    ctx.textAlign = 'left';
                    ctx.fillText(fitCanvasText(ctx, dc.sub, dCardW - 28), dx + 14, dCardY + Math.round(subKpiH * 0.90));
                }
            });

            const cTop = dCardY + subKpiH + Math.round(20 * hs);
            if (isHorizChart) {
                if (dlcHorizRows.length > 0 && dlcHorizRows.some(s => s.value > 0 || s.spend > 0.005)) {
                    const maxV = Math.max(1, ...dlcHorizRows.map(s => s.value));
                    let peakI = 0;
                    dlcHorizRows.forEach((s, i) => { if (s.value > dlcHorizRows[peakI].value) peakI = i; });
                    const labelW = measureMaxTextW(dlcHorizRows.map(s => s.label), `800 ${sp(18)}px ${FONT}`, Math.round(48 * Math.max(0.92, fs)), Math.round(88 * Math.max(0.95, fs)), 6);
                    let maxDlcValW = Math.round(64 * Math.max(0.92, fs));
                    dlcHorizRows.forEach(s => {
                        const cntTxt = s.value > 0 ? `${s.value} ${t.pcs}` : '—';
                        ctx.font = `800 ${sp(17)}px ${FONT}`;
                        let w = ctx.measureText(cntTxt).width;
                        if (s.spend > 0.005) {
                            ctx.font = `600 ${Math.min(16, sp(13))}px ${FONT}`;
                            w += 7 + ctx.measureText(`(${formatCardMoney(s.spend, st.currency, shareCfg.maskAmounts)})`).width;
                        }
                        if (w > maxDlcValW) maxDlcValW = w;
                    });
                    const valW = Math.round(Math.min(Math.round(240 * Math.max(0.95, Math.min(1.22, fs))), Math.ceil(maxDlcValW) + 8));
                    const trX = PX + 28 + labelW + 12;
                    const trW = Math.max(200, CW - 56 - labelW - 12 - valW - 16);

                    ctx.textBaseline = 'middle';
                    dlcHorizRows.forEach((s, i) => {
                        const midY = cTop + i * simpleHorizStep + simpleHorizStep / 2;
                        const isPk = i === peakI && s.value > 0;

                        ctx.fillStyle = isPk ? pal.textMain : pal.textMuted;
                        ctx.font = `${isPk ? 800 : 700} ${sp(18)}px ${FONT}`;
                        ctx.textAlign = 'left';
                        ctx.fillText(fitCanvasText(ctx, s.label, labelW), PX + 28, midY + 1);

                        drawRoundedRect(ctx, trX, midY - simpleHorizBarH / 2, trW, simpleHorizBarH, Math.min(8, simpleHorizBarH / 2));
                        ctx.fillStyle = pal.cardBgAlt;
                        ctx.fill();

                        if (s.value > 0) {
                            const bw = Math.max(8, (s.value / maxV) * trW);
                            const dGrad = ctx.createLinearGradient(trX, 0, trX + bw, 0);
                            dGrad.addColorStop(0, 'rgba(232, 121, 249, 0.35)');
                            dGrad.addColorStop(1, isPk ? pal.semTeal : pal.semDlc);
                            drawRoundedRect(ctx, trX, midY - simpleHorizBarH / 2, bw, simpleHorizBarH, Math.min(8, simpleHorizBarH / 2));
                            ctx.fillStyle = dGrad;
                            ctx.fill();
                        }

                        const rightX = PX + CW - 28;
                        const cntTxt = s.value > 0 ? `${s.value} ${t.pcs}` : '—';
                        if (s.spend > 0.005) {
                            const spTxt = `(${formatCardMoney(s.spend, st.currency, shareCfg.maskAmounts)})`;
                            let sFont = Math.min(16, sp(13));
                            let mFont = sp(17);
                            ctx.font = `600 ${sFont}px ${FONT}`;
                            let sW = ctx.measureText(spTxt).width;
                            ctx.font = `${isPk ? 800 : 700} ${mFont}px ${FONT}`;
                            let mW = ctx.measureText(cntTxt).width;
                            while ((mW + sW + 7) > valW && sFont > 10) {
                                sFont -= 1;
                                if (mFont > 13) mFont -= 1;
                                ctx.font = `600 ${sFont}px ${FONT}`;
                                sW = ctx.measureText(spTxt).width;
                                ctx.font = `${isPk ? 800 : 700} ${mFont}px ${FONT}`;
                                mW = ctx.measureText(cntTxt).width;
                            }
                            ctx.textAlign = 'right';
                            ctx.font = `600 ${sFont}px ${FONT}`;
                            ctx.fillStyle = pal.textMuted;
                            ctx.fillText(spTxt, rightX, midY + 1);

                            ctx.font = `${isPk ? 800 : 700} ${mFont}px ${FONT}`;
                            ctx.fillStyle = isPk ? pal.semTeal : pal.semDlc;
                            ctx.fillText(cntTxt, rightX - sW - 7, midY + 1);
                        } else {
                            ctx.fillStyle = isPk ? pal.semTeal : (s.value > 0 ? pal.semDlc : pal.textDim);
                            ctx.font = `${isPk ? 800 : 600} ${sp(17)}px ${FONT}`;
                            ctx.textAlign = 'right';
                            ctx.fillText(fitCanvasText(ctx, cntTxt, valW), rightX, midY + 1);
                        }
                    });
                    ctx.textBaseline = 'alphabetic';
                } else {
                    ctx.fillStyle = pal.textMuted;
                    ctx.font = `600 ${sp(18)}px ${FONT}`;
                    ctx.textAlign = 'center';
                    ctx.fillText(t.noData, PX + CW / 2, cTop + dlcChartBodyH / 2);
                }
            } else {
                const dSeries = st.dlcSeries || [];
                const pX = PX + 30;
                const pY = cTop + 10;
                const pW = CW - 60;
                const pH = dlcChartBodyH - Math.round(46 * hs);

                ctx.strokeStyle = pal.plotGrid;
                ctx.lineWidth = 1;
                for (let g = 0; g <= 2; g++) {
                    const gy = pY + (pH * g) / 2;
                    ctx.beginPath(); ctx.moveTo(pX, gy); ctx.lineTo(pX + pW, gy); ctx.stroke();
                }

                if (dSeries.length > 0 && dSeries.some(s => s.value > 0)) {
                    const maxV = Math.max(1, ...dSeries.map(s => s.value));
                    const slotW = pW / dSeries.length;
                    const bw = Math.min(54, Math.max(14, slotW * 0.62));
                    let peakI = 0;
                    dSeries.forEach((s, i) => { if (s.value > dSeries[peakI].value) peakI = i; });
                    const availH = Math.max(36, pH - Math.round(24 * hs));

                    dSeries.forEach((s, i) => {
                        const cx = pX + slotW * i + slotW / 2;
                        const bh = s.value > 0 ? Math.max(7, (s.value / maxV) * availH) : 2;
                        const by = pY + pH - bh;
                        const isPk = i === peakI && s.value > 0;

                        const dGrad = ctx.createLinearGradient(0, by, 0, pY + pH);
                        dGrad.addColorStop(0, isPk ? pal.semTeal : pal.semDlc);
                        dGrad.addColorStop(1, 'rgba(232, 121, 249, 0.25)');
                        drawRoundedRect(ctx, cx - bw / 2, by, bw, bh, 7);
                        ctx.fillStyle = dGrad;
                        ctx.fill();

                        if (s.value > 0 && (dSeries.length <= 12 || isPk)) {
                            ctx.fillStyle = isPk ? pal.semTeal : pal.semDlc;
                            ctx.font = `700 ${Math.min(19, sp(15))}px ${FONT}`;
                            ctx.textAlign = 'center';
                            ctx.fillText(String(s.value), cx, by - 7);
                        }

                        const xf = Math.min(dSeries.length > 12 ? 17 : 21, sp(dSeries.length > 12 ? 14 : 16));
                        ctx.fillStyle = isPk ? pal.textMain : pal.textMuted;
                        ctx.font = `${isPk ? 700 : 600} ${xf}px ${FONT}`;
                        ctx.textAlign = 'center';
                        ctx.fillText(fitCanvasText(ctx, s.label, slotW - 4), cx, pY + pH + Math.round(24 * hs));
                    });
                } else {
                    ctx.fillStyle = pal.textMuted;
                    ctx.font = `600 ${sp(18)}px ${FONT}`;
                    ctx.textAlign = 'center';
                    ctx.fillText(t.noData, PX + CW / 2, pY + pH / 2 + 6);
                }
            }

            y += dlcBlockH + GAP;
        },
        extras: () => {
            if (!showExtrasBlock) return;
            drawCardPanel(PX, y, CW, extrasBlockH, 20);

            const exTitle = st.isAll
                ? t.cardExtrasBlockYearsTitle
                : t.cardExtrasBlockMonthsTitle.replace('{year}', st.period);
            ctx.fillStyle = pal.semOrange;
            ctx.font = `700 ${sp(19)}px ${FONT}`;
            ctx.textAlign = 'left';
            ctx.fillText(fitCanvasText(ctx, exTitle, CW - 52), PX + 26, y + Math.round(38 * hs));

            const eCardGap = 14;
            const eCardW = (CW - 48 - eCardGap * 2) / 3;
            const eCardY = y + Math.round(56 * hs);
            const loc = currentLang === 'ru' ? 'ru-RU' : 'en-US';
            const totalKG = (st.extrasKeysCount || 0) + (st.extrasReceivedGiftsCount || 0);
            const totalSub = totalKG > 0
                ? t.cardExtrasTotalSub.replace('{n}', totalKG.toLocaleString(loc))
                : '';

            const eMiniCards = [
                {
                    title: t.cardExtrasKeysLbl,
                    val: `${st.extrasKeysCount.toLocaleString(loc)} ${t.pcs}`,
                    color: pal.semOrange,
                    sub: ''
                },
                {
                    title: t.cardExtrasGiftsLbl,
                    val: `${st.extrasReceivedGiftsCount.toLocaleString(loc)} ${t.pcs}`,
                    color: pal.semPurple,
                    sub: ''
                },
                {
                    title: t.cardExtrasPeakLbl,
                    val: st.extrasPeakVal > 0 ? `${st.extrasPeakLabel} (${st.extrasPeakVal})` : '—',
                    color: pal.semTeal,
                    sub: totalSub
                }
            ];

            eMiniCards.forEach((ec, idx) => {
                const exX = PX + 24 + idx * (eCardW + eCardGap);
                drawRowBox(exX, eCardY, eCardW, subKpiH, 12);
                ctx.fillStyle = pal.textMuted;
                ctx.font = `700 ${Math.min(18, sp(14))}px ${FONT}`;
                ctx.textAlign = 'left';
                ctx.fillText(fitCanvasText(ctx, ec.title, eCardW - 28), exX + 14, eCardY + Math.round(subKpiH * 0.30));

                ctx.fillStyle = ec.color;
                drawAutoSizedText(ctx, ec.val, exX + 14, eCardY + Math.round(subKpiH * (ec.sub ? 0.66 : 0.72)), eCardW - 28, sp(26), sp(16), 800, 'left');

                if (ec.sub) {
                    ctx.fillStyle = pal.textDim;
                    ctx.font = `600 ${Math.min(16, sp(13))}px ${FONT}`;
                    ctx.textAlign = 'left';
                    ctx.fillText(fitCanvasText(ctx, ec.sub, eCardW - 28), exX + 14, eCardY + Math.round(subKpiH * 0.90));
                }
            });

            const cTop = eCardY + subKpiH + Math.round(18 * hs);

            // Компактная легенда для параллельных шкал
            const legY = cTop + Math.round(10 * hs);
            const legFont = Math.min(18, sp(14));
            ctx.font = `600 ${legFont}px ${FONT}`;
            ctx.textBaseline = 'middle';
            let lx = PX + 28;
            [
                { label: t.extrasLblKeys, color: pal.semOrange },
                { label: t.extrasLblGifts, color: pal.semPurple }
            ].forEach(li => {
                drawRoundedRect(ctx, lx, legY - 6, 12, 12, 3);
                ctx.fillStyle = li.color;
                ctx.fill();
                lx += 18;
                ctx.fillStyle = pal.textMuted;
                ctx.textAlign = 'left';
                ctx.fillText(li.label, lx, legY + 1);
                lx += ctx.measureText(li.label).width + 22;
            });
            ctx.textBaseline = 'alphabetic';

            const bodyTop = cTop + exLegendH;
            if (isHorizChart) {
                if (exHorizSeries.length > 0 && exHorizSeries.some(s => (s.keys + s.gifts) > 0)) {
                    const maxV = Math.max(1, ...exHorizSeries.map(s => Math.max(s.keys || 0, s.gifts || 0)));
                    const labelW = measureMaxTextW(exHorizSeries.map(s => s.label), `700 ${sp(18)}px ${FONT}`, Math.round(48 * Math.max(0.92, fs)), Math.round(88 * Math.max(0.95, fs)), 6);
                    const valW = measureMaxTextW(
                        exHorizSeries.flatMap(s => [s.keys > 0 ? `🔑 ${s.keys}` : '—', s.gifts > 0 ? `🎁 ${s.gifts}` : '—']),
                        `700 ${Math.min(18, sp(15))}px ${FONT}`,
                        Math.round(54 * Math.max(0.92, fs)),
                        Math.round(110 * Math.max(0.95, Math.min(1.22, fs))),
                        6
                    );
                    const trX = PX + 28 + labelW + 12;
                    const trW = Math.max(220, CW - 56 - labelW - 12 - valW - 16);
                    const barGap = 5;
                    const pairH = exHorizBarH * 2 + barGap;
                    const plotBottom = bodyTop + exHorizSeries.length * exHorizStep - 8;

                    ctx.strokeStyle = pal.plotGrid;
                    ctx.lineWidth = 1;
                    for (let g = 1; g <= 4; g++) {
                        const gx = trX + (trW * g) / 4;
                        ctx.beginPath();
                        ctx.moveTo(gx, bodyTop - 2);
                        ctx.lineTo(gx, plotBottom);
                        ctx.stroke();
                    }

                    ctx.textBaseline = 'middle';
                    exHorizSeries.forEach((s, i) => {
                        const midY = bodyTop + i * exHorizStep + exHorizStep / 2;
                        const bar1Y = midY - pairH / 2;
                        const bar2Y = bar1Y + exHorizBarH + barGap;
                        const kVal = s.keys || 0;
                        const gVal = s.gifts || 0;
                        const sum = kVal + gVal;

                        ctx.fillStyle = sum > 0 ? pal.textMain : pal.textMuted;
                        ctx.font = `700 ${sp(18)}px ${FONT}`;
                        ctx.textAlign = 'left';
                        ctx.fillText(fitCanvasText(ctx, s.label, labelW), PX + 28, midY + 1);

                        // Верхняя шкала — Ключи (Розница)
                        drawRoundedRect(ctx, trX, bar1Y, trW, exHorizBarH, Math.min(7, exHorizBarH / 2));
                        ctx.fillStyle = pal.cardBgAlt;
                        ctx.fill();
                        if (kVal > 0) {
                            const kw = Math.max(8, (kVal / maxV) * trW);
                            drawRoundedRect(ctx, trX, bar1Y, kw, exHorizBarH, Math.min(7, exHorizBarH / 2));
                            ctx.fillStyle = pal.semOrange;
                            ctx.fill();
                        }

                        // Нижняя шкала — Полученные подарки
                        drawRoundedRect(ctx, trX, bar2Y, trW, exHorizBarH, Math.min(7, exHorizBarH / 2));
                        ctx.fillStyle = pal.cardBgAlt;
                        ctx.fill();
                        if (gVal > 0) {
                            const gw = Math.max(8, (gVal / maxV) * trW);
                            drawRoundedRect(ctx, trX, bar2Y, gw, exHorizBarH, Math.min(7, exHorizBarH / 2));
                            ctx.fillStyle = pal.semPurple;
                            ctx.fill();
                        }

                        const vFont = Math.min(18, sp(15));
                        ctx.font = `700 ${vFont}px ${FONT}`;
                        ctx.textAlign = 'right';
                        ctx.fillStyle = kVal > 0 ? pal.semOrange : pal.textDim;
                        ctx.fillText(kVal > 0 ? `🔑 ${kVal}` : '—', PX + CW - 28, bar1Y + exHorizBarH / 2 + 1);

                        ctx.fillStyle = gVal > 0 ? pal.semPurple : pal.textDim;
                        ctx.fillText(gVal > 0 ? `🎁 ${gVal}` : '—', PX + CW - 28, bar2Y + exHorizBarH / 2 + 1);
                    });
                    ctx.textBaseline = 'alphabetic';
                } else {
                    ctx.fillStyle = pal.textMuted;
                    ctx.font = `600 ${sp(18)}px ${FONT}`;
                    ctx.textAlign = 'center';
                    ctx.fillText(t.noData, PX + CW / 2, bodyTop + (extrasChartBodyH - exLegendH) / 2);
                }
            } else {
                const eSeries = st.extrasSeries || [];
                const pX = PX + 30;
                const pY = bodyTop + 10;
                const pW = CW - 60;
                const pH = (extrasChartBodyH - exLegendH) - Math.round(46 * hs);

                ctx.strokeStyle = pal.plotGrid;
                ctx.lineWidth = 1;
                for (let g = 0; g <= 2; g++) {
                    const gy = pY + (pH * g) / 2;
                    ctx.beginPath(); ctx.moveTo(pX, gy); ctx.lineTo(pX + pW, gy); ctx.stroke();
                }

                if (eSeries.length > 0 && eSeries.some(s => (s.keys + s.gifts) > 0)) {
                    const maxV = Math.max(1, ...eSeries.map(s => Math.max(s.keys || 0, s.gifts || 0)));
                    const slotW = pW / eSeries.length;
                    const pairGap = Math.max(2, Math.min(5, slotW * 0.08));
                    const singleW = Math.min(26, Math.max(8, (slotW * 0.72 - pairGap) / 2));
                    const availH = Math.max(36, pH - Math.round(24 * hs));

                    eSeries.forEach((s, i) => {
                        const cx = pX + slotW * i + slotW / 2;
                        const kVal = s.keys || 0;
                        const gVal = s.gifts || 0;

                        const kx = cx - pairGap / 2 - singleW;
                        const kh = kVal > 0 ? Math.max(6, (kVal / maxV) * availH) : 2;
                        const ky = pY + pH - kh;
                        drawRoundedRect(ctx, kx, ky, singleW, kh, 5);
                        ctx.fillStyle = pal.semOrange;
                        ctx.fill();

                        const gx = cx + pairGap / 2;
                        const gh = gVal > 0 ? Math.max(6, (gVal / maxV) * availH) : 2;
                        const gy = pY + pH - gh;
                        drawRoundedRect(ctx, gx, gy, singleW, gh, 5);
                        ctx.fillStyle = pal.semPurple;
                        ctx.fill();

                        if (eSeries.length <= 14) {
                            const valFont = Math.min(16, sp(13));
                            ctx.font = `700 ${valFont}px ${FONT}`;
                            ctx.textAlign = 'center';
                            if (kVal > 0) {
                                ctx.fillStyle = pal.semOrange;
                                ctx.fillText(String(kVal), kx + singleW / 2, ky - 6);
                            }
                            if (gVal > 0) {
                                ctx.fillStyle = pal.semPurple;
                                ctx.fillText(String(gVal), gx + singleW / 2, gy - 6);
                            }
                        }

                        const sum = kVal + gVal;
                        const xf = Math.min(eSeries.length > 12 ? 17 : 21, sp(eSeries.length > 12 ? 14 : 16));
                        ctx.fillStyle = sum > 0 ? pal.textMain : pal.textMuted;
                        ctx.font = `600 ${xf}px ${FONT}`;
                        ctx.textAlign = 'center';
                        ctx.fillText(fitCanvasText(ctx, s.label, slotW - 4), cx, pY + pH + Math.round(24 * hs));
                    });
                } else {
                    ctx.fillStyle = pal.textMuted;
                    ctx.font = `600 ${sp(18)}px ${FONT}`;
                    ctx.textAlign = 'center';
                    ctx.fillText(t.noData, PX + CW / 2, pY + pH / 2 + 6);
                }
            }

            y += extrasBlockH + GAP;
        },
        yearTable: () => {
            if (!showYearTable) return;
            drawCardPanel(PX, y, CW, yearTableH, 20);

            ctx.fillStyle = pal.accentText;
            ctx.font = `700 ${sp(19)}px ${FONT}`;
            ctx.textAlign = 'left';
            ctx.fillText(`${t.cardYearTableTitle} (${st.currency})`, PX + 26, y + Math.round(38 * hs));

            const hasAnyTableExtras = st.yearlyTableRows.some(r => (r.keysCount || 0) > 0 || (r.giftsCount || 0) > 0);
            const colX = hasAnyTableExtras ? {
                year: PX + 22,
                cnt: PX + 244,
                out: PX + 378,
                games: PX + 510,
                dlc: PX + 654,
                gifts: PX + 796,
                market: PX + CW - 22
            } : {
                year: PX + 26,
                cnt: PX + 162,
                out: PX + 314,
                games: PX + 466,
                dlc: PX + 630,
                gifts: PX + 786,
                market: PX + CW - 26
            };

            const hdrY = y + Math.round(74 * hs);
            ctx.fillStyle = pal.textDim;
            ctx.font = `700 ${Math.min(19, sp(14))}px ${FONT}`;
            ctx.textAlign = 'left';
            ctx.fillText(t.cardColYear, colX.year, hdrY);
            ctx.textAlign = 'right';
            ctx.fillText(t.cardColGamesCnt, colX.cnt, hdrY);
            ctx.fillText(t.cardColTotal, colX.out, hdrY);
            ctx.fillText(t.cardColGames, colX.games, hdrY);
            ctx.fillStyle = pal.semDlc;
            ctx.fillText(t.cardColDlc, colX.dlc, hdrY);
            ctx.fillStyle = pal.textDim;
            ctx.fillText(t.cardColGifts, colX.gifts, hdrY);
            ctx.fillText(t.cardColMarket, colX.market, hdrY);

            ctx.fillStyle = pal.plotGrid;
            ctx.fillRect(PX + 22, hdrY + 12, CW - 44, 1.5);

            let ry = y + ytHeadH;
            const cellFontPx = Math.min(22, sp(17));
            ctx.textBaseline = 'middle';
            st.yearlyTableRows.forEach((row, idx) => {
                if (idx % 2 === 0) {
                    drawRoundedRect(ctx, PX + 18, ry + 2, CW - 36, ytRowH - 4, 8);
                    ctx.fillStyle = pal.cardBgAlt;
                    ctx.fill();
                }
                const ty = ry + ytRowH / 2 + 1;
                ctx.font = `700 ${Math.min(23, sp(18))}px ${FONT}`;
                ctx.fillStyle = pal.accentText;
                ctx.textAlign = 'left';
                ctx.fillText(row.year, colX.year, ty);

                const kCnt = row.keysCount || 0;
                const gCnt = row.giftsCount || 0;
                if (kCnt > 0 || gCnt > 0) {
                    const exParts = [];
                    if (kCnt > 0) exParts.push(`🔑${kCnt}`);
                    if (gCnt > 0) exParts.push(`🎁${gCnt}`);
                    const exParen = `(${exParts.join(' ')})`;
                    const mainCntTxt = `~${row.gamesCount}`;
                    const maxCntSlotW = colX.cnt - (colX.year + 62);
                    let pFont = Math.min(15, sp(12));
                    let mFont = cellFontPx;

                    ctx.font = `600 ${pFont}px ${FONT}`;
                    let pW = ctx.measureText(exParen).width;
                    ctx.font = `700 ${mFont}px ${FONT}`;
                    let mW = ctx.measureText(mainCntTxt).width;
                    while ((mW + pW + 5) > maxCntSlotW && pFont > 9) {
                        pFont -= 1;
                        if (mFont > 13) mFont -= 1;
                        ctx.font = `600 ${pFont}px ${FONT}`;
                        pW = ctx.measureText(exParen).width;
                        ctx.font = `700 ${mFont}px ${FONT}`;
                        mW = ctx.measureText(mainCntTxt).width;
                    }

                    ctx.textAlign = 'right';
                    ctx.font = `600 ${pFont}px ${FONT}`;
                    ctx.fillStyle = pal.textMuted;
                    ctx.fillText(exParen, colX.cnt, ty);

                    ctx.font = `700 ${mFont}px ${FONT}`;
                    ctx.fillStyle = pal.semBlue;
                    ctx.fillText(mainCntTxt, colX.cnt - pW - 5, ty);
                } else {
                    ctx.font = `600 ${cellFontPx}px ${FONT}`;
                    ctx.textAlign = 'right';
                    ctx.fillStyle = pal.semBlue;
                    ctx.fillText(`~${row.gamesCount}`, colX.cnt, ty);
                }

                const moneyMaxW = hasAnyTableExtras ? 124 : 144;
                ctx.font = `700 ${cellFontPx}px ${FONT}`;
                ctx.fillStyle = pal.textMain;
                ctx.fillText(fitCanvasText(ctx, formatTableMoney(row.out, shareCfg.maskAmounts), moneyMaxW), colX.out, ty);

                ctx.font = `600 ${cellFontPx}px ${FONT}`;
                ctx.fillStyle = pal.textMuted;
                ctx.fillText(fitCanvasText(ctx, formatTableMoney(row.games, shareCfg.maskAmounts), moneyMaxW), colX.games, ty);

                // Графа DLC: сумма + (кол-во шт.) либо кол-во шт.
                const dlcSlotW = hasAnyTableExtras ? 136 : 154;
                const dSpend = row.dlc || 0;
                const dCnt = row.dlcCount || 0;
                if (dSpend > 0.005) {
                    const dMoneyTxt = formatTableMoney(dSpend, shareCfg.maskAmounts);
                    if (dCnt > 0) {
                        const dParen = `(${dCnt})`;
                        let dpFont = Math.min(15, sp(12));
                        let dmFont = cellFontPx;
                        ctx.font = `600 ${dpFont}px ${FONT}`;
                        let dpW = ctx.measureText(dParen).width;
                        ctx.font = `700 ${dmFont}px ${FONT}`;
                        let dmW = ctx.measureText(dMoneyTxt).width;
                        while ((dmW + dpW + 5) > dlcSlotW && dpFont > 9) {
                            dpFont -= 1;
                            if (dmFont > 13) dmFont -= 1;
                            ctx.font = `600 ${dpFont}px ${FONT}`;
                            dpW = ctx.measureText(dParen).width;
                            ctx.font = `700 ${dmFont}px ${FONT}`;
                            dmW = ctx.measureText(dMoneyTxt).width;
                        }
                        ctx.textAlign = 'right';
                        ctx.font = `600 ${dpFont}px ${FONT}`;
                        ctx.fillStyle = pal.textMuted;
                        ctx.fillText(dParen, colX.dlc, ty);
                        ctx.font = `700 ${dmFont}px ${FONT}`;
                        ctx.fillStyle = pal.semDlc;
                        ctx.fillText(dMoneyTxt, colX.dlc - dpW - 5, ty);
                    } else {
                        ctx.font = `700 ${cellFontPx}px ${FONT}`;
                        ctx.fillStyle = pal.semDlc;
                        ctx.fillText(fitCanvasText(ctx, dMoneyTxt, dlcSlotW), colX.dlc, ty);
                    }
                } else if (dCnt > 0) {
                    ctx.font = `600 ${cellFontPx}px ${FONT}`;
                    ctx.fillStyle = pal.semDlc;
                    ctx.fillText(fitCanvasText(ctx, `${dCnt} ${t.pcs}`, dlcSlotW), colX.dlc, ty);
                } else {
                    ctx.font = `600 ${cellFontPx}px ${FONT}`;
                    ctx.fillStyle = pal.textDim;
                    ctx.fillText('—', colX.dlc, ty);
                }

                ctx.font = `600 ${cellFontPx}px ${FONT}`;
                ctx.fillStyle = pal.semPurple;
                ctx.fillText(fitCanvasText(ctx, formatTableMoney(row.gifts, shareCfg.maskAmounts), moneyMaxW), colX.gifts, ty);

                ctx.fillStyle = pal.semGreen;
                ctx.fillText(fitCanvasText(ctx, formatTableMoney(row.marketIn, shareCfg.maskAmounts), moneyMaxW), colX.market, ty);

                ry += ytRowH;
            });
            ctx.textBaseline = 'alphabetic';

            y += yearTableH + GAP;
        },
        topPurchases: () => {
            if (!shareCfg.showTopPurchases) return;
            drawCardPanel(PX, y, CW, topPurchasesH, 20);

            const isByYear = tpMode === 'by_year' && st.isAll;
            const tpTitle = isByYear
                ? t.cardTopPurchasesByYearTitle.replace('{n}', tpCount)
                : t.cardTopPurchasesOverallTitle.replace('{n}', tpCount);
            ctx.fillStyle = pal.semOrange;
            ctx.font = `700 ${sp(19)}px ${FONT}`;
            ctx.textAlign = 'left';
            ctx.fillText(fitCanvasText(ctx, tpTitle, CW - 52), PX + 26, y + Math.round(38 * hs));

            if (isByYear) {
                if (byYearBlocks.length === 0) {
                    ctx.fillStyle = pal.textMuted;
                    ctx.font = `600 ${sp(20)}px ${FONT}`;
                    ctx.textAlign = 'center';
                    ctx.fillText(t.noData, PX + CW / 2, y + topPurchasesH / 2 + 10);
                } else {
                    let byY = y + secHeadH;
                    byYearBlocks.forEach(yb => {
                        const bx = PX + 22;
                        const bw = CW - 44;

                        ctx.fillStyle = pal.accentText;
                        ctx.font = `800 ${sp(21)}px ${FONT}`;
                        ctx.textAlign = 'left';
                        ctx.fillText(`${yb.year} ${t.yearSuffix}`, bx + 4, byY + Math.round(26 * hs));

                        const yrMeta = yb.gamesSpend > 0
                            ? `${formatCardMoney(yb.gamesSpend, st.currency, shareCfg.maskAmounts)} · ~${yb.gamesCount} ${t.pcs}`
                            : `~${yb.gamesCount} ${t.pcs}`;
                        ctx.fillStyle = pal.textMuted;
                        ctx.font = `600 ${sp(17)}px ${FONT}`;
                        ctx.textAlign = 'right';
                        ctx.fillText(yrMeta, bx + bw - 4, byY + Math.round(25 * hs));

                        ctx.fillStyle = pal.borderStrong;
                        ctx.fillRect(bx + 2, byY + Math.round(35 * hs), bw - 4, 1.5);

                        let itemY = byY + yrSubHeadH + 2;
                        yb.items.forEach((it, idx) => {
                            drawPurchaseRow(bx, itemY, bw, byYearRowH, it, idx, false);
                            itemY += byYearRowH + 8;
                        });

                        byY += yb.blockH + 16;
                    });
                }
            } else {
                if (flatPurchasesShown.length === 0) {
                    ctx.fillStyle = pal.textMuted;
                    ctx.font = `600 ${sp(20)}px ${FONT}`;
                    ctx.textAlign = 'center';
                    ctx.fillText(t.noData, PX + CW / 2, y + topPurchasesH / 2 + 10);
                } else {
                    let ry = y + secHeadH;
                    flatPurchasesShown.forEach((it, idx) => {
                        drawPurchaseRow(PX + 22, ry, CW - 44, overallRowH, it, idx, st.isAll);
                        ry += overallRowH + 10;
                    });
                }
            }

            y += topPurchasesH + GAP;
        },
        topGifts: () => {
            if (!shareCfg.showTopGifts) return;
            drawCardPanel(PX, y, CW, topGiftsH, 20);

            ctx.fillStyle = pal.semPurple;
            ctx.font = `700 ${sp(19)}px ${FONT}`;
            ctx.textAlign = 'left';
            ctx.fillText(fitCanvasText(ctx, t.cardTopGiftsTitle, CW - 52), PX + 26, y + Math.round(38 * hs));

            if (giftsShown.length === 0) {
                ctx.fillStyle = pal.textMuted;
                ctx.font = `600 ${sp(20)}px ${FONT}`;
                ctx.textAlign = 'center';
                ctx.fillText(t.noData, PX + CW / 2, y + topGiftsH / 2 + 10);
            } else {
                const maxGiftAmt = Math.max(1, ...giftsShown.map(r => r.amount || r.count || 1));
                let ry = y + secHeadH;

                giftsShown.forEach((item, idx) => {
                    const rx = PX + 22;
                    const rw = CW - 44;
                    const rowH = giftRowH;
                    const midY = ry + rowH / 2;

                    drawRowBox(rx, ry, rw, rowH, 12);

                    const metric = item.amount > 0 ? item.amount : item.count;
                    const pct = Math.max(0.06, Math.min(1, metric / maxGiftAmt));
                    ctx.save();
                    drawRoundedRect(ctx, rx, ry, rw, rowH, 12);
                    ctx.clip();
                    const fillGrad = ctx.createLinearGradient(rx, ry, rx + rw * pct, ry);
                    fillGrad.addColorStop(0, pal.giftFillA);
                    fillGrad.addColorStop(1, pal.giftFillB);
                    ctx.fillStyle = fillGrad;
                    ctx.fillRect(rx, ry, rw * pct, rowH);
                    ctx.restore();

                    const badgeSize = Math.min(Math.round(36 * hs), rowH - 14);
                    const bX = rx + 14;
                    const bY = midY - badgeSize / 2;
                    const rc = pal.rankColors[idx] || { bg: pal.rankOtherBg, fg: pal.textMuted };
                    drawRoundedRect(ctx, bX, bY, badgeSize, badgeSize, 9);
                    ctx.fillStyle = rc.bg;
                    ctx.fill();

                    ctx.textBaseline = 'middle';
                    ctx.fillStyle = rc.fg;
                    ctx.font = `800 ${sp(18)}px ${FONT}`;
                    ctx.textAlign = 'center';
                    ctx.fillText(String(idx + 1), bX + badgeSize / 2, midY + 1);

                    const amtStr = (item.isApprox && !shareCfg.maskAmounts ? '~' : '') + formatCardMoney(item.amount, st.currency, shareCfg.maskAmounts);
                    ctx.font = `800 ${sp(22)}px ${FONT}`;
                    const amtW = ctx.measureText(amtStr).width;
                    ctx.fillStyle = pal.accentText;
                    ctx.textAlign = 'right';
                    ctx.fillText(amtStr, rx + rw - 18, midY + 1);

                    const extraText = `${item.count} ${t.pcs}`;
                    const extraH = Math.min(rowH - 12, Math.round(28 * hs));
                    ctx.font = `700 ${sp(17)}px ${FONT}`;
                    const extraW = ctx.measureText(extraText).width + 24;
                    const ex = rx + rw - 18 - amtW - 14 - extraW;
                    drawRoundedRect(ctx, ex, midY - extraH / 2, extraW, extraH, extraH / 2);
                    ctx.fillStyle = pal.pillBg;
                    ctx.fill();
                    ctx.fillStyle = pal.textMuted;
                    ctx.textAlign = 'center';
                    ctx.fillText(extraText, ex + extraW / 2, midY + 1);

                    const titleX = bX + badgeSize + 16;
                    const titleMaxW = rw - (titleX - rx) - amtW - extraW - 44;
                    ctx.fillStyle = pal.giftName;
                    ctx.font = `700 ${sp(21)}px ${FONT}`;
                    ctx.textAlign = 'left';
                    ctx.fillText(fitCanvasText(ctx, item.name, Math.max(120, titleMaxW)), titleX, midY + 1);
                    ctx.textBaseline = 'alphabetic';

                    ry += rowH + 10;
                });
            }

            y += topGiftsH + GAP;
        }
    };

    const orderedBlocks = normalizeShareBlockOrder(shareCfg.blockOrder);
    orderedBlocks.forEach(blockId => {
        if (typeof blockRenderers[blockId] === 'function') {
            blockRenderers[blockId]();
        }
    });

    // 11. Нижний колонтитул (версия, дата и опциональная ссылка на сайт)
    const todayStr = new Date().toLocaleDateString(currentLang === 'ru' ? 'ru-RU' : 'en-US');
    const drawPromoFooterLine = (centerX, lineY, maxWidth) => {
        const prefixText = `${t.cardFooterPromoPrefix} `;
        const urlText = SHARE_CARD_SITE_URL;
        let pSize = sp(18);
        const minSize = 13;
        while (pSize > minSize) {
            ctx.font = `600 ${pSize}px ${FONT}`;
            const w1 = ctx.measureText(prefixText).width;
            ctx.font = `700 ${pSize}px ${FONT}`;
            const w2 = ctx.measureText(urlText).width;
            if (w1 + w2 <= maxWidth) break;
            pSize -= 1;
        }
        ctx.font = `600 ${pSize}px ${FONT}`;
        const w1 = ctx.measureText(prefixText).width;
        ctx.font = `700 ${pSize}px ${FONT}`;
        const w2 = ctx.measureText(urlText).width;
        const startX = centerX - (w1 + w2) / 2;

        ctx.textAlign = 'left';
        ctx.fillStyle = pal.textMuted;
        ctx.font = `600 ${pSize}px ${FONT}`;
        ctx.fillText(prefixText, startX, lineY);

        ctx.fillStyle = pal.accentText;
        ctx.font = `700 ${pSize}px ${FONT}`;
        ctx.fillText(urlText, startX + w1, lineY);
    };

    ctx.textBaseline = 'middle';
    if (pal.transparentBg) {
        const fBoxH = Math.round((showPromoFooter ? 92 : 56) * hs);
        drawCardPanel(PX, y, CW, fBoxH, 16);
        const row1Y = showPromoFooter ? (y + Math.round(fBoxH * 0.32)) : (y + fBoxH / 2 + 1);
        const row2Y = y + Math.round(fBoxH * 0.72);

        ctx.fillStyle = pal.textMuted;
        ctx.font = `700 ${sp(showPromoFooter ? 18 : 19)}px ${FONT}`;
        ctx.textAlign = 'left';
        ctx.fillText(`Steam Finance Pro ${APP_VERSION}`, PX + 24, row1Y);

        ctx.fillStyle = pal.textDim;
        ctx.font = `600 ${sp(showPromoFooter ? 17 : 18)}px ${FONT}`;
        ctx.textAlign = 'right';
        ctx.fillText(`${t.cardFooterGenerated}: ${todayStr}`, PX + CW - 24, row1Y);

        if (showPromoFooter) {
            drawPromoFooterLine(PX + CW / 2, row2Y, CW - 48);
        }
    } else {
        const divGrad = ctx.createLinearGradient(PX, y + 4, PX + CW, y + 4);
        divGrad.addColorStop(0, 'rgba(102, 192, 244, 0)');
        divGrad.addColorStop(0.5, pal.borderStrong);
        divGrad.addColorStop(1, 'rgba(102, 192, 244, 0)');
        ctx.fillStyle = divGrad;
        ctx.fillRect(PX, y + 4, CW, 2);

        const row1Y = y + Math.round((showPromoFooter ? 34 : 38) * hs);
        const row2Y = y + Math.round(72 * hs);

        ctx.fillStyle = pal.textMuted;
        ctx.font = `700 ${sp(showPromoFooter ? 18 : 19)}px ${FONT}`;
        ctx.textAlign = 'left';
        ctx.fillText(`Steam Finance Pro ${APP_VERSION}`, PX + 4, row1Y);

        ctx.fillStyle = pal.textDim;
        ctx.font = `600 ${sp(showPromoFooter ? 17 : 18)}px ${FONT}`;
        ctx.textAlign = 'right';
        ctx.fillText(`${t.cardFooterGenerated}: ${todayStr}`, PX + CW - 4, row1Y);

        if (showPromoFooter) {
            drawPromoFooterLine(PX + CW / 2, row2Y, CW - 16);
        }
    }
    ctx.textBaseline = 'alphabetic';
}

function downloadShareCardPng() {
    const canvas = document.getElementById('shareCardCanvas');
    if (!canvas) return;
    const period = document.getElementById('sharePeriodSelect')?.value || 'all';
    const acc = (accountMeta?.account_name || 'steam').replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `steam_finance_card_${acc}_${period}.png`;

    const triggerLink = (url, revoke = false) => {
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        if (revoke) setTimeout(() => URL.revokeObjectURL(url), 1000);
        setShareFeedback(i18n[currentLang].shareDownloadedOk, false);
    };

    if (canvas.toBlob) {
        canvas.toBlob((blob) => {
            if (!blob) {
                triggerLink(canvas.toDataURL('image/png'), false);
                return;
            }
            const url = URL.createObjectURL(blob);
            triggerLink(url, true);
        }, 'image/png');
    } else {
        triggerLink(canvas.toDataURL('image/png'), false);
    }
}

function copyShareCardPng() {
    const canvas = document.getElementById('shareCardCanvas');
    const t = i18n[currentLang];
    if (!canvas || !navigator.clipboard || typeof ClipboardItem === 'undefined') {
        setShareFeedback(t.shareCopyUnsupported, true);
        return;
    }
    canvas.toBlob(async (blob) => {
        if (!blob) {
            setShareFeedback(t.shareCopyUnsupported, true);
            return;
        }
        try {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
            setShareFeedback(t.shareCopiedOk, false);
        } catch (err) {
            console.warn('[Steam Finance Pro] Clipboard image copy failed:', err);
            setShareFeedback(t.shareCopyUnsupported, true);
        }
    }, 'image/png');
}
