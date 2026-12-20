// Агрегация и анализ транзакций Steam

const DLC_HEURISTIC_RE = /\b(dlc|ost|soundtrack|season\s+pass|supporter\s+pack|costume\s+pack|paint\s+jobs?\s+pack|weapons?\s+pack|cargo\s+pack|boom\s+pack|skin\s+pack|skins\s+pack|character\s+pack|artbook|starter\s+pack|vanguard\s+pack|prime\s+directives\s+pack|legend\s+pack|upgrade\s+pack|expansion\s+pack|content\s+pack|music\s+pack|voice\s+pack|cosmetic\s+pack|map\s+pack)\b/i;

function isHeuristicDlcName(name) {
    if (!name) return false;
    return DLC_HEURISTIC_RE.test(String(name));
}

function makeEmptyBucket() {
    return { out: {}, games: {}, dlc: {}, inGame: {}, market: {}, gifts: {}, wallet: {}, marketIn: {}, saved: {}, gamesCount: 0, dlcCount: 0 };
}

function processData(data) {
    globalOverall = makeEmptyBucket();
    globalYearly = {};
    giftRecipients = {};
    topPurchasesByYear = {};

    trackRefundCount = 0;
    trackRefundsByCurrency = {};
    trackTopupRUB = 0;
    trackTopupUSD = 0;
    trackTopupOther = {};
    trackTopupCount = 0;
    trackTopupRUBDate = null;
    trackTopupRUBSort = 0;
    trackTopupUSDDate = null;
    trackTopupUSDSort = 0;
    trackUsdConvertedRUB = 0;
    trackUsdConvertedBaseUSD = 0;
    trackMarketItemsCount = 0;
    trackTaxesByCurrency = {};
    trackDirectExternalByCurrency = {};
    discountStats = {
        hasData: false,
        discountedOrders: 0,
        eligibleOrders: 0,
        totalPctSum: 0,
        maxPct: 0,
        maxPctItem: ''
    };

    const refundedTotalByKey = {};
    const refundedItemsByKey = {};
    const refundedFallbacks = [];
    const purchaseInfoByKey = {};

    const getTxKey = (item) => item.trans_id || item.transaction_link || null;
    const getCleanItems = (item, isRefundRow) => {
        const arr = (Array.isArray(item.items) ? item.items : (item.items ? [item.items] : []))
            .map(decodeEntities)
            .filter(Boolean);
        if (isRefundRow && arr.length === 1 && /^(возврат|refund)$/i.test(arr[0])) {
            return [];
        }
        return arr;
    };

    data.forEach(item => {
        const typeStr = decodeEntities(item.type || '').toLowerCase();
        const isRefund = Boolean(item.is_refund) || typeStr === 'возврат' || typeStr.includes('возврат') || typeStr.includes('refund');
        const cleanItems = getCleanItems(item, isRefund);
        const desc = cleanItems.join(', ');
        const key = getTxKey(item);

        if (isRefund) {
            let amt = parseAmountValue(item.total?.amount);
            if (amt === null) amt = parseAmountValue(item.wallet_change?.amount);
            const absAmt = amt !== null ? Math.abs(amt) : 0;

            if (key) {
                refundedTotalByKey[key] = (refundedTotalByKey[key] || 0) + absAmt;
                if (!refundedItemsByKey[key]) {
                    refundedItemsByKey[key] = { names: new Set(), priceByLower: {} };
                }
                cleanItems.forEach(nm => {
                    const low = nm.toLowerCase();
                    refundedItemsByKey[key].names.add(low);
                });
                if (cleanItems.length === 1 && absAmt > 0) {
                    refundedItemsByKey[key].priceByLower[cleanItems[0].toLowerCase()] = absAmt;
                }
            } else if (desc && absAmt > 0) {
                refundedFallbacks.push({ desc, amount: absAmt });
            }
        } else if (key) {
            const hasGifts = Array.isArray(item.gifts) && item.gifts.length > 0;
            const isGiftCard = Boolean(item.is_gift_card) || /подарочн\w*\s+карт|digital gift card|gift card/i.test(desc);
            const isGift = isGiftCard || hasGifts || typeStr.includes('подарка') || typeStr.includes('gift') || desc.toLowerCase().includes('подарок');
            const isInGame = typeStr === 'внутриигровая покупка' || typeStr.includes('in-game');
            const origAmt = parseAmountValue(item.total?.amount);
            const dlcNames = new Set();
            const nonDlcNames = new Set();
            const dlcPriceByLower = {};
            let origAllDlc = false;
            let origDlcCount = 0;
            let origGamesCount = 0;

            if (!isInGame && !isGift) {
                if (Array.isArray(item.line_items) && item.line_items.length > 0) {
                    const validLis = item.line_items.filter(li => li && li.name);
                    validLis.forEach(li => {
                        const nm = decodeEntities(li.name);
                        const low = nm.toLowerCase();
                        const liIsDlc = typeof li.is_dlc === 'boolean' ? li.is_dlc : isHeuristicDlcName(nm);
                        const liAmt = parseAmountValue(li.amount);
                        if (liIsDlc) {
                            dlcNames.add(low);
                            origDlcCount++;
                            if (liAmt !== null) dlcPriceByLower[low] = Math.abs(liAmt);
                        } else {
                            nonDlcNames.add(low);
                            origGamesCount++;
                        }
                    });
                    origAllDlc = validLis.length > 0 && origGamesCount === 0 && origDlcCount > 0;
                } else if (typeof item.is_dlc === 'boolean') {
                    origAllDlc = item.is_dlc;
                    const qty = Math.max(1, cleanItems.length);
                    if (item.is_dlc) {
                        origDlcCount = qty;
                        cleanItems.forEach(nm => dlcNames.add(nm.toLowerCase()));
                    } else {
                        origGamesCount = qty;
                        cleanItems.forEach(nm => nonDlcNames.add(nm.toLowerCase()));
                    }
                } else {
                    cleanItems.forEach(nm => {
                        const low = nm.toLowerCase();
                        if (isHeuristicDlcName(nm)) {
                            dlcNames.add(low);
                            origDlcCount++;
                        } else {
                            nonDlcNames.add(low);
                            origGamesCount++;
                        }
                    });
                    origAllDlc = cleanItems.length > 0 && origGamesCount === 0 && origDlcCount > 0;
                }
            }

            purchaseInfoByKey[key] = {
                category: isInGame ? 'inGame' : (isGift ? 'gifts' : 'games'),
                items: cleanItems,
                amount: origAmt !== null ? Math.abs(origAmt) : 0,
                isDlc: typeof item.is_dlc === 'boolean' ? item.is_dlc : (origAllDlc ? true : null),
                allDlc: origAllDlc,
                dlcNames,
                nonDlcNames,
                dlcPriceByLower,
                dlcCount: origDlcCount,
                gamesCount: origGamesCount,
                isMarkedFullRefund: Boolean(item.is_refunded_purchase),
                isFullRefund: Boolean(item.is_refunded_purchase)
            };
        }
    });

    Object.keys(purchaseInfoByKey).forEach(key => {
        const info = purchaseInfoByKey[key];
        const refundedAmt = refundedTotalByKey[key] || 0;
        if (!info.isFullRefund && info.amount > 0 && refundedAmt >= info.amount - 0.01) {
            info.isFullRefund = true;
        }
    });

    // Извлечение курса конвертации USD -> RUB по соседним строкам
    const conversionInfoByIndex = {};
    for (let i = 0; i < data.length; i++) {
        const row = data[i];
        const typeLower = decodeEntities(row.type || '').toLowerCase();
        const desc = getCleanItems(row, false).join(', ');
        const isConversion = typeLower.includes('конвертация') || typeLower.includes('conversion') || /перевод валюты|currency conversion/i.test(desc);
        if (!isConversion) continue;

        const newBal = parseAmountValue(row.wallet_balance?.amount);
        const convCurr = normalizeCurrency(row.wallet_balance?.currency);
        if (newBal === null || convCurr !== 'RUB') continue;

        const nextRow = data[i + 1];
        if (!nextRow) continue;
        const nextDesc = getCleanItems(nextRow, false).join(', ');
        const nextPay = decodeEntities(nextRow.payment_method || '').toLowerCase();
        const nextTotal = parseAmountValue(nextRow.total?.amount);
        const nextCurr = normalizeCurrency(nextRow.total?.currency);

        const isUsdTopup = nextCurr === 'USD' && nextTotal !== null && nextTotal > 0 && (
            nextPay.includes('прямое пополнение')
            || nextPay.includes('direct top-up')
            || /на кошелёк переведено|wallet credit/i.test(nextDesc)
        );
        if (!isUsdTopup) continue;

        let prevBal = null;
        for (let k = i + 2; k < data.length; k++) {
            const wb = parseAmountValue(data[k].wallet_balance?.amount);
            const wc = normalizeCurrency(data[k].wallet_balance?.currency);
            if (wb !== null && wc === 'RUB') {
                prevBal = wb;
                break;
            }
        }
        if (prevBal === null) prevBal = 0;

        const creditedRub = newBal - prevBal;
        if (creditedRub > 0) {
            const rate = creditedRub / Math.abs(nextTotal);
            if (rate > 10 && rate < 500) {
                conversionInfoByIndex[i] = { creditedRub, usdAmount: Math.abs(nextTotal), rate };
                trackUsdConvertedRUB += creditedRub;
                trackUsdConvertedBaseUSD += Math.abs(nextTotal);
            }
        }
    }



    data.forEach((item, index) => {
        const typeStr = decodeEntities(item.type || '').toLowerCase();
        const isRefund = Boolean(item.is_refund) || typeStr === 'возврат' || typeStr.includes('возврат') || typeStr.includes('refund');
        const itemsArray = getCleanItems(item, isRefund);
        const desc = itemsArray.join(', ');
        const originalPayMethod = decodeEntities(item.payment_method || '');
        const payMethod = originalPayMethod.toLowerCase();
        const parsedDate = parseSteamDate(item.date);
        const txKey = getTxKey(item);
        const linkedOrig = txKey ? purchaseInfoByKey[txKey] : null;

        const isTopupText = /на кошелёк переведено|wallet credit|пополнение кошелька/i.test(desc);
        const isConversion = typeStr.includes('конвертация') || typeStr.includes('conversion') || /перевод валюты|currency conversion/i.test(desc);
        const isTechnical = isTopupText || isConversion;

        let itemsCount = 0;
        if (itemsArray.length === 0) {
            itemsCount = 1;
        } else {
            itemsArray.forEach(itemName => {
                if (!isHeuristicDlcName(itemName)) {
                    itemsCount++;
                }
            });
        }

        if (isTopupText) {
            trackTopupCount++;
            let topupVal = parseAmountValue(item.total?.amount);
            let topupCurr = item.total?.currency ? normalizeCurrency(item.total.currency) : null;

            if (topupVal === null || !topupCurr) {
                const match = desc.match(/(?:На кошелёк переведено|Wallet credit)\s*(?:\$|€|£)?\s*([\d\s.,]+)\s*([^\s]+)/i);
                if (match) {
                    topupVal = parseAmountValue(match[1]);
                    topupCurr = normalizeCurrency(match[2] || (desc.includes('$') ? 'USD' : 'RUB'));
                }
            }

            if (topupVal !== null && topupVal > 0 && topupCurr) {
                if (topupCurr === 'USD') {
                    trackTopupUSD += topupVal;
                    if (!trackTopupUSDDate || parsedDate.sortKey > trackTopupUSDSort) {
                        trackTopupUSDDate = item.date;
                        trackTopupUSDSort = parsedDate.sortKey;
                    }
                } else if (topupCurr === 'RUB') {
                    trackTopupRUB += topupVal;
                    if (!trackTopupRUBDate || parsedDate.sortKey > trackTopupRUBSort) {
                        trackTopupRUBDate = item.date;
                        trackTopupRUBSort = parsedDate.sortKey;
                    }
                } else {
                    trackTopupOther[topupCurr] = (trackTopupOther[topupCurr] || 0) + topupVal;
                }
            }
        }

        if (isRefund) {
            trackRefundCount++;
            let rAmt = parseAmountValue(item.total?.amount);
            let rCurr = normalizeCurrency(item.total?.currency);
            if (rAmt === null) {
                rAmt = parseAmountValue(item.wallet_change?.amount);
                rCurr = normalizeCurrency(item.wallet_change?.currency);
            }
            if (rAmt !== null) {
                trackRefundsByCurrency[rCurr] = (trackRefundsByCurrency[rCurr] || 0) + Math.abs(rAmt);
            }
        }

        const taxAmt = parseAmountValue(item.tax?.amount);
        if (taxAmt !== null && taxAmt > 0 && !isRefund) {
            const taxCurr = normalizeCurrency(item.tax?.currency);
            trackTaxesByCurrency[taxCurr] = (trackTaxesByCurrency[taxCurr] || 0) + taxAmt;
        }

        const rawTotalAmt = parseAmountValue(item.total?.amount);
        const amount = rawTotalAmt !== null ? Math.abs(rawTotalAmt) : 0;
        const currency = normalizeCurrency(item.total?.currency || item.wallet_change?.currency || item.wallet_balance?.currency);

        let isIncome = Boolean(item.is_credit)
            || /кредит|credit/i.test(item.total?.currency || '');
        const walletChangeAmt = parseAmountValue(item.wallet_change?.amount);
        if (walletChangeAmt !== null && walletChangeAmt > 0) {
            isIncome = true;
        }

        const isMarket = Boolean(item.is_market)
            || (item.transaction_link && item.transaction_link.includes('/market/history'))
            || typeStr.includes('продажа')
            || typeStr.includes('sale')
            || desc.includes('Торговая площадка')
            || desc.includes('Community Market');

        if (isMarket) {
            if (typeof item.market_items_count === 'number' && item.market_items_count > 0) {
                trackMarketItemsCount += item.market_items_count;
            } else if (typeStr) {
                const mMatch = typeStr.match(/^(\d+)\s*(?:предм|item)/i);
                if (mMatch) trackMarketItemsCount += parseInt(mMatch[1], 10);
            }
        }

        const isGiftCard = Boolean(item.is_gift_card)
            || /подарочн\w*\s+карт|digital gift card|gift card/i.test(desc);

        let parsedGifts = [];
        if (Array.isArray(item.gifts) && item.gifts.length > 0) {
            parsedGifts = item.gifts
                .filter(g => g && g.recipient)
                .map(g => {
                    const giftItems = Array.isArray(g.items) && g.items.length > 0
                        ? g.items.map(decodeEntities).filter(Boolean)
                        : (g.item ? [decodeEntities(g.item)].filter(Boolean) : []);
                    return {
                        recipient: decodeEntities(g.recipient),
                        profile_url: g.profile_url || null,
                        account_id: g.account_id ? String(g.account_id) : null,
                        item: giftItems.join(', ') || null,
                        items: giftItems
                    };
                });
            if (parsedGifts.length === 1 && itemsArray.length > 1 && parsedGifts[0].items.length < itemsArray.length) {
                parsedGifts[0].items = [...itemsArray];
                parsedGifts[0].item = itemsArray.join(', ');
            }
        } else if (payMethod.startsWith('подарок отправлен ') || payMethod.startsWith('gift sent to ')) {
            const rName = originalPayMethod
                .replace(/^подарок отправлен /i, '')
                .replace(/^gift sent to /i, '')
                .trim();
            if (rName) {
                parsedGifts.push({
                    recipient: rName,
                    profile_url: null,
                    account_id: null,
                    item: desc || null,
                    items: [...itemsArray]
                });
            }
        }

        const isGift = isGiftCard
            || parsedGifts.length > 0
            || typeStr.includes('подарка')
            || typeStr.includes('gift')
            || desc.includes('Подарок')
            || desc.includes('Gift');

        const isInGame = typeStr === 'внутриигровая покупка' || typeStr.includes('in-game');

        let isRefundedPurchase = Boolean(item.is_refunded_purchase);
        let isPartiallyRefunded = false;
        if (!isRefund && !isTechnical && !isIncome) {
            if (!isRefundedPurchase && txKey && (refundedTotalByKey[txKey] || 0) > 0) {
                if (rawTotalAmt !== null && amount > 0 && refundedTotalByKey[txKey] >= amount - 0.01) {
                    isRefundedPurchase = true;
                } else {
                    isPartiallyRefunded = true;
                }
            } else if (!isRefundedPurchase && !txKey && amount > 0) {
                const fIdx = refundedFallbacks.findIndex(f => f.desc === desc && Math.abs(f.amount - amount) < 0.01);
                if (fIdx !== -1) {
                    isRefundedPurchase = true;
                    refundedFallbacks.splice(fIdx, 1);
                }
            }
        }

        const appId = item.app_id || (item.transaction_link?.match(/[?&]appid=(\d+)/i)?.[1] || null);
        let inGameItems = Array.isArray(item.in_game_items)
            ? item.in_game_items.map(decodeEntities).filter(Boolean)
            : [];
        if (isInGame && inGameItems.length === 0 && originalPayMethod && !isWalletPaymentName(originalPayMethod)) {
            inGameItems = [originalPayMethod];
        }

        const paymentSplits = extractPaymentSplits(item, currency);
        let externalSplits = [];
        let externalPayMethod = null;

        if (paymentSplits.length > 0) {
            const extSplits = paymentSplits.filter(s => !s.isWallet && (s.amount === null || s.amount > 0));
            if (extSplits.length > 0 && !isTechnical) {
                externalSplits = extSplits;
                externalPayMethod = extSplits.map(s => s.method).join(' + ');
                if (!isRefund && !isIncome && !isRefundedPurchase) {
                    extSplits.forEach(s => {
                        if (s.amount !== null && s.amount > 0) {
                            trackDirectExternalByCurrency[s.currency] = (trackDirectExternalByCurrency[s.currency] || 0) + s.amount;
                        }
                    });
                } else if (isRefund && linkedOrig && !linkedOrig.isFullRefund && rawTotalAmt !== null && amount > 0) {
                    const extRefund = Math.max(0, amount - Math.max(0, walletChangeAmt || 0));
                    if (extRefund > 0.005) {
                        trackDirectExternalByCurrency[currency] = Math.max(0, (trackDirectExternalByCurrency[currency] || 0) - extRefund);
                    }
                }
            }
        } else {
            const isWalletPay = !originalPayMethod
                || isWalletPaymentName(originalPayMethod)
                || payMethod.startsWith('подарок отправлен')
                || payMethod.startsWith('gift sent to');
            externalPayMethod = (!isWalletPay && !isTechnical && !(isInGame && inGameItems.includes(originalPayMethod)))
                ? originalPayMethod
                : null;
            if (externalPayMethod && !isRefund && !isIncome && !isRefundedPurchase && rawTotalAmt !== null && amount > 0) {
                trackDirectExternalByCurrency[currency] = (trackDirectExternalByCurrency[currency] || 0) + amount;
            } else if (externalPayMethod && isRefund && linkedOrig && !linkedOrig.isFullRefund && rawTotalAmt !== null && amount > 0) {
                const extRefund = Math.max(0, amount - Math.max(0, walletChangeAmt || 0));
                if (extRefund > 0.005) {
                    trackDirectExternalByCurrency[currency] = Math.max(0, (trackDirectExternalByCurrency[currency] || 0) - extRefund);
                }
            }
        }

        let discountPct = typeof item.discount_pct === 'number' ? item.discount_pct : null;
        const origPriceAmt = parseAmountValue(item.original_price?.amount);
        const discPriceAmt = parseAmountValue(item.discounted_price?.amount);
        let savedAmount = 0;

        if (!isTechnical && !isRefund && !isIncome && !isRefundedPurchase && !isMarket && !isGiftCard) {
            if (origPriceAmt !== null && amount > 0 && origPriceAmt > amount) {
                savedAmount = origPriceAmt - amount;
                if (discountPct === null) {
                    discountPct = Math.round((savedAmount / origPriceAmt) * 100);
                }
            }
            if (item.original_price !== undefined || item.base_price !== undefined || item.discount_pct !== undefined) {
                if (!isInGame) {
                    discountStats.hasData = true;
                    discountStats.eligibleOrders++;
                    if (savedAmount > 0 && discountPct > 0) {
                        discountStats.discountedOrders++;
                        discountStats.totalPctSum += discountPct;
                        if (discountPct > discountStats.maxPct) {
                            discountStats.maxPct = discountPct;
                            discountStats.maxPctItem = desc;
                        }
                    }
                }
            }
        }

        // Точные цены позиций и статус DLC (вручную или из HelpWithTransaction / HelpWithMyPurchase)
        const refInfoForTx = txKey ? refundedItemsByKey[txKey] : null;
        const parsedLineItems = Array.isArray(item.line_items)
            ? item.line_items
                .filter(li => li && li.name)
                .map(li => {
                    const liName = decodeEntities(li.name);
                    const liAmt = parseAmountValue(li.amount);
                    const liCurr = normalizeCurrency(li.currency || currency);
                    const liRef = Boolean(li.refunded) || Boolean(refInfoForTx && refInfoForTx.names.has(liName.toLowerCase()));
                    const dlcConfirmed = typeof li.is_dlc === 'boolean';
                    const isDlc = dlcConfirmed ? li.is_dlc : isHeuristicDlcName(liName);
                    return {
                        name: liName,
                        amount: liAmt !== null ? Math.abs(liAmt) : null,
                        currency: liCurr,
                        refunded: liRef,
                        bundle: li.bundle ? decodeEntities(li.bundle) : null,
                        line_item_id: li.line_item_id ? String(li.line_item_id) : null,
                        is_dlc: dlcConfirmed ? li.is_dlc : null,
                        isDlc,
                        dlcConfirmed,
                        appid: li.appid ? String(li.appid) : null,
                        parent_appid: li.parent_appid ? String(li.parent_appid) : null
                    };
                })
            : [];
        const hasExactLineItems = parsedLineItems.length > 0 && parsedLineItems.some(li => li.amount !== null);
        const isMultiItemCart = !isTechnical && !isRefund && !isIncome && !isMarket && itemsArray.length > 1;
        const isStoreGamePurchase = !isTechnical && !isRefund && !isIncome && !isMarket && !isGift && !isInGame;

        let isDlcTx = false;
        let hasDlcItems = false;
        let dlcConfirmed = false;
        let dlcCountInTx = 0;
        let dlcSpendInTx = 0;
        let dlcGrossCountInTx = 0;
        let dlcGrossSpendInTx = 0;
        let gamesGrossSpendInTx = 0;
        let refundGamesCount = 0;
        let refundDlcCount = 0;
        let refundGamesAmt = 0;
        let refundDlcAmt = 0;
        let isDlcRefund = false;

        if (isStoreGamePurchase) {
            if (parsedLineItems.length > 0) {
                let allConfirmed = true;
                parsedLineItems.forEach(li => {
                    if (!li.dlcConfirmed) allConfirmed = false;
                    if (li.isDlc) {
                        hasDlcItems = true;
                        dlcGrossCountInTx++;
                        const liGross = li.amount !== null ? li.amount : (parsedLineItems.length === 1 && rawTotalAmt !== null ? amount : 0);
                        dlcGrossSpendInTx += liGross;
                    }
                    if (!li.refunded && li.isDlc) {
                        dlcCountInTx++;
                        if (li.amount !== null) dlcSpendInTx += li.amount;
                        else if (parsedLineItems.length === 1 && rawTotalAmt !== null) dlcSpendInTx += amount;
                    }
                });
                itemsCount = parsedLineItems.filter(li => !li.isDlc).length;
                isDlcTx = parsedLineItems.every(li => li.isDlc);
                dlcConfirmed = Boolean(item.dlc_checked) || allConfirmed;
                if (rawTotalAmt !== null) {
                    dlcGrossSpendInTx = Math.min(amount, dlcGrossSpendInTx);
                    gamesGrossSpendInTx = Math.max(0, amount - dlcGrossSpendInTx);
                }
                if (isRefundedPurchase) {
                    dlcCountInTx = 0;
                    dlcSpendInTx = 0;
                }
            } else if (typeof item.is_dlc === 'boolean') {
                dlcConfirmed = true;
                isDlcTx = item.is_dlc;
                hasDlcItems = item.is_dlc;
                const qty = Math.max(1, itemsArray.length);
                if (isDlcTx) {
                    itemsCount = 0;
                    dlcGrossCountInTx = qty;
                    if (rawTotalAmt !== null) {
                        dlcGrossSpendInTx = amount;
                        gamesGrossSpendInTx = 0;
                    }
                    if (!isRefundedPurchase) {
                        dlcCountInTx = qty;
                        if (rawTotalAmt !== null) dlcSpendInTx = amount;
                    }
                } else {
                    itemsCount = qty;
                    if (rawTotalAmt !== null) gamesGrossSpendInTx = amount;
                }
            } else {
                dlcConfirmed = Boolean(item.dlc_checked);
                let hGames = 0;
                let hDlc = 0;
                itemsArray.forEach(nm => {
                    if (isHeuristicDlcName(nm)) hDlc++;
                    else hGames++;
                });
                itemsCount = itemsArray.length === 0 ? 1 : hGames;
                hasDlcItems = hDlc > 0;
                isDlcTx = itemsArray.length > 0 && hGames === 0 && hDlc > 0;
                dlcGrossCountInTx = hDlc;
                if (rawTotalAmt !== null) {
                    if (isDlcTx) {
                        dlcGrossSpendInTx = amount;
                        gamesGrossSpendInTx = 0;
                    } else {
                        dlcGrossSpendInTx = 0;
                        gamesGrossSpendInTx = amount;
                    }
                }
                if (!isRefundedPurchase && hDlc > 0) {
                    dlcCountInTx = hDlc;
                    if (isDlcTx && rawTotalAmt !== null) dlcSpendInTx = amount;
                }
            }
        } else if (isRefund) {
            const origIsGamesCat = linkedOrig
                ? linkedOrig.category === 'games'
                : (!isInGame && !isGift && !isMarket);
            if (origIsGamesCat) {
                if (linkedOrig?.allDlc) {
                    refundDlcCount = itemsArray.length > 0 ? itemsArray.length : Math.max(1, linkedOrig.dlcCount || 1);
                    refundGamesCount = 0;
                    refundDlcAmt = rawTotalAmt !== null ? amount : 0;
                    refundGamesAmt = 0;
                    isDlcRefund = true;
                } else if (itemsArray.length > 0) {
                    let knownDlcSum = 0;
                    let allDlcPriced = true;
                    itemsArray.forEach(nm => {
                        const low = nm.toLowerCase();
                        let nmIsDlc;
                        if (linkedOrig?.dlcNames?.has(low)) nmIsDlc = true;
                        else if (linkedOrig?.nonDlcNames?.has(low)) nmIsDlc = false;
                        else nmIsDlc = isHeuristicDlcName(nm);
                        if (nmIsDlc) {
                            refundDlcCount++;
                            if (linkedOrig?.dlcPriceByLower && linkedOrig.dlcPriceByLower[low] !== undefined) {
                                knownDlcSum += linkedOrig.dlcPriceByLower[low];
                            } else {
                                allDlcPriced = false;
                            }
                        } else {
                            refundGamesCount++;
                        }
                    });
                    isDlcRefund = refundDlcCount > 0 && refundGamesCount === 0;
                    if (rawTotalAmt !== null) {
                        if (refundDlcCount > 0 && refundGamesCount === 0) {
                            refundDlcAmt = amount;
                            refundGamesAmt = 0;
                        } else if (refundDlcCount === 0) {
                            refundDlcAmt = 0;
                            refundGamesAmt = amount;
                        } else if (allDlcPriced && knownDlcSum > 0) {
                            refundDlcAmt = Math.min(amount, knownDlcSum);
                            refundGamesAmt = Math.max(0, amount - refundDlcAmt);
                        } else {
                            refundDlcAmt = 0;
                            refundGamesAmt = amount;
                        }
                    }
                } else {
                    refundGamesCount = 1;
                    refundGamesAmt = rawTotalAmt !== null ? amount : 0;
                }
                itemsCount = refundGamesCount;
            }
        }

        const addGiftStats = (sign) => {
            const uniqueRecipients = new Map();
            parsedGifts.forEach(g => {
                const rKey = g.account_id ? ('id:' + g.account_id) : ('name:' + g.recipient.toLowerCase());
                const gItems = (Array.isArray(g.items) && g.items.length > 0) ? g.items : [];
                const itemCnt = gItems.length > 0 ? gItems.length : 1;
                if (!uniqueRecipients.has(rKey)) {
                    uniqueRecipients.set(rKey, { ...g, countInTx: itemCnt, allItems: [...gItems] });
                } else {
                    const prev = uniqueRecipients.get(rKey);
                    prev.countInTx += itemCnt;
                    prev.allItems.push(...gItems);
                }
            });

            const recipientCount = uniqueRecipients.size;
            const splitAmount = (rawTotalAmt !== null && recipientCount > 0) ? (amount / recipientCount) : 0;

            // Если есть точные цены line_items для многополучательной корзины подарков
            let exactGiftAmountsByKey = null;
            if (recipientCount > 1 && hasExactLineItems) {
                const usedIdx = new Set();
                const exactMap = new Map();
                let allMatched = true;
                uniqueRecipients.forEach((info, rKey) => {
                    let sum = 0;
                    if (!info.allItems || info.allItems.length === 0) {
                        allMatched = false;
                        return;
                    }
                    info.allItems.forEach(itemName => {
                        const low = itemName.toLowerCase();
                        const foundIdx = parsedLineItems.findIndex((li, idx) => !usedIdx.has(idx) && li.amount !== null && li.name.toLowerCase() === low);
                        if (foundIdx !== -1) {
                            usedIdx.add(foundIdx);
                            if (!parsedLineItems[foundIdx].refunded) {
                                sum += parsedLineItems[foundIdx].amount;
                            }
                        } else {
                            allMatched = false;
                        }
                    });
                    exactMap.set(rKey, sum);
                });
                if (allMatched) exactGiftAmountsByKey = exactMap;
            }

            uniqueRecipients.forEach((info, rKey) => {
                if (!giftRecipients[rKey]) {
                    giftRecipients[rKey] = {
                        key: rKey,
                        name: info.recipient,
                        profileUrl: info.profile_url || null,
                        accountId: info.account_id || null,
                        count: 0,
                        amounts: {},
                        isApprox: false
                    };
                }
                const entry = giftRecipients[rKey];
                if (!entry.profileUrl && info.profile_url) entry.profileUrl = info.profile_url;
                entry.count += sign * info.countInTx;
                const recAmt = exactGiftAmountsByKey ? exactGiftAmountsByKey.get(rKey) : splitAmount;
                if (recAmt > 0) {
                    entry.amounts[currency] = (entry.amounts[currency] || 0) + sign * recAmt;
                    if (recipientCount > 1 && !exactGiftAmountsByKey) entry.isApprox = true;
                }
            });
        };

        if (parsedGifts.length > 0) {
            if (!isRefund && !isRefundedPurchase) {
                addGiftStats(1);
            } else if (isRefund && linkedOrig && !linkedOrig.isFullRefund) {
                addGiftStats(-1);
            }
        }

        const recipientKeys = parsedGifts.map(g => g.account_id ? ('id:' + g.account_id) : ('name:' + g.recipient.toLowerCase()));
        const refundOrigCat = isRefund
            ? (linkedOrig?.category || (isInGame ? 'inGame' : (isGift ? 'gifts' : 'games')))
            : null;
        const refundOrigItems = (isRefund && itemsArray.length === 0 && linkedOrig?.items?.length)
            ? linkedOrig.items
            : [];

        item._parsed = {
            isTechnical,
            isConversion,
            isTopup: isTopupText,
            isRefund,
            isIncome,
            isMarket,
            isGift,
            isGiftCard,
            isInGame,
            isMultiItemCart,
            isStoreGamePurchase,
            isDlc: isDlcTx,
            isDlcTx,
            hasDlcItems,
            dlcConfirmed,
            dlcCountInTx,
            dlcSpendInTx,
            isDlcRefund,
            parentAppId: item.parent_appid ? String(item.parent_appid) : null,
            hasExactLineItems,
            lineItems: parsedLineItems,
            lineItemsSource: item.line_items_source || null,
            refundedItemNames: refInfoForTx ? Array.from(refInfoForTx.names) : [],
            refundedItemPrices: refInfoForTx ? { ...refInfoForTx.priceByLower } : {},
            refundedTotalForTx: txKey ? (refundedTotalByKey[txKey] || 0) : 0,
            hasTotal: rawTotalAmt !== null,
            amount,
            currency,
            year: parsedDate.year,
            monthKey: parsedDate.monthKey,
            monthNum: parsedDate.monthNum,
            sortKey: parsedDate.sortKey,
            desc,
            itemsArray,
            appId,
            inGameItems,
            paymentSplits,
            externalSplits,
            externalPayMethod,
            gifts: parsedGifts,
            recipientKeys,
            rawItemsCount: itemsArray.length,
            isRefundedPurchase,
            isPartiallyRefunded,
            refundOrigCat,
            refundOrigItems,
            discountPct,
            origPriceAmt,
            discPriceAmt,
            savedAmount,
            conversionInfo: conversionInfoByIndex[index] || null,
            originalIndex: index
        };

        if (rawTotalAmt === null) return;

        if (!isTechnical && !isRefund && !isIncome && !isRefundedPurchase && !isInGame && !isGift && !isMarket) {
            if (!topPurchasesByYear[parsedDate.year]) {
                topPurchasesByYear[parsedDate.year] = [];
            }

            if (hasExactLineItems) {
                // Если чек разбит по позициям — добавляем в Топ каждую НЕ возвращённую игру с её точной ценой
                parsedLineItems.forEach(li => {
                    if (li.refunded || li.amount === null || li.amount <= 0.005) return;
                    topPurchasesByYear[parsedDate.year].push({
                        ...item._parsed,
                        desc: li.name,
                        amount: li.amount,
                        currency: li.currency || currency,
                        rawItemsCount: 1,
                        isSplitItem: true,
                        isDlc: li.isDlc,
                        dlcConfirmed: li.dlcConfirmed,
                        dlcAppId: li.appid || null,
                        parentAppId: li.parent_appid || null,
                        parentItemsCount: itemsArray.length,
                        bundleName: li.bundle || null,
                        originalIndex: index
                    });
                });
            } else if (isPartiallyRefunded && txKey && (refundedTotalByKey[txKey] || 0) > 0) {
                // Частичный возврат без разбивки: вычитаем возвращённые игры и возвращённую сумму
                const netAmt = Math.max(0, amount - (refundedTotalByKey[txKey] || 0));
                const remainingItems = refInfoForTx
                    ? itemsArray.filter(nm => !refInfoForTx.names.has(nm.toLowerCase()))
                    : itemsArray;
                if (netAmt > 0.005) {
                    topPurchasesByYear[parsedDate.year].push({
                        ...item._parsed,
                        desc: remainingItems.length > 0 ? remainingItems.join(', ') : desc,
                        amount: netAmt,
                        rawItemsCount: remainingItems.length > 0 ? remainingItems.length : itemsArray.length,
                        isNetAfterPartialRefund: true,
                        originalIndex: index
                    });
                }
            } else {
                topPurchasesByYear[parsedDate.year].push(item._parsed);
            }
        }

        if (!isTechnical) {
            const y = parsedDate.year;
            const mKey = parsedDate.monthKey;

            if (!globalYearly[y]) {
                globalYearly[y] = { ...makeEmptyBucket(), months: {} };
            }
            if (!globalYearly[y].months[mKey]) {
                globalYearly[y].months[mKey] = makeEmptyBucket();
            }

            const update = (obj, val) => { obj[currency] = (obj[currency] || 0) + val; };
            const record = (cat, val) => {
                update(globalOverall[cat], val);
                update(globalYearly[y][cat], val);
                update(globalYearly[y].months[mKey][cat], val);
            };

            if (savedAmount > 0) {
                record('saved', savedAmount);
            }

            if (isRefund) {
                record('out', -amount);
                if (refundOrigCat === 'games') {
                    if (refundGamesAmt > 0.005) record('games', -refundGamesAmt);
                    if (refundDlcAmt > 0.005) record('dlc', -refundDlcAmt);
                    if (refundGamesCount > 0) {
                        globalOverall.gamesCount -= refundGamesCount;
                        globalYearly[y].gamesCount -= refundGamesCount;
                        globalYearly[y].months[mKey].gamesCount -= refundGamesCount;
                    }
                    if (refundDlcCount > 0) {
                        globalOverall.dlcCount -= refundDlcCount;
                        globalYearly[y].dlcCount -= refundDlcCount;
                        globalYearly[y].months[mKey].dlcCount -= refundDlcCount;
                    }
                } else {
                    record(refundOrigCat, -amount);
                }
            } else if (isIncome) {
                if (isMarket) record('marketIn', amount);
                else record('wallet', amount);
            } else {
                record('out', amount);
                if (isGift) {
                    record('gifts', amount);
                } else if (isMarket) {
                    record('market', amount);
                } else if (isInGame) {
                    record('inGame', amount);
                } else {
                    if (gamesGrossSpendInTx > 0.005) record('games', gamesGrossSpendInTx);
                    if (dlcGrossSpendInTx > 0.005) record('dlc', dlcGrossSpendInTx);
                    if (itemsCount > 0) {
                        globalOverall.gamesCount += itemsCount;
                        globalYearly[y].gamesCount += itemsCount;
                        globalYearly[y].months[mKey].gamesCount += itemsCount;
                    }
                    if (dlcGrossCountInTx > 0) {
                        globalOverall.dlcCount += dlcGrossCountInTx;
                        globalYearly[y].dlcCount += dlcGrossCountInTx;
                        globalYearly[y].months[mKey].dlcCount += dlcGrossCountInTx;
                    }
                }
            }
        }
    });

    Object.keys(giftRecipients).forEach(rKey => {
        const entry = giftRecipients[rKey];
        entry.count = Math.max(0, entry.count);
        Object.keys(entry.amounts).forEach(c => {
            if (entry.amounts[c] <= 0.005) delete entry.amounts[c];
        });
        if (entry.count === 0 && Object.keys(entry.amounts).length === 0) {
            delete giftRecipients[rKey];
        }
    });

    globalOverall.gamesCount = Math.max(0, globalOverall.gamesCount || 0);
    globalOverall.dlcCount = Math.max(0, globalOverall.dlcCount || 0);
    Object.values(globalYearly).forEach(yb => {
        yb.gamesCount = Math.max(0, yb.gamesCount || 0);
        yb.dlcCount = Math.max(0, yb.dlcCount || 0);
        Object.values(yb.months || {}).forEach(mb => {
            mb.gamesCount = Math.max(0, mb.gamesCount || 0);
            mb.dlcCount = Math.max(0, mb.dlcCount || 0);
        });
    });

    let maxOut = -1;
    mainCurrency = 'RUB';
    for (const [curr, val] of Object.entries(globalOverall.out)) {
        if (val > maxOut) {
            maxOut = val;
            mainCurrency = curr;
        }
    }
}

