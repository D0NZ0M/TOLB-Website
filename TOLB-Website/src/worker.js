/* =========================================================
   TOLB Worker
   Handles: Discord sign-in, creator profiles, creator pages,
   the admin list, and Twitch live status.
   Everything else (index.html, live.html, dashboard.html ...)
   is served straight from /public.
========================================================= */

const SESSION_COOKIE = "tolb_session";
const STATE_COOKIE = "tolb_oauth_state";
const SESSION_DAYS = 30;
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const LIVE_STALE_SECONDS = 180;

/* ---------- database setup (runs once per server start) ---------- */

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS creators (discord_id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL,
    discord_avatar TEXT, avatar_url TEXT, bio TEXT DEFAULT '', main_games TEXT DEFAULT '', twitch TEXT DEFAULT '',
    youtube TEXT DEFAULT '', kick TEXT DEFAULT '', featured_video TEXT DEFAULT '', community TEXT DEFAULT 'TOLB',
    socials TEXT DEFAULT '[]', schedule TEXT DEFAULT '[]', timezone TEXT DEFAULT 'America/New_York',
    has_role INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, is_live INTEGER NOT NULL DEFAULT 0,
    live_title TEXT, live_game TEXT, live_viewers INTEGER, live_thumbnail TEXT, live_started_at TEXT, live_checked_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, discord_id TEXT NOT NULL, expires_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT, expires_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS giveaways (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, prize TEXT NOT NULL,
    description TEXT DEFAULT '', ends_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', winner_id TEXT, winner_name TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS giveaway_entries (giveaway_id INTEGER NOT NULL, discord_id TEXT NOT NULL, name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (giveaway_id, discord_id))`,
  `CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT DEFAULT '',
    game TEXT DEFAULT '', host TEXT DEFAULT '', link TEXT DEFAULT '', starts_at TEXT NOT NULL, ends_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS live_minutes (discord_id TEXT NOT NULL, week_start TEXT NOT NULL, minutes INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (discord_id, week_start))`,
];

let schemaReady = false;
async function ensureSchema(env) {
  if (schemaReady) return;
  await env.DB.batch(SCHEMA.map((sql) => env.DB.prepare(sql)));
  schemaReady = true;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    try {
      if (path.startsWith("/api/") || path.startsWith("/auth/") || path.startsWith("/creator/")) {
        await ensureSchema(env);
      }
      // ---- Sign-in ----
      if (path === "/auth/discord/login") return discordLogin(request, env);
      if (path === "/auth/discord/callback") return discordCallback(request, env, url);
      if (path === "/auth/logout") return logout(request, env);

      // ---- API ----
      if (path === "/api/creators" && request.method === "GET") {
        maybeRefreshLive(env, ctx);
        return json(await publicCreators(env));
      }
      if (path === "/api/live" && request.method === "GET") {
        maybeRefreshLive(env, ctx);
        const all = await publicCreators(env);
        return json(all.filter((c) => c.live));
      }
      if (path === "/api/me") {
        if (request.method === "GET") return getMe(request, env);
        if (request.method === "PUT") return updateMe(request, env);
        return json({ error: "Method not allowed" }, 405);
      }
      // community features
      if (path === "/api/giveaways" && request.method === "GET") return listGiveaways(request, env);
      const enterMatch = path.match(/^\/api\/giveaways\/(\d{1,9})\/enter$/);
      if (enterMatch && request.method === "POST") return enterGiveaway(request, env, Number(enterMatch[1]));
      if (path === "/api/events" && request.method === "GET") return listEvents(env);
      if (path === "/api/schedule" && request.method === "GET") return json(await scheduleData(env));
      if (path === "/api/featured" && request.method === "GET") return json(await featuredCreator(env));
      if (path === "/api/leaderboard" && request.method === "GET") return json(await leaderboard(env));

      // admin tools
      if (path.startsWith("/api/admin/") && path !== "/api/admin/creators" && !/^\/api\/admin\/creators\//.test(path)) {
        return adminRoutes(request, env, path);
      }
      if (path === "/api/admin/creators" && request.method === "GET") return adminList(request, env);
      const adminMatch = path.match(/^\/api\/admin\/creators\/(\d{5,25})$/);
      if (adminMatch && request.method === "PUT") return adminUpdate(request, env, adminMatch[1]);

      // ---- Creator pages ----
      const creatorMatch = path.match(/^\/creator\/([a-z0-9_-]{2,30})$/i);
      if (creatorMatch) {
        maybeRefreshLive(env, ctx);
        return creatorPage(request, env, creatorMatch[1].toLowerCase());
      }
      if (path.startsWith("/api/") || path.startsWith("/auth/") || path.startsWith("/creator")) {
        return notFound(request, env);
      }
    } catch (err) {
      console.error(err);
      if (path.startsWith("/api/")) return json({ error: "Something went wrong" }, 500);
      return new Response("Something went wrong. Please try again.", { status: 500 });
    }

    return env.ASSETS.fetch(request);
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(ensureSchema(env).then(() => refreshLive(env)));
  },
};

/* ---------------- helpers ---------------- */

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function randomToken(bytes = 32) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return [...arr].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function getCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

function cookie(name, value, maxAgeSeconds) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

function redirect(location, headers = {}) {
  const h = new Headers({ location, ...headers });
  return new Response(null, { status: 302, headers: h });
}

function isAdmin(env, discordId) {
  return String(env.ADMIN_DISCORD_IDS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .includes(String(discordId));
}

// Same-site check for anything that changes data.
function sameOrigin(request, env) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const reqOrigin = new URL(request.url).origin;
  let siteOrigin = reqOrigin;
  try { siteOrigin = new URL(env.SITE_URL).origin; } catch {}
  return origin === reqOrigin || origin === siteOrigin;
}

