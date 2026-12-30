const BASE = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SOURCE_URL = "https://ceobnyikrudlxasyjukg.supabase.co/functions/v1/ptcg-archive-export";
const SOURCE_PUBLISHABLE_KEY = "sb_publishable_6uVBALI1T3lMZoFEUiLK4g__R7gv0fz";
const ORIGIN = "https://guoer11.github.io";
const TABLE = "tw_match_archive_imports";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "content-type,apikey,authorization",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Vary": "Origin",
  "Cache-Control": "no-store",
};
const reply = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: cors });

class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function db(path: string, body?: unknown, prefer?: string) {
  const response = await fetch(BASE + "/rest/v1/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      apikey: KEY,
      Authorization: "Bearer " + KEY,
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error("資料庫 HTTP " + response.status + (detail ? "：" + detail.slice(0, 160) : ""));
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function auth(req: Request) {
  const bearer = String(req.headers.get("authorization") || "");
  if (!bearer.startsWith("Bearer ")) return null;
  const response = await fetch(BASE + "/auth/v1/user", {
    headers: { apikey: KEY, Authorization: bearer },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    return null;
  }
  const user = await response.json();
  const access = await db("rpc/analysis_access_v530", { p_user: user.id });
  if (!access?.role) return null;
  return { id: String(user.id), role: String(access.role), bearer };
}

function validTid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9]{3,12}$/.test(value);
}

async function rateLimit(userId: string) {
  const allowed = await db("rpc/analysis_api_rate_allow", {
    p_user: userId,
    p_scope: "tw-match-archive",
    p_cost: 5,
  });
  if (allowed !== true) throw new ApiError(429, "查詢頻率過高，請稍後再試");
}

async function source(action: "list" | "get" | "images", bearer: string, tid?: string) {
  const response = await fetch(SOURCE_URL, {
    method: "POST",
    headers: {
      apikey: SOURCE_PUBLISHABLE_KEY,
      Authorization: bearer,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ action, ...(tid ? { tid } : {}) }),
    signal: AbortSignal.timeout(45000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result?.ok !== true) {
    throw new ApiError(response.status || 502, String(result?.error || "排名站封存資料讀取失敗"));
  }
  return result;
}

function withoutSignedUrls(value: any): any {
  if (Array.isArray(value)) return value.map(withoutSignedUrls);
  if (!value || typeof value !== "object") return value;
  const output: Record<string, any> = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === "preview_url" || key === "signed_url") continue;
    output[key] = withoutSignedUrls(item);
  }
  return output;
}

function mergeDeckSnapshots(incoming: any, previous: any) {
  const oldPlayers = new Map<string, any>(
    (previous?.players || []).map((player: any) => [String(player.player_id || "").toLowerCase(), player]),
  );
  const players = (incoming.players || []).map((player: any) => {
    const id = String(player.player_id || "").toLowerCase();
    const old = oldPlayers.get(id);
    const manual = player.manual_deck || old?.manual_deck || null;
    const official = player.official_deck || old?.official_deck || null;
    return {
      ...player,
      manual_deck: manual,
      official_deck: official,
      deck_name: official?.name || manual?.name || "",
      deck_source: official ? "官方" : manual?.origin || (manual ? "人工紀錄" : ""),
    };
  });
  const known = new Set(players.map((player: any) => player.player_id));
  for (const [id, old] of oldPlayers.entries()) {
    if (known.has(id) || (!old?.manual_deck && !old?.official_deck)) continue;
    players.push(old);
  }
  players.sort((a: any, b: any) => {
    if (a.rank != null && b.rank != null) return Number(a.rank) - Number(b.rank);
    if (a.rank != null) return -1;
    if (b.rank != null) return 1;
    return String(a.player_id).localeCompare(String(b.player_id));
  });
  const manualDecks = players.filter((player: any) => player.manual_deck).map((player: any) => ({
    player_id: player.player_id, ...player.manual_deck,
  }));
  const officialDecks = players.filter((player: any) => player.official_deck).map((player: any) => ({
    player_id: player.player_id, ...player.official_deck,
  }));
  return {
    ...incoming,
    players,
    manual_decks: manualDecks,
    official_decks: officialDecks,
    manual_deck_count: manualDecks.length,
    manual_picture_count: manualDecks.filter((deck: any) => !!deck.picture).length,
    official_deck_count: officialDecks.length,
    official_image_count: officialDecks.filter((deck: any) => !!deck.preview_path || !!deck.image_path).length,
  };
}

