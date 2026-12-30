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

function validDeckCode(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9]{6}-[A-Za-z0-9]{6}-[A-Za-z0-9]{6}$/.test(value);
}

function validPlayerId(value: unknown): value is string {
  return typeof value === "string" && /^tw[0-9]{8}$/i.test(value);
}

async function rateLimit(userId: string, cost = 5) {
  const allowed = await db("rpc/analysis_api_rate_allow", {
    p_user: userId,
    p_scope: "tw-match-archive",
    p_cost: cost,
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
    const deckNameOverride = String(player.deck_name_override || old?.deck_name_override || "").trim();
    return {
      ...player,
      manual_deck: manual,
      official_deck: official,
      deck_name_override: deckNameOverride || null,
      deck_name: official?.name || manual?.name || player.deck_name || old?.deck_name || "",
      deck_source: official ? "官方" : manual?.origin || (manual ? "人工紀錄" : ""),
    };
  });
  const known = new Set(players.map((player: any) => player.player_id));
  for (const [id, old] of oldPlayers.entries()) {
    if (known.has(id) || (!old?.manual_deck && !old?.official_deck && !old?.deck_name_override)) continue;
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


async function dbPatch(path: string, body: unknown) {
  const response = await fetch(BASE + "/rest/v1/" + path, {
    method: "PATCH",
    headers: {
      apikey: KEY,
      Authorization: "Bearer " + KEY,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error("資料庫 HTTP " + response.status + (detail ? "：" + detail.slice(0, 160) : ""));
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function dbDelete(path: string) {
  const response = await fetch(BASE + "/rest/v1/" + path, {
    method: "DELETE",
    headers: {
      apikey: KEY,
      Authorization: "Bearer " + KEY,
      Prefer: "return=minimal",
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error("資料庫 HTTP " + response.status + (detail ? "：" + detail.slice(0, 160) : ""));
  }
}

async function archivePlayerRows() {
  return await db(TABLE + "?select=tid,title,event_date,league,division,players:payload->players&order=event_date.desc&limit=1000");
}

async function playerFavoriteIds(userId: string) {
  const rows = await db("tw_player_favorites?select=player_id&owner_id=eq." + encodeURIComponent(userId) + "&limit=10000");
  return new Set((rows || []).map((row: any) => String(row.player_id || "").toLowerCase()));
}

function playerDeckName(player: any) {
  return String(player?.deck_name_override || player?.official_deck?.name || player?.manual_deck?.name || player?.deck_name || "").trim();
}

function compactDeck(deck: any) {
  if (!deck || typeof deck !== "object") return null;
  return {
    name: deck.name ? String(deck.name) : "",
    code: deck.code ? String(deck.code) : null,
    origin: deck.origin ? String(deck.origin) : null,
    source: deck.source ? String(deck.source) : null,
    link: deck.link ? String(deck.link) : null,
    observed_round: deck.observed_round ?? null,
    alternatives: Array.isArray(deck.alternatives) ? deck.alternatives.slice(0, 8) : [],
    preview_path: deck.preview_path ? String(deck.preview_path) : null,
    image_path: deck.image_path ? String(deck.image_path) : null,
    label_source: deck.label_source ? String(deck.label_source) : null,
  };
}

function playerRoundStats(payload: any, playerId: string) {
  const id = playerId.toLowerCase();
  const result = {
    wins: 0, losses: 0, draws: 0, double_losses: 0,
    bye_wins: 0, bye_drops: 0, unknown: 0, rounds: 0, matches: 0,
  };
  for (const round of Array.isArray(payload?.rounds) ? payload.rounds : []) {
    let appeared = false;
    for (const match of Array.isArray(round?.matches) ? round.matches : []) {
      const aId = String(match?.a?.id || "").toLowerCase();
      const bId = String(match?.b?.id || "").toLowerCase();
      const side = aId === id ? "a" : bId === id ? "b" : "";
      if (!side) continue;
      appeared = true;
      result.matches++;
      const outcome = String(match?.inferred_result?.outcome || "unknown");
      if (outcome === "a_win") side === "a" ? result.wins++ : result.losses++;
      else if (outcome === "b_win") side === "b" ? result.wins++ : result.losses++;
      else if (outcome === "draw") result.draws++;
      else if (outcome === "double_loss") result.double_losses++;
      else if (outcome === "bye_win") result.bye_wins++;
      else if (outcome === "bye_drop") result.bye_drops++;
      else result.unknown++;
    }
    if (appeared) result.rounds++;
  }
  return result;
}

function playerName(player: any, playerId: string) {
  return String(player?.real_name || player?.official_name || player?.name || playerId);
}

async function playerSearch(userId: string, body: any) {
  const [events, favorites] = await Promise.all([archivePlayerRows(), playerFavoriteIds(userId)]);
  const query = String(body?.query || "").trim().slice(0, 120).toLocaleLowerCase();
  const division = ["Junior", "Senior", "Master", "Open"].includes(String(body?.division || ""))
    ? String(body.division) : "";
  const favoriteOnly = body?.favorite === true;
  const players = new Map<string, any>();
  for (const event of events || []) {
    const list = Array.isArray(event.players) ? event.players : [];
    const tid = String(event.tid || "");
    const eventDate = String(event.event_date || "").slice(0, 10);
    for (const player of list) {
      const id = String(player?.player_id || "").toLowerCase();
      if (!validPlayerId(id)) continue;
      const deckName = playerDeckName(player);
      const row = players.get(id) || {
        player_id: id,
        name: playerName(player, id),
        division: String(event.division || ""),
        latest_date: "",
        latest_title: "",
        latest_deck: "",
        latest_deck_source: "",
        event_count: 0,
        events: new Set<string>(),
      };
      if (!row.events.has(tid)) {
        row.events.add(tid);
        row.event_count++;
      }
      if (!row.latest_date || eventDate > row.latest_date || (eventDate === row.latest_date && tid > String(row.latest_tid || ""))) {
        const candidateName = playerName(player, id);
        if (candidateName !== id) row.name = candidateName;
        row.division = String(event.division || "");
        row.latest_date = eventDate;
        row.latest_tid = tid;
        row.latest_title = String(event.title || player?.event_title || "");
        row.latest_deck = deckName;
        row.latest_deck_source = String(player?.deck_source || player?.official_deck?.label_source || player?.manual_deck?.origin || "");
      }
      if (row.name === id && playerName(player, id) !== id) row.name = playerName(player, id);
      players.set(id, row);
    }
  }
  let rows = [...players.values()].map((row: any) => ({
    player_id: row.player_id,
    name: row.name,
    division: row.division,
    latest_date: row.latest_date,
    latest_title: row.latest_title,
    latest_deck: row.latest_deck,
    latest_deck_source: row.latest_deck_source,
    event_count: row.event_count,
    favorite: favorites.has(row.player_id),
  }));
  if (query) rows = rows.filter((row: any) => [row.player_id, row.name, row.latest_deck].join(" ").toLocaleLowerCase().includes(query));
  if (division) rows = rows.filter((row: any) => row.division === division);
  if (favoriteOnly) rows = rows.filter((row: any) => row.favorite);
  rows.sort((a: any, b: any) =>
    String(b.latest_date).localeCompare(String(a.latest_date)) ||
    Number(b.event_count) - Number(a.event_count) ||
    String(a.name).localeCompare(String(b.name), "zh-Hant"),
  );
  const total = rows.length;
  const offset = Math.max(0, Math.min(100000, Math.floor(Number(body?.offset) || 0)));
  return {
    rows: rows.slice(offset, offset + 50),
    total,
    archive_count: (events || []).length,
  };
}

async function playerProfile(userId: string, playerId: string) {
  const [events, favorites] = await Promise.all([archivePlayerRows(), playerFavoriteIds(userId)]);
  const matching = (events || []).filter((event: any) =>
    (Array.isArray(event.players) ? event.players : []).some((player: any) =>
      String(player?.player_id || "").toLowerCase() === playerId,
    ),
  );
  if (!matching.length) throw new ApiError(404, "找不到這位選手的已匯入封存紀錄");
  const tids = matching.map((event: any) => String(event.tid)).filter(validTid);
  const fullRows = await db(TABLE + "?select=tid,title,event_date,league,division,payload&tid=in.(" + tids.join(",") + ")&order=event_date.desc&limit=1000");
  const history = (fullRows || []).map((row: any) => {
    const payload = row.payload || {};
    const player = (Array.isArray(payload.players) ? payload.players : []).find((item: any) =>
      String(item?.player_id || "").toLowerCase() === playerId,
    );
    if (!player) return null;
    const stats = playerRoundStats(payload, playerId);
    const division = String(row.division || payload.division || "");
    if (division === "Junior" || division === "Senior") {
      const players = Array.isArray(payload.players) ? payload.players : [];
      const playersById = new Map(players.map((item: any) => [String(item?.player_id || "").toLowerCase(), item]));
      const knockout = playerKnockoutMatches(payload, playerId, playersById);
      for (const match of knockout.matches) {
        stats.matches++;
        if (match.result === "勝利") stats.wins++;
        else if (match.result === "敗北") stats.losses++;
        else if (match.result === "平手") stats.draws++;
        else if (match.result === "雙敗") stats.double_losses++;
        else if (match.result === "輪空勝利") stats.bye_wins++;
        else if (match.result === "輪空後退賽") stats.bye_drops++;
      }
    }
    const manual = compactDeck(player.manual_deck);
    const official = compactDeck(player.official_deck);
    const deckName = playerDeckName(player);
    const preliminaryRank = Number.isFinite(Number(player.rank)) && player.rank != null ? Number(player.rank) : null;
    const podiumResults = Array.isArray(payload?.knockout?.podium?.results) ? payload.knockout.podium.results : [];
    const podiumResult = podiumResults.find((result: any) =>
      String(result?.player_id || "").toLowerCase() === playerId,
    );
    const finalRankValue = Number(podiumResult?.final_rank);
    const finalRank = Number.isInteger(finalRankValue) && finalRankValue >= 1 &&
      finalRankValue <= archiveTopLimit(division) ? finalRankValue : null;
    const rank = finalRank ?? preliminaryRank;
    return {
      tid: String(row.tid),
      title: String(row.title || payload.event?.title || row.tid),
      event_date: String(row.event_date || payload.event_date || "").slice(0, 10),
      league: String(row.league || payload.league || ""),
      division: String(row.division || payload.division || ""),
      source_url: String(payload.event?.source_url || ""),
      rank,
      points: player.points == null ? null : Number(player.points),
      status: String(player.status || "active"),
      deck_name: deckName,
      deck_source: String(player.deck_source || ""),
      manual_deck: manual,
      official_deck: official,
      deck_available: !!(player.manual_deck || player.official_deck || deckName),
      deck_image_available: !!(player.manual_deck?.picture || validDeckCode(player.manual_deck?.code) || player.official_deck?.preview_path || player.official_deck?.image_path || validDeckCode(player.official_deck?.code)),
      record: stats,
    };
  }).filter(Boolean);
  history.sort((a: any, b: any) => String(b.event_date).localeCompare(String(a.event_date)) || String(b.tid).localeCompare(String(a.tid)));
  const latest = history[0] as any;
  const sourcePlayer = (matching[0]?.players || []).find((item: any) => String(item?.player_id || "").toLowerCase() === playerId);
  return {
    player: {
      player_id: playerId,
      name: playerName(sourcePlayer, playerId),
      division: latest?.division || "",
    },
    favorite: favorites.has(playerId),
    history,
  };
}

function resultForPlayer(outcome: string, side: string) {
  if (outcome === "a_win") return side === "a" ? "勝利" : "敗北";
  if (outcome === "b_win") return side === "b" ? "勝利" : "敗北";
  if (outcome === "draw") return "平手";
  if (outcome === "double_loss") return "雙敗";
  if (outcome === "bye_win") return "輪空勝利";
  if (outcome === "bye_drop") return "輪空後退賽";
  return "未能判斷";
}

function resultNote(outcome: string, method: string) {
  if (outcome === "double_loss") return "雙方本輪積分皆未增加，依台灣賽事規則推算雙敗。";
  if (outcome === "bye_drop") return "輪空後未再出賽，且未列入官方最終排名，推算退賽。";
  if (outcome === "bye_win") return "依下一輪或最終 TtlScore 增加 3 分，推算輪空勝利。";
  if (outcome === "unknown") return "封存資料不足以判斷本輪結果。";
  if (method === "next_round_ttl_score") return "依下一輪對戰前 TtlScore 差額推算。";
  if (method === "final_standings_ttl_score") return "依官方最終排名積分推算。";
  if (method === "ttl_score_plus_opponent_drop") return "依積分變化及對手後續退賽狀態推算。";
  return "勝負為封存資料推算，並非官方逐桌公布。";
}

async function readArchivePayload(tid: string) {
  const rows = await db(TABLE + "?select=tid,title,event_date,league,division,payload&tid=eq." + encodeURIComponent(tid) + "&limit=1");
  const row = rows?.[0];
  if (!row) throw new ApiError(404, "這場賽事尚未匯入");
  return row;
}

function playerKnockoutMatches(
  payload: any,
  playerId: string,
  playersById: Map<string, any>,
) {
  const podium = payload?.knockout?.podium || {};
  const results = Array.isArray(podium?.results) ? podium.results : [];
  const ranked = new Map<number, string>();
  for (const result of results) {
    const id = String(result?.player_id || "").toLowerCase();
    const seed = Number(result?.preliminary_rank);
    const finalRank = Number(result?.final_rank);
    if (!validPlayerId(id) || !Number.isInteger(seed) || seed < 1 || seed > 8 ||
        !Number.isInteger(finalRank) || finalRank < 1 || finalRank > 8 ||
        ranked.has(seed) || [...ranked.values()].includes(id)) continue;
    ranked.set(seed, id);
  }
  const uniquePlayers = new Set(ranked.values());
  const available = ranked.size === 8 && uniquePlayers.size === 8;
  const qualified = uniquePlayers.has(playerId);
  if (!available) return { available: false, qualified: false, matches: [] as any[] };

  const rawWinners = podium?.bracket?.winners || {};
  const winners: Record<string, string> = {};
  const matches: any[] = [];
  const addMatch = (game: any, pair: string[]) => {
    if (pair.length !== 2 || !pair[0] || !pair[1] || pair[0] === pair[1]) {
      winners[game.key] = "";
      return;
    }
    const rawWinner = String(rawWinners?.[game.key] || "").toLowerCase();
    const winnerId = pair.includes(rawWinner) ? rawWinner : "";
    winners[game.key] = winnerId;
    if (!pair.includes(playerId)) return;
    const opponentId = pair.find((id) => id !== playerId) || "";
    const opponent = playersById.get(opponentId) || null;
    const winner = winnerId ? playersById.get(winnerId) || null : null;
    const winnerName = winnerId ? playerName(winner, winnerId) : "";
    matches.push({
      key: game.key,
      stage_order: game.stage_order,
      stage_label: game.stage_label,
      result: winnerId ? (winnerId === playerId ? "勝利" : "敗北") : "待確認",
      opponent_id: validPlayerId(opponentId) ? opponentId : "",
      opponent_name: playerName(opponent, opponentId),
      opponent_deck_name: playerDeckName(opponent),
      player_deck_name: playerDeckName(playersById.get(playerId)),
      winner_id: winnerId,
      winner_name: winnerName,
      source: "排名站複賽對戰樹",
      note: winnerId ? "勝者："+winnerName : "複賽勝者尚未登記",
    });
  };

  const quarterFinals = [
    { key: "qf1", stage_order: 1, stage_label: "八強 ①", seeds: [1, 8] },
    { key: "qf2", stage_order: 1, stage_label: "八強 ②", seeds: [4, 5] },
    { key: "qf3", stage_order: 1, stage_label: "八強 ③", seeds: [3, 6] },
    { key: "qf4", stage_order: 1, stage_label: "八強 ④", seeds: [2, 7] },
  ];
  for (const game of quarterFinals) {
    addMatch(game, game.seeds.map((seed) => ranked.get(seed) || ""));
  }

  const laterRounds = [
    { key: "sf1", stage_order: 2, stage_label: "四強 ①", from: ["qf1", "qf2"] },
    { key: "sf2", stage_order: 2, stage_label: "四強 ②", from: ["qf3", "qf4"] },
    { key: "final", stage_order: 3, stage_label: "冠軍賽", from: ["sf1", "sf2"] },
  ];
  for (const game of laterRounds) {
    addMatch(game, game.from.map((key) => winners[key] || ""));
  }
  matches.sort((a, b) => a.stage_order - b.stage_order || a.key.localeCompare(b.key));
  return { available: true, qualified, matches };
}

async function playerMatches(playerId: string, tid: string) {
  const row = await readArchivePayload(tid);
  const payload = row.payload || {};
  const players = Array.isArray(payload.players) ? payload.players : [];
  const playersById = new Map(players.map((player: any) => [String(player?.player_id || "").toLowerCase(), player]));
  const target = playersById.get(playerId);
  if (!target) throw new ApiError(404, "這位選手不在指定賽事的封存名單中");
  const matches: any[] = [];
  for (const round of Array.isArray(payload.rounds) ? payload.rounds : []) {
    for (const match of Array.isArray(round?.matches) ? round.matches : []) {
      const aId = String(match?.a?.id || "").toLowerCase();
      const bId = String(match?.b?.id || "").toLowerCase();
      const side = aId === playerId ? "a" : bId === playerId ? "b" : "";
      if (!side) continue;
      const own = match?.[side] || {};
      const other = match?.[side === "a" ? "b" : "a"] || null;
      const opponentId = String(other?.id || "").toLowerCase();
      const opponent = opponentId ? playersById.get(opponentId) : null;
      const inferred = match?.inferred_result || {};
      const outcome = String(inferred.outcome || "unknown");
      const method = String(inferred.method || "");
      matches.push({
        round_no: Number(round.round_no || 0),
        table: match?.table ?? match?.table_no ?? null,
        result: resultForPlayer(outcome, side),
        outcome,
        opponent_id: validPlayerId(opponentId) ? opponentId : "",
        opponent_name: opponentId ? playerName(opponent || other, opponentId) : "輪空",
        opponent_deck_name: String(other?.deck_name || playerDeckName(opponent) || ""),
        player_deck_name: String(own?.deck_name || playerDeckName(target) || ""),
        source: inferred.status === "inferred" ? "TtlScore 推算" : "封存資料",
        method,
        note: resultNote(outcome, method),
        points_delta: inferred.points_delta || null,
      });
    }
  }
  matches.sort((a, b) => a.round_no - b.round_no || Number(a.table || 0) - Number(b.table || 0));
  const division = String(row.division || payload.division || "");
  const knockoutFormat = division === "Junior" || division === "Senior" ? "TOP8" : division === "Master" ? "TOP16" : "";
  const knockout = knockoutFormat === "TOP8"
    ? playerKnockoutMatches(payload, playerId, playersById)
    : { available: false, qualified: false, matches: [] as any[] };
  return {
    event: {
      tid,
      title: String(row.title || payload.event?.title || tid),
      event_date: String(row.event_date || payload.event_date || "").slice(0, 10),
      division,
    },
    player: { player_id: playerId, name: playerName(target, playerId) },
    stats: playerRoundStats(payload, playerId),
    matches,
    knockout_format: knockoutFormat,
    knockout_available: knockout.available,
    knockout_qualified: knockout.qualified,
    knockout_matches: knockout.matches,
  };
}

async function playerDeck(playerId: string, tid: string, bearer: string) {
  const row = await readArchivePayload(tid);
  let payload = row.payload || {};
  const player = (Array.isArray(payload.players) ? payload.players : []).find((item: any) =>
    String(item?.player_id || "").toLowerCase() === playerId,
  );
  if (!player) throw new ApiError(404, "這位選手不在指定賽事的封存名單中");
  let imageRefreshError: string | null = null;
  if (player.official_deck?.preview_path || player.official_deck?.image_path) {
    try {
      const fresh = await source("images", bearer, tid);
      payload = refreshPreviewUrls(payload, fresh.images || []);
    } catch (error) {
      imageRefreshError = String((error as Error)?.message || "官方牌組圖片暫時無法更新").slice(0, 160);
    }
  }
  const refreshed = (Array.isArray(payload.players) ? payload.players : []).find((item: any) =>
    String(item?.player_id || "").toLowerCase() === playerId,
  ) || player;
  return {
    event: { tid, title: String(row.title || payload.event?.title || tid), event_date: String(row.event_date || payload.event_date || "").slice(0, 10) },
    player: { player_id: playerId, name: playerName(refreshed, playerId) },
    deck_name: playerDeckName(refreshed),
    manual_deck: refreshed.manual_deck || null,
    official_deck: refreshed.official_deck || null,
    image_refresh_error: imageRefreshError,
  };
}

function archiveTopLimit(division: string) {
  return division === "Junior" || division === "Senior" ? 8 : 16;
}

async function archiveEventDetail(tid: string, bearer: string) {
  const row = await readArchivePayload(tid);
  let payload = row.payload || {};
  const knockout = payload.knockout || null;
  const podium = knockout?.podium || null;
  const results = Array.isArray(podium?.results) ? podium.results : [];
  const topLimit = archiveTopLimit(String(row.division || payload.division || ""));
  if (!results.length) {
    throw new ApiError(404, "這場封存尚未匯入複賽對戰樹結果；請從「更新賽事」重新匯入該場。");
  }
  let imageRefreshError: string | null = null;
  const hasOfficialImage = (payload.players || []).some((player: any) =>
    player?.official_deck?.preview_path || player?.official_deck?.image_path
  );
  if (hasOfficialImage) {
    try {
      const fresh = await source("images", bearer, tid);
      payload = refreshPreviewUrls(payload, fresh.images || []);
    } catch (error) {
      imageRefreshError = String((error as Error)?.message || "官方牌組圖片暫時無法更新").slice(0, 160);
    }
  }
  const playersById = new Map<string, any>(
    (Array.isArray(payload.players) ? payload.players : []).map((player: any) => [
      String(player?.player_id || "").toLowerCase(), player
    ])
  );
  const topRows = results.map((result: any) => {
    const playerId = String(result?.player_id || "").toLowerCase();
    const rank = Number(result?.final_rank);
    if (!validPlayerId(playerId) || !Number.isInteger(rank) || rank < 1 || rank > topLimit) return null;
    const player = playersById.get(playerId) || {};
    const officialDeck = player.official_deck || null;
    const manualDeck = player.manual_deck || null;
    const deck = officialDeck || manualDeck || null;
    const code = String(officialDeck?.code || manualDeck?.code || "");
    const hasImage = !!(
      officialDeck?.preview_url || officialDeck?.image_url || officialDeck?.preview_path || officialDeck?.image_path ||
      manualDeck?.picture || manualDeck?.preview_url || validDeckCode(code)
    );
    return {
      rank,
      finish: String(result?.finish || (rank === 1 ? "冠軍" : rank === 2 ? "亞軍" : rank <= 4 ? "四強" : rank <= 8 ? "八強" : "十六強")),
      player_id: playerId,
      player_name: playerName(player, playerId),
      deck_name: playerDeckName(player),
      deck_name_original: String(officialDeck?.name || manualDeck?.name || player?.deck_name || "").trim(),
      deck_name_override: player?.deck_name_override || null,
      deck_source: String(player?.deck_source || deck?.source || deck?.origin || ""),
      official_deck: officialDeck,
      manual_deck: manualDeck,
      deck_image_available: hasImage,
    };
  }).filter(Boolean).sort((a: any, b: any) => a.rank - b.rank || a.player_id.localeCompare(b.player_id));

  return {
    event: {
      tid,
      title: String(row.title || payload.event?.title || tid),
      event_date: String(row.event_date || payload.event_date || "").slice(0, 10),
      league: String(row.league || payload.league || ""),
      division: String(row.division || payload.division || ""),
      player_count: Number(payload.player_count || row.player_count || 0),
      round_count: Number(payload.round_count || row.round_count || 0),
      source_url: payload.event?.source_url || null,
    },
    knockout: {
      event_id: String(knockout?.event_id || ""),
      updated_at: knockout?.updated_at || null,
      bracket_winners: podium?.bracket?.winners || null,
    },
    top_limit: topLimit,
    top_rows: topRows,
    image_refresh_error: imageRefreshError,
  };
}

async function saveArchiveDeckName(tid: string, playerId: string, rawName: unknown) {
  const row = await readArchivePayload(tid);
  const payload = row.payload || {};
  const players = Array.isArray(payload.players) ? [...payload.players] : [];
  const index = players.findIndex((player: any) =>
    String(player?.player_id || "").toLowerCase() === playerId,
  );
  if (index < 0) throw new ApiError(404, "這位選手不在指定賽事的封存名單中");

  let override: string | null = null;
  if (rawName !== null) {
    if (typeof rawName !== "string") throw new ApiError(400, "牌組名稱格式錯誤");
    override = rawName.trim();
    if (!override || override.length > 80 || /[\x00-\x1f\x7f-\x9f<>]/.test(override)) {
      throw new ApiError(400, "牌組名稱需為 1–80 字，且不可包含控制字元或尖括號");
    }
  }

  const player = { ...players[index] };
  if (override === null) delete player.deck_name_override;
  else player.deck_name_override = override;
  players[index] = player;
  const updated = await dbPatch(
    TABLE + "?tid=eq." + encodeURIComponent(tid),
    { payload: { ...payload, players } },
  );
  if (!Array.isArray(updated) || !updated.length) throw new ApiError(404, "找不到要更新的封存賽事");
  return {
    player_id: playerId,
    deck_name: playerDeckName(player),
    deck_name_override: player.deck_name_override || null,
  };
}

async function savePlayerFavorite(userId: string, playerId: string, favorite: boolean) {
  const filter = "owner_id=eq." + encodeURIComponent(userId) + "&player_id=eq." + encodeURIComponent(playerId);
  if (favorite) {
    await db("tw_player_favorites?on_conflict=owner_id,player_id", [{ owner_id: userId, player_id: playerId }], "resolution=ignore-duplicates,return=minimal");
  } else {
    await dbDelete("tw_player_favorites?" + filter);
  }
  return { favorite };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "method not allowed" }, 405);
  const origin = req.headers.get("origin");
  if (origin && origin !== ORIGIN) return reply({ error: "Forbidden" }, 403);
  try {
    const account = await auth(req);
    if (!account) throw new ApiError(401, "請先登入並確認研究會員授權");

    const raw = await req.text();
    if (raw.length > 10000) return reply({ error: "request too large" }, 413);
    let body: any;
    try { body = JSON.parse(raw); } catch { return reply({ error: "格式錯誤" }, 400); }
    const action = String(body?.action || "");
    const memberActions = new Set(["player_search", "player_profile", "player_matches", "player_deck", "player_favorite", "archive_event_detail"]);
    if (account.role !== "admin" && !memberActions.has(action)) throw new ApiError(403, "封存匯入及管理功能僅限管理者使用");
    const cost = action === "player_matches" || action === "player_deck" || action === "player_profile" || action === "archive_event_detail" ? 2 : memberActions.has(action) ? 1 : 5;
    await rateLimit(account.id, cost);

    if (action === "player_search") {
      return reply({ ok: true, data: await playerSearch(account.id, body) });
    }
    if (action === "player_profile") {
      const playerId = String(body?.player_id || "").toLowerCase();
      if (!validPlayerId(playerId)) return reply({ error: "請確認台灣 PTCG ID" }, 400);
      return reply({ ok: true, data: await playerProfile(account.id, playerId) });
    }
    if (action === "player_matches") {
      const playerId = String(body?.player_id || "").toLowerCase();
      const tid = String(body?.tid || "");
      if (!validPlayerId(playerId) || !validTid(tid)) return reply({ error: "請確認玩家 ID 與賽事 TID" }, 400);
      return reply({ ok: true, data: await playerMatches(playerId, tid) });
    }
    if (action === "player_deck") {
      const playerId = String(body?.player_id || "").toLowerCase();
      const tid = String(body?.tid || "");
      if (!validPlayerId(playerId) || !validTid(tid)) return reply({ error: "請確認玩家 ID 與賽事 TID" }, 400);
      return reply({ ok: true, data: await playerDeck(playerId, tid, account.bearer) });
    }
    if (action === "player_favorite") {
      const playerId = String(body?.player_id || "").toLowerCase();
      if (!validPlayerId(playerId) || typeof body?.favorite !== "boolean") return reply({ error: "收藏資料格式錯誤" }, 400);
      return reply({ ok: true, data: await savePlayerFavorite(account.id, playerId, body.favorite) });
    }

    if (action === "archive_event_detail") {
      const tid = String(body?.tid || "");
      if (!validTid(tid)) return reply({ error: "請確認賽事 TID" }, 400);
      return reply({ ok: true, data: await archiveEventDetail(tid, account.bearer) });
    }

    if (action === "archive_deck_name_update") {
      const tid = String(body?.tid || "");
      const playerId = String(body?.player_id || "").toLowerCase();
      if (!validTid(tid) || !validPlayerId(playerId)) {
        return reply({ error: "請確認賽事 TID 與玩家 ID" }, 400);
      }
      if (body?.confirm !== true) return reply({ error: "請先確認要修改牌組名稱" }, 400);
      return reply({ ok: true, data: await saveArchiveDeckName(tid, playerId, body?.name) });
    }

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
