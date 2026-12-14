/* Small helpers shared by ToLB pages. */
const ToLB = {
    el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = text;
        return node;
    },
    link(href, className, text, external) {
        const a = ToLB.el("a", className, text);
        a.href = href;
        if (external) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
        return a;
    },
    avatar(c, size) {
        const box = ToLB.el("div", "creator-avatar" + (size ? " " + size : ""));
        if (c.avatar) {
            const img = ToLB.el("img");
            img.src = c.avatar; img.alt = ""; img.referrerPolicy = "no-referrer";
            box.appendChild(img);
        } else {
            box.textContent = (c.name || "?").split(/\s+/).map(w => w[0] || "").join("").slice(0, 2).toUpperCase();
        }
        if (c.live) box.appendChild(ToLB.el("span", "live-badge", "LIVE"));
        return box;
    },
    async get(url) {
        const res = await fetch(url, { credentials: "same-origin" });
        if (!res.ok) throw new Error(res.status);
        return res.json();
    },
    async send(url, method, body) {
        const res = await fetch(url, {
            method,
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: body ? JSON.stringify(body) : undefined,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw Object.assign(new Error(data.error || "Something went wrong."), { status: res.status });
        return data;
    },
    when(iso, opts) {
        return new Date(iso).toLocaleString([], opts || { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    },
    countdown(iso) {
        let ms = Date.parse(iso) - Date.now();
        if (ms <= 0) return "Ended";
        const d = Math.floor(ms / 86400000); ms -= d * 86400000;
        const h = Math.floor(ms / 3600000); ms -= h * 3600000;
        const m = Math.floor(ms / 60000);
        if (d > 0) return `${d}d ${h}h left`;
        if (h > 0) return `${h}h ${m}m left`;
        return `${m}m left`;
    },
    // .ics calendar file for an event
    calendarFile(ev) {
        const fmt = (iso) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
        const end = ev.endsAt || new Date(Date.parse(ev.startsAt) + 2 * 3600000).toISOString();
        const clean = (t) => String(t || "").replace(/[\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
        const ics = [
            "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ToLB//Events//EN", "BEGIN:VEVENT",
            `UID:tolb-event-${ev.id}@tolb.stream`, `DTSTAMP:${fmt(new Date().toISOString())}`,
            `DTSTART:${fmt(ev.startsAt)}`, `DTEND:${fmt(end)}`,
            `SUMMARY:${clean(ev.title)}`, `DESCRIPTION:${clean(ev.description)}`,
            `URL:${ev.link || "https://tolb.stream/schedule"}`, "END:VEVENT", "END:VCALENDAR",
        ].join("\r\n");
        return URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    },
};

ToLB.PLATFORMS = {
    xbox: "Xbox", psn: "PlayStation", steam: "Steam", switch: "Nintendo Switch",
    epic: "Epic Games", riot: "Riot ID", battlenet: "Battle.net", ea: "EA",
};

ToLB.memberAvatar = function (m, size) {
    return ToLB.avatar({ name: m.name, avatar: m.avatar, live: false }, size);
};

// Add / Accept / Requested button for a member. onChange(newStatus) is optional.
ToLB.connectButton = function (m, onChange) {
    const wrap = ToLB.el("div", "connect-wrap");
    const render = (status) => {
        wrap.innerHTML = "";
        m.connection = status;
        if (status === "self") return;
        if (status === "friends") {
            wrap.appendChild(ToLB.link("/messages?with=" + encodeURIComponent(m.id), "button primary small-button", "💬 MESSAGE"));
            return;
        }
        const label = { none: "+ ADD", requested: "REQUESTED", incoming: "✓ ACCEPT" }[status] || "+ ADD";
        const btn = ToLB.el("button", "button " + (status === "requested" ? "secondary" : "primary") + " small-button", label);
        btn.type = "button";
        if (status === "requested") {
            btn.title = "Click to cancel your request";
        }
        btn.addEventListener("click", async () => {
            btn.disabled = true;
            const action = status === "requested" ? "remove" : status === "incoming" ? "accept" : "add";
            try {
                const r = await ToLB.send(`/api/friends/${encodeURIComponent(m.id)}/${action}`, "POST");
                render(r.connection);
                if (onChange) onChange(r.connection);
                ToLB.refreshBadge();
            } catch (e) {
                btn.disabled = false;
                btn.textContent = e.status === 401 ? "SIGN IN FIRST" : "ERROR";
                btn.title = e.message;
            }
        });
        wrap.appendChild(btn);
    };
    render(m.connection || "none");
    return wrap;
};

/* ---------- account menu in the nav (every page) ---------- */

ToLB.me = null;

ToLB.refreshBadge = async function () {
    const box = document.getElementById("navAccount");
    let me;
    try { me = await ToLB.get("/api/me/badge"); } catch (e) { return; }
    ToLB.me = me;
    document.dispatchEvent(new CustomEvent("tolb:me", { detail: me }));
    if (!box || !me.signedIn) return;
    if (box.querySelector(".account-menu:not([hidden])")) return; // don't close an open menu

    const total = (me.unread || 0) + (me.requests || 0);
    box.innerHTML = "";
    const toggle = ToLB.el("button", "account-toggle");
    toggle.type = "button";
    toggle.setAttribute("aria-haspopup", "true");
    toggle.setAttribute("aria-expanded", "false");
    toggle.appendChild(ToLB.memberAvatar({ name: me.name, avatar: me.avatar }, "tiny"));
    toggle.appendChild(ToLB.el("span", "account-name", me.name || "Account"));
    if (total) toggle.appendChild(ToLB.el("span", "count-badge", String(total)));

    const menu = ToLB.el("div", "account-menu");
    menu.hidden = true;
    const item = (href, text, count) => {
        const a = ToLB.link(href, "", text);
        if (count) a.appendChild(ToLB.el("span", "count-badge", String(count)));
        menu.appendChild(a);
    };
    if (me.memberSlug) item("/member/" + encodeURIComponent(me.memberSlug), "👤 My profile");
    item("/profile", "✏️ Edit profile");
    if (me.memberSlug) item("/friends", "🤝 Friends", me.requests);
    if (me.memberSlug) item("/messages", "💬 Messages", me.unread);
    if (me.creatorSlug) item("/dashboard", "📡 My creator page");
    if (me.admin) item("/admin", "🛠️ Admin");
    item("/auth/logout", "↩ Sign out");

    toggle.addEventListener("click", () => {
        menu.hidden = !menu.hidden;
        toggle.setAttribute("aria-expanded", String(!menu.hidden));
    });
    if (!box.dataset.wired) {
        box.dataset.wired = "1";
        document.addEventListener("click", (e) => {
            const m = box.querySelector(".account-menu");
            if (m && !box.contains(e.target)) m.hidden = true;
        });
    }
    box.append(toggle, menu);
};

document.addEventListener("DOMContentLoaded", () => {
    ToLB.refreshBadge();
    setInterval(ToLB.refreshBadge, 60000);
});