function getMultiItemCartStats() {
    const carts = allData.filter(tx => tx._parsed && tx._parsed.isMultiItemCart);
    const priced = carts.filter(tx => tx._parsed.hasExactLineItems);
    return { total: carts.length, priced: priced.length, missing: carts.length - priced.length, carts };
}

function getStoreDlcScanStats() {
    const storeTxs = allData.filter(tx => tx._parsed && tx._parsed.isStoreGamePurchase && tx.trans_id);
    const scanned = storeTxs.filter(tx => tx._parsed.dlcConfirmed);
    const dlcTxs = storeTxs.filter(tx => tx._parsed.isDlcTx || tx._parsed.hasDlcItems);
    const carts = allData.filter(tx => tx._parsed && tx._parsed.isMultiItemCart);
    const pricedCarts = carts.filter(tx => tx._parsed.hasExactLineItems);
    const cartsWithDlcCheck = carts.filter(tx => tx._parsed.hasExactLineItems && tx._parsed.dlcConfirmed);
    return {
        totalStore: storeTxs.length,
        scannedStore: scanned.length,
        missingStore: storeTxs.length - scanned.length,
        dlcCount: globalOverall.dlcCount || 0,
        dlcTxsCount: dlcTxs.length,
        storeTxs,
        totalCarts: carts.length,
        pricedCarts: pricedCarts.length,
        cartsWithDlcCheck: cartsWithDlcCheck.length,
        missingCarts: carts.length - pricedCarts.length,
        carts
    };
}