async function notFound(request, env) {
  const res = await env.ASSETS.fetch(new Request(new URL("/404.html", request.url)));
  return new Response(res.body, { status: 404, headers: res.headers });
}

function discordAvatarUrl(user) {
  if (!user.avatar) return null;
  const ext = user.avatar.startsWith("a_") ? "gif" : "png";
  return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${ext}?size=256`;
}

/* ---------------- sessions ---------------- */

async function getSession(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const row = await env.DB.prepare("SELECT discord_id, expires_at FROM sessions WHERE token = ?")
    .bind(token)
    .first();
  if (!row || row.expires_at < Date.now()) return null;
  return { token, discordId: row.discord_id };
}

/* ---------------- Discord sign-in ---------------- */

function redirectUri(env, request) {
  const base = env.SITE_URL || new URL(request.url).origin;
  return `${base.replace(/\/$/, "")}/auth/discord/callback`;
}

function discordLogin(request, env) {
  if (!env.DISCORD_CLIENT_ID || !env.DISCORD_CLIENT_SECRET) {
    return redirect("/dashboard?error=setup");
  }
  const state = randomToken(16);
  const params = new URLSearchParams({
    client_id: env.DISCORD_CLIENT_ID,
    response_type: "code",
    redirect_uri: redirectUri(env, request),
    scope: "identify guilds.members.read",
    state,
    prompt: "none",
  });
  return redirect(`https://discord.com/oauth2/authorize?${params}`, {
    "set-cookie": cookie(STATE_COOKIE, state, 600),
  });
}

async function discordCallback(request, env, url) {
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const savedState = getCookie(request, STATE_COOKIE);
  if (!code || !state || !savedState || state !== savedState) {
    return redirect("/dashboard?error=signin");
  }

  const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.DISCORD_CLIENT_ID,
      client_secret: env.DISCORD_CLIENT_SECRET,
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri(env, request),
    }),
  });
  if (!tokenRes.ok) return redirect("/dashboard?error=signin");
  const { access_token } = await tokenRes.json();
  const auth = { authorization: `Bearer ${access_token}` };

  const userRes = await fetch("https://discord.com/api/users/@me", { headers: auth });
  if (!userRes.ok) return redirect("/dashboard?error=signin");
  const user = await userRes.json();

  // Is this person in the TOLB server, and do they have the creator role?
  let hasRole = false;
  let inGuild = false;
  const memberRes = await fetch(
    `https://discord.com/api/users/@me/guilds/${env.DISCORD_GUILD_ID}/member`,
    { headers: auth }
  );
  if (memberRes.ok) {
    inGuild = true;
    const member = await memberRes.json();
    hasRole = Array.isArray(member.roles) && member.roles.includes(env.DISCORD_CREATOR_ROLE_ID);
  }
  if (isAdmin(env, user.id)) hasRole = true;

  const displayName = user.global_name || user.username;
  const avatar = discordAvatarUrl(user);
  const existing = await env.DB.prepare("SELECT discord_id FROM creators WHERE discord_id = ?")
    .bind(user.id)
    .first();

  if (existing) {
    await env.DB.prepare(
      "UPDATE creators SET has_role = ?, discord_avatar = ?, updated_at = datetime('now') WHERE discord_id = ?"
    ).bind(hasRole ? 1 : 0, avatar, user.id).run();
  } else if (hasRole) {
    const slug = await uniqueSlug(env, user.username);
    await env.DB.prepare(
      "INSERT INTO creators (discord_id, slug, display_name, discord_avatar, has_role) VALUES (?, ?, ?, ?, 1)"
    ).bind(user.id, slug, displayName.slice(0, 40), avatar).run();
  }

  // Remember who they are even if not approved yet, so the dashboard can say so.
  await env.DB.prepare(
    "INSERT INTO kv (k, v, expires_at) VALUES (?, ?, NULL) ON CONFLICT(k) DO UPDATE SET v = excluded.v"
  ).bind(`user:${user.id}`, JSON.stringify({ id: user.id, name: displayName, avatar, hasRole, inGuild: inGuild || isAdmin(env, user.id) })).run();

  const token = randomToken(32);
  const expires = Date.now() + SESSION_DAYS * 86400 * 1000;
  await env.DB.prepare("INSERT INTO sessions (token, discord_id, expires_at) VALUES (?, ?, ?)")
    .bind(token, user.id, expires)
    .run();
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(Date.now()).run();

  const headers = new Headers({ location: "/dashboard" });
  headers.append("set-cookie", cookie(SESSION_COOKIE, token, SESSION_DAYS * 86400));
  headers.append("set-cookie", cookie(STATE_COOKIE, "", 0));
  return new Response(null, { status: 302, headers });
}

async function logout(request, env) {
  const session = await getSession(request, env);
  if (session) await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(session.token).run();
  return redirect("/", { "set-cookie": cookie(SESSION_COOKIE, "", 0) });
}

async function uniqueSlug(env, base) {
  let slug = String(base || "creator").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24);
  if (slug.length < 2) slug = "creator";
  let candidate = slug;
  for (let i = 2; i < 1000; i++) {
    const taken = await env.DB.prepare("SELECT 1 FROM creators WHERE slug = ?").bind(candidate).first();
    if (!taken) return candidate;
    candidate = `${slug}${i}`;
  }
  return `${slug}-${randomToken(3)}`;
}

/* ---------------- profile API ---------------- */

