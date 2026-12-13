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
