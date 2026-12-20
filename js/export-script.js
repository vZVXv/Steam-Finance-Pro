// Скрипт для запуска в консоли браузера на https://store.steampowered.com/account/history/
const STEAM_EXPORT_SCRIPT = `(async () => {
    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    // 1. Автоматическая догрузка всей истории покупок Steam
    const loadAllHistory = async () => {
        if (typeof g_historyCursor === 'undefined' || !g_historyCursor) {
            console.log('[Steam Finance Pro] Вся история уже загружена на странице.');
            return;
        }
        let page = 0;
        let retries = 0;
        console.log('[Steam Finance Pro] Автоматическая загрузка истории транзакций...');

        while (window.g_historyCursor) {
            page++;
            const cursor = window.g_historyCursor;
            try {
                let data;
                if (typeof $J !== 'undefined' && $J.ajax) {
                    data = await new Promise((resolve, reject) => {
                        $J.ajax({
                            type: 'POST',
                            url: 'https://store.steampowered.com/account/AjaxLoadMoreHistory/',
                            data: {
                                cursor: cursor,
                                sessionid: typeof g_sessionID !== 'undefined' ? g_sessionID : ''
                            }
                        }).done(resolve).fail((jqXHR, textStatus) => reject(new Error(textStatus || 'AJAX error')));
                    });
                } else {
                    const params = new URLSearchParams();
                    params.append('sessionid', typeof g_sessionID !== 'undefined' ? g_sessionID : '');
                    for (const [k, v] of Object.entries(cursor)) {
                        params.append(\`cursor[\${k}]\`, v);
                    }
                    const resp = await fetch('https://store.steampowered.com/account/AjaxLoadMoreHistory/', {
                        method: 'POST',
                        credentials: 'same-origin',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
                        body: params.toString()
                    });
                    if (!resp.ok) throw new Error('HTTP ' + resp.status);
                    data = await resp.json();
                }

                retries = 0;
                if (data && data.html) {
                    const anchor = document.getElementById('more_history');
                    if (anchor) {
                        anchor.insertAdjacentHTML('beforebegin', data.html);
                    } else {
                        const tbody = document.querySelector('.wallet_history_table tbody');
                        if (tbody) tbody.insertAdjacentHTML('beforeend', data.html);
                    }
                }

                window.g_historyCursor = data && data.cursor ? data.cursor : null;
                const totalLoaded = document.querySelectorAll('tr.wallet_table_row').length;
                console.log(\`[Steam Finance Pro] Порция #\${page} загружена (всего строк: \${totalLoaded})\`);

                if (window.g_historyCursor) {
                    await sleep(350);
                }
            } catch (err) {
                retries++;
                console.warn(\`[Steam Finance Pro] Ошибка на порции #\${page} (попытка \${retries}/3):\`, err);
                if (retries >= 3) {
                    console.warn('[Steam Finance Pro] Останавливаем догрузку, выгружаем собранные данные.');
                    break;
                }
                await sleep(1500 * retries);
            }
        }

        const btn = document.getElementById('load_more_button');
        if (btn && !window.g_historyCursor) btn.style.display = 'none';
    };

    await loadAllHistory();

    // 2. Хелперы: декодирование двойных HTML-сущностей (&amp;), валюты и сплит-оплаты
    const decodeArea = document.createElement('textarea');
    const decodeText = (str) => {
        if (!str) return '';
        let s = String(str);
        for (let i = 0; i < 2 && /&(?:#\\d+|#x[0-9a-f]+|[a-z]+);/i.test(s); i++) {
            decodeArea.innerHTML = s;
            if (decodeArea.value === s) break;
            s = decodeArea.value;
        }
        return s.replace(/\\u00a0/g, ' ').replace(/\\s+/g, ' ').trim();
    };

    const isWalletMethod = (method) => {
        if (!method) return false;
        return /^(кошелёк|кошелек|wallet|счет кошелька|счёт кошелька|steam wallet)$/i.test(method.trim());
    };

    const parseCurrency = (text) => {
        if (!text) return null;
        const clean = decodeText(text);
        if (!clean) return null;

        const numMatch = clean.match(/([+-]?)\\s*[^\\d+-]*([\\d][\\d\\s.,]*\\d|\\d)/);
        if (!numMatch) return null;

        const sign = numMatch[1] === '-' ? '-' : '';
        let rawNum = numMatch[2].replace(/\\s+/g, '');

        const lastComma = rawNum.lastIndexOf(',');
        const lastDot = rawNum.lastIndexOf('.');
        if (lastComma !== -1 && lastDot !== -1) {
            rawNum = lastComma > lastDot
                ? rawNum.replace(/\\./g, '').replace(',', '.')
                : rawNum.replace(/,/g, '');
        } else if (lastComma !== -1) {
            const parts = rawNum.split(',');
            rawNum = (parts.length === 2 && parts[1].length <= 2)
                ? (parts[0] + '.' + parts[1])
                : rawNum.replace(/,/g, '');
        } else if (lastDot !== -1) {
            const parts = rawNum.split('.');
            if (parts.length > 2) rawNum = rawNum.replace(/\\./g, '');
        }

        const amount = parseFloat(sign + rawNum);
        if (Number.isNaN(amount)) return null;

        const numIdx = clean.indexOf(numMatch[2]);
        const prefix = clean.slice(0, numIdx).replace(/[+-]/g, '').trim();
        const suffix = clean.slice(numIdx + numMatch[2].length).trim();
        const combined = (prefix + ' ' + suffix).trim();

        let currency = suffix || prefix || '';
        if (/\\bUSD\\b/i.test(combined) || combined.includes('$')) currency = 'USD';
        else if (/\\bEUR\\b/i.test(combined) || combined.includes('€')) currency = 'EUR';
        else if (/\\bGBP\\b/i.test(combined) || combined.includes('£')) currency = 'GBP';
        else if (/руб\\.?|pуб\\.?|\\bRUB\\b|₽/i.test(combined)) currency = 'RUB';
        else if (/₴|\\bUAH\\b|грн/i.test(combined)) currency = 'UAH';
        else if (/₸|\\bKZT\\b/i.test(combined)) currency = 'KZT';
        else if (/¥|\\bJPY\\b/i.test(combined)) currency = 'JPY';
        else if (/₺|\\bTRY\\b/i.test(combined)) currency = 'TRY';
        else if (/\\bPLN\\b|zł/i.test(combined)) currency = 'PLN';
        else if (/\\bBRL\\b|R\\$/i.test(combined)) currency = 'BRL';

        return { amount, currency };
    };

    const parsePaymentSplit = (rawText) => {
        const clean = decodeText(rawText);
        if (!clean) return null;
        const parsed = parseCurrency(clean);
        if (!parsed) {
            return { method: clean, amount: null, currency: null, is_wallet: isWalletMethod(clean) };
        }
        let method = clean
            .replace(
                /[+-]?\\s*(?:R\\$|zł|[$€£₽₴₸¥₺])?\\s*\\d(?:[\\d\\s.,]*\\d)?(?:\\s*(?:руб\\.?|pуб\\.?|грн\\.?|zł|R\\$|[$€£₽₴₸¥₺]|\\b(?:USD|EUR|GBP|RUB|UAH|KZT|JPY|TRY|PLN|BRL)\\b))?/i,
                ''
            )
            .replace(/\\s+/g, ' ')
            .trim();
        if (!method) method = clean;
        return {
            method,
            amount: parsed.amount,
            currency: parsed.currency,
            is_wallet: isWalletMethod(method)
        };
    };

    const parseJsonAttr = (el, attr) => {
        try {
            const raw = el?.getAttribute(attr);
            return raw ? JSON.parse(raw) : null;
        } catch (e) {
            return null;
        }
    };

    const parsePrevBalance = (td) => {
        const tipHtml = td?.getAttribute('data-tooltip-html');
        if (!tipHtml) return null;
        const doc = new DOMParser().parseFromString(tipHtml, 'text/html');
        const cells = doc.querySelectorAll('tr:first-child td');
        if (cells.length >= 2) return parseCurrency(cells[1].textContent);
        return null;
    };

    // 3. Метаданные профиля
    const appCfgEl = document.getElementById('application_config');
    const cfg = parseJsonAttr(appCfgEl, 'data-config') || {};
    const userInfo = parseJsonAttr(appCfgEl, 'data-userinfo') || {};
    const storeUserCfg = parseJsonAttr(appCfgEl, 'data-store_user_config') || {};
    const avatarLinkEl = document.querySelector('#global_actions .user_avatar');
    const avatarImgEl = avatarLinkEl?.querySelector('img');
    const personaEl = document.getElementById('account_pulldown');
    const walletBalEl = document.getElementById('header_wallet_balance');

    const rows = document.querySelectorAll('tr.wallet_table_row');

    const meta = {
        exported_at: new Date().toISOString(),
        page_timestamp: cfg.PAGE_TIMESTAMP || null,
        language: cfg.LANGUAGE || document.documentElement.lang || null,
        country: cfg.COUNTRY || userInfo.country_code || null,
        steam_id: userInfo.steamid || null,
        account_id: userInfo.accountid || null,
        account_name: userInfo.account_name || null,
        persona_name: decodeText(personaEl?.innerText || '') || null,
        profile_url: avatarLinkEl?.href || null,
        avatar_url: avatarImgEl?.src || null,
        current_wallet_balance: parseCurrency(walletBalEl?.innerText || ''),
        wishlist_count: typeof storeUserCfg.wishlist_item_count === 'number' ? storeUserCfg.wishlist_item_count : null,
        currency_code: storeUserCfg?.accountcart?.cart?.subtotal?.currency_code ?? null,
        total_rows: rows.length
    };

    // 4. Парсинг всех транзакций
    const transactions = Array.from(rows).map(row => {
        const date = decodeText(row.querySelector('.wht_date')?.innerText || '') || null;
        const onclick = row.getAttribute('onclick') || '';
        const transactionLink = onclick.match(/'([^']+)'/)?.[1] || null;
        const transId = transactionLink?.match(/transid=(\\d+)/i)?.[1] || null;
        const appId = transactionLink?.match(/[?&]appid=(\\d+)/i)?.[1] || null;

        const typeCell = row.querySelector('.wht_type');
        const type = decodeText(
            typeCell?.querySelector('div:not(.wth_payment)')?.innerText
            || typeCell?.querySelector('div')?.innerText
            || ''
        ) || null;

        const paymentEl = typeCell?.querySelector('.wth_payment');
        let paymentMethod = null;
        const paymentSplits = [];
        if (paymentEl) {
            const splitDivs = Array.from(paymentEl.children).filter(el => el.tagName === 'DIV');
            if (splitDivs.length > 0) {
                const rawParts = [];
                splitDivs.forEach(div => {
                    const partText = decodeText(div.innerText);
                    if (partText) {
                        rawParts.push(partText);
                        const sp = parsePaymentSplit(partText);
                        if (sp) paymentSplits.push(sp);
                    }
                });
                paymentMethod = rawParts.join(' + ') || null;
            } else {
                paymentMethod = decodeText(paymentEl.innerText) || null;
            }
        }

        const isMarket = Boolean(transactionLink && transactionLink.includes('/market/history'));
        let marketItemsCount = null;
        if (isMarket && type) {
            const mCount = type.match(/(\\d+)/);
            if (mCount) marketItemsCount = parseInt(mCount[1], 10);
        }

        const itemsCell = row.querySelector('.wht_items');
        const items = [];
        const gifts = [];
        const inGameItems = [];
        let isRefund = false;
        let isGiftCard = false;

        if (itemsCell) {
            isRefund = Boolean(itemsCell.querySelector('.wth_item_refunded'));
            let pendingItems = [];

            Array.from(itemsCell.children).forEach(child => {
                if (child.tagName === 'DIV' && !child.classList.contains('wth_payment') && !child.classList.contains('wth_item_refunded')) {
                    const name = decodeText(child.innerText);
                    if (name) {
                        items.push(name);
                        pendingItems.push(name);
                    }
                } else if (child.classList.contains('wth_payment')) {
                    const link = child.querySelector('a[data-miniprofile], a[href*="steamcommunity.com/"]');
                    const hasGiftIcon = Boolean(child.querySelector('img[src*="icon_gift"]'));
                    const rawText = decodeText(child.innerText);
                    const isGiftRow = Boolean(link || hasGiftIcon || /^(подарок отправлен|gift sent to)\\b/i.test(rawText));

                    if (isGiftRow) {
                        const recipientName = link
                            ? decodeText(link.innerText)
                            : rawText.replace(/^(подарок отправлен|gift sent to)\\s*/i, '').trim();
                        if (recipientName) {
                            const attached = pendingItems.length > 0 ? [...pendingItems] : [];
                            pendingItems = [];
                            gifts.push({
                                recipient: recipientName,
                                profile_url: link?.href || null,
                                account_id: link?.getAttribute('data-miniprofile') || null,
                                item: attached.length > 0 ? attached.join(', ') : null,
                                items: attached
                            });
                        }
                    } else if (rawText) {
                        inGameItems.push(rawText);
                    }
                }
            });

            // Подарочные бандлы: один получатель на всю корзину или хвостовые позиции после последнего блока подарка
            if (gifts.length === 1 && items.length > 1) {
                gifts[0].items = [...items];
                gifts[0].item = items.join(', ');
            } else if (gifts.length > 1 && pendingItems.length > 0) {
                const lastGift = gifts[gifts.length - 1];
                lastGift.items = [...(lastGift.items || []), ...pendingItems];
                lastGift.item = lastGift.items.join(', ');
            }

            // Только прямые текстовые узлы (не захватываем текст из .wth_item_refunded на пустых возвратах)
            if (items.length === 0) {
                const directText = decodeText(
                    Array.from(itemsCell.childNodes)
                        .filter(n => n.nodeType === Node.TEXT_NODE)
                        .map(n => n.textContent)
                        .join(' ')
                );
                if (directText) items.push(directText);
            }

            isGiftCard = /подарочн\\w*\\s+карт|digital gift card|gift card/i.test(items.join(' '));
        }

        const basePriceCell = row.querySelector('.wht_base_price');
        let discountPct = null;
        let originalPrice = null;
        let discountedPrice = null;
        let basePrice = null;

        if (basePriceCell) {
            const discBlock = basePriceCell.querySelector('.wht_base_price_discounted');
            if (discBlock) {
                const pctText = discBlock.querySelector('.wht_discount_pct')?.innerText.trim() || '';
                const pctMatch = pctText.match(/(\\d+)/);
                if (pctMatch) discountPct = parseInt(pctMatch[1], 10);
                originalPrice = parseCurrency(discBlock.querySelector('.wht_original_price')?.innerText);
                discountedPrice = parseCurrency(discBlock.querySelector('.wht_discounted_price')?.innerText);
            } else {
                basePrice = parseCurrency(basePriceCell.innerText);
            }
        }

        const tax = parseCurrency(row.querySelector('.wht_tax')?.innerText);
        const shipping = parseCurrency(row.querySelector('.wht_shipping')?.innerText);

        const totalCell = row.querySelector('.wht_total');
        let isCredit = false;
        let total = null;
        if (totalCell) {
            const creditEl = totalCell.querySelector('.wth_payment');
            if (creditEl && /кредит|credit/i.test(creditEl.innerText)) {
                isCredit = true;
            }
            const totalDiv = totalCell.querySelector('div:not(.wth_payment)');
            const totalText = totalDiv
                ? totalDiv.innerText
                : Array.from(totalCell.childNodes)
                    .filter(n => n.nodeType === Node.TEXT_NODE)
                    .map(n => n.textContent)
                    .join(' ');
            total = parseCurrency(totalText);
        }

        const isRefundedPurchase = Boolean(
            itemsCell?.classList.contains('wht_item_refunded')
            || typeCell?.classList.contains('wht_refunded')
            || totalCell?.classList.contains('wht_refunded')
        );

        const walletChangeCell = row.querySelector('.wht_wallet_change');
        const walletBalanceCell = row.querySelector('.wht_wallet_balance');
        const walletChange = parseCurrency(walletChangeCell?.innerText);
        const walletBalance = parseCurrency(walletBalanceCell?.innerText);
        const walletPrevBalance = parsePrevBalance(walletChangeCell) || parsePrevBalance(walletBalanceCell);

        return {
            date,
            trans_id: transId,
            app_id: appId,
            transaction_link: transactionLink,
            type,
            payment_method: paymentMethod,
            payment_splits: paymentSplits,
            is_credit: isCredit,
            is_market: isMarket,
            market_items_count: marketItemsCount,
            is_gift_card: isGiftCard,
            is_refund: isRefund,
            is_refunded_purchase: isRefundedPurchase,
            items,
            in_game_items: inGameItems,
            gifts,
            discount_pct: discountPct,
            original_price: originalPrice,
            discounted_price: discountedPrice,
            base_price: basePrice,
            tax,
            shipping,
            total,
            wallet_change: walletChange,
            wallet_balance: walletBalance,
            wallet_prev_balance: walletPrevBalance
        };
    });

    const payload = {
        format_version: '5.0',
        meta,
        transactions
    };

    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeAcc = (meta.account_name || 'steam').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = \`steam_wallet_history_\${safeAcc}.json\`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    console.log(\`[Steam Finance Pro] Готово! Выгружено транзакций: \${transactions.length}.\`);
    return payload;
})();`;

