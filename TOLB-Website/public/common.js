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

// phone menu
ToLB.wireMenu = function () {
    const btn = document.querySelector(".nav-toggle");
    const links = document.getElementById("navLinks");
    if (!btn || !links) return;
    const set = (open) => {
        links.classList.toggle("open", open);
        btn.setAttribute("aria-expanded", String(open));
        btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    };
    btn.addEventListener("click", () => set(!links.classList.contains("open")));
    links.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });
    document.addEventListener("click", (e) => { if (!btn.contains(e.target) && !links.contains(e.target)) set(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") set(false); });
};

document.addEventListener("DOMContentLoaded", () => {
    ToLB.wireMenu();
    ToLB.refreshBadge();
    setInterval(ToLB.refreshBadge, 60000);
});

/* ---------- picture uploads (profile picture + banner) ---------- */

// Center-crop to W x H and compress under maxBytes. Returns a Blob.
ToLB.makeImage = async function (file, W, H, maxBytes) {
    let img;
    try { img = await createImageBitmap(file); } catch (e) { throw new Error("Couldn't read that image. Try a JPG or PNG."); }
    const scale = Math.max(W / img.width, H / img.height);
    const sw = W / scale, sh = H / scale;
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    canvas.getContext("2d").drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, W, H);
    const toBlob = (type, q) => new Promise(r => canvas.toBlob(r, type, q));
    for (const q of [0.85, 0.75, 0.6, 0.45]) {
        let blob = await toBlob("image/webp", q);
        if (!blob || blob.type !== "image/webp") blob = await toBlob("image/jpeg", q);
        if (blob && blob.size <= maxBytes) return blob;
    }
    throw new Error("That image is too detailed to fit. Try a different one.");
};

ToLB.IMAGE_SPECS = {
    avatar: { W: 400, H: 400, max: 200 * 1024 },
    banner: { W: 1500, H: 500, max: 600 * 1024 },
};

ToLB.uploadImage = async function (kind, file) {
    const spec = ToLB.IMAGE_SPECS[kind];
    const blob = await ToLB.makeImage(file, spec.W, spec.H, spec.max);
    const res = await fetch("/api/me/image/" + kind, {
        method: "PUT", credentials: "same-origin", headers: { "content-type": blob.type }, body: blob,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Upload failed.");
    return data;
};

// Builds the "profile picture + banner" editor inside root.
ToLB.picturesEditor = function (root, images, opts) {
    opts = opts || {};
    root.innerHTML = "";
    root.className = "pictures-editor";
    const state = Object.assign({ avatar: null, banner: null }, images || {});
    const msg = ToLB.el("p", "form-error small");
    msg.hidden = true;
    const say = (text, ok) => { msg.textContent = text; msg.className = ok ? "form-ok small" : "form-error small"; msg.hidden = !text; };

    const block = (kind, title, hint) => {
        const wrap = ToLB.el("div", "picture-block " + kind);
        wrap.appendChild(ToLB.el("span", "field-label", title));
        const preview = ToLB.el("div", kind === "avatar" ? "avatar-preview" : "banner-preview");
        preview.appendChild(ToLB.el("span", "", kind === "avatar" ? "Discord picture" : "Default ToLB banner"));
        const actions = ToLB.el("div", "banner-actions");
        const pick = ToLB.el("label", "button secondary small-button file-button", "UPLOAD");
        const input = ToLB.el("input");
        input.type = "file"; input.accept = "image/jpeg,image/png,image/webp";
        input.setAttribute("aria-label", "Upload " + title.toLowerCase());
        pick.appendChild(input);
        const remove = ToLB.el("button", "button secondary small-button", "REMOVE");
        remove.type = "button";
        actions.append(pick, remove);
        wrap.append(preview, actions, ToLB.el("p", "muted small", hint));
        const show = () => {
            preview.style.backgroundImage = state[kind] ? `url("${state[kind]}")` : "";
            preview.classList.toggle("has-image", !!state[kind]);
            remove.hidden = !state[kind];
        };
        input.addEventListener("change", async () => {
            const file = input.files[0];
            input.value = "";
            if (!file) return;
            say("");
            pick.classList.add("busy");
            try {
                Object.assign(state, await ToLB.uploadImage(kind, file));
                show();
                say((kind === "avatar" ? "Profile picture" : "Banner") + " saved!", true);
                if (kind === "avatar") ToLB.refreshBadge();
            } catch (e) { say(e.message); }
            pick.classList.remove("busy");
        });
        remove.addEventListener("click", async () => {
            say("");
            try {
                Object.assign(state, await ToLB.send("/api/me/image/" + kind, "DELETE"));
                show();
                if (kind === "avatar") ToLB.refreshBadge();
            } catch (e) { say(e.message); }
        });
        show();
        return wrap;
    };
    const grid = ToLB.el("div", "pictures-grid");
    grid.append(
        block("avatar", "Profile picture", opts.avatarHint || "Square works best. JPG, PNG or WebP."),
        block("banner", "Banner", "The wide image behind your picture. Cropped to 3:1 (1500×500).")
    );
    root.append(grid, msg);
};
