// src/trading/hub.js: Seers' Village player and vendor trading
import { Execution, Trade, reader } from "@rs2b0t/api";
import { bankCoins, countHeld, findItemMentionedInText, findNearbyPlayer, getAllNearbyPlayers, idsForItem, inspectPanel, invCoins, invCount, resolveItemIdFromAd, safeDepositAllExcept, safeWithdrawByName, sayPublic, rethrowStop, TRADE_SCREEN_GAP_MS } from "../core/abiHelpers.js";
import { cleanUsername, mentionsMyName, normalizeName, parseMarketChat, parseOrderQuote, parseOrderReady, parseVendorRejection, stripChatEffects } from "../core/chatParsers.js";
import { MARKET_BASELINE } from "../data/combat.js";
import { COINS_ID, itemName, n, vendorOrderPhrase } from "../data/items.js";
import { TRADING_HUB_TILE } from "../data/world.js";

var HUB_TRADE_MAX_MS = 180000;
var LOW_BIDDER_MS = 1800000;

export const tradingHubMethods = {
  seedConfiguredVendors() {
    const raw = "Seers Market, Rune Axe, The Trader";
    for (const part of String(raw).split(",")) {
      const name = cleanUsername(part);
      if (!name)
        continue;
      const lower = name.toLowerCase();
      if (!this.merchantBots.has(lower)) {
        this.merchantBots.set(lower, {
          name,
          canBuyOrders: true,
          canSellDirect: true,
          seenAt: Date.now()
        });
      }
    }
  },

  hasHubTradeWork() {
    if (!this.isHubTradeEnabled() || this.isSkipped?.("activity:hub_listen") || this.mustAskQm?.(null) || this.spendableCoins() <= 0 || !this.canTravelTo(TRADING_HUB_TILE))
      return false;
    for (const [id, qty] of this.wantedMap.entries()) {
      if (qty <= 0 || this.isSkipped?.(`trade:${id}`))
        continue;
      if (this.shopFirst(id))
        continue;
      return true;
    }
    return false;
  },

  spendableCoins() {
    let reserve = this.settings.num("coinReserve", 2000);
    if (this.isQuartermasterHubBuying())
      reserve = Math.max(reserve, this.settings.num("meshQuartermasterReserveGp", 25000));
    return Math.max(0, this.coins - reserve);
  },

  nearbyVendors() {
    if (!this.isHubTradeEnabled())
      return [];
    if (this.merchantBots.size === 0)
      this.seedConfiguredVendors();
    const list = [];
    for (const bot of this.merchantBots.values()) {
      if (this.blacklist.has(normalizeName(bot.name)))
        continue;
      if (findNearbyPlayer(bot.name, 25))
        list.push(bot);
    }
    return list;
  },

  isVendorBlockedForItem(partnerName, itemId) {
    const lower = normalizeName(partnerName);
    return this.blacklist.has(lower) || this.vendorDoesNotSell.has(`${lower}:${itemId}`);
  },

  async sendVerifiedTradeRequest(playerEntity, fallbackName) {
    if (!this.isHubTradeEnabled())
      return false;
    const rawName = playerEntity?.name ?? cleanUsername(fallbackName);
    const cleanName = cleanUsername(rawName);
    const beforeSent = this.lastTradeSentAt;


    for (const name of new Set([cleanName, rawName || cleanName])) {
      try {
        await Trade.request(name);
        await Execution.delayTicks(2);
        if (Trade.active() || this.lastTradeSentAt > beforeSent) {
          this.log(`trade request sent via Trade.request('${name}')`);
          return true;
        }
      } catch (err) {
        rethrowStop(err);
        this.log(`Trade.request('${name}') error: ${err?.message ?? err}`);
      }
    }

    this.log(`trade request did not trigger 'Sending trade offer...' for ${cleanName} (entityFound=${Boolean(playerEntity)})`);
    return false;
  },

  async safeOfferCoins(qty) {
    if (!Trade.active() || qty <= 0)
      return false;

    const myCoinsNow = () => {
      let gp = 0;
      for (const item of Trade.myOffer()) {
        if (item.id === COINS_ID || item.name?.toLowerCase() === "coins")
          gp += item.count ?? 1;
      }
      return gp;
    };

    const attempts = [[`Trade.offer('Coins', ${qty})`, () => Trade.offer("Coins", qty)]];
    if (qty >= invCoins())
      attempts.push(["Trade.offerAll('Coins')", () => Trade.offerAll("Coins")]);

    for (const [label, fn] of attempts) {
      try {
        await fn();
        await Execution.delayTicks(2);
        if (myCoinsNow() === qty)
          return true;
      } catch (err) {
        rethrowStop(err);
        this.log(`${label} error: ${err?.message ?? err}`);
      }
    }
    return myCoinsNow() === qty;
  },

  async safeOfferAllItem(itemNameStr) {
    if (!Trade.active() || !itemNameStr)
      return false;
    try {
      await Trade.offerAll(itemNameStr);
      return true;
    } catch (err) { rethrowStop(err); this.recordError("hub:safeOfferAllItem", err); }
    try {
      await Trade.offer(itemNameStr, "Offer All");
      return true;
    } catch (err) {
      rethrowStop(err);
      try {
        await Trade.offer(itemNameStr, invCount(itemNameStr));
        return true;
      } catch (err) {
        rethrowStop(err);
        return false;
      }
    }
  },

  scanHubChat() {
    if (!this.isHubTradeEnabled())
      return;
    const now = Date.now();
    for (const [k, v] of this.sellerOffers.entries()) {
      if (now - v.seenAt > 300000)
        this.sellerOffers.delete(k);
    }
    for (const [k, v] of this.buyerOffers.entries()) {
      if (now - v.seenAt > 300000)
        this.buyerOffers.delete(k);
    }
    for (const [k, v] of this.recentVendorQuotes.entries()) {
      if (now - v.at > 120000)
        this.recentVendorQuotes.delete(k);
    }
    this.readyCallouts = this.readyCallouts.filter((c) => now - c.at < 60000);

    if (this.activeDeal && this.activeDeal.side === "buy" && this.activeDeal.quotedTotal === null) {
      const pLower = normalizeName(this.activeDeal.partner);
      const cutoff = this.tradeStartedAt - 15000;
      for (let i = this.recentChat.length - 1; i >= 0; i--) {
        const entry = this.recentChat[i];
        if (entry.at < cutoff)
          break;
        if (entry.lowerSender !== pLower)
          continue;
        if (entry.quote && entry.quote.totalPrice > 0) {
          const qItem = resolveItemIdFromAd(entry.quote.itemText, this.activeDeal.id);
          if (qItem === null || qItem === this.activeDeal.id) {
            this.activeDeal.quotedTotal = entry.quote.totalPrice;
            this.activeDeal.quotedQty = entry.quote.qty ?? null;
            break;
          }
        }
      }
    }
  },

  async speakOrder(phrase) {
    if (!this.isHubTradeEnabled())
      return false;
    const expected = phrase.trim().toLowerCase();
    for (let attempt = 1; attempt <= 2; attempt++) {
      const sentAt = Date.now();
      const spoke = await sayPublic(phrase);
      if (!spoke)
        return false;
      await Execution.delayUntil(() => this.lastOwnChat.at >= sentAt, 2000);
      if (this.lastOwnChat.at < sentAt || this.lastOwnChat.text === expected)
        return true;
      this.log(`chat echo clipped ("${this.lastOwnChat.text}" != "${expected}"), retrying...`);
      await Execution.delayTicks(2);
    }
    return true;
  },

  resetToHubListen() {
    this.activeJob = null;
    this.pendingOrder = null;
    this.jobTripsDone = 0;
    if (!this.settings.bool("enableHubTrading", false)) {
      this.mode = "waiting";
      this.deadline = Date.now() + 1000;
      this.status = "hub trading off - moving to next task";
      return;
    }
    this.mode = "listen";
    // While a training focus is running, keep the hub listen short; chat is still heard the whole time.
    const mins = this.focus ? 0.25 : 3;
    this.deadline = Date.now() + mins * 60000;
    this.status = `scanning Seers' chat`;
  },

  // --------------------------------------------------------------------------
  // Always-On Chat Event Listener (Direct-to-You Name Priority)
  // --------------------------------------------------------------------------
  addHeardLine(line) {
    this.heard.add(line);
    if (this.heard.size > 500) {
      let drop = 100;
      for (const old of this.heard) {
        this.heard.delete(old);
        if (--drop <= 0)
          break;
      }
    }
  },

  hear(type, username, text) {
    if (!text)
      return;

    const cleanText = stripChatEffects(text);
    const now = Date.now();

    if (type === 0) {
      this.hearPipeBusy(cleanText); // before the filter: every refusal counts
      this.hearPoison?.(cleanText, now);
    }

    // Deduplicate identical messages arriving from both chat.message events and polled chat buffers
    const msgDedupeKey = `${type}|${normalizeName(username)}|${cleanText}`;
    const lastSeenAt = this.recentMsgDedupe.get(msgDedupeKey) ?? 0;
    if (now - lastSeenAt < 2000)
      return;
    this.recentMsgDedupe.set(msgDedupeKey, now);
    if (this.recentMsgDedupe.size > 200) {
      for (const [k, ts] of this.recentMsgDedupe) {
        if (now - ts > 10000)
          this.recentMsgDedupe.delete(k);
      }
    }

    // Game messages (type 0): track trade confirmations
    if (type === 0) {
      if (/sending trade offer/i.test(cleanText))
        this.lastTradeSentAt = now;
      if (/can't steal from the market stall during combat/i.test(cleanText))
        this.stallLockout = true;
      this.hearCannon(cleanText, now);
      this.hearAgility(cleanText);
      this.hearThieving(cleanText, now);
      this.hearFiremaking(cleanText, now);
      this.hearKaramjaFare(cleanText);
      if (/oh dear,? you are dead/i.test(cleanText))
        this.onDeath();
      return;
    }

    // When hub trading is OFF, ignore all player chat, market ads, vendor callouts, and incoming trade requests.
    if (!this.isHubTradeEnabled())
      return;

    // Incoming trade requests (type 4 / 8)
    if (type === 4 || type === 8) {
      const reqSender = cleanUsername(username || /^(.+?)\s+wishes to trade/i.exec(cleanText)?.[1]);
      if (reqSender && this.activeDeal && normalizeName(reqSender) === normalizeName(this.activeDeal.partner)) {
        this.tradeLastRequestAt = 0;
        this.log(`incoming trade request from ${reqSender} — accepting`);
      }
      return;
    }

    if (!username)
      return;

    const sender = cleanUsername(username);
    const lowerSender = sender.toLowerCase();
    if (!sender)
      return;

    const myName = this.getMyName();
    this.chatScannedCount++;

    if (myName && lowerSender === normalizeName(myName)) {
      this.lastOwnChat = { text: cleanText.toLowerCase(), at: now };
      return;
    }

    if (this.blacklist.has(lowerSender))
      return;

    const talkingToMe = mentionsMyName(cleanText, myName);
    const trustedVendor = this.merchantBots.has(lowerSender);
    if (talkingToMe)
      this.log(`[TO YOU] ${sender}: ${cleanText}`);

    const rejection = parseVendorRejection(cleanText);
    const readyCall = rejection ? null : parseOrderReady(cleanText, myName);
    const quote = (rejection || readyCall) ? null : parseOrderQuote(cleanText);

    this.recentChat.push({ at: now, sender, lowerSender, text: cleanText, rejection, quote });
    if (this.recentChat.length > 80)
      this.recentChat.shift();

    const deal = this.activeDeal;
    const tradePartner = Trade.active() ? normalizeName(Trade.partner()) : null;
    const isActiveBuyPartner = !!(deal && deal.side === "buy" && (normalizeName(deal.partner) === lowerSender || tradePartner === lowerSender));
    const preferredItemId = this.pendingOrder?.id ?? (isActiveBuyPartner ? deal.id : null) ?? this.lastOrderedItemId;

    // 1. Process rejections ("I don't sell 'dragon bones'.", "out of stock", "only have X")
    if (rejection) {
      let itemId = resolveItemIdFromAd(rejection.itemText, preferredItemId) ?? findItemMentionedInText(cleanText, preferredItemId);
      if (itemId === null && this.pendingOrder)
        itemId = this.pendingOrder.id;
      if (itemId === null && isActiveBuyPartner)
        itemId = deal.id;

      if (rejection.kind === "does_not_sell" && itemId !== null) {
        const key = `${lowerSender}:${itemId}`;
        if (!this.vendorDoesNotSell.has(key)) {
          this.vendorDoesNotSell.add(key);
          this.log(`${sender} does not sell ${itemName(itemId)} — skipping for session`);
          this.meshBroadcastVendorReject(lowerSender, itemId);
        }
        if (this.pendingOrder && this.pendingOrder.id === itemId)
          this.pendingOrder.rejections.add(lowerSender);
        if (isActiveBuyPartner && deal.id === itemId)
          deal.aborted = true;
        return;
      }

      if (rejection.kind === "out_of_stock" && itemId !== null) {
        this.log(`${sender} is out of ${itemName(itemId)}`);
        if (this.pendingOrder && this.pendingOrder.id === itemId)
          this.pendingOrder.rejections.add(lowerSender);
        if (isActiveBuyPartner && deal.id === itemId)
          deal.aborted = true;
        return;
      }

      if (rejection.kind === "partial_stock" && itemId !== null) {
        if (rejection.available <= 0) {
          if (this.pendingOrder && this.pendingOrder.id === itemId)
            this.pendingOrder.rejections.add(lowerSender);
          if (isActiveBuyPartner && deal.id === itemId)
            deal.aborted = true;
        } else if (this.pendingOrder && this.pendingOrder.id === itemId) {
          this.log(`${sender} only has ${n(rejection.available)} x ${itemName(itemId)}`);
          this.pendingOrder.partialHint = Math.min(this.pendingOrder.partialHint ?? Infinity, rejection.available);
        }
        return;
      }
    }

    // 2. Process direct order-ready callouts ("Got your maple logs. Trade me, khnum.")
    if ((readyCall || (talkingToMe && !quote)) && (trustedVendor || isActiveBuyPartner)) {
      let readyItemId = readyCall?.itemText ? resolveItemIdFromAd(readyCall.itemText, preferredItemId) : null;
      if (readyItemId === null)
        readyItemId = findItemMentionedInText(cleanText, preferredItemId);
      if (readyItemId === null && talkingToMe)
        readyItemId = preferredItemId;

      if (readyItemId !== null && (talkingToMe || readyCall?.addressedToMe || (this.pendingOrder && this.pendingOrder.id === readyItemId))) {
        if (!this.merchantBots.has(lowerSender)) {
          this.merchantBots.set(lowerSender, { name: sender, canBuyOrders: true, canSellDirect: true, seenAt: now });
          this.log(`discovered hub vendor: ${sender}`);
        }
        this.vendorDoesNotSell.delete(`${lowerSender}:${readyItemId}`);

        // If we are already trying to open a trade with this vendor for this item, ping immediately
        if (isActiveBuyPartner && deal.id === readyItemId) {
          if (!Trade.active()) {
            this.tradeLastRequestAt = 0;
            this.log(`${sender} is ready with ${itemName(readyItemId)} — trading right now`);
          }
          return;
        }

        const isWanted = (this.wantedMap.get(readyItemId) ?? 0) > 0;
        const matchesPending = this.pendingOrder && this.pendingOrder.id === readyItemId;
        if (isWanted || matchesPending || talkingToMe) {
          const priorQuote = this.pendingOrder?.quotes?.get(lowerSender)
            ?? this.recentVendorQuotes.get(`${lowerSender}:${readyItemId}`)
            ?? null;
          const inlineQuote = parseOrderQuote(cleanText);
          const batchCap = 100;
          const wantedQty = this.wantedMap.get(readyItemId) ?? this.pendingOrder?.qty ?? this.lastOrderedQty ?? batchCap;
          const expectedQty = readyCall?.qty ?? inlineQuote?.qty ?? priorQuote?.qty ?? Math.min(wantedQty, batchCap);

          this.readyCallouts = this.readyCallouts.filter((c) => !(normalizeName(c.partner) === lowerSender && c.id === readyItemId));
          // Put direct callouts addressed to our name at the FRONT of the queue
          this.readyCallouts.unshift({
            partner: sender,
            id: readyItemId,
            qty: expectedQty,
            quotedTotal: inlineQuote?.totalPrice ?? priorQuote?.totalPrice ?? null,
            quotedQty: inlineQuote?.qty ?? priorQuote?.qty ?? null,
            at: now
          });
          this.log(`PRIORITY TRADE (${sender}): ready with ${itemName(readyItemId)} for ${myName || "you"}${priorQuote ? ` (${n(priorQuote.totalPrice)}gp)` : ""}`);
          return;
        }
      }
    }

    // 3. Process order quotes ("100 X bow string = 20,000gp (200ea). Trade me.") & in-trade totals
    if (quote && quote.totalPrice > 0 && (trustedVendor || isActiveBuyPartner)) {
      const quotedItemId = resolveItemIdFromAd(quote.itemText, preferredItemId) ?? findItemMentionedInText(cleanText, preferredItemId);

      if (quote.tradeMe && !this.merchantBots.has(lowerSender)) {
        this.merchantBots.set(lowerSender, { name: sender, canBuyOrders: true, canSellDirect: true, seenAt: now });
        this.log(`discovered hub vendor: ${sender}`);
      }

      if (quotedItemId !== null && trustedVendor)
        this.notePrice(sender, quotedItemId, quote.qty ?? null, quote.totalPrice, quote.unitPrice ?? null);

      if (quotedItemId !== null) {
        const qty = quote.qty ?? this.pendingOrder?.qty ?? 1;
        const unit = quote.unitPrice ?? Math.ceil(quote.totalPrice / Math.max(1, qty));
        this.recentVendorQuotes.set(`${lowerSender}:${quotedItemId}`, {
          partner: sender,
          id: quotedItemId,
          qty: quote.qty ?? null,
          totalPrice: quote.totalPrice,
          unitPrice: unit,
          at: now
        });
      }

      // If quote explicitly names our character ("khnum") AND says "Trade me", queue immediate priority trade!
      if (talkingToMe && quote.tradeMe && quotedItemId !== null) {
        const qty = quote.qty ?? this.pendingOrder?.qty ?? this.lastOrderedQty ?? 100;
        this.readyCallouts = this.readyCallouts.filter((c) => !(normalizeName(c.partner) === lowerSender && c.id === quotedItemId));
        this.readyCallouts.unshift({
          partner: sender,
          id: quotedItemId,
          qty,
          quotedTotal: quote.totalPrice,
          quotedQty: quote.qty ?? qty,
          at: now
        });
        this.log(`PRIORITY QUOTE (${sender} -> ${myName}): ${n(qty)} x ${itemName(quotedItemId)} = ${n(quote.totalPrice)}gp`);
        return;
      }

      if (this.pendingOrder && now >= this.pendingOrder.sentAt - 200) {
        const itemMatches = quotedItemId === null || quotedItemId === this.pendingOrder.id;
        if (itemMatches && (quote.tradeMe || quote.kind === "order_quote" || quote.youOwe)) {
          const qty = quote.qty ?? this.pendingOrder.qty;
          const unit = quote.unitPrice ?? Math.ceil(quote.totalPrice / Math.max(1, qty));
          this.pendingOrder.quotes.set(lowerSender, {
            partner: sender,
            id: this.pendingOrder.id,
            qty,
            totalPrice: quote.totalPrice,
            unitPrice: unit,
            at: now
          });
          this.log(`scan quote (${sender}): ${n(qty)} x ${itemName(this.pendingOrder.id)} = ${n(quote.totalPrice)}gp (${n(unit)}ea)`);
          return;
        }
      }

      if (isActiveBuyPartner && (quotedItemId === null || quotedItemId === deal.id)) {
        deal.quotedTotal = quote.totalPrice;
        deal.quotedQty = quote.qty ?? null;
        this.log(`in-trade total (${sender}): ${n(quote.totalPrice)}gp${quote.qty ? ` for x${n(quote.qty)}` : ""}`);
        return;
      }

      if (quotedItemId !== null && quote.unitPrice) {
        this.vendorDoesNotSell.delete(`${lowerSender}:${quotedItemId}`);
        const key = `${lowerSender}:${quotedItemId}`;
        this.sellerOffers.set(key, {
          seller: sender,
          id: quotedItemId,
          advertisedQty: quote.qty ?? 1000,
          unitPrice: quote.unitPrice,
          each: true,
          spread: true,
          seenAt: now
        });
      }
      return;
    }

    // 4. Process spreads & standard player adverts
    const { offers, interactiveMerchant } = parseMarketChat(cleanText);

    if (interactiveMerchant && trustedVendor) {
      const prev = this.merchantBots.get(lowerSender) ?? { name: sender, canBuyOrders: false, canSellDirect: false, seenAt: 0 };
      const updated = {
        name: sender,
        canBuyOrders: prev.canBuyOrders || interactiveMerchant.canBuyOrders,
        canSellDirect: prev.canSellDirect || interactiveMerchant.canSellDirect,
        seenAt: now
      };
      const isNew = !this.merchantBots.has(lowerSender);
      this.merchantBots.set(lowerSender, updated);
      if (isNew) {
        const line = `vendor bot: ${sender} (buyOrders=${updated.canBuyOrders}, sellDirect=${updated.canSellDirect})`;
        this.addHeardLine(line);
        this.log(line);
      }
    }

    for (const offer of offers) {
      const id = resolveItemIdFromAd(offer.item);
      if (id === null)
        continue;

      if (offer.side === "sell") {
        const key = `${lowerSender}:${id}`;
        this.sellerOffers.set(key, {
          seller: sender,
          id,
          advertisedQty: offer.qty ?? 10000,
          unitPrice: offer.price,
          each: !!offer.each,
          spread: !!offer.spread,
          seenAt: now
        });
        if (offer.spread && offer.price > 0 && trustedVendor)
          this.notePrice(sender, id, null, offer.price, offer.price);

        if (!this.reported || this.wantedMap.has(id)) {
          const priceLabel = offer.price === undefined ? "chat quote" : `${n(offer.price)}gp${offer.each ? " ea" : ""}`;
          const line = `${sender} sells ${offer.qty ? n(offer.qty) + " x " : ""}${itemName(id)} @ ${priceLabel}`;
          if (!this.heard.has(line)) {
            this.addHeardLine(line);
            this.log(`market: ${line}`);
          }
        }
      } else if (offer.side === "buy" && offer.price !== undefined && offer.price > 0) {
        const key = `${lowerSender}:${id}`;
        this.buyerOffers.set(key, {
          buyer: sender,
          id,
          unitPrice: offer.price,
          seenAt: now
        });
      }
    }
  },

  // --------------------------------------------------------------------------
  // Ready-Callout Handling & Hub Item Scan ("buying X item")
  // --------------------------------------------------------------------------
  popNextReadyCallout() {
    if (!this.isHubTradeEnabled()) {
      this.readyCallouts = [];
      return null;
    }
    const now = Date.now();
    const spendable = Math.max(this.spendableCoins(), invCoins());
    if (spendable <= 0)
      return null;

    while (this.readyCallouts.length > 0) {
      const call = this.readyCallouts.shift();
      if (!call || now - call.at > 60000)
        continue;
      if (this.blacklist.has(normalizeName(call.partner)))
        continue;
      if (call.quotedTotal !== null && (call.quotedTotal > this.dealCap() || (call.qty > 0 && call.quotedTotal / call.qty > this.unitCapFor(call.id)))) {
        this.log(`${call.partner} quote ${n(call.quotedTotal)}gp for ${itemName(call.id)} is over the price limit — ignoring`);
        continue;
      }
      if (call.quotedTotal !== null && call.quotedTotal > spendable) {
        this.log(`${call.partner} ready for ${itemName(call.id)} but quote ${n(call.quotedTotal)}gp > spendable ${n(spendable)}gp`);
        this.goldShortfallTarget = Math.max(this.goldShortfallTarget, call.quotedTotal + this.settings.num("coinReserve", 2000));
        continue;
      }
      return call;
    }
    return null;
  },

  buildDealFromReadyCallout(call) {
    return {
      side: "buy",
      isVendor: true,
      partner: call.partner,
      id: call.id,
      maxQty: call.qty,
      advertisedUnitPrice: null,
      quotedTotal: call.quotedTotal,
      quotedQty: call.quotedQty,
      itemsFirstSeenAt: 0,
      lastObservedQty: 0,
      fallbackQuotes: [],
      agreedQty: 0,
      agreedCost: 0,
      aborted: false
    };
  },

  pickDirectPlayerSeller() {
    if (!this.isHubTradeEnabled() || this.mustAskQm?.())
      return null;
    const spendable = this.spendableCoins();
    if (spendable <= 0)
      return null;

    for (const offer of this.sellerOffers.values()) {
      const lower = normalizeName(offer.seller);
      if (offer.spread || this.merchantBots.has(lower))
        continue;
      if (this.shopFirst(offer.id) || this.isSkipped?.(`trade:${offer.id}`))
        continue;
      if (this.isVendorBlockedForItem(offer.seller, offer.id))
        continue;
      const needed = this.wantedMap.get(offer.id) ?? 0;
      if (needed <= 0)
        continue;
      if (!offer.each || !offer.unitPrice || offer.unitPrice <= 0 || spendable < offer.unitPrice)
        continue;
      if (offer.unitPrice > this.unitCapFor(offer.id))
        continue;
      if (!findNearbyPlayer(offer.seller, 25))
        continue;

      const maxQty = Math.min(needed, offer.advertisedQty, Math.floor(Math.min(spendable, this.dealCap()) / offer.unitPrice));
      if (maxQty > 0) {
        return {
          side: "buy",
          isVendor: false,
          partner: offer.seller,
          id: offer.id,
          maxQty,
          advertisedUnitPrice: offer.unitPrice,
          quotedTotal: null,
          quotedQty: null,
          itemsFirstSeenAt: 0,
          lastObservedQty: 0,
          fallbackQuotes: [],
          agreedQty: 0,
          agreedCost: 0,
          aborted: false
        };
      }
    }
    return null;
  },

  pickNextHubOrder() {
    if (!this.isHubTradeEnabled())
      return null;
    const spendable = this.spendableCoins();
    if (spendable <= 0)
      return null;

    const vendors = this.nearbyVendors();
    if (vendors.length === 0)
      return null;

    const batchCap = 100;
    const advertisedIds = new Set([...this.sellerOffers.values()].map((o) => o.id));

    const candidates = [...this.wantedMap.entries()]
      .filter(([, qty]) => qty > 0)
      .sort(([idA], [idB]) => {
        const qa = this.questWantedIds.has(idA) ? 1 : 0;
        const qb = this.questWantedIds.has(idB) ? 1 : 0;
        if (qa !== qb)
          return qb - qa;
        return (advertisedIds.has(idB) ? 1 : 0) - (advertisedIds.has(idA) ? 1 : 0);
      });

    for (const [id, needed] of candidates) {
      if (this.shopFirst(id) || this.isSkipped?.(`trade:${id}`))
        continue;
      const eligibleVendors = vendors.filter((v) => v.canBuyOrders && !this.isVendorBlockedForItem(v.name, id));
      if (eligibleVendors.length === 0)
        continue;

      let qty = Math.min(needed, batchCap);
      const known = this.cheapestKnown(id);
      if (!known) {
        const ref = this.referencePrice(id);
        if (ref) {
          if (ref > spendable) {
            this.goldShortfallTarget = Math.max(this.goldShortfallTarget, ref + this.settings.num("coinReserve", 2000));
            continue;
          }
          qty = Math.max(1, Math.min(qty, Math.floor(Math.min(spendable, this.dealCap()) / ref)));
        }
      }
      if (known) {
        if (known.unit > this.unitCapFor(id) || known.unit > spendable) {
          this.log(`${itemName(id)} is ${n(known.unit)}ea at ${known.vendor} — over limit or budget; skipping for now`);
          this.goldShortfallTarget = Math.max(this.goldShortfallTarget, known.unit + this.settings.num("coinReserve", 2000));
          continue;
        }
        qty = Math.max(1, Math.min(qty, Math.floor(Math.min(spendable, this.dealCap()) / known.unit)));
      }
      if (qty > 0)
        return { id, qty };
    }
    return null;
  },

  async startHubOrder(order) {
    if (!this.isHubTradeEnabled())
      return;
    const spendable = this.spendableCoins();
    if (spendable <= 0) {
      this.afterQuartermasterHubStep(order.id, 0, "no_spendable_coins");
      return;
    }

    // Ensure coins are in inventory before announcing "buying X item"
    if (invCoins() < spendable) {
      await this.topUpCoinsAtHub(spendable);
      await Execution.delayTicks(2);
    }
    if (invCoins() <= 0) {
      this.log("no coins in inventory before ordering");
      this.afterQuartermasterHubStep(order.id, 0, "no_inv_coins");
      await Execution.delayTicks(4);
      return;
    }

    const phrase = vendorOrderPhrase(order.qty, order.id);
    const scanSecs = 8;
    this.mode = "scan";
    this.status = `asking: "${phrase}"`;
    this.lastOrderedItemId = order.id;
    this.lastOrderedQty = order.qty;

    this.pendingOrder = {
      id: order.id,
      qty: order.qty,
      phrase,
      sentAt: Date.now(),
      scanStartedAt: 0,
      quotes: new Map,
      rejections: new Set,
      partialHint: null
    };

    const spoke = await this.speakOrder(phrase);
    if (!spoke) {
      this.log(`could not send public chat "${phrase}" — pausing hub orders for 3 min`);
      if (this.afterQuartermasterHubStep(order.id, 0, "chat_send_failed"))
        return;
      this.pendingOrder = null;
      this.mode = "listen";
      return;
    }

    this.pendingOrder.scanStartedAt = Date.now();
    this.log(`asked "${phrase}" — scanning hub chat for ${scanSecs}s before deciding...`);
  },

  async handlePendingOrder() {
    if (!this.isHubTradeEnabled()) {
      this.pendingOrder = null;
      this.mode = "waiting";
      this.deadline = Date.now() + 1000;
      return;
    }
    const order = this.pendingOrder;
    if (!order)
      return;

    const now = Date.now();
    const scanMs = 8000;
    const started = order.scanStartedAt || order.sentAt;
    const remainingMs = scanMs - (now - started);

    if (remainingMs > 0) {
      const secs = Math.ceil(remainingMs / 1000);
      this.status = `scanning ${itemName(order.id)} (${secs}s left | ${order.quotes.size} quotes)`;
      await Execution.delayTicks(1);
      return;
    }

    const spendable = Math.min(this.spendableCoins(), invCoins());
    const allQuotes = [...order.quotes.values()]
      .filter((q) => !this.isVendorBlockedForItem(q.partner, order.id))
      .sort((a, b) => a.unitPrice - b.unitPrice || a.totalPrice - b.totalPrice);

    const summaryStr = allQuotes.map((q) => `${q.partner}: ${n(q.totalPrice)}gp (${n(q.unitPrice)}ea)`).join(" | ");
    this.log(`scan finished for ${itemName(order.id)}: ${allQuotes.length} quotes${summaryStr ? ` [${summaryStr}]` : ""} | spendable: ${n(spendable)}gp (${order.rejections.size} rejected)`);

    const affordableQuotes = allQuotes.filter((q) => q.totalPrice <= spendable && q.totalPrice <= this.dealCap() && q.unitPrice <= this.unitCapFor(order.id));
    if (affordableQuotes.length > 0) {
      const [best, ...backups] = affordableQuotes;
      this.log(`trading cheapest quote: ${best.partner} — ${n(best.qty)} x ${itemName(order.id)} = ${n(best.totalPrice)}gp (${n(best.unitPrice)}ea)`);
      this.pendingOrder = null;
      this.activeDeal = this.buildDealFromQuote(best, backups);
      this.tradeStartedAt = Date.now();
      this.tradeLastRequestAt = 0;
      this.mode = "trade";
      return;
    }

    if (allQuotes.length > 0) {
      const cheapest = allQuotes[0];
      const canBuyQty = Math.floor(spendable / Math.max(1, cheapest.unitPrice));
      if (canBuyQty >= 1 && canBuyQty < order.qty) {
        this.log(`cheapest is ${n(cheapest.totalPrice)}gp (${n(cheapest.unitPrice)}ea) > ${n(spendable)}gp; re-asking for x${n(canBuyQty)}`);
        this.pendingOrder = null;
        await this.startHubOrder({ id: order.id, qty: canBuyQty });
        return;
      }
      this.log(`cannot afford ${cheapest.partner} (${n(cheapest.totalPrice)}gp > ${n(spendable)}gp); moving on & will earn GP`);
      if (this.afterQuartermasterHubStep(order.id, 0, "over_budget"))
        return;
      this.goldShortfallTarget = Math.max(this.goldShortfallTarget, cheapest.totalPrice + this.settings.num("coinReserve", 2000));
      this.pendingOrder = null;
      this.mode = "listen";
      return;
    }

    if (order.partialHint && order.partialHint > 0 && order.partialHint < order.qty) {
      const smaller = order.partialHint;
      this.pendingOrder = null;
      await this.startHubOrder({ id: order.id, qty: smaller });
      return;
    }

    this.log(`no quotes for ${itemName(order.id)} after full scan — moving on`);
    if (this.afterQuartermasterHubStep(order.id, 0, "no_quotes"))
      return;
    this.pendingOrder = null;
    this.mode = "listen";
  },

  buildDealFromQuote(quote, fallbackQuotes = []) {
    return {
      side: "buy",
      isVendor: true,
      partner: quote.partner,
      id: quote.id,
      maxQty: quote.qty,
      advertisedUnitPrice: null,
      quotedTotal: quote.totalPrice,
      quotedQty: quote.qty,
      itemsFirstSeenAt: 0,
      lastObservedQty: 0,
      fallbackQuotes,
      agreedQty: 0,
      agreedCost: 0,
      aborted: false
    };
  },

  fallbackOrExitDeal(reason) {
    const deal = this.activeDeal;
    if (deal && Array.isArray(deal.fallbackQuotes) && deal.fallbackQuotes.length > 0) {
      const next = deal.fallbackQuotes.shift();
      if (next && !this.isVendorBlockedForItem(next.partner, next.id)) {
        this.log(`${reason} — trying next quote from scan: ${next.partner} (${n(next.totalPrice)}gp)`);
        this.activeDeal = this.buildDealFromQuote(next, deal.fallbackQuotes);
        this.tradeStartedAt = Date.now();
        this.tradeLastRequestAt = 0;
        this.mode = "trade";
        return;
      }
    }
    this.log(reason);
    if (deal && this.afterQuartermasterHubStep(deal.id, 0, reason))
      return;
    this.activeDeal = null;
    this.mode = "listen";
  },

  pickHubBuyerForItem(itemId) {
    if (!this.isHubTradeEnabled())
      return null;
    const now = Date.now();
    const floor = this.lowestSalePrice(itemId);
    const isLowBidder = (name) => now < (this.lowBidders.get(`${normalizeName(name)}:${itemId}`) ?? 0);
    let best = null;
    for (const offer of this.buyerOffers.values()) {
      if (offer.id !== itemId || now - offer.seenAt > 300000 || offer.unitPrice < floor || isLowBidder(offer.buyer))
        continue;
      if (this.isVendorBlockedForItem(offer.buyer, itemId))
        continue;
      if (!findNearbyPlayer(offer.buyer, 25))
        continue;
      if (!best || offer.unitPrice > best.unitPrice)
        best = { partner: offer.buyer, minUnitPrice: offer.unitPrice };
    }
    if (best)
      return best;

    for (const bot of this.merchantBots.values()) {
      if (!bot.canSellDirect || this.isVendorBlockedForItem(bot.name, itemId) || isLowBidder(bot.name))
        continue;
      if (!findNearbyPlayer(bot.name, 25))
        continue;
      return { partner: bot.name, minUnitPrice: floor };
    }
    return null;
  },

  // The least for one of an item: half of what it costs, and with a strange quote around still a quarter of the usual price.
  lowestSalePrice(itemId) {
    return Math.max(1, Math.ceil((this.referencePrice(itemId) ?? 0) / 2), Math.ceil((MARKET_BASELINE[itemId] ?? 0) / 4));
  },

  // --------------------------------------------------------------------------
  // Two-Way Safe Trade Engine
  // --------------------------------------------------------------------------
  // Price book: every quote a trusted vendor says in chat (even to someone else) is a price for that item.
  notePrice(vendor, id, qty, total, unit, fromMesh = false, peerLabel = "") {
    const each = unit ?? (qty ? Math.ceil(total / qty) : total);
    if (!(each > 0))
      return;
    const now = Date.now();
    const key = `${normalizeName(vendor)}:${id}`;
    const prev = this.priceBook.get(key);
    this.priceBook.set(key, { vendor, id, unit: each, at: now });
    const hist = this.priceHistory.get(id);
    if (!hist || now - hist.at > 6 * 3600000 || each < hist.unit)
      this.priceHistory.set(id, { unit: each, vendor, at: now });
    if (!prev || prev.unit !== each) {
      const wanted = (this.wantedMap.get(id) ?? 0) > 0;
      if (!fromMesh) {
        this.log(`price seen: ${vendor} ${itemName(id)} @ ${n(each)}ea${wanted ? " (needed)" : ""}`);
      } else if (wanted) {
        this.log(`mesh price (${peerLabel || "peer"}): ${vendor} ${itemName(id)} @ ${n(each)}ea (needed)`);
      }
    }
    if (!fromMesh)
      this.meshBroadcastPrice(vendor, id, each);
  },

  // Cheapest fresh (10 min) price for an item from a vendor we can still use.
  cheapestKnown(id) {
    const now = Date.now();
    let best = null;
    for (const [key, p] of this.priceBook) {
      if (now - p.at > 600000) {
        this.priceBook.delete(key);
        continue;
      }
      if (p.id !== id || this.isVendorBlockedForItem(p.vendor, id))
        continue;
      if (!best || p.unit < best.unit)
        best = p;
    }
    return best;
  },

  logPriceBook() {
    const rows = [...this.priceBook.values()].filter((p) => (this.wantedMap.get(p.id) ?? 0) > 0)
      .sort((a, b) => a.unit - b.unit).slice(0, 12);
    if (rows.length)
      this.log(`market board: ${rows.map((p) => `${itemName(p.id)} ${n(p.unit)}ea (${p.vendor})`).join(" | ")}`);
  },

  // Called once a trade we confirmed has closed: count it only if the inventory really changed.
  async finishDeal(deal) {
    const itemIds = idsForItem(deal.id);
    const baseName = itemName(deal.id);
    deal.confirmed = false;
    if (deal.side === "buy") {
      await Execution.delayUntil(() => countHeld(itemIds) - deal.pre.held >= deal.agreedQty, 3000);
      const gained = countHeld(itemIds) - deal.pre.held;
      const spent = deal.pre.coins - invCoins();
      if (gained >= deal.agreedQty && spent > 0 && spent <= deal.agreedCost) {
        this.log(`bought ${n(gained)} x ${baseName} from ${deal.partner} for ${n(spent)}gp`);
        this.activeDeal = null;
        if (this.isAtTradingHub() && await this.openBankReady()) {
          // During Quartermaster buying, deposit EVERY purchased tool/gear item (keep only Coins) so tools never clog pack!
          const keepList = this.isQuartermasterHubBuying() ? ["Coins"] : this.keepNamesInPack(this.isHubTradeEnabled());
          await safeDepositAllExcept(keepList);
          await this.closeBankAndSync();
        }
        if (this.afterQuartermasterHubStep(deal.id, gained, ""))
          return;
        this.needsReaudit = true;
        return;
      }
      this.log(`trade with ${deal.partner} closed but nothing changed (items +${gained}, coins -${spent}); not counted`);
    } else {
      await Execution.delayUntil(() => invCoins() - deal.pre.coins >= deal.agreedCost, 3000);
      const earned = invCoins() - deal.pre.coins;
      if (earned >= deal.agreedCost) {
        this.log(`sold ${n(deal.agreedQty)} x ${baseName} to ${deal.partner} for ${n(earned)}gp`);
        this.activeDeal = null;
        this.needsReaudit = true;
        return;
      }
      this.log(`trade with ${deal.partner} closed but no coins arrived; not counted`);
    }
    deal.agreedQty = 0;
    this.fallbackOrExitDeal(`${deal.partner} trade did not complete`);
  },

  dealCap() {
    return Math.max(0, this.settings.num("maxSpendPerDeal", 200000));
  },

  // Highest price each from the priceLimits setting; Infinity when the item has none.
  unitCapFor(id) {
    const raw = String(this.settings.str("priceLimits", "") ?? "");
    if (this._limitsRaw !== raw) {
      this._limitsRaw = raw;
      this._limits = new Map;
      for (const part of raw.split(",")) {
        const m = /^\s*(.+?)\s*[:=]\s*(\d+)\s*(k)?\s*$/i.exec(part);
        if (m && Number(m[2]) > 0)
          this._limits.set(normalizeName(m[1]), Number(m[2]) * (m[3] ? 1000 : 1));
      }
    }
    return this._limits.get(normalizeName(itemName(id))) ?? Infinity;
  },

  async handleTrade() {
    if (!this.isHubTradeEnabled()) {
      if (Trade.active()) {
        this.log("declining trade (hub trading is OFF)");
        await Trade.decline();
      }
      this.activeDeal = null;
      this.pendingOrder = null;
      this.mode = "waiting";
      this.deadline = Date.now() + 1000;
      return;
    }
    const deal = this.activeDeal;

    if (!deal) {
      if (Trade.active()) {
        this.log("declining unsolicited trade");
        await Trade.decline();
      }
      this.mode = this.isQuartermasterHubBuying() ? "mesh_quartermaster" : "listen";
      return;
    }

    if (deal.aborted) {
      if (Trade.active())
        await Trade.decline();
      this.fallbackOrExitDeal(`deal with ${deal.partner} aborted`);
      return;
    }

    // The time limit is for a trade that stands still: every new screen or changed offer starts it again, up to three minutes.
    if (Trade.active()) {
      deal.openedAt ??= Date.now();
      const sig = [Trade.onConfirmScreen(), ...[Trade.myOffer(), Trade.theirOffer()].map((o) => (o ?? []).map((i) => `${i.id}:${i.count}`).join())].join("|");
      if (sig !== deal.screenSig) {
        deal.screenSig = sig;
        if (Date.now() - deal.openedAt < HUB_TRADE_MAX_MS)
          deal.movedAt = Date.now();
      }
    }
    if (Date.now() - Math.max(this.tradeStartedAt, deal.movedAt ?? 0) > 45000 && !(deal.confirmed && !Trade.active())) {
      if (Trade.active())
        await Trade.decline();
      if (deal.side === "sell") {
        this.lowBidders.set(`${normalizeName(deal.partner)}:${deal.id}`, Date.now() + LOW_BIDDER_MS);
        this.log(`no sale of ${itemName(deal.id)} to ${deal.partner} at ${n(deal.minUnitPrice ?? 1)}gp each or more - not asked again for ${LOW_BIDDER_MS / 60000} min`);
      }
      this.fallbackOrExitDeal(`trade with ${deal.partner} (${itemName(deal.id)}) timed out`);
      return;
    }

    // Both have accepted the offer: the window is gone for a moment before the confirm screen opens. Nothing is asked again meanwhile,
    // and the coins on the table are not missing.
    if (!Trade.active() && !deal.confirmed && deal.offerAcceptedAt && Date.now() - deal.offerAcceptedAt < TRADE_SCREEN_GAP_MS) {
      await Execution.delayTicks(1);
      return;
    }

    // Ensure coins are in inventory before opening trade (never abort if no exact quote yet and we already carry coins)
    if (deal.side === "buy" && !Trade.active() && !deal.confirmed) {
      const knownCost = deal.quotedTotal ?? (deal.advertisedUnitPrice ? deal.maxQty * deal.advertisedUnitPrice : null);
      if (knownCost !== null) {
        if (invCoins() < knownCost) {
          if (!await this.withdrawCoinsAtHub(knownCost)) {
            this.fallbackOrExitDeal(`short on coins for ${deal.partner} (${n(knownCost)}gp needed, inv=${n(invCoins())}gp)`);
            return;
          }
        }
      } else if (invCoins() <= 0) {
        await this.topUpCoinsAtHub(this.spendableCoins());
        if (invCoins() <= 0) {
          this.fallbackOrExitDeal(`no coins available for ${deal.partner}`);
          return;
        }
      }
    }

    if (!Trade.active()) {
      if (deal.confirmed) {
        await this.finishDeal(deal);
        return;
      }
      deal.offerAcceptedAt = 0;
      deal.openedAt = undefined;
      deal.pre = { coins: invCoins(), held: countHeld(idsForItem(deal.id)) };
      deal.partnerWaitSince = undefined;
      const targetPlayer = findNearbyPlayer(deal.partner, 25);
      if (!targetPlayer) {
        const visibleNames = getAllNearbyPlayers(25)
          .map((p) => cleanUsername(p?.name))
          .filter(Boolean)
          .slice(0, 12);
        this.log(`lookup warning: '${deal.partner}' not matched via Players query (nearby: ${visibleNames.join(", ") || "none"}) — trying direct Trade.request`);
      }
      if (Date.now() - this.tradeLastRequestAt > 4000) {
        this.status = `${deal.side === "buy" ? "buying" : "selling"} ${itemName(deal.id)} w/ ${deal.partner}`;
        this.log(`requesting trade with ${deal.partner} for ${n(deal.maxQty)} x ${itemName(deal.id)}${deal.quotedTotal ? ` (${n(deal.quotedTotal)}gp)` : ""}`);
        await this.sendVerifiedTradeRequest(targetPlayer, deal.partner);
        this.tradeLastRequestAt = Date.now();
      }
      await Execution.delayTicks(2);
      return;
    }

    // The partner must be known and must be the one we meant to trade with.
    // No name on the confirm screen: it belongs to the partner whose offer we checked and accepted.
    const partnerLabel = Trade.partner() || (deal.offerAcceptedAt && Trade.onConfirmScreen() ? deal.partner : null);
    if (!partnerLabel) {
      deal.partnerWaitSince ??= Date.now();
      if (Date.now() - deal.partnerWaitSince > 6000) {
        await Trade.decline();
        this.fallbackOrExitDeal("trade opened but partner name never appeared");
        return;
      }
      await Execution.delayTicks(1);
      return;
    }
    if (normalizeName(partnerLabel) !== normalizeName(deal.partner)) {
      this.log(`partner mismatch (${partnerLabel} != ${deal.partner}), declining`);
      await Trade.decline();
      if (this.afterQuartermasterHubStep(deal.id, 0, "partner_mismatch"))
        return;
      this.activeDeal = null;
      this.mode = "listen";
      return;
    }

    const itemIds = idsForItem(deal.id);
    const baseName = itemName(deal.id);
    const COIN_IDS = [COINS_ID];
    const settle = async (message) => {
      if (Trade.active())
        await Trade.decline();
      this.fallbackOrExitDeal(message);
    };
    deal.pre ??= { coins: invCoins(), held: countHeld(itemIds) };

    // --- BUY FLOW ---
    if (deal.side === "buy") {
      if (Trade.onOfferScreen()) {
        const theirs = inspectPanel(Trade.theirOffer(), itemIds, baseName);
        const mine = inspectPanel(Trade.myOffer(), COIN_IDS);
        if (mine.foreign) {
          await settle(`unexpected item in our own offer with ${deal.partner}`);
          return;
        }
        if (theirs.foreign) {
          this.log(`ALERT: ${deal.partner} offered something other than ${baseName}; declining.`);
          await settle(`${deal.partner} offered the wrong item`);
          return;
        }
        if (theirs.qty <= 0) {
          this.status = `waiting for ${deal.partner} to offer ${baseName}`;
          await Execution.delayTicks(2);
          return;
        }
        const offeredQty = theirs.qty;
        if (offeredQty > deal.maxQty) {
          this.log(`ALERT: ${deal.partner} offered ${n(offeredQty)} but we only agreed to ${n(deal.maxQty)}; declining.`);
          await settle(`${deal.partner} offered more than the agreed amount`);
          return;
        }

        if (offeredQty !== deal.lastObservedQty) {
          deal.lastObservedQty = offeredQty;
          deal.itemsFirstSeenAt = Date.now();
          if (deal.quotedQty !== null && deal.quotedQty !== offeredQty) {
            deal.quotedTotal = null;
            deal.quotedQty = null;
          }
        }
        // Their offer must sit unchanged for a few seconds before we commit coins.
        if (Date.now() - deal.itemsFirstSeenAt < 3000) {
          this.status = `checking ${deal.partner}'s offer (x${n(offeredQty)})`;
          await Execution.delayTicks(2);
          return;
        }

        const chatTotalReady = deal.quotedTotal !== null && (deal.quotedQty === null || deal.quotedQty === offeredQty);

        if (deal.isVendor && !chatTotalReady) {
          if (Date.now() - deal.itemsFirstSeenAt > 10000) {
            await settle(`${deal.partner} did not announce required GP total in chat`);
            return;
          }
          this.status = `reading ${deal.partner}'s chat total (x${n(offeredQty)})`;
          await Execution.delayTicks(2);
          return;
        }

        const exactCost = chatTotalReady
          ? deal.quotedTotal
          : (deal.advertisedUnitPrice ? offeredQty * deal.advertisedUnitPrice : 0);

        if (exactCost <= 0) {
          await Execution.delayTicks(2);
          return;
        }

        const unitCap = this.unitCapFor(deal.id);
        if (exactCost > this.dealCap() || exactCost / offeredQty > unitCap) {
          this.log(`ALERT: ${deal.partner} wants ${n(exactCost)}gp for ${n(offeredQty)} x ${baseName} (${n(exactCost / offeredQty)}ea) — over the limit; declining.`);
          await settle(`${deal.partner} price over limit`);
          return;
        }

        const myGp = mine.qty;
        const availableCoins = invCoins() + myGp;
        if (exactCost > availableCoins) {
          this.goldShortfallTarget = Math.max(this.goldShortfallTarget, exactCost + this.settings.num("coinReserve", 2000));
          await settle(`${deal.partner} wants ${n(exactCost)}gp (carrying: ${n(availableCoins)}gp)`);
          return;
        }

        this.status = `offering ${n(exactCost)}gp for ${n(offeredQty)} x ${baseName}`;
        if (myGp !== exactCost) {
          if (myGp > 0) {
            await Trade.removeAll();
            await Execution.delayTicks(2);
          }
          const ok = await this.safeOfferCoins(exactCost);
          if (!ok) {
            await settle(`failed to offer exact ${n(exactCost)}gp`);
            return;
          }
          await Execution.delayTicks(2);
          return;
        }

        deal.agreedQty = offeredQty;
        deal.agreedCost = exactCost;
        await Trade.accept();
        deal.offerAcceptedAt = Date.now();
        await Execution.delayTicks(2);
        return;
      }

      if (Trade.onConfirmScreen()) {
        if (typeof reader?.tradeConfirmReady === "function" && !reader.tradeConfirmReady()) {
          await Execution.delayTicks(1);
          return;
        }
        const screen = typeof reader?.tradeConfirmOffers === "function"
          ? reader.tradeConfirmOffers()
          : { theirs: Trade.theirOffer(), mine: Trade.myOffer() };
        const theirs = inspectPanel(screen.theirs, itemIds, baseName);
        const mine = inspectPanel(screen.mine, COIN_IDS);
        const chatMismatch = deal.quotedTotal !== null
          && (deal.quotedQty === null || deal.quotedQty === theirs.qty)
          && mine.qty !== deal.quotedTotal;

        if (!deal.agreedQty || theirs.foreign || mine.foreign || theirs.qty !== deal.agreedQty || mine.qty !== deal.agreedCost || chatMismatch) {
          this.log(`ALERT: trade confirm mismatch with ${deal.partner} (qty=${theirs.qty}/${deal.agreedQty}, gp=${mine.qty}/${deal.agreedCost}, foreign=${theirs.foreign || mine.foreign}, chatTotal=${deal.quotedTotal}); declining.`);
          this.blacklist.add(normalizeName(deal.partner));
          await Trade.decline();
          if (this.afterQuartermasterHubStep(deal.id, 0, "confirm_mismatch"))
            return;
          this.activeDeal = null;
          this.mode = "listen";
          return;
        }
        deal.confirmed = true;
        await Trade.accept();
        await Execution.delayUntil(() => !Trade.active(), 8000);
        if (!Trade.active())
          await this.finishDeal(deal);
        return;
      }
    }

    // --- SELL FLOW ---
    if (deal.side === "sell") {
      if (Trade.onOfferScreen()) {
        this.status = `selling ${baseName} to ${deal.partner}`;
        const mine = inspectPanel(Trade.myOffer(), itemIds, baseName);
        const theirs = inspectPanel(Trade.theirOffer(), COIN_IDS);
        if (mine.foreign || theirs.foreign) {
          await settle(`unexpected items on the table with ${deal.partner}`);
          return;
        }
        if (mine.qty <= 0) {
          if (invCount(baseName) > 0) {
            await this.safeOfferAllItem(baseName);
            await Execution.delayTicks(3);
            return;
          }
          await Trade.decline();
          this.activeDeal = null;
          this.mode = "listen";
          return;
        }
        const sig = `${mine.qty}:${theirs.qty}`;
        if (sig !== deal.lastSig) {
          deal.lastSig = sig;
          deal.itemsFirstSeenAt = Date.now();
        }
        const minAccept = mine.qty * Math.max(1, deal.minUnitPrice ?? 1);
        if (theirs.qty < minAccept || Date.now() - deal.itemsFirstSeenAt < 3000) {
          await Execution.delayTicks(2);
          return;
        }
        deal.agreedQty = mine.qty;
        deal.agreedCost = theirs.qty;
        await Trade.accept();
        deal.offerAcceptedAt = Date.now();
        await Execution.delayTicks(2);
        return;
      }

      if (Trade.onConfirmScreen()) {
        if (typeof reader?.tradeConfirmReady === "function" && !reader.tradeConfirmReady()) {
          await Execution.delayTicks(1);
          return;
        }
        const screen = typeof reader?.tradeConfirmOffers === "function"
          ? reader.tradeConfirmOffers()
          : { mine: Trade.myOffer(), theirs: Trade.theirOffer() };
        const mine = inspectPanel(screen.mine, itemIds, baseName);
        const theirs = inspectPanel(screen.theirs, COIN_IDS);
        if (!deal.agreedQty || mine.foreign || theirs.foreign || mine.qty !== deal.agreedQty || theirs.qty < deal.agreedCost) {
          this.log(`ALERT: ${deal.partner} changed the trade on confirm! Blacklisting.`);
          this.blacklist.add(normalizeName(deal.partner));
          await Trade.decline();
          this.activeDeal = null;
          this.mode = "listen";
          return;
        }
        deal.confirmed = true;
        await Trade.accept();
        await Execution.delayUntil(() => !Trade.active(), 8000);
        if (!Trade.active())
          await this.finishDeal(deal);
        return;
      }
    }

    await Execution.delayTicks(2);
  },

  async topUpCoinsAtHub(targetAmount) {
    if (invCoins() >= targetAmount)
      return true;
    if (!await this.walkToTradingHub())
      return false;
    if (!await this.openBankReady())
      return false;

    const inBank = bankCoins();
    const needMore = Math.max(0, targetAmount - invCoins());
    if (needMore > 0 && inBank > 0)
      await safeWithdrawByName("Coins", Math.min(needMore, inBank));
    await this.closeBankAndSync();
    return invCoins() > 0;
  },

  async withdrawCoinsAtHub(amountNeeded) {
    return await this.withdrawCoinsAtBank(amountNeeded, true);
  },

  // ---- Prices ------------------------------------------------------------------------------
  // Best guess at what an item costs: a fresh quote, else the last one we saw (14 days), else the hub snapshot.
  referencePrice(id) {
    const fresh = this.cheapestKnown(id);
    if (fresh)
      return fresh.unit;
    const hist = this.priceHistory.get(id);
    if (hist && Date.now() - hist.at < 14 * 86400000)
      return hist.unit;
    return MARKET_BASELINE[id] ?? null;
  }
};