function rowToPrivate(row) {
  return {
    slug: row.slug,
    displayName: row.display_name,
    avatarUrl: row.avatar_url || "",
    discordAvatar: row.discord_avatar || "",
    bio: row.bio || "",
    mainGames: row.main_games || "",
    twitch: row.twitch || "",
    youtube: row.youtube || "",
    kick: row.kick || "",
    featuredVideo: row.featured_video || "",
    community: row.community || "",
    socials: safeParse(row.socials, []),
    schedule: normalizeSchedule(safeParse(row.schedule, [])),
    timezone: row.timezone || "America/New_York",
    hidden: !!row.hidden,
    live: !!row.is_live,
  };
}

function safeParse(text, fallback) {
  try { return JSON.parse(text); } catch { return fallback; }
}

async function getMe(request, env) {
  const session = await getSession(request, env);
  if (!session) return json({ signedIn: false });
  const row = await env.DB.prepare("SELECT * FROM creators WHERE discord_id = ?").bind(session.discordId).first();
  const info = await env.DB.prepare("SELECT v FROM kv WHERE k = ?").bind(`user:${session.discordId}`).first();
  const user = info ? safeParse(info.v, {}) : {};
  const approved = !!(row && row.has_role);
  return json({
    signedIn: true,
    approved,
    admin: isAdmin(env, session.discordId),
    member: !!(user.inGuild || approved || isAdmin(env, session.discordId)),
    user: { name: user.name || "", avatar: user.avatar || "" },
    creator: approved ? rowToPrivate(row) : null,
  });
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function normalizeSchedule(input) {
  const out = DAYS.map((day) => ({ day, on: false, start: "19:00", end: "22:00", content: "" }));
  if (!Array.isArray(input)) return out;
  for (const item of input) {
    const i = DAYS.indexOf(item && item.day);
    if (i < 0) continue;
    out[i] = {
      day: DAYS[i],
      on: !!item.on,
      start: TIME_RE.test(item.start) ? item.start : "19:00",
      end: TIME_RE.test(item.end) ? item.end : "22:00",
      content: String(item.content || "").slice(0, 40),
    };
  }
  return out;
}

function cleanText(value, max) {
  return String(value ?? "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, max);
}

function httpsUrl(value) {
  const v = String(value || "").trim();
  if (!v) return "";
  try {
    const u = new URL(v);
    if (u.protocol !== "https:") return null;
    return u.toString().slice(0, 300);
  } catch {
    return null;
  }
}

function twitchLogin(value) {
  let v = String(value || "").trim();
  const m = v.match(/twitch\.tv\/([A-Za-z0-9_]+)/i);
  if (m) v = m[1];
  v = v.replace(/^@/, "");
  if (!v) return "";
  return /^[A-Za-z0-9_]{3,25}$/.test(v) ? v.toLowerCase() : null;
}

function kickName(value) {
  let v = String(value || "").trim();
  const m = v.match(/kick\.com\/([A-Za-z0-9_-]+)/i);
  if (m) v = m[1];
  v = v.replace(/^@/, "");
  if (!v) return "";
  return /^[A-Za-z0-9_-]{2,30}$/.test(v) ? v.toLowerCase() : null;
}

function validTimezone(tz) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

async function updateMe(request, env) {
  if (!sameOrigin(request, env)) return json({ error: "Bad origin" }, 403);
  const session = await getSession(request, env);
  if (!session) return json({ error: "Please sign in again." }, 401);
  const row = await env.DB.prepare("SELECT * FROM creators WHERE discord_id = ?").bind(session.discordId).first();
  if (!row || !row.has_role) return json({ error: "Your creator profile has not been approved yet." }, 403);

  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid data" }, 400); }

  const errors = [];
  const slug = String(body.slug || "").trim().toLowerCase();
  if (!/^[a-z0-9_-]{2,30}$/.test(slug)) errors.push("Page address can use 2-30 letters, numbers, - or _.");
  else if (slug !== row.slug) {
    const taken = await env.DB.prepare("SELECT 1 FROM creators WHERE slug = ? AND discord_id != ?")
      .bind(slug, session.discordId).first();
    if (taken) errors.push("That page address is already taken.");
  }

  const displayName = cleanText(body.displayName, 40);
  if (!displayName) errors.push("Creator name is required.");

  const avatarUrl = httpsUrl(body.avatarUrl);
  if (avatarUrl === null) errors.push("Profile picture must be an https:// link.");
  const youtube = httpsUrl(body.youtube);
  if (youtube === null) errors.push("YouTube must be an https:// link.");
  const featured = httpsUrl(body.featuredVideo);
  if (featured === null) errors.push("Featured video must be an https:// link.");
  else if (featured && !videoEmbed(featured, env)) errors.push("Featured video must be a YouTube video or a Twitch video or clip.");
  const twitch = twitchLogin(body.twitch);
  if (twitch === null) errors.push("Twitch should be your Twitch username.");
  const kick = kickName(body.kick);
  if (kick === null) errors.push("Kick should be your Kick username.");
  const timezone = String(body.timezone || "America/New_York");
  if (!validTimezone(timezone)) errors.push("Unknown time zone.");

  const socials = [];
  if (Array.isArray(body.socials)) {
    for (const s of body.socials.slice(0, 6)) {
      const label = cleanText(s && s.label, 24);
      const link = httpsUrl(s && s.url);
      if (!label && !link) continue;
      if (!label || !link) { errors.push("Each social link needs a name and an https:// link."); break; }
      socials.push({ label, url: link });
    }
  }

  if (errors.length) return json({ error: errors.join(" ") }, 400);

  const schedule = normalizeSchedule(body.schedule);
  const twitchChanged = (twitch || "") !== (row.twitch || "");

  await env.DB.prepare(
    `UPDATE creators SET slug = ?, display_name = ?, avatar_url = ?, bio = ?, main_games = ?,
       twitch = ?, youtube = ?, kick = ?, featured_video = ?, community = ?, socials = ?,
       schedule = ?, timezone = ?, updated_at = datetime('now')
       ${twitchChanged ? ", is_live = 0, live_title = NULL, live_game = NULL, live_viewers = NULL, live_thumbnail = NULL, live_started_at = NULL" : ""}
     WHERE discord_id = ?`
  ).bind(
    slug, displayName, avatarUrl || "", cleanText(body.bio, 500), cleanText(body.mainGames, 120),
    twitch || "", youtube || "", kick || "", featured || "", cleanText(body.community, 60),
    JSON.stringify(socials), JSON.stringify(schedule), timezone, session.discordId
  ).run();

  const updated = await env.DB.prepare("SELECT * FROM creators WHERE discord_id = ?").bind(session.discordId).first();
  return json({ ok: true, creator: rowToPrivate(updated) });
}

/* ---------------- admin ---------------- */

async function adminList(request, env) {
  const session = await getSession(request, env);
  if (!session || !isAdmin(env, session.discordId)) return json({ error: "Not allowed" }, 403);
  const { results } = await env.DB.prepare(
    "SELECT discord_id, slug, display_name, twitch, has_role, hidden, is_live, updated_at FROM creators ORDER BY display_name COLLATE NOCASE"
  ).all();
  return json(results.map((r) => ({
    id: r.discord_id, slug: r.slug, name: r.display_name, twitch: r.twitch,
    hasRole: !!r.has_role, hidden: !!r.hidden, live: !!r.is_live, updated: r.updated_at,
  })));
}

async function adminUpdate(request, env, id) {
  if (!sameOrigin(request, env)) return json({ error: "Bad origin" }, 403);
  const session = await getSession(request, env);
  if (!session || !isAdmin(env, session.discordId)) return json({ error: "Not allowed" }, 403);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid data" }, 400); }
  if (typeof body.hidden !== "boolean") return json({ error: "Invalid data" }, 400);
  await env.DB.prepare("UPDATE creators SET hidden = ? WHERE discord_id = ?").bind(body.hidden ? 1 : 0, id).run();
  return json({ ok: true });
}

/* ---------------- public data ---------------- */

function rowToPublic(row) {
  return {
    slug: row.slug,
    name: row.display_name,
    avatar: row.avatar_url || row.discord_avatar || "",
    bio: row.bio || "",
    games: row.main_games || "",
    platforms: [row.twitch && "Twitch", row.youtube && "YouTube", row.kick && "Kick"].filter(Boolean),
    twitch: row.twitch || "",
    live: !!row.is_live,
    liveTitle: row.is_live ? row.live_title || "" : "",
    liveGame: row.is_live ? row.live_game || "" : "",
    liveViewers: row.is_live ? row.live_viewers || 0 : 0,
    liveThumbnail: row.is_live ? row.live_thumbnail || "" : "",
  };
}

async function publicCreators(env) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM creators WHERE has_role = 1 AND hidden = 0 ORDER BY is_live DESC, display_name COLLATE NOCASE"
  ).all();
  return results.map(rowToPublic);
}

