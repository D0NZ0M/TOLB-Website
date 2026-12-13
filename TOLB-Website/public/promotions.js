/* Promotions: show the Creator of the Week. */
(async function () {
    const box = document.getElementById("featuredBox");
    const el = ToLB.el;
    let f = null;
    try { f = await ToLB.get("/api/featured"); } catch (e) {}
    box.innerHTML = "";
    if (!f) {
        const empty = el("div", "creator-empty");
        empty.append(el("h3", "", "SPOTLIGHT COMING SOON"),
            el("p", "", "The next Creator of the Week will be announced here. Keep streaming!"));
        box.appendChild(empty);
        return;
    }
    const card = el("div", "featured-card");
    card.appendChild(ToLB.avatar(f, "large"));
    const info = el("div", "featured-info");
    info.append(el("span", "happening-label", "👑 CREATOR OF THE WEEK"), el("h3", "", f.name));
    if (f.games) info.appendChild(el("p", "creator-game", "🎮 " + f.games));
    if (f.note) info.appendChild(el("p", "featured-note", "“" + f.note + "”"));
    else if (f.bio) info.appendChild(el("p", "featured-note", f.bio));
    const btns = el("div", "hero-buttons");
    btns.appendChild(ToLB.link("/creator/" + encodeURIComponent(f.slug), "button primary", "VIEW PROFILE"));
    if (f.twitch) btns.appendChild(ToLB.link("https://www.twitch.tv/" + encodeURIComponent(f.twitch), "button secondary", f.live ? "WATCH LIVE" : "FOLLOW ON TWITCH", true));
    info.appendChild(btns);
    card.appendChild(info);
    box.appendChild(card);
})();
