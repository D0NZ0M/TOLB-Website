/* Schedule: every creator's weekly slots converted to the viewer's time zone,
   plus upcoming community events with "add to calendar". */
const el = ToLB.el;
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// How far (ms) a time zone is ahead of UTC at a given instant.
function tzOffset(tz, date) {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(date).reduce((o, p) => (o[p.type] = p.value, o), {});
    const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
    return asUtc - date.getTime();
}

// Next real moment that is `dayName hh:mm` in the creator's time zone.
function nextOccurrence(dayName, hhmm, tz) {
    const [h, m] = hhmm.split(":").map(Number);
    const target = DAYS.indexOf(dayName); // 0 = Monday
    const now = new Date();
    for (let i = -1; i < 8; i++) {
        const probe = new Date(now.getTime() + i * 86400000);
        const local = new Date(probe.getTime() + tzOffset(tz, probe));
        const dow = (local.getUTCDay() + 6) % 7;
        if (dow !== target) continue;
        const wall = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), h, m);
        const instant = new Date(wall - tzOffset(tz, new Date(wall)));
        if (instant.getTime() > now.getTime() - 6 * 3600000) return instant;
    }
    return null;
}

function durationMs(start, end) {
    const [sh, sm] = start.split(":").map(Number);
    const [eh, em] = end.split(":").map(Number);
    let mins = eh * 60 + em - (sh * 60 + sm);
    if (mins <= 0) mins += 24 * 60;
    return mins * 60000;
}

const timeFmt = { hour: "numeric", minute: "2-digit" };

async function loadSchedule() {
    const grid = document.getElementById("weekGrid");
    let creators = [];
    try { creators = await ToLB.get("/api/schedule"); } catch (e) {}

    const viewerTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    document.getElementById("viewerTz").textContent = viewerTz.replace(/_/g, " ");

    // bucket slots by the viewer's local weekday
    const buckets = DAYS.map(() => []);
    creators.forEach(c => {
        c.schedule.forEach(slot => {
            const start = nextOccurrence(slot.day, slot.start, c.timezone);
            if (!start) return;
            const end = new Date(start.getTime() + durationMs(slot.start, slot.end));
            const dow = (start.getDay() + 6) % 7;
            buckets[dow].push({ c, slot, start, end });
        });
    });

    grid.innerHTML = "";
    if (!creators.length) {
        const empty = el("div", "creator-empty");
        empty.append(el("h3", "", "NO SCHEDULES YET"), el("p", "", "Creators add their weekly schedule from the creator dashboard."));
        grid.appendChild(empty);
        return;
    }

    const today = (new Date().getDay() + 6) % 7;
    DAYS.forEach((day, i) => {
        const col = el("div", "day-col" + (i === today ? " today" : ""));
        col.appendChild(el("h3", "day-name", i === today ? day + " · TODAY" : day));
        const items = buckets[i].sort((a, b) => a.start.getHours() * 60 + a.start.getMinutes() - (b.start.getHours() * 60 + b.start.getMinutes()));
        const slots = el("div", "day-slots");
        col.appendChild(slots);
        if (!items.length) slots.appendChild(el("p", "muted small", "No streams"));
        items.forEach(({ c, slot, start, end }) => {
            const liveNow = c.live;
            const a = ToLB.link("/creator/" + encodeURIComponent(c.slug), "slot" + (liveNow ? " is-live" : ""));
            a.appendChild(ToLB.avatar(c, "tiny"));
            const info = el("div", "slot-info");
            info.append(
                el("span", "slot-time", start.toLocaleTimeString([], timeFmt) + " – " + end.toLocaleTimeString([], timeFmt)),
                el("span", "slot-name", c.name),
                el("span", "slot-content", slot.content || "Stream")
            );
            a.appendChild(info);
            slots.appendChild(a);
        });
        grid.appendChild(col);
    });
}

async function loadEvents() {
    const list = document.getElementById("eventList");
    let events = [];
    try { events = await ToLB.get("/api/events"); } catch (e) {}
    list.innerHTML = "";
    if (!events.length) {
        list.appendChild(el("p", "muted", "No community events scheduled right now. Check the Discord for announcements."));
        return;
    }
    events.forEach(ev => {
        const card = el("article", "event-card");
        const date = new Date(ev.startsAt);
        const badge = el("div", "event-date");
        badge.append(el("span", "event-month", date.toLocaleDateString([], { month: "short" }).toUpperCase()),
            el("span", "event-day", String(date.getDate())));
        const info = el("div", "event-info");
        info.appendChild(el("h3", "", ev.title));
        const meta = [ToLB.when(ev.startsAt, { weekday: "long", hour: "numeric", minute: "2-digit" })];
        if (ev.game) meta.push("🎮 " + ev.game);
        if (ev.host) meta.push("Hosted by " + ev.host);
        info.appendChild(el("p", "event-meta", meta.join(" · ")));
        if (ev.description) info.appendChild(el("p", "muted", ev.description));
        const btns = el("div", "event-buttons");
        const cal = ToLB.link(ToLB.calendarFile(ev), "button secondary small-button", "ADD TO CALENDAR");
        cal.download = "tolb-event.ics";
        btns.appendChild(cal);
        if (ev.link) btns.appendChild(ToLB.link(ev.link, "button primary small-button", "JOIN", true));
        info.appendChild(btns);
        card.append(badge, info);
        list.appendChild(card);
    });
}

loadSchedule();
loadEvents();