/* ---------------- creator page ---------------- */

function videoEmbed(link, env) {
  let u;
  try { u = new URL(link); } catch { return null; }
  const host = u.hostname.replace(/^www\.|^m\./, "");
  let parent = "tolb.stream";
  try { parent = new URL(env.SITE_URL).hostname; } catch {}

  if (host === "youtu.be") {
    const id = u.pathname.slice(1);
    if (/^[\w-]{6,20}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`;
  }
  if (host === "youtube.com") {
    let id = u.searchParams.get("v");
    const m = u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{6,20})/);
    if (m) id = m[1];
    if (id && /^[\w-]{6,20}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`;
  }
  if (host === "twitch.tv") {
    const v = u.pathname.match(/^\/videos\/(\d+)/);
    if (v) return `https://player.twitch.tv/?video=v${v[1]}&parent=${parent}&autoplay=false`;
    const c = u.pathname.match(/^\/[\w]+\/clip\/([\w-]+)/);
    if (c) return `https://clips.twitch.tv/embed?clip=${c[1]}&parent=${parent}&autoplay=false`;
  }
  if (host === "clips.twitch.tv") {
    const id = u.pathname.slice(1);
    if (/^[\w-]+$/.test(id)) return `https://clips.twitch.tv/embed?clip=${id}&parent=${parent}&autoplay=false`;
  }
  return null;
}

function formatTime(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hour} ${suffix}` : `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

function tzLabel(tz) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date());
    return parts.find((p) => p.type === "timeZoneName")?.value || tz;
  } catch {
    return tz;
  }
}

