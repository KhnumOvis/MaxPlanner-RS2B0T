// src/core/chatParsers.js

export function cleanUsername(raw) {
  return String(raw ?? "")
    .replace(/^@cr\d@/, "")
    .replace(/[\u00a0_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeName(raw) {
  return cleanUsername(raw).toLowerCase();
}

export function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function mentionsMyName(text, myName) {
  const normMe = normalizeName(myName);
  if (!normMe || !text)
    return false;
  const normalizedText = stripChatEffects(text).toLowerCase().replace(/[_]+/g, " ");
  const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(normMe)}(?:[^a-z0-9]|$)`, "i");
  return re.test(normalizedText);
}

function parseAmount(text) {
  const match = /^(\d+(?:\.\d+)?)([km])?$/i.exec(text?.replaceAll(",", "") ?? "");
  if (!match)
    return;
  const scale = match[2]?.toLowerCase() === "k" ? 1000 : match[2] ? 1e6 : 1;
  return Math.round(Number(match[1]) * scale);
}

export function stripChatEffects(text) {
  return String(text ?? "")
    .replace(/^(?:(?:yellow|red|green|cyan|purple|white|flash\d|glow\d|wave\d?|shake|scroll|slide):)+/i, "")
    .replace(/\u00a0/g, " ")
    .trim();
}

var SELL_AD_RE = /^(?:selling|sell|wts|s)\s+(?:(\d[\d,.]*[km]?)\s+)?(.+?)(?:\s*(?:@|-|\bfor\b)?\s*(\d[\d,.]*[km]?)\s*(?:gp|coins)?\s*(ea|each)?)?[.!]*$/i;

var BUY_AD_RE = /^(?:buying|buy|wtb|b)\s+(?:(\d[\d,.]*[km]?)\s+)?(.+?)(?:\s*(?:@|-|\bfor\b)?\s*(\d[\d,.]*[km]?)\s*(?:gp|coins)?\s*(ea|each)?)?[.!]*$/i;

var SPREAD_PREFIX_RE = /^(?:trading|prices|market|stock|merch(?:ing)?)\s*:\s*/i;

var SPREAD_ENTRY_RE = /^([a-z][a-z'()\-\s]+?)\s+(\d[\d,.]*[km]?)\s*-\s*(\d[\d,.]*[km]?)$/i;

var VENDOR_PROMPT_RE = /^(?:to buy|to sell to me)\s*:/i;

export function parseMarketChat(rawText) {
  const text = stripChatEffects(rawText);
  const offers = [];
  let interactiveMerchant = null;

  if (!text)
    return { offers, interactiveMerchant };

  const sellsOnOrder = /to buy\s*:/i.test(text) && /buying\s+\d+/i.test(text);
  const buysDirect = /to sell to me\s*:/i.test(text) || /trade me and add items/i.test(text);
  if (sellsOnOrder || buysDirect) {
    interactiveMerchant = { canBuyOrders: sellsOnOrder, canSellDirect: buysDirect };
  }

  if (SPREAD_PREFIX_RE.test(text)) {
    const body = text.replace(SPREAD_PREFIX_RE, "");
    for (const part of body.split(/[,;|]/)) {
      const entry = part.trim().replace(/\.+$/, "");
      if (!entry)
        continue;
      const m = SPREAD_ENTRY_RE.exec(entry);
      if (m) {
        const item = m[1].trim().toLowerCase();
        const low = parseAmount(m[2]);
        const high = parseAmount(m[3]);
        if (item.length >= 2 && low !== undefined && high !== undefined) {
          const buyPrice = Math.min(low, high);
          const sellPrice = Math.max(low, high);
          offers.push({ side: "sell", item, price: sellPrice, each: true, spread: true });
          offers.push({ side: "buy", item, price: buyPrice, each: true, spread: true });
        }
      }
    }
    if (offers.length > 0)
      return { offers, interactiveMerchant };
  }

  for (const seg of text.split(/[,;|]/)) {
    const piece = seg.trim();
    if (!piece)
      continue;
    let m = SELL_AD_RE.exec(piece);
    if (m) {
      const item = m[2].trim().toLowerCase();
      if (/[a-z]{2}/.test(item)) {
        offers.push({
          side: "sell",
          qty: parseAmount(m[1]),
          item,
          price: parseAmount(m[3]),
          each: m[4] !== undefined
        });
      }
      continue;
    }
    m = BUY_AD_RE.exec(piece);
    if (m) {
      const item = m[2].trim().toLowerCase();
      if (/[a-z]{2}/.test(item)) {
        offers.push({
          side: "buy",
          qty: parseAmount(m[1]),
          item,
          price: parseAmount(m[3]),
          each: m[4] !== undefined
        });
      }
    }
  }

  return { offers, interactiveMerchant };
}

export function parseVendorRejection(rawText) {
  const text = stripChatEffects(rawText);
  if (!text)
    return null;

  const quotedMatch = /['"]([^'"]{2,40})['"]/.exec(text);
  const quotedItem = quotedMatch ? quotedMatch[1].trim().toLowerCase() : null;

  const noSellMatch = /\b(?:don'?t|do not|doesn'?t|not|can'?t|cannot|won'?t)\s+(?:sell|trade|carry|deal in|stock)\s*(?:any\s+)?['"]?([a-z][a-z0-9'()\-\s]{1,35})?['"]?/i.exec(text)
    ?? /\bunknown item\s*:?\s*['"]?([a-z][a-z0-9'()\-\s]{1,35})?['"]?/i.exec(text);
  if (noSellMatch) {
    const extracted = quotedItem ?? noSellMatch[1]?.replace(/[.!?,]+$/, "").trim().toLowerCase() ?? null;
    return { kind: "does_not_sell", permanent: true, itemText: extracted };
  }

  const partialMatch = /\bonly\s+have\s+(\d[\d,.]*[km]?)(?:\s+x?\s*['"]?([a-z][a-z0-9'()\-\s]{1,35})['"]?)?/i.exec(text);
  if (partialMatch) {
    const avail = parseAmount(partialMatch[1]);
    if (avail !== undefined) {
      const extracted = quotedItem ?? partialMatch[2]?.replace(/[.!?,]+$/, "").trim().toLowerCase() ?? null;
      return { kind: "partial_stock", available: avail, itemText: extracted };
    }
  }

  const oosMatch = /\b(?:out of stock|no stock|none left|0 in stock|i'?m out of|i am out of|out of|don'?t have any|do not have any|don'?t have enough|don'?t have)\s*(?:of\s+|on\s+)?['"]?([a-z][a-z0-9'()\-\s]{1,35})?['"]?/i.exec(text);
  if (oosMatch) {
    const extracted = quotedItem ?? oosMatch[1]?.replace(/\s+right now\b/i, "").replace(/[.!?,]+$/, "").trim().toLowerCase() ?? null;
    return { kind: "out_of_stock", permanent: false, itemText: extracted };
  }

  return null;
}

/**
 * Matches direct order-ready callouts to you:
 *   "Got your maple logs. Trade me, khnum."
 *   "Got your bow string. Trade me, khnum."
 *   "Your maple logs are ready, khnum. Trade me."
 *   "khnum, trade me for maple logs."
 */
export function parseOrderReady(rawText, myName) {
  const text = stripChatEffects(rawText);
  if (!text)
    return null;

  if (SPREAD_PREFIX_RE.test(text) || VENDOR_PROMPT_RE.test(text) || SELL_AD_RE.test(text) || BUY_AD_RE.test(text))
    return null;

  const addressedToMe = mentionsMyName(text, myName);
  const hasTradeMe = /\btrade\s+me\b/i.test(text);
  const readyMatch = /\b(?:i'?ve\s+)?(?:got|have)\s+your\s+(?:(\d[\d,.]*[km]?)\s*[x×]?\s+)?([a-z][a-z0-9'()\-\s]{1,40}?)(?=\s*(?:[.,!?]|\btrade\s+me\b|\bready\b|$))/i.exec(text)
    ?? /\byour\s+(?:(\d[\d,.]*[km]?)\s*[x×]?\s+)?([a-z][a-z0-9'()\-\s]{1,40}?)\s+(?:is|are)\s+ready\b/i.exec(text)
    ?? /\bready\s+with\s+(?:your\s+)?(?:(\d[\d,.]*[km]?)\s*[x×]?\s+)?([a-z][a-z0-9'()\-\s]{1,40}?)(?=\s*(?:[.,!?]|\btrade\s+me\b|$))/i.exec(text);

  if (readyMatch) {
    const qty = parseAmount(readyMatch[1]);
    const itemText = readyMatch[2]?.trim().toLowerCase() ?? null;
    const addrMatch = /\btrade\s+me\s*,?\s+([a-z0-9 _-]{1,20})[.!?]*$/i.exec(text)
      ?? /,\s*([a-z0-9 _-]{1,20})(?=\s*[.!?]|\s*$)/i.exec(text);
    const addressedTo = addrMatch ? normalizeName(addrMatch[1]) : null;
    const myNorm = normalizeName(myName);

    // If explicitly addressed to someone else, ignore
    if (!addressedToMe && addressedTo && myNorm && addressedTo !== myNorm)
      return null;

    return {
      kind: "order_ready",
      qty,
      itemText,
      addressedToMe
    };
  }

  // Catch ANY other message directly addressing our character name with trade/ready intent
  if (addressedToMe && (hasTradeMe || /\b(?:got|have|ready|here|fetched|withdrew)\b/i.test(text))) {
    return {
      kind: "order_ready",
      qty: undefined,
      itemText: null,
      addressedToMe: true
    };
  }

  return null;
}

export function parseOrderQuote(rawText) {
  const text = stripChatEffects(rawText);
  if (!text)
    return null;

  if (SPREAD_PREFIX_RE.test(text) || VENDOR_PROMPT_RE.test(text) || SELL_AD_RE.test(text) || BUY_AD_RE.test(text))
    return null;

  const tradeMe = /\btrade\s+me\b/i.test(text);
  const youOwe = /\byou\s+owe\b/i.test(text);

  const qtyFirst = /\b(\d[\d,.]*[km]?)\s*[x×]\s+([a-z][a-z'()\-\s]{1,40}?)\s*(?:=|for|is|costs?|:)\s*(\d[\d,.]*[km]?)\s*(?:gp|coins)?(?:\s*\(\s*(\d[\d,.]*[km]?)\s*(?:gp|coins)?\s*(?:ea|each|per)?\s*\))?/i.exec(text);
  if (qtyFirst) {
    const qty = parseAmount(qtyFirst[1]);
    const itemText = qtyFirst[2].trim().toLowerCase();
    const totalPrice = parseAmount(qtyFirst[3]);
    const unitPrice = parseAmount(qtyFirst[4]);
    if (qty && totalPrice && totalPrice > 0) {
      return {
        kind: tradeMe ? "order_quote" : "trade_total",
        qty,
        itemText,
        totalPrice,
        unitPrice: unitPrice ?? Math.ceil(totalPrice / qty),
        tradeMe,
        youOwe
      };
    }
  }

  const itemFirst = /([a-z][a-z'()\-\s]{1,40}?)\s*[x×]\s*(\d[\d,.]*[km]?)\s*=\s*(\d[\d,.]*[km]?)(?:\s*(?:gp|coins))?/i.exec(text);
  const breakdownItem = itemFirst ? itemFirst[1].trim().toLowerCase() : null;
  const breakdownQty = itemFirst ? parseAmount(itemFirst[2]) : undefined;
  const breakdownTotal = itemFirst ? parseAmount(itemFirst[3]) : undefined;

  const oweMatch = /\byou\s+owe\s+(\d[\d,.]*[km]?)\s*(?:gp|coins)?\b/i.exec(text);
  if (oweMatch) {
    const totalPrice = parseAmount(oweMatch[1]);
    if (totalPrice && totalPrice > 0) {
      return {
        kind: "trade_total",
        qty: breakdownQty,
        itemText: breakdownItem,
        totalPrice,
        unitPrice: breakdownQty ? Math.ceil(totalPrice / breakdownQty) : undefined,
        tradeMe,
        youOwe: true
      };
    }
  }

  if (breakdownTotal && breakdownTotal > 0) {
    return {
      kind: tradeMe ? "order_quote" : "trade_total",
      qty: breakdownQty,
      itemText: breakdownItem,
      totalPrice: breakdownTotal,
      unitPrice: breakdownQty ? Math.ceil(breakdownTotal / breakdownQty) : undefined,
      tradeMe,
      youOwe
    };
  }

  const totalMatch = /(?:total|cost|price|pay|for|=|be|is)\s*:?\s*(\d[\d,.]*[km]?)\s*(?:gp|coins)\b/i.exec(text)
    ?? (tradeMe ? /\b(\d[\d,.]*[km]?)\s*(?:gp|coins)\b/i.exec(text) : null);
  if (totalMatch) {
    const totalPrice = parseAmount(totalMatch[1]);
    if (totalPrice && totalPrice > 0) {
      return {
        kind: tradeMe ? "order_quote" : "trade_total",
        qty: undefined,
        itemText: null,
        totalPrice,
        unitPrice: undefined,
        tradeMe,
        youOwe
      };
    }
  }

  return null;
}