// Скрипт для запуска в консоли браузера на https://store.steampowered.com/account/licenses/
const STEAM_LICENSES_EXPORT_SCRIPT = `(async () => {
    if (location.hostname !== 'store.steampowered.com') {
        console.error('[Steam Finance Pro] Откройте https://store.steampowered.com/account/licenses/ и запустите скрипт там.');
        return;
    }

    const BASE_URL = 'https://store.steampowered.com/account/licenses/';
    const PAGE_DELAY_MS = 600;
    const MAX_RETRIES = 4;

    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    const cleanText = (s) => String(s || '').replace(/\\u00a0/g, ' ').replace(/\\s+/g, ' ').trim();

    const classifyMethod = (methodRaw) => {
        const m = methodRaw.toLowerCase();
        if (/розница|retail|cd[\\s-]?key|ключ/.test(m)) return 'key';
        if (/подарок|гостев|gift|guest\\s*pass/.test(m)) return 'received_gift';
        if (/магазин\\s*steam|steam\\s*store/.test(m)) return 'store';
        if (/бесплатн|complimentary|free/.test(m)) return 'free';
        return 'other';
    };

    const extractMeta = (doc) => {
        const cfg = doc.getElementById('application_config');
        if (!cfg) return {};
        try {
            const u = JSON.parse(cfg.getAttribute('data-userinfo') || '{}');
            return {
                account_name: u.account_name || null,
                steam_id: u.steamid || null,
                account_id: u.accountid || null,
                country: u.country_code || null
            };
        } catch (e) {
            return {};
        }
    };

    const extractTotalExpected = (doc) => {
        const pagText = cleanText(doc.querySelector('.license_paginator_ctn span')?.textContent || '');
        const m = pagText.match(/(?:из|of)\\s+([\\d\\s,.]+)/i);
        if (!m) return null;
        const n = parseInt(m[1].replace(/[^\\d]/g, ''), 10);
        return Number.isFinite(n) && n > 0 ? n : null;
    };

    const extractRowsFromDoc = (doc) => {
        const rows = doc.querySelectorAll('table.account_table tr');
        const list = [];

        rows.forEach(row => {
            const dateEl = row.querySelector('td.license_date_col');
            const methodEl = row.querySelector('td.license_acquisition_col');
            const tds = row.querySelectorAll('td');
            if (!dateEl || !methodEl || tds.length < 3) return;

            const nameCell = tds[1].cloneNode(true);
            let packageId = null;

            const removeBox = nameCell.querySelector('.free_license_remove_link');
            if (removeBox) {
                const rmHref = removeBox.querySelector('a')?.getAttribute('href') || '';
                const pkgMatch = rmHref.match(/RemoveFreeLicense\\(\\s*(\\d+)/i);
                if (pkgMatch) packageId = parseInt(pkgMatch[1], 10);
                removeBox.remove();
            }

            const date = cleanText(dateEl.textContent);
            const name = cleanText(nameCell.textContent);
            const acquisition = cleanText(methodEl.textContent);
            if (!name) return;

            const item = {
                date,
                name,
                acquisition,
                category: classifyMethod(acquisition)
            };
            if (packageId !== null) item.package_id = packageId;
            list.push(item);
        });

        return list;
    };

    const getNextUrl = (doc, currentUrl) => {
        const nextEl = doc.querySelector('.license_paginator_next');
        const href = nextEl?.getAttribute('href');
        if (!href) return null;
        try {
            return new URL(href, currentUrl).href;
        } catch (e) {
            return null;
        }
    };

    const fetchDocWithRetry = async (url, pageNum) => {
        for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
            try {
                const res = await fetch(url, { credentials: 'same-origin' });
                if (res.status === 429 || res.status >= 500) {
                    const waitMs = 3000 * Math.pow(2, attempt - 1);
                    console.warn(\`[Steam Finance Pro] Страница \${pageNum}: HTTP \${res.status}. Пауза \${waitMs / 1000}с (попытка \${attempt}/\${MAX_RETRIES})...\`);
                    await sleep(waitMs);
                    continue;
                }
                if (!res.ok) throw new Error(\`HTTP \${res.status} \${res.statusText}\`);
                const html = await res.text();
                return new DOMParser().parseFromString(html, 'text/html');
            } catch (err) {
                if (attempt === MAX_RETRIES) throw err;
                const waitMs = 2000 * attempt;
                console.warn(\`[Steam Finance Pro] Страница \${pageNum}: сбой сети (\${err.message}). Повтор через \${waitMs / 1000}с...\`);
                await sleep(waitMs);
            }
        }
        throw new Error(\`Не удалось загрузить страницу \${pageNum}\`);
    };

    console.log('[Steam Finance Pro] Запуск сбора лицензий Steam...');

    const isOnFirstPage = location.pathname.startsWith('/account/licenses') &&
        !location.search.includes('offset=') &&
        !location.search.includes('continuationToken=');

    let currentUrl = isOnFirstPage ? location.href : BASE_URL;
    let doc = isOnFirstPage ? document : await fetchDocWithRetry(BASE_URL, 1);

    const meta = extractMeta(doc);
    const totalExpected = extractTotalExpected(doc);
    const estPages = totalExpected ? Math.ceil(totalExpected / 100) : '?';

    const visitedUrls = new Set([currentUrl]);
    const allLicenses = [];
    let totalRawCount = 0;
    let skippedFreeCount = 0;
    let pageNum = 0;

    while (doc) {
        pageNum++;
        const rows = extractRowsFromDoc(doc);
        totalRawCount += rows.length;
        const paidRows = rows.filter(x => x.category !== 'free');
        skippedFreeCount += (rows.length - paidRows.length);
        allLicenses.push(...paidRows);

        const totalHint = totalExpected ? \` / \${totalExpected}\` : '';
        console.log(\`[Steam Finance Pro] Лицензии [\${pageNum}/\${estPages}]: +\${paidRows.length} (без бесплатных: \${allLicenses.length}, всего просмотрено: \${totalRawCount}\${totalHint})\`);

        const nextUrl = getNextUrl(doc, currentUrl);
        if (!nextUrl || visitedUrls.has(nextUrl)) break;

        visitedUrls.add(nextUrl);
        currentUrl = nextUrl;
        await sleep(PAGE_DELAY_MS);
        doc = await fetchDocWithRetry(currentUrl, pageNum + 1);
    }

    if (allLicenses.length === 0) {
        console.warn('[Steam Finance Pro] Платные лицензии не найдены. Убедитесь, что вы авторизованы на /account/licenses/.');
        return;
    }

    const keys = allLicenses.filter(x => x.category === 'key');
    const receivedGifts = allLicenses.filter(x => x.category === 'received_gift');
    const storeCount = allLicenses.filter(x => x.category === 'store').length;
    const otherCount = allLicenses.length - keys.length - receivedGifts.length - storeCount;

    const payload = {
        format_type: 'steam_extras',
        format_version: '5.0',
        source: 'steam_licenses',
        excludes_free: true,
        exported_at: new Date().toISOString(),
        meta,
        summary: {
            total: allLicenses.length,
            expected_total: totalExpected,
            skipped_free: skippedFreeCount,
            pages_loaded: pageNum,
            keys: keys.length,
            received_gifts: receivedGifts.length,
            store: storeCount,
            other: otherCount
        },
        keys,
        received_gifts: receivedGifts,
        all_licenses: allLicenses
    };

    const safeAcc = (meta.account_name || 'steam').replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = \`steam_licenses_\${safeAcc}.json\`;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    console.log(
        \`[Steam Finance Pro] Готово! Сохранено \${allLicenses.length} лицензий за \${pageNum} стр. (исключено бесплатных: \${skippedFreeCount})\\n\` +
        \`Ключи (Розница): \${keys.length} | Подарки: \${receivedGifts.length} | Магазин: \${storeCount}\` +
        (otherCount ? \` | Прочее: \${otherCount}\` : '')
    );
    return payload;
})();`;