async function creatorPage(request, env, slug) {
  const row = await env.DB.prepare("SELECT * FROM creators WHERE slug = ? AND has_role = 1 AND hidden = 0")
    .bind(slug).first();
  if (!row) return notFound(request, env);

  const c = rowToPrivate(row);
  const avatar = c.avatarUrl || c.discordAvatar;
  const initials = c.displayName.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  const links = [];
  if (c.twitch) links.push(["Twitch", `https://www.twitch.tv/${c.twitch}`, "twitch"]);
  if (c.youtube) links.push(["YouTube", c.youtube, "youtube"]);
  if (c.kick) links.push(["Kick", `https://kick.com/${c.kick}`, "kick"]);
  const socials = c.socials.map((s) => [s.label, s.url, "social"]);

  const linkHtml = (list) =>
    list.map(([label, href, cls]) =>
      `<a class="platform-link ${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`
    ).join("");

  const scheduleRows = c.schedule.filter((d) => d.on);
  const tz = tzLabel(c.timezone);
  const scheduleHtml = scheduleRows.length
    ? `<table class="schedule-table">
         <thead><tr><th>Day</th><th>Time (${esc(tz)})</th><th>Content</th></tr></thead>
         <tbody>${scheduleRows.map((d) =>
           `<tr><td>${esc(d.day)}</td><td>${esc(formatTime(d.start))} – ${esc(formatTime(d.end))}</td><td>${esc(d.content || "Stream")}</td></tr>`
         ).join("")}</tbody>
       </table>`
    : `<p class="muted">No schedule posted yet.</p>`;

  const embed = c.featuredVideo ? videoEmbed(c.featuredVideo, env) : null;
  const videoHtml = embed
    ? `<section class="profile-block">
         <h2>FEATURED VIDEO</h2>
         <div class="video-frame"><iframe src="${esc(embed)}" title="Featured video" allowfullscreen loading="lazy"
           allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"></iframe></div>
       </section>`
    : "";

  const liveHtml = row.is_live
    ? `<a class="live-banner" href="https://www.twitch.tv/${esc(c.twitch)}" target="_blank" rel="noopener noreferrer">
         <span class="live-dot"></span> LIVE NOW
         <span class="live-banner-title">${esc(row.live_title || "")}${row.live_game ? ` · ${esc(row.live_game)}` : ""}</span>
         <span class="live-banner-cta">WATCH ON TWITCH →</span>
       </a>`
    : "";

  const description = c.bio ? c.bio.slice(0, 150) : `${c.displayName} is a TOLB creator.`;
  const pageUrl = `${(env.SITE_URL || "").replace(/\/$/, "")}/creator/${c.slug}`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(c.displayName)} | TOLB Creator</title>
  <meta name="description" content="${esc(description)}">
  <meta property="og:title" content="${esc(c.displayName)} | TOLB Creator">
  <meta property="og:description" content="${esc(description)}">
  ${avatar ? `<meta property="og:image" content="${esc(avatar)}">` : ""}
  <meta property="og:url" content="${esc(pageUrl)}">
  <link rel="icon" href="/favicon.ico">
  <link rel="stylesheet" href="/fonts/fonts.css">
  <link rel="stylesheet" href="/style.css">
</head>
<body>
${siteHeader()}
<main class="profile-page">
  ${liveHtml}
  <section class="profile-hero">
    <div class="profile-avatar ${row.is_live ? "is-live" : ""}">
      ${avatar ? `<img src="${esc(avatar)}" alt="${esc(c.displayName)}" referrerpolicy="no-referrer">` : `<span>${esc(initials)}</span>`}
      ${row.is_live ? `<span class="live-badge">LIVE</span>` : ""}
    </div>
    <div class="profile-intro">
      <span class="eyebrow">${esc(c.community || "TOLB")} CREATOR</span>
      <h1>${esc(c.displayName)}</h1>
      ${c.mainGames ? `<p class="profile-games">🎮 ${esc(c.mainGames)}</p>` : ""}
      ${c.bio ? `<p class="profile-bio">${esc(c.bio)}</p>` : ""}
      <div class="platform-links">${linkHtml(links)}${linkHtml(socials)}</div>
    </div>
  </section>

  <div class="profile-grid">
    <section class="profile-block">
      <h2>WEEKLY SCHEDULE</h2>
      ${scheduleHtml}
    </section>
    <section class="profile-block">
      <h2>COMMUNITY</h2>
      <p class="profile-community">${esc(c.community || "TOLB")}</p>
      <p class="muted">Proud member of the TOLB creator network.</p>
      <a class="button primary" href="/#discord">JOIN THE TOLB DISCORD</a>
    </section>
  </div>
  ${videoHtml}
</main>
${siteFooter()}
</body>
</html>`;

  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" },
  });
}

function siteHeader() {
  return `<header>
    <nav class="navbar">
        <a href="/" class="logo"><img src="/img/logo-small.webp" alt="" width="52" height="52"><span class="logo-text">ToLB</span></a>
        <div class="nav-links">
            <a href="/live">Live Now</a>
            <a href="/#creators">Creators</a>
            <a href="/schedule">Schedule</a>
            <a href="/leaderboard">Leaderboard</a>
            <a href="/giveaways">Giveaways</a>
            <a href="/community">Community</a>
        </div>
        <a href="/dashboard" class="nav-button">CREATOR LOGIN</a>
    </nav>
</header>`;
}

function siteFooter() {
  return `<footer>
    <div class="footer-grid">
        <div class="footer-brand">
            <a href="/" class="logo"><img src="/img/logo-small.webp" alt="" width="52" height="52"><span class="logo-text">ToLB</span></a>
            <p>YOUR STREAM. YOUR COMMUNITY. YOUR LEADERBOARD.</p>
        </div>
        <div class="footer-col">
            <h4>EXPLORE</h4>
            <a href="/live">Live Now</a>
            <a href="/#creators">Creators</a>
            <a href="/schedule">Schedule</a>
            <a href="/leaderboard">Leaderboard</a>
        </div>
        <div class="footer-col">
            <h4>COMMUNITY</h4>
            <a href="/community">About ToLB</a>
            <a href="/promotions">Promotions</a>
            <a href="/giveaways">Giveaways</a>
            <a href="https://discord.gg/yWeCz85xPZ" target="_blank" rel="noopener noreferrer">Discord</a>
        </div>
        <div class="footer-col">
            <h4>CREATORS</h4>
            <a href="/dashboard">Creator Login</a>
            <a href="/#apply">Apply to Join</a>
            <a href="/community#charter">The ToLB Charter</a>
        </div>
    </div>
    <p class="copyright">© 2026 ToLB. Free from ads, surveillance and algorithmic manipulation.</p>
