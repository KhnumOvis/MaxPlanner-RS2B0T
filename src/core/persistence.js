// src/core/persistence.js: Quota-Safe localStorage + Stale Mesh Reaping

export function storeKey(name) {
  return `maxplanner:v1:${String(name || "unknown").toLowerCase()}`;
}

export function storeRead(key) {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// For what must never be taken for empty by mistake: "none" only when there really is nothing. A failed read is "unreadable",
// anything that is not what we wrote is "damaged". The caller then leaves it as it is.
export function storeReadStrict(key, isValid) {
  let raw;
  try {
    raw = globalThis.localStorage.getItem(key);
  } catch {
    return { state: "unreadable" };
  }
  if (raw === null)
    return { state: "none" };
  if (typeof raw !== "string")
    return { state: "unreadable" };
  try {
    const value = JSON.parse(raw);
    return isValid(value) ? { state: "ok", value } : { state: "damaged" };
  } catch {
    return { state: "damaged" };
  }
}

function reapStaleMeshStorage() {
  const now = Date.now();
  let removed = 0;
  try {
    const ls = globalThis.localStorage;
    if (!ls || typeof ls.length !== "number")
      return 0;
    const keys = [];
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k && k.startsWith("maxplanner:mesh:"))
        keys.push(k);
    }
    for (const k of keys) {
      try {
        const raw = ls.getItem(k);
        if (!raw) {
          ls.removeItem(k);
          removed++;
          continue;
        }
        const parsed = JSON.parse(raw);
        if (k.includes(":outbox:")) {
          const newestAt = Array.isArray(parsed) ? (parsed[parsed.length - 1]?.at ?? 0) : 0;
          if (!newestAt || now - newestAt > 45000) {
            ls.removeItem(k);
            removed++;
          }
        } else if (k.includes(":peer:")) {
          if (!parsed?.at || now - parsed.at > 60000) {
            ls.removeItem(k);
            removed++;
          }
        } else if (k.includes(":bankcache:")) {
          if (!parsed?.at || now - parsed.at > 600000) {
            ls.removeItem(k);
            removed++;
          }
        } else if (k.includes(":qm_directive:")) {
          if (!parsed?.expiresAt || now > parsed.expiresAt) {
            ls.removeItem(k);
            removed++;
          }
        }
      } catch {
        try { ls.removeItem(k); removed++; } catch { /* ignore */ }
      }
    }
  } catch { /* ignore */ }
  return removed;
}

function evictOldestMeshKey(ls, excludeKey, kindSegment) {
  let oldestKey = null;
  let oldestAt = Infinity;
  for (let i = 0; i < ls.length; i++) {
    const k = ls.key(i);
    if (!k || k === excludeKey || !k.startsWith("maxplanner:mesh:") || !k.includes(kindSegment))
      continue;
    let at;
    try {
      const parsed = JSON.parse(ls.getItem(k) || "null");
      at = typeof parsed?.at === "number" ? parsed.at : 0;
    } catch {
      at = 0;
    }
    if (at < oldestAt) {
      oldestAt = at;
      oldestKey = k;
    }
  }
  if (!oldestKey)
    return false;
  try {
    ls.removeItem(oldestKey);
    return true;
  } catch {
    return false;
  }
}

export function storeWrite(key, value) {
  const ls = globalThis.localStorage;
  if (!ls)
    return false;
  const payload = JSON.stringify(value);
  try {
    ls.setItem(key, payload);
    return true;
  } catch (err) {
    // On QuotaExceededError across 20-30 MultiBox tabs:
    // 1) Reap expired mesh keys, 2) LRU-evict oldest bankcache entries.
    const isQuota = err && (err.name === "QuotaExceededError" || err.code === 22 || err.code === 1014 || /quota/i.test(String(err.message ?? "")));
    if (!isQuota)
      return false;
    if (reapStaleMeshStorage() > 0) {
      try {
        ls.setItem(key, payload);
        return true;
      } catch { /* fall through to LRU eviction */ }
    }
    // Bank lists are written again every minute, so the oldest may go. Messages and orders stay: what is left of them after the
    // cleaning is still on its way. And nothing goes for a record that would not fit even then.
    let room = 0;
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k !== key && k?.startsWith("maxplanner:mesh:") && k.includes(":bankcache:"))
        room += k.length + (ls.getItem(k)?.length ?? 0);
    }
    if (room < payload.length - (ls.getItem(key)?.length ?? 0))
      return false;
    for (let step = 0; step < 40 && evictOldestMeshKey(ls, key, ":bankcache:"); step++) {
      try {
        ls.setItem(key, payload);
        return true;
      } catch { /* continue evicting oldest */ }
    }
    return false;
  }
}

export function storeRemove(key) {
  try {
    globalThis.localStorage?.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function storeKeysWithPrefix(prefix) {
  const keys = [];
  try {
    const ls = globalThis.localStorage;
    if (!ls || typeof ls.length !== "number")
      return keys;
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k && k.startsWith(prefix))
        keys.push(k);
    }
  } catch { /* ignore */ }
  return keys;
}

export function parseSpot(text) {
  const m = /^\s*(\d{3,5})\s*,\s*(\d{3,5})(?:\s*,\s*(\d{1,2}))?\s*$/.exec(String(text || ""));
  return m ? { x: Number(m[1]), z: Number(m[2]), extra: m[3] === undefined ? null : Number(m[3]) } : null;
}

export function fmtXp(v) {
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `${Math.round(v / 1e3)}k`;
  return String(Math.round(v));
}

export function fmtHours(h) {
  if (!Number.isFinite(h)) return "?";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}m`;
  if (h < 100) return `${h.toFixed(1)}h`;
  return `${Math.round(h / 24)}d`;
}
