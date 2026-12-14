/* ToLB admin: creators, Creator of the Week, giveaways, events, members. */
const el = ToLB.el;
const $ = (id) => document.getElementById(id);

function cell(text, className) {
    const td = el("td", className, text);
    return td;
}

function messageRow(body, text, cols) {
    body.innerHTML = "";
    const tr = el("tr");
    const td = cell(text, "muted");
    td.colSpan = cols;
    tr.appendChild(td);
    body.appendChild(tr);
}

// A button that asks "sure?" on the first click instead of a pop-up.
function confirmButton(label, onConfirm, danger) {
    const b = el("button", "button secondary small-button" + (danger ? " danger" : ""), label);
    b.type = "button";
    let armed = false;
    b.addEventListener("click", async () => {
        if (!armed) {
            armed = true; b.textContent = "SURE?";
            setTimeout(() => { armed = false; b.textContent = label; }, 3000);
            return;
        }
        b.disabled = true;
        try { await onConfirm(); } catch (e) { b.textContent = "ERROR"; b.title = e.message; }
    });
    return b;
}

function actionButton(label, fn) {
    const b = el("button", "button secondary small-button", label);
    b.type = "button";
    b.addEventListener("click", async () => {
        b.disabled = true;
        try { await fn(); } catch (e) { b.textContent = "ERROR"; b.title = e.message; b.disabled = false; }
    });
    return b;
}

function localToIso(value) {
    return value ? new Date(value).toISOString() : "";
}

function wireForm(form, submit) {
    const ok = form.querySelector("[data-ok]");
    const err = form.querySelector("[data-err]");
    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        ok.hidden = true; err.hidden = true;
        const btn = form.querySelector("button[type=submit]");
        btn.disabled = true;
        try {
            await submit(new FormData(form));
            ok.hidden = false;
            setTimeout(() => { ok.hidden = true; }, 3000);
        } catch (ex) {
            err.textContent = ex.message; err.hidden = false;
        } finally {
            btn.disabled = false;
        }
    });
}

/* ---------- creators + featured ---------- */

let creators = [];

async function loadCreators() {
    const body = $("adminBody");
    creators = await ToLB.get("/api/admin/creators");
    if (!creators.length) { messageRow(body, "No creators yet.", 6); }
    else {
        body.innerHTML = "";
        creators.forEach(c => {
            const tr = el("tr");
            tr.appendChild(cell(c.name));
            tr.appendChild(cell(c.twitch || "—"));
            tr.appendChild(cell(c.hasRole ? "✓ Has role" : "No role", c.hasRole ? "ok" : "warn"));
            tr.appendChild(cell(c.live ? "● LIVE" : "—", c.live ? "live-text" : ""));
            const pageTd = cell();
            if (c.hasRole && !c.hidden) pageTd.appendChild(ToLB.link("/creator/" + encodeURIComponent(c.slug), "text-link", "/creator/" + c.slug, true));
            else { pageTd.textContent = c.hidden ? "Hidden" : "Not shown"; pageTd.className = "muted"; }
            tr.appendChild(pageTd);
            const act = cell();
            act.appendChild(actionButton(c.hidden ? "SHOW" : "HIDE", async () => {
                await ToLB.send("/api/admin/creators/" + encodeURIComponent(c.id), "PUT", { hidden: !c.hidden });
                loadCreators();
            }));
            tr.appendChild(act);
            body.appendChild(tr);
        });
    }

    const select = $("featuredSelect");
    const current = await ToLB.get("/api/admin/featured").catch(() => ({}));
    select.innerHTML = "";
    select.appendChild(el("option", "", "None"));
    select.firstChild.value = "";
    creators.filter(c => c.hasRole && !c.hidden).forEach(c => {
        const o = el("option", "", c.name);
        o.value = c.slug;
        select.appendChild(o);
    });
    select.value = current.slug || "";
    $("featuredForm").elements.note.value = current.note || "";
}

wireForm($("featuredForm"), async (fd) => {
    await ToLB.send("/api/admin/featured", "PUT", { slug: fd.get("slug"), note: fd.get("note") });
});

