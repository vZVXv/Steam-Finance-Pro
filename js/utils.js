// Утилиты форматирования, HTML-экранирования, парсинга валют, дат и сплит-оплат

function getUiScale() {
    const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return Math.max(0.8, rootPx / 16);
}

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

const _entityDecodeEl = document.createElement('textarea');
function decodeEntities(str) {
    if (str === null || str === undefined) return '';
    let s = String(str);
    for (let i = 0; i < 2 && /&(?:#\d+|#x[0-9a-f]+|[a-z]+);/i.test(s); i++) {
        _entityDecodeEl.innerHTML = s;
        if (_entityDecodeEl.value === s) break;
        s = _entityDecodeEl.value;
    }
    return s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function isWalletPaymentName(method) {
    if (!method) return false;
    return /^(кошелёк|кошелек|wallet|счет кошелька|счёт кошелька|steam wallet|прямое пополнение|direct top-up)$/i.test(method.trim());
}

function extractPaymentSplits(item, fallbackCurrency) {
    if (Array.isArray(item.payment_splits) && item.payment_splits.length > 0) {
        return item.payment_splits
            .filter(s => s && s.method)
            .map(s => {
                const method = decodeEntities(s.method);
                return {
                    method,
                    amount: parseAmountValue(s.amount),
                    currency: normalizeCurrency(s.currency || fallbackCurrency),
                    isWallet: typeof s.is_wallet === 'boolean' ? s.is_wallet : isWalletPaymentName(method)
                };
            });
    }

    // Fallback для старых JSON v4.0.x, где сплит-оплата склеена в одну строку payment_method
    const raw = decodeEntities(item.payment_method || '');
    if (!raw) return [];
    const re = /(?:[$€£₽₴₸¥₺]\s*)?(\d(?:[\d\s.,]*\d)?)\s*(руб\.?|pуб\.?|USD|EUR|GBP|RUB|UAH|грн\.?|KZT|JPY|TRY|PLN|zł|BRL|[$€£₽₴₸¥₺])?\s+([^\d+$€£₽₴₸¥₺]+?)(?=(?:\s*\+\s*|\s+)(?:[$€£₽₴₸¥₺]\s*)?\d|$)/gi;
    const splits = [];
    let m;
    while ((m = re.exec(raw)) !== null) {
        const amt = parseAmountValue(m[1]);
        const curr = normalizeCurrency(m[2] || fallbackCurrency);
        const method = decodeEntities(m[3]).replace(/^\+\s*/, '').trim();
        if (amt !== null && method) {
            splits.push({
                method,
                amount: amt,
                currency: curr,
                isWallet: isWalletPaymentName(method)
            });
        }
    }
    return splits.length >= 2 ? splits : [];
}

function safeUrl(url) {
    if (!url || typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return '';
}

function normalizeCurrency(raw) {
    if (!raw) return 'RUB';
    const cleaned = String(raw)
        .replace(/Кредит/gi, '')
        .replace(/Credit/gi, '')
        .trim();
    if (!cleaned) return 'RUB';
    if (/руб\.?|pуб\.?|\bRUB\b|₽/i.test(cleaned)) return 'RUB';
    if (/\bUSD\b|\$/i.test(cleaned)) return 'USD';
    if (/\bEUR\b|€/i.test(cleaned)) return 'EUR';
    if (/\bGBP\b|£/i.test(cleaned)) return 'GBP';
    if (/\bUAH\b|₴|грн/i.test(cleaned)) return 'UAH';
    if (/\bKZT\b|₸/i.test(cleaned)) return 'KZT';
    if (/\bTRY\b|₺/i.test(cleaned)) return 'TRY';
    if (/\bJPY\b|¥/i.test(cleaned)) return 'JPY';
    if (/\bPLN\b|zł/i.test(cleaned)) return 'PLN';
    if (/\bBRL\b|R\$/i.test(cleaned)) return 'BRL';
    return cleaned;
}

function parseAmountValue(val) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number') return Number.isFinite(val) ? val : null;
    let s = String(val).replace(/\u00a0/g, ' ').replace(/\s+/g, '');
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma !== -1 && lastDot !== -1) {
        s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    } else if (lastComma !== -1) {
        const parts = s.split(',');
        s = (parts.length === 2 && parts[1].length <= 2) ? (parts[0] + '.' + parts[1]) : s.replace(/,/g, '');
    }
    const num = parseFloat(s);
    return Number.isFinite(num) ? num : null;
}

function parseSteamDate(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') {
        return { year: '??', monthKey: '00', monthNum: 0, day: 0, sortKey: 0 };
    }
    const s = dateStr.trim();

    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) {
        const y = iso[1], m = parseInt(iso[2], 10), d = parseInt(iso[3], 10);
        const mKey = String(m).padStart(2, '0');
        return { year: y, monthKey: mKey, monthNum: m, day: d, sortKey: parseInt(y, 10) * 10000 + m * 100 + d };
    }

    const yearMatch = s.match(/\b(\d{4})\b/);
    const year = yearMatch ? yearMatch[1] : '??';

    const monthRules = [
        [1, /(?:янв|jan)/i],
        [2, /(?:фев|feb)/i],
        [3, /(?:мар|mar)/i],
        [4, /(?:апр|apr)/i],
        [5, /(?:ма[йя]|may)/i],
        [6, /(?:июн|jun)/i],
        [7, /(?:июл|jul)/i],
        [8, /(?:авг|aug)/i],
        [9, /(?:сен|sep)/i],
        [10, /(?:окт|oct)/i],
        [11, /(?:ноя|nov)/i],
        [12, /(?:дек|dec)/i]
    ];

    let monthNum = 0;
    for (const [num, regex] of monthRules) {
        if (regex.test(s)) {
            monthNum = num;
            break;
        }
    }
    const monthKey = monthNum > 0 ? String(monthNum).padStart(2, '0') : '00';

    const withoutYear = yearMatch ? s.replace(yearMatch[0], '') : s;
    const dayMatch = withoutYear.match(/\b(\d{1,2})\b/);
    const day = dayMatch ? parseInt(dayMatch[1], 10) : 0;
    const yNum = year !== '??' ? parseInt(year, 10) : 0;

    return { year, monthKey, monthNum, day, sortKey: yNum * 10000 + monthNum * 100 + day };
}

function getMonthLabel(monthKey, lang) {
    const map = MONTH_NAMES[lang] || MONTH_NAMES.ru;
    return map[monthKey] || map['00'];
}

const fNum = (num) => {
    const n = Number(num) || 0;
    return n.toLocaleString(currentLang === 'ru' ? 'ru-RU' : 'en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
};

function formatOtherCurrencies(obj, excludeCurr) {
    return Object.entries(obj)
        .filter(([c, v]) => c !== excludeCurr && Math.abs(v) > 0.005)
        .map(([c, v]) => `${fNum(v)} ${c}`)
        .join(' · ');
}