</footer>`;
}

/* ---------------- Twitch live status ---------------- */

async function kvGet(env, key) {
  const row = await env.DB.prepare("SELECT v, expires_at FROM kv WHERE k = ?").bind(key).first();
  if (!row) return null;
  if (row.expires_at && row.expires_at < Date.now()) return null;
  return row.v;
}

async function kvSet(env, key, value, ttlSeconds) {
  const exp = ttlSeconds ? Date.now() + ttlSeconds * 1000 : null;
  await env.DB.prepare(
    "INSERT INTO kv (k, v, expires_at) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, expires_at = excluded.expires_at"
  ).bind(key, value, exp).run();
}

async function twitchAppToken(env, forceNew = false) {
  if (!forceNew) {
    const cached = await kvGet(env, "twitch_token");
    if (cached) return cached;
  }
  const res = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.TWITCH_CLIENT_ID,
      client_secret: env.TWITCH_CLIENT_SECRET,
      grant_type: "client_credentials",
    }),
  });
  if (!res.ok) throw new Error(`Twitch token failed: ${res.status}`);
  const data = await res.json();
  await kvSet(env, "twitch_token", data.access_token, Math.max(60, (data.expires_in || 3600) - 300));
  return data.access_token;
}

function maybeRefreshLive(env, ctx) {
  ctx.waitUntil((async () => {
    const last = await kvGet(env, "live_refreshed");
    if (last && Date.now() - Number(last) < LIVE_STALE_SECONDS * 1000) return;
    await refreshLive(env);
  })().catch((e) => console.error("live refresh", e)));
}

async function refreshLive(env) {
  if (!env.TWITCH_CLIENT_ID || !env.TWITCH_CLIENT_SECRET) return;
  const prevRaw = await env.DB.prepare("SELECT v FROM kv WHERE k = 'live_refreshed'").first();
  const prev = prevRaw ? Number(prevRaw.v) : 0;
  const nowMs = Date.now();
  await kvSet(env, "live_refreshed", String(nowMs), null);
  // minutes since last check, capped so a long gap doesn't over-count
  const elapsed = prev ? Math.min(5, Math.max(0, Math.round((nowMs - prev) / 60000))) : 0;

  const { results } = await env.DB.prepare(
    "SELECT discord_id, twitch FROM creators WHERE has_role = 1 AND hidden = 0 AND twitch != ''"
  ).all();
  if (!results.length) return;

  const live = new Map();
  for (let i = 0; i < results.length; i += 100) {
    const batch = results.slice(i, i + 100);
    const qs = batch.map((r) => `user_login=${encodeURIComponent(r.twitch)}`).join("&");
    let token = await twitchAppToken(env);
    let res = await fetch(`https://api.twitch.tv/helix/streams?first=100&${qs}`, {
      headers: { "client-id": env.TWITCH_CLIENT_ID, authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      token = await twitchAppToken(env, true);
      res = await fetch(`https://api.twitch.tv/helix/streams?first=100&${qs}`, {
        headers: { "client-id": env.TWITCH_CLIENT_ID, authorization: `Bearer ${token}` },
      });
    }
    if (!res.ok) throw new Error(`Twitch streams failed: ${res.status}`);
    const data = await res.json();
    for (const s of data.data || []) {
      if (s.type === "live") live.set(String(s.user_login).toLowerCase(), s);
    }
  }

  const now = new Date().toISOString();
  const stmts = results.map((r) => {
    const s = live.get(r.twitch.toLowerCase());
    return env.DB.prepare(
      `UPDATE creators SET is_live = ?, live_title = ?, live_game = ?, live_viewers = ?,
         live_thumbnail = ?, live_started_at = ?, live_checked_at = ? WHERE discord_id = ?`
    ).bind(
      s ? 1 : 0,
      s ? String(s.title || "").slice(0, 140) : null,
      s ? String(s.game_name || "").slice(0, 80) : null,
      s ? s.viewer_count || 0 : null,
      s ? String(s.thumbnail_url || "").replace("{width}", "640").replace("{height}", "360") : null,
      s ? s.started_at : null,
      now,
      r.discord_id
    );
  });
  const week = weekStart(new Date());
  if (elapsed > 0) {
    for (const r of results) {
      if (!live.get(r.twitch.toLowerCase())) continue;
      stmts.push(env.DB.prepare(
        `INSERT INTO live_minutes (discord_id, week_start, minutes) VALUES (?, ?, ?)
         ON CONFLICT(discord_id, week_start) DO UPDATE SET minutes = minutes + excluded.minutes`
      ).bind(r.discord_id, week, elapsed));
    }
  }
  await env.DB.batch(stmts);
}

// Monday (UTC) of the given date, as YYYY-MM-DD
function weekStart(d) {
  const day = (d.getUTCDay() + 6) % 7;
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
  return monday.toISOString().slice(0, 10);
}

/* =========================================================
   COMMUNITY FEATURES
   giveaways, events, schedule, featured creator, leaderboard
========================================================= */

async function userInfo(env, discordId) {
  const row = await env.DB.prepare("SELECT v FROM kv WHERE k = ?").bind(`user:${discordId}`).first();
  return row ? safeParse(row.v, {}) : {};
}

