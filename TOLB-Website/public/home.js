/* Homepage "Happening on ToLB" strip: Creator of the Week, live count,
   next event and the newest giveaway. Hidden if there's nothing to show. */
(async function () {
    const section = document.getElementById("happening");
    const grid = document.getElementById("happeningGrid");
    if (!section) return;
    const el = ToLB.el;

    const [featured, live, events, giveaways] = await Promise.all([
        ToLB.get("/api/featured").catch(() => null),
        ToLB.get("/api/live").catch(() => []),
        ToLB.get("/api/events").catch(() => []),
        ToLB.get("/api/giveaways").catch(() => ({ active: [] })),
    ]);

    function card(href, label, title, text, cta) {
        const a = ToLB.link(href, "happening-card");
        a.append(el("span", "happening-label", label), el("h3", "", title));
        if (text) a.appendChild(el("p", "", text));
        a.appendChild(el("span", "card-cta", cta + " →"));
        grid.appendChild(a);
        return a;
    }

    if (featured) {
        const a = card("/creator/" + encodeURIComponent(featured.slug), "👑 CREATOR OF THE WEEK", featured.name,
            featured.note || featured.games || featured.bio, "VIEW PROFILE");
        a.classList.add("is-featured");
        a.insertBefore(ToLB.avatar(featured), a.firstChild);
    }
    if (live.length) {
        card("/live", "🔴 LIVE NOW", `${live.length} creator${live.length === 1 ? "" : "s"} live`,
            live.slice(0, 3).map(c => c.name).join(", "), "WATCH");
    }
    if (events.length) {
        const e = events[0];
        card("/schedule#events", "📅 NEXT EVENT", e.title, ToLB.when(e.startsAt) + (e.game ? " · " + e.game : ""), "SEE SCHEDULE");
    }
    if (giveaways.active && giveaways.active.length) {
        const g = giveaways.active[0];
        card("/giveaways", "🎁 GIVEAWAY", g.prize, ToLB.countdown(g.endsAt) + " · " + g.entries + " entered", "ENTER NOW");
    }

    section.hidden = grid.children.length === 0;
})();