/* ---------- giveaways ---------- */

async function loadGiveaways() {
    const body = $("giveawayBody");
    const list = await ToLB.get("/api/admin/giveaways");
    if (!list.length) { messageRow(body, "No giveaways yet. Start one above.", 5); return; }
    body.innerHTML = "";
    list.forEach(g => {
        const tr = el("tr");
        const name = cell();
        name.append(el("strong", "", g.prize), el("div", "muted small", g.title));
        tr.appendChild(name);
        tr.appendChild(cell(ToLB.when(g.endsAt)));
        tr.appendChild(cell(String(g.entries)));
        const status = g.status === "drawn" ? "🏆 " + g.winner : g.open ? "Open · " + ToLB.countdown(g.endsAt) : "Ended, not drawn";
        tr.appendChild(cell(status, g.status === "drawn" ? "ok" : g.open ? "" : "warn"));
        const act = cell("", "actions-cell");
        if (g.open) act.appendChild(actionButton("END NOW", async () => { await ToLB.send(`/api/admin/giveaways/${g.id}/close`, "POST"); loadGiveaways(); }));
        if (!g.open || g.status === "closed") {
            act.appendChild(actionButton(g.status === "drawn" ? "REDRAW" : "DRAW WINNER", async () => {
                await ToLB.send(`/api/admin/giveaways/${g.id}/draw`, "POST", { excludePastWinners: $("excludePast").checked });
                loadGiveaways();
            }));
        }
        act.appendChild(confirmButton("DELETE", async () => { await ToLB.send(`/api/admin/giveaways/${g.id}`, "DELETE"); loadGiveaways(); }, true));
        tr.appendChild(act);
        body.appendChild(tr);
    });
}

wireForm($("giveawayForm"), async (fd) => {
    await ToLB.send("/api/admin/giveaways", "POST", {
        title: fd.get("title"), prize: fd.get("prize"), description: fd.get("description"),
        endsAt: localToIso(fd.get("endsAt")),
    });
    $("giveawayForm").reset();
    loadGiveaways();
});

/* ---------- events ---------- */

async function loadEvents() {
    const body = $("eventBody");
    const list = await ToLB.get("/api/admin/events");
    if (!list.length) { messageRow(body, "No upcoming events.", 4); return; }
    body.innerHTML = "";
    list.forEach(ev => {
        const tr = el("tr");
        tr.appendChild(cell(ev.title));
        tr.appendChild(cell(ToLB.when(ev.startsAt)));
        tr.appendChild(cell(ev.game || "—"));
        const act = cell();
        act.appendChild(confirmButton("DELETE", async () => { await ToLB.send(`/api/admin/events/${ev.id}`, "DELETE"); loadEvents(); }, true));
        tr.appendChild(act);
        body.appendChild(tr);
    });
}

wireForm($("eventForm"), async (fd) => {
    await ToLB.send("/api/admin/events", "POST", {
        title: fd.get("title"), game: fd.get("game"), host: fd.get("host"), link: fd.get("link"),
        description: fd.get("description"), startsAt: localToIso(fd.get("startsAt")), endsAt: localToIso(fd.get("endsAt")),
    });
    $("eventForm").reset();
    loadEvents();
});

/* ---------- members ---------- */

async function loadMembers() {
    const body = $("memberBody");
    const list = await ToLB.get("/api/admin/members");
    if (!list.length) { messageRow(body, "No members yet. They appear here after signing in.", 5); return; }
    body.innerHTML = "";
    list.forEach(m => {
        const tr = el("tr");
        tr.appendChild(cell(m.name));
        tr.appendChild(cell(m.games || "—"));
        tr.appendChild(cell(m.lastSeen ? new Date(m.lastSeen.replace(" ", "T") + "Z").toLocaleDateString() : "—"));
        const pageTd = cell();
        if (!m.hidden) pageTd.appendChild(ToLB.link("/member/" + encodeURIComponent(m.slug), "text-link", "/member/" + m.slug, true));
        else { pageTd.textContent = "Hidden"; pageTd.className = "warn"; }
        tr.appendChild(pageTd);
        const act = cell();
        act.appendChild(actionButton(m.hidden ? "SHOW" : "HIDE", async () => {
            await ToLB.send("/api/admin/members/" + encodeURIComponent(m.id), "PUT", { hidden: !m.hidden });
            loadMembers();
        }));
        tr.appendChild(act);
        body.appendChild(tr);
    });
}