function isoOrNull(value) {
  const t = Date.parse(value);
  if (!value || Number.isNaN(t)) return null;
  return new Date(t).toISOString();
}

/* ---------- giveaways ---------- */

function giveawayOpen(g) {
  return g.status === "open" && Date.parse(g.ends_at) > Date.now();
}

async function listGiveaways(request, env) {
  const session = await getSession(request, env);
  const { results } = await env.DB.prepare(
    `SELECT g.*, (SELECT COUNT(*) FROM giveaway_entries e WHERE e.giveaway_id = g.id) AS entries
       FROM giveaways g ORDER BY g.ends_at DESC LIMIT 40`
  ).all();

  let mine = new Set();
  if (session && results.length) {
    const { results: entered } = await env.DB.prepare(
      "SELECT giveaway_id FROM giveaway_entries WHERE discord_id = ?"
    ).bind(session.discordId).all();
    mine = new Set(entered.map((e) => e.giveaway_id));
  }

  const shape = (g) => ({
    id: g.id,
    title: g.title,
    prize: g.prize,
    description: g.description || "",
    endsAt: g.ends_at,
    open: giveawayOpen(g),
    entries: g.entries,
    entered: mine.has(g.id),
    winner: g.status === "drawn" ? g.winner_name : null,
  });

  const all = results.map(shape);
  return json({
    signedIn: !!session,
    active: all.filter((g) => g.open).sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt)),
    ended: all.filter((g) => !g.open).slice(0, 12),
  });
}

async function enterGiveaway(request, env, id) {
  if (!sameOrigin(request, env)) return json({ error: "Bad origin" }, 403);
  const session = await getSession(request, env);
  if (!session) return json({ error: "Sign in with Discord to enter." }, 401);

  const user = await userInfo(env, session.discordId);
  const creator = await env.DB.prepare("SELECT has_role FROM creators WHERE discord_id = ?").bind(session.discordId).first();
  const member = user.inGuild || (creator && creator.has_role) || isAdmin(env, session.discordId);
  if (!member) return json({ error: "Join the ToLB Discord first, then sign in again to enter." }, 403);

  const g = await env.DB.prepare("SELECT * FROM giveaways WHERE id = ?").bind(id).first();
  if (!g || !giveawayOpen(g)) return json({ error: "This giveaway is closed." }, 400);

  await env.DB.prepare(
    "INSERT OR IGNORE INTO giveaway_entries (giveaway_id, discord_id, name) VALUES (?, ?, ?)"
  ).bind(id, session.discordId, String(user.name || "ToLB member").slice(0, 40)).run();
  return json({ ok: true });
}

/* ---------- events ---------- */

async function listEvents(env) {
  const cutoff = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
  const { results } = await env.DB.prepare(
    "SELECT * FROM events WHERE COALESCE(ends_at, starts_at) >= ? ORDER BY starts_at LIMIT 30"
  ).bind(cutoff).all();
  return json(results.map((e) => ({
    id: e.id, title: e.title, description: e.description || "", game: e.game || "",
    host: e.host || "", link: e.link || "", startsAt: e.starts_at, endsAt: e.ends_at,
  })));
}

/* ---------- schedule ---------- */

async function scheduleData(env) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM creators WHERE has_role = 1 AND hidden = 0 ORDER BY display_name COLLATE NOCASE"
  ).all();
  return results
    .map((row) => {
      const c = rowToPublic(row);
      const schedule = normalizeSchedule(safeParse(row.schedule, [])).filter((d) => d.on);
      return { ...c, timezone: row.timezone || "America/New_York", schedule };
    })
    .filter((c) => c.schedule.length);
}

/* ---------- featured creator (Creator of the Week) ---------- */

async function featuredCreator(env) {
  const raw = await kvGet(env, "featured");
  const f = raw ? safeParse(raw, null) : null;
  if (!f || !f.slug) return null;
  const row = await env.DB.prepare("SELECT * FROM creators WHERE slug = ? AND has_role = 1 AND hidden = 0").bind(f.slug).first();
  if (!row) return null;
  return { ...rowToPublic(row), note: f.note || "", since: f.since || null };
}

/* ---------- leaderboard ---------- */

async function leaderboard(env) {
  const week = weekStart(new Date());
  const q = (sql, ...args) => env.DB.prepare(sql).bind(...args).all().then((r) => r.results);
  const weekly = await q(
    `SELECT c.*, m.minutes AS mins FROM live_minutes m JOIN creators c ON c.discord_id = m.discord_id
      WHERE m.week_start = ? AND c.has_role = 1 AND c.hidden = 0 ORDER BY m.minutes DESC LIMIT 25`, week
  );
  const allTime = await q(
    `SELECT c.*, SUM(m.minutes) AS mins FROM live_minutes m JOIN creators c ON c.discord_id = m.discord_id
      WHERE c.has_role = 1 AND c.hidden = 0 GROUP BY c.discord_id ORDER BY mins DESC LIMIT 25`
  );
  const shape = (r) => ({ ...rowToPublic(r), hours: Math.round((r.mins / 60) * 10) / 10 });
  return { weekStart: week, weekly: weekly.map(shape), allTime: allTime.map(shape) };
}

/* ---------- admin tools ---------- */

async function requireAdmin(request, env) {
  const session = await getSession(request, env);
  if (!session || !isAdmin(env, session.discordId)) return null;
  return session;
}

async function readJson(request) {
  try { return await request.json(); } catch { return null; }
}

