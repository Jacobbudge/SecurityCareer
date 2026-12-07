import ICAL from "ical.js";

export interface ParsedEvent {
  uid: string;
  title: string;
  start: string; // ISO 8601, UTC
  end: string | null;
}

export interface ParseResult {
  events: ParsedEvent[];
  truncated: boolean;
}

const MAX_ITERATIONS_PER_SERIES = 5000;

/** Parse an ICS feed into events overlapping [windowStart, windowEnd]. Expands recurring events. */
export function parseIcs(
  text: string,
  windowStart: Date,
  windowEnd: Date,
  maxEvents = 1500,
): ParseResult {
  // Fresh timezone registry per parse, then register any VTIMEZONE blocks in the feed.
  ICAL.TimezoneService.reset();
  const root = new ICAL.Component(ICAL.parse(text));
  for (const vtz of root.getAllSubcomponents("vtimezone")) {
    ICAL.TimezoneService.register(vtz);
  }

  const masters = new Map<string, InstanceType<typeof ICAL.Event>>();
  const exceptions: InstanceType<typeof ICAL.Event>[] = [];
  const standalone: InstanceType<typeof ICAL.Event>[] = [];

  for (const vevent of root.getAllSubcomponents("vevent")) {
    let ev: InstanceType<typeof ICAL.Event>;
    try {
      ev = new ICAL.Event(vevent);
    } catch {
      continue; // skip malformed event
    }
    if (!ev.uid || !ev.startDate) continue;
    if (ev.isRecurrenceException()) exceptions.push(ev);
    else masters.set(ev.uid, ev);
  }
  for (const ex of exceptions) {
    const master = masters.get(ex.uid);
    if (master) master.relateException(ex);
    else standalone.push(ex);
  }

  const out: ParsedEvent[] = [];
  let truncated = false;
  const push = (e: ParsedEvent) => {
    if (out.length >= maxEvents) {
      truncated = true;
      return false;
    }
    out.push(e);
    return true;
  };

  const overlaps = (s: Date, e: Date) => e >= windowStart && s <= windowEnd;
  const isCancelled = (ev: InstanceType<typeof ICAL.Event>) =>
    String(ev.component.getFirstPropertyValue("status") ?? "").toUpperCase() === "CANCELLED";

  for (const ev of [...masters.values(), ...standalone]) {
    if (ev.isRecurring()) {
      const it = ev.iterator();
      let n = 0;
      let occ = it.next();
      while (occ && n < MAX_ITERATIONS_PER_SERIES) {
        n++;
        const start = occ.toJSDate();
        if (start > windowEnd) break;
        const details = ev.getOccurrenceDetails(occ);
        const item = details.item;
        if (!isCancelled(item)) {
          const s = details.startDate.toJSDate();
          const e = details.endDate ? details.endDate.toJSDate() : s;
          if (overlaps(s, e)) {
            const ok = push({
              uid: `${ev.uid}__${occ.toICALString()}`,
              title: item.summary || "(no title)",
              start: s.toISOString(),
              end: e.toISOString(),
            });
            if (!ok) return { events: out, truncated };
          }
        }
        occ = it.next();
      }
    } else if (!isCancelled(ev)) {
      const s = ev.startDate.toJSDate();
      const e = ev.endDate ? ev.endDate.toJSDate() : s;
      if (overlaps(s, e)) {
        const ok = push({
          uid: ev.uid,
          title: ev.summary || "(no title)",
          start: s.toISOString(),
          end: e.toISOString(),
        });
        if (!ok) return { events: out, truncated };
      }
    }
  }
  out.sort((a, b) => a.start.localeCompare(b.start));
  return { events: out, truncated };
}

/** Remove obvious identifiers from calendar titles (emails, URLs, IPs, hostnames). */
export function scrubTitle(title: string): string {
  return title
    .replace(/https?:\/\/\S+/gi, "[redacted]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted]")
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, "[redacted]")
    .replace(/\b(?:[0-9a-f]{1,4}:){3,7}[0-9a-f]{1,4}\b/gi, "[redacted]")
    .replace(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|co\.uk|uk|local|corp|internal|lan)\b/gi, "[redacted]")
    .slice(0, 200)
    .trim();
}

/** Validate a user-supplied feed URL before the server fetches it (basic SSRF guard). */
export function normaliseFeedUrl(raw: string): URL {
  const swapped = raw.trim().replace(/^webcal:\/\//i, "https://");
  const url = new URL(swapped);
  if (url.protocol !== "https:") throw new Error("Feed URL must use https");
  if (url.username || url.password) throw new Error("Feed URL must not contain credentials");
  const host = url.hostname.toLowerCase();
  const isIpLiteral = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":") || host.startsWith("[");
  if (isIpLiteral) throw new Error("IP addresses are not allowed in feed URLs");
  if (!host.includes(".")) throw new Error("Feed host must be a public domain name");
  if (/(^|\.)(localhost|local|internal|lan|corp|home|intranet)$/.test(host)) {
    throw new Error("Feed host must be a public domain name");
  }
  if (url.port && url.port !== "443") throw new Error("Only the default HTTPS port is allowed");
  return url;
}
