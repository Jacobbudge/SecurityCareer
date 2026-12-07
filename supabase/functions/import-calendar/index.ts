import { createClient } from "npm:@supabase/supabase-js@2";
import { normaliseFeedUrl, parseIcs, scrubTitle } from "./ics.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_BYTES = 5 * 1024 * 1024;
const DAYS_BEHIND = 1;
const DAYS_AHEAD = 90;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

/** Fetch the feed, following at most 3 redirects and re-validating every hop. */
async function fetchFeed(start: URL): Promise<string> {
  let url = start;
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, {
      redirect: "manual",
      headers: { Accept: "text/calendar, text/plain;q=0.9, */*;q=0.1" },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new Error("Feed redirected without a location");
      url = normaliseFeedUrl(new URL(loc, url).toString());
      continue;
    }
    if (!res.ok) throw new Error(`Feed returned HTTP ${res.status}`);
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > MAX_BYTES) throw new Error("Feed is too large");
    const text = await res.text();
    if (text.length > MAX_BYTES) throw new Error("Feed is too large");
    return text;
  }
  throw new Error("Too many redirects");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const auth = req.headers.get("Authorization");
  if (!auth) return json({ error: "Not signed in" }, 401);

  // Everything runs as the signed-in user, so row-level security applies.
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: auth } } },
  );
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) return json({ error: "Not signed in" }, 401);
  const userId = userData.user.id;

  try {
    const { data: settings, error: sErr } = await supabase
      .from("user_settings")
      .select("ics_url, ics_title_mode")
      .maybeSingle();
    if (sErr) throw new Error("Could not read settings");
    if (!settings?.ics_url) return json({ error: "No calendar link saved yet" }, 400);

    const feedUrl = normaliseFeedUrl(settings.ics_url);
    const text = await fetchFeed(feedUrl);
    if (!/BEGIN:VCALENDAR/i.test(text.slice(0, 2000))) {
      return json({ error: "That link did not return a calendar feed" }, 422);
    }

    const now = Date.now();
    const windowStart = new Date(now - DAYS_BEHIND * 86_400_000);
    const windowEnd = new Date(now + DAYS_AHEAD * 86_400_000);
    const { events, truncated } = parseIcs(text, windowStart, windowEnd);

    const busy = settings.ics_title_mode === "busy";
    const rows = events.map((e) => ({
      user_id: userId,
      title: busy ? "Busy" : scrubTitle(e.title) || "(no title)",
      start: e.start,
      end: e.end,
      source: "ics",
      external_uid: e.uid,
    }));

    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await supabase
        .from("events")
        .upsert(rows.slice(i, i + 500), { onConflict: "user_id,source,external_uid" });
      if (error) throw new Error("Could not save events");
    }

    // Remove imported events in the window that no longer exist in the feed.
    const keep = new Set(rows.map((r) => r.external_uid));
    const { data: existing, error: eErr } = await supabase
      .from("events")
      .select("id, external_uid")
      .eq("source", "ics")
      .gte("start", windowStart.toISOString())
      .lte("start", windowEnd.toISOString());
    if (eErr) throw new Error("Could not check existing events");
    const staleIds = (existing ?? []).filter((r) => !keep.has(r.external_uid)).map((r) => r.id);
    for (let i = 0; i < staleIds.length; i += 200) {
      const { error } = await supabase.from("events").delete().in("id", staleIds.slice(i, i + 200));
      if (error) throw new Error("Could not remove old events");
    }

    await supabase
      .from("user_settings")
      .update({ ics_last_synced_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("user_id", userId);

    return json({ imported: rows.length, removed: staleIds.length, truncated, window_days: DAYS_AHEAD });
  } catch (err) {
    // Never log or return the feed URL: it is a secret.
    const message = err instanceof Error ? err.message : "Import failed";
    console.error("import-calendar failed:", message);
    return json({ error: message }, 500);
  }
});