async function adminRoutes(request, env, path) {
  const session = await requireAdmin(request, env);
  if (!session) return json({ error: "Not allowed" }, 403);
  const method = request.method;
  if (method !== "GET" && !sameOrigin(request, env)) return json({ error: "Bad origin" }, 403);

  // --- giveaways ---
  if (path === "/api/admin/giveaways" && method === "GET") {
    const { results } = await env.DB.prepare(
      `SELECT g.*, (SELECT COUNT(*) FROM giveaway_entries e WHERE e.giveaway_id = g.id) AS entries
         FROM giveaways g ORDER BY g.created_at DESC LIMIT 50`
    ).all();
    return json(results.map((g) => ({
      id: g.id, title: g.title, prize: g.prize, endsAt: g.ends_at, status: g.status,
      open: giveawayOpen(g), entries: g.entries, winner: g.winner_name,
    })));
  }

  if (path === "/api/admin/giveaways" && method === "POST") {
    const b = await readJson(request);
    const title = cleanText(b && b.title, 80);
    const prize = cleanText(b && b.prize, 80);
    const endsAt = isoOrNull(b && b.endsAt);
    if (!title || !prize || !endsAt) return json({ error: "Title, prize and end time are required." }, 400);
    if (Date.parse(endsAt) <= Date.now()) return json({ error: "End time must be in the future." }, 400);
    await env.DB.prepare("INSERT INTO giveaways (title, prize, description, ends_at) VALUES (?, ?, ?, ?)")
      .bind(title, prize, cleanText(b.description, 600), endsAt).run();
    return json({ ok: true });
  }

  const gMatch = path.match(/^\/api\/admin\/giveaways\/(\d{1,9})(\/draw|\/close)?$/);
  if (gMatch) {
    const id = Number(gMatch[1]);
    const action = gMatch[2];
    const g = await env.DB.prepare("SELECT * FROM giveaways WHERE id = ?").bind(id).first();
    if (!g) return json({ error: "Giveaway not found." }, 404);

    if (!action && method === "DELETE") {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM giveaway_entries WHERE giveaway_id = ?").bind(id),
        env.DB.prepare("DELETE FROM giveaways WHERE id = ?").bind(id),
      ]);
      return json({ ok: true });
    }

    if (action === "/close" && method === "POST") {
      await env.DB.prepare("UPDATE giveaways SET status = 'closed' WHERE id = ? AND status = 'open'").bind(id).run();
      return json({ ok: true });
    }

    if (action === "/draw" && method === "POST") {
      if (giveawayOpen(g)) return json({ error: "End the giveaway before drawing a winner." }, 400);
      const b = (await readJson(request)) || {};
      let sql = "SELECT discord_id, name FROM giveaway_entries WHERE giveaway_id = ?";
      if (b.excludePastWinners) {
        sql += " AND discord_id NOT IN (SELECT winner_id FROM giveaways WHERE winner_id IS NOT NULL AND id != ?)";
      }
      const stmt = b.excludePastWinners ? env.DB.prepare(sql).bind(id, id) : env.DB.prepare(sql).bind(id);
      const { results } = await stmt.all();
      if (!results.length) return json({ error: "No eligible entries to draw from." }, 400);
      const pick = new Uint32Array(1);
      crypto.getRandomValues(pick);
      const winner = results[pick[0] % results.length];
      await env.DB.prepare("UPDATE giveaways SET status = 'drawn', winner_id = ?, winner_name = ? WHERE id = ?")
        .bind(winner.discord_id, winner.name, id).run();
      return json({ ok: true, winner: winner.name, pool: results.length });
    }
  }

  // --- events ---
  if (path === "/api/admin/events" && method === "GET") return listEvents(env);

  if (path === "/api/admin/events" && method === "POST") {
    const b = await readJson(request);
    const title = cleanText(b && b.title, 80);
    const startsAt = isoOrNull(b && b.startsAt);
    const endsAt = b && b.endsAt ? isoOrNull(b.endsAt) : null;
    const link = httpsUrl(b && b.link);
    if (!title || !startsAt) return json({ error: "Title and start time are required." }, 400);
    if (link === null) return json({ error: "Link must start with https://" }, 400);
    if (endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) return json({ error: "End time must be after the start." }, 400);
    await env.DB.prepare(
      "INSERT INTO events (title, description, game, host, link, starts_at, ends_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).bind(title, cleanText(b.description, 400), cleanText(b.game, 60), cleanText(b.host, 60), link || "", startsAt, endsAt).run();
    return json({ ok: true });
  }

  const eMatch = path.match(/^\/api\/admin\/events\/(\d{1,9})$/);
  if (eMatch && method === "DELETE") {
    await env.DB.prepare("DELETE FROM events WHERE id = ?").bind(Number(eMatch[1])).run();
    return json({ ok: true });
  }

  // --- Creator of the Week ---
  if (path === "/api/admin/featured" && method === "GET") {
    const raw = await kvGet(env, "featured");
    return json(raw ? safeParse(raw, {}) : {});
  }

  if (path === "/api/admin/featured" && method === "PUT") {
    const b = (await readJson(request)) || {};
    const slug = String(b.slug || "").toLowerCase();
    if (!slug) {
      await env.DB.prepare("DELETE FROM kv WHERE k = 'featured'").run();
      return json({ ok: true });
    }
    const row = await env.DB.prepare("SELECT 1 FROM creators WHERE slug = ? AND has_role = 1").bind(slug).first();
    if (!row) return json({ error: "Creator not found." }, 400);
    await kvSet(env, "featured", JSON.stringify({ slug, note: cleanText(b.note, 280), since: new Date().toISOString() }), null);
    return json({ ok: true });
  }

  return json({ error: "Not found" }, 404);
}
