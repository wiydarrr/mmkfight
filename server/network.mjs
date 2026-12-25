const WINDOW_MS = 60_000;
const LIMIT = 3;
const STRIKE_WINDOW = 180_000;
const MUTE = 600_000;

function addressGroup(ip) {
  if (!ip) return null;
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(ip)) {
    const octets = ip.split(".").map(Number);
    return octets.every(n => n <= 255) ? octets.join(".") : null;
  }
  if (!/^[\da-f:.]+$/i.test(ip) || !ip.includes(":")) return null;
  try {
    const address = new URL("http://[" + ip + "]/").hostname.slice(1, -1);
    const [left, right] = address.split("::");
    const groups = left ? left.split(":") : [];
    if (right !== undefined) {
      const tail = right ? right.split(":") : [];
      groups.push(...Array(8 - groups.length - tail.length).fill("0"), ...tail);
    }
    if (groups.slice(0, 6).join(":") === "0:0:0:0:0:ffff") {
      const high = parseInt(groups[6], 16), low = parseInt(groups[7], 16);
      return [high >> 8, high & 255, low >> 8, low & 255].join(".");
    }
    return groups.slice(0, 4).join(":") + "::/64";
  } catch {
    return null;
  }
}

export class NetworkLimit {
  constructor(sql) {
    this.sql = sql;
    sql.exec("CREATE TABLE IF NOT EXISTS chat_network (bucket TEXT PRIMARY KEY, stamps TEXT NOT NULL, expires INTEGER NOT NULL)");
    sql.exec("CREATE INDEX IF NOT EXISTS chat_network_expires ON chat_network(expires)");
    const stored = sql.exec("SELECT value FROM room_settings WHERE key='network-secret'").toArray()[0];
    this.secret = stored?.value ?? crypto.randomUUID();
    if (!stored) sql.exec("INSERT INTO room_settings VALUES('network-secret',?)", this.secret);
  }

  async bucket(ip) {
    const group = addressGroup(ip);
    if (!group) return null;
    const bytes = new TextEncoder().encode(this.secret + ":" + group);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  }

  reserve(bucket, now) {
    const old = this.sql.exec("SELECT stamps FROM chat_network WHERE bucket=?", bucket).toArray()[0];
    const stamps = old ? JSON.parse(old.stamps).filter(stamp => stamp > now - WINDOW_MS) : [];
    if (stamps.length >= LIMIT) return stamps[0] + WINDOW_MS - now;
    stamps.push(now);
    this.sql.exec("INSERT OR REPLACE INTO chat_network VALUES(?,?,?)", bucket, JSON.stringify(stamps), now + WINDOW_MS);
    return 0;
  }

  // Conserver les sanctions pendant les reconnexions et changements de pseudo.
  penalty(bucket, now, strike = false) {
    const key = "abuse-" + bucket;
    const row = this.sql.exec("SELECT stamps, expires FROM chat_network WHERE bucket=?", key).toArray()[0];
    const stamps = row && row.expires > now ? JSON.parse(row.stamps) : [];
    if (stamps.length >= 6) return row.expires - now;
    if (!strike) return 0;
    const recent = stamps.filter(time => time > now - STRIKE_WINDOW);
    recent.push(now);
    const muted = recent.length >= 6;
    const expires = now + (muted ? MUTE : STRIKE_WINDOW);
    this.sql.exec("INSERT OR REPLACE INTO chat_network VALUES(?,?,?)", key, JSON.stringify(recent), expires);
    return muted ? MUTE : 0;
  }

  deadline() {
    return this.sql.exec("SELECT MIN(expires) AS expires FROM chat_network").one().expires ?? Infinity;
  }

  prune(now) {
    this.sql.exec("DELETE FROM chat_network WHERE expires<=?", now);
  }
}