/* ---------- status ---------- */

async function loadStatus() {
    const s = await ToLB.get("/api/admin/status");
    const grid = $("statusGrid");
    grid.innerHTML = "";
    const ago = (iso) => {
        if (!iso) return "never";
        const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
        return m < 1 ? "just now" : m < 60 ? `${m} min ago` : ToLB.when(iso);
    };
    const row = (label, ok, detail, warn) => {
        const item = el("div", "status-item " + (ok ? (warn ? "warn" : "ok") : "off"));
        item.appendChild(el("span", "status-dot", ok ? (warn ? "!" : "✓") : "–"));
        const t = el("div");
        t.appendChild(el("strong", "", label));
        t.appendChild(el("p", "muted small", detail));
        item.appendChild(t);
        grid.appendChild(item);
    };
    const plat = (key, name, count, unit) => {
        const err = s.errors[key];
        if (!s.keys[key]) return row(name, false, `Not set up (no ${name} key in Cloudflare).`);
        if (err) return row(name, true, `Last error ${ago(err.at)}: ${err.msg}`, true);
        row(name, true, `Working. ${count} ${unit} being checked.`);
    };
    row("Discord sign-in", s.keys.discordLogin, s.keys.discordLogin ? "Keys found." : "Missing DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET.");
    plat("twitch", "Twitch", s.creators.twitch, "connected channel(s)");
    plat("kick", "Kick", s.creators.kick, "channel(s)");
    plat("youtube", "YouTube", s.creators.youtube, "channel(s)");
    row("Discord go-live alerts", s.keys.liveAlerts, s.keys.liveAlerts ? "Webhook found. Alerts post when someone goes live." : "Not set up (no DISCORD_LIVE_WEBHOOK secret).");
    row("Last live check", !!s.lastCheck, `${ago(s.lastCheck)} · ${s.creators.live} live right now`);
}

/* ---------- reports ---------- */

async function loadReports() {
    const body = $("reportBody");
    const list = await ToLB.get("/api/admin/reports");
    if (!list.length) { messageRow(body, "No reports. 🎉", 6); return; }
    body.innerHTML = "";
    const who = (p) => {
        const td = cell();
        if (p.slug) td.appendChild(ToLB.link("/member/" + encodeURIComponent(p.slug), "text-link", p.name, true));
        else td.textContent = p.name;
        return td;
    };
    list.forEach(r => {
        const tr = el("tr");
        tr.appendChild(cell(new Date(r.at.replace(" ", "T") + "Z").toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })));
        const reported = who(r.reported);
        if (r.reported.hidden) reported.appendChild(el("span", "muted small", " (hidden)"));
        tr.appendChild(reported);
        const reason = cell();
        reason.appendChild(el("strong", "", r.reason));
        if (r.details) reason.appendChild(el("p", "muted small", r.details));
        tr.appendChild(reason);
        tr.appendChild(who(r.reporter));
        tr.appendChild(cell(r.status === "open" ? "Open" : "Done", "report-status " + r.status));
        const act = cell();
        act.appendChild(actionButton(r.status === "open" ? "MARK DONE" : "REOPEN", async () => {
            await ToLB.send("/api/admin/reports/" + r.id, "PUT", { status: r.status === "open" ? "resolved" : "open" });
            loadReports();
        }));
        tr.appendChild(act);
        body.appendChild(tr);
    });
}

/* ---------- start ---------- */

(async function () {
    try {
        await loadCreators();
    } catch (e) {
        $("adminTools").hidden = true;
        $("adminGate").hidden = false;
        return;
    }
    loadGiveaways().catch(() => {});
    loadEvents().catch(() => {});
    loadMembers().catch(() => {});
    loadReports().catch(() => {});
    loadStatus().catch(() => {});
})();