async function fingerprint(value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return [...hash].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function refreshPreviewUrls(stored: any, images: any[]) {
  const freshById = new Map<string, any>(
    (images || []).map((image: any) => [String(image.player_id || "").toLowerCase(), image]),
  );
  const refreshDeck = (deck: any, id: string) => {
    if (!deck) return deck;
    const current = freshById.get(id);
    const storedPath = deck.preview_path || deck.image_path;
    const freshPath = current?.preview_path || current?.image_path;
    if (current && storedPath && freshPath === storedPath && current.preview_url) {
      return { ...deck, preview_url: current.preview_url };
    }
    return deck;
  };
  const players = (stored.players || []).map((player: any) => {
    const id = String(player.player_id || "").toLowerCase();
    return { ...player, official_deck: refreshDeck(player.official_deck, id) };
  });
  const officialDecks = (stored.official_decks || []).map((deck: any) => {
    const id = String(deck.player_id || "").toLowerCase();
    return refreshDeck(deck, id);
  });
  return { ...stored, players, official_decks: officialDecks };
}

async function importedRows() {
  return await db(TABLE + "?select=tid,imported_at,last_imported_at,manual_deck_count,official_deck_count,official_updated_at,source_event_id&order=event_date.desc&limit=100");
}

async function listEvents(bearer: string) {
  const [sourceResult, imported] = await Promise.all([
    source("list", bearer),
    importedRows(),
  ]);
  const importedByTid = new Map((imported || []).map((row: any) => [String(row.tid), row]));
  const events = (sourceResult.events || []).map((event: any) => {
    const saved = importedByTid.get(String(event.tid));
    const importedOfficial = Number(saved?.official_deck_count || 0);
    return {
      ...event,
      imported: !!saved,
      imported_at: saved?.imported_at || null,
      last_imported_at: saved?.last_imported_at || null,
      imported_manual_deck_count: Number(saved?.manual_deck_count || 0),
      imported_official_deck_count: importedOfficial,
      official_update_available: !!saved && Number(event.official_deck_count || 0) > importedOfficial,
    };
  });
  return events;
}

async function previewEvent(tid: string, bearer: string) {
  const result = await source("get", bearer, tid);
  return result.archive;
}

async function importEvent(tid: string, userId: string, bearer: string) {
  const sourceResult = await source("get", bearer, tid);
  const incoming = sourceResult.archive;
  if (!incoming?.event?.tid || String(incoming.event.tid) !== tid) {
    throw new ApiError(502, "排名站回傳的賽事識別碼不一致，已停止匯入");
  }
  const existingRows = await db(TABLE + "?select=tid,payload,imported_at,official_updated_at&tid=eq." + encodeURIComponent(tid) + "&limit=1");
  const existing = existingRows?.[0] || null;
  const payload = mergeDeckSnapshots(incoming, existing?.payload || null);
  const cleanPayload = withoutSignedUrls(payload);
  const manualDecks = cleanPayload.manual_decks || [];
  const officialDecks = cleanPayload.official_decks || [];
  const now = new Date().toISOString();
  const row = {
    tid,
    title: String(payload.event?.title || tid),
    event_date: payload.event_date || null,
    league: payload.league || null,
    division: payload.division || null,
    source_event_id: payload.source_event_id || null,
    source_status: payload.source_status || null,
    player_count: Number(payload.player_count || 0),
    round_count: Number(payload.round_count || 0),
    manual_deck_count: manualDecks.length,
    official_deck_count: officialDecks.length,
    manual_decks: manualDecks,
    official_decks: officialDecks,
    payload: cleanPayload,
    source_fingerprint: await fingerprint(cleanPayload),
    imported_by: userId,
    imported_at: existing?.imported_at || now,
    last_imported_at: now,
    official_updated_at: Number(incoming.official_deck_count || 0) > 0
      ? now
      : existing?.official_updated_at || null,
    updated_at: now,
  };
  const saved = await db(TABLE + "?on_conflict=tid", [row], "resolution=merge-duplicates,return=representation");
  return {
    updated: !!existing,
    record: Array.isArray(saved) ? saved[0] : row,
    payload,
  };
}

async function readImported(tid: string, bearer: string) {
  const rows = await db(TABLE + "?select=*&tid=eq." + encodeURIComponent(tid) + "&limit=1");
  const row = rows?.[0];
  if (!row) throw new ApiError(404, "這場賽事尚未匯入");
  let payload = row.payload;
  let imageRefreshError: string | null = null;
  try {
    const fresh = await source("images", bearer, tid);
    payload = refreshPreviewUrls(payload, fresh.images || []);
  } catch (error) {
    imageRefreshError = String((error as Error)?.message || "官方牌組圖片暫時無法更新").slice(0, 160);
  }
  return { record: row, payload, image_refresh_error: imageRefreshError };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "method not allowed" }, 405);
  const origin = req.headers.get("origin");
  if (origin && origin !== ORIGIN) return reply({ error: "Forbidden" }, 403);
  try {
    const account = await auth(req);
    if (!account) throw new ApiError(401, "請先登入並確認管理者授權");
    if (account.role !== "admin") throw new ApiError(403, "此功能僅限管理者使用");
    await rateLimit(account.id);

    const raw = await req.text();
    if (raw.length > 10000) return reply({ error: "request too large" }, 413);
    let body: any;
    try { body = JSON.parse(raw); } catch { return reply({ error: "格式錯誤" }, 400); }
    const action = String(body?.action || "");

    if (action === "list") {
      return reply({ ok: true, events: await listEvents(account.bearer) });
    }
    if (action === "preview" || action === "import" || action === "detail") {
      const tid = String(body?.tid || "");
      if (!validTid(tid)) return reply({ error: "請確認賽事 TID" }, 400);
      if (action === "preview") {
        return reply({ ok: true, payload: await previewEvent(tid, account.bearer) });
      }
      if (action === "detail") {
        return reply({ ok: true, ...(await readImported(tid, account.bearer)) });
      }
      if (body?.confirm !== true) return reply({ error: "請先確認要匯入的場次" }, 400);
      return reply({ ok: true, ...(await importEvent(tid, account.id, account.bearer)) });
    }
    return reply({ error: "未知操作" }, 400);
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 500;
    const message = String((error as Error)?.message || "對戰封存操作失敗").slice(0, 240);
    return reply({ error: message }, status);
  }
});
