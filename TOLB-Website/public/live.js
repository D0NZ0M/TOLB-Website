/* TOLB Live Now: lists approved creators who are live on Twitch.
   Refreshes every 60 seconds. */

const liveGrid = document.getElementById("liveGrid");
const liveUpdated = document.getElementById("liveUpdated");

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function renderLive(list) {
    liveGrid.innerHTML = "";

    if (!list.length) {
        const box = el("div", "creator-empty");
        box.append(
            el("h3", "", "NOBODY IS LIVE RIGHT NOW"),
            el("p", "", "Check back soon, or browse the creator schedules.")
        );
        const a = el("a", "button primary", "BROWSE CREATORS");
        a.href = "/#creators";
        box.appendChild(a);
        liveGrid.appendChild(box);
        CrownRun.show();
        if (!CrownBoard.loaded) { CrownRun.onGameOver(CrownBoard.submit); CrownBoard.load(); }
        return;
    }
    CrownRun.hide();

    list.forEach(c => {
        const card = el("article", "live-card");

        const thumbLink = el("a", "live-thumb");
        thumbLink.href = c.liveUrl || ("https://www.twitch.tv/" + encodeURIComponent(c.twitch));
        thumbLink.target = "_blank";
        thumbLink.rel = "noopener noreferrer";
        if (c.liveThumbnail) {
            const img = el("img");
            img.src = c.liveThumbnail + "?t=" + Math.floor(Date.now() / 60000);
            img.alt = "";
            img.loading = "lazy";
            img.onerror = () => img.remove();
            thumbLink.appendChild(img);
        }
        thumbLink.appendChild(el("span", "live-badge", "LIVE"));
        if (c.livePlatform) thumbLink.appendChild(el("span", "platform-badge " + c.livePlatform, c.livePlatform.toUpperCase()));
        if (c.liveViewers) {
            thumbLink.appendChild(el("span", "viewer-count", c.liveViewers.toLocaleString() + " watching"));
        }

        const body = el("div", "live-card-body");
        const name = el("a", "live-name", c.name);
        name.href = "/creator/" + encodeURIComponent(c.slug);
        body.appendChild(name);
        if (c.liveTitle) body.appendChild(el("p", "live-title", c.liveTitle));
        if (c.liveGame) body.appendChild(el("p", "creator-game", "🎮 " + c.liveGame));

        const watch = el("a", "button primary", "WATCH ON " + ({ twitch: "TWITCH", kick: "KICK", youtube: "YOUTUBE" }[c.livePlatform] || "TWITCH"));
        watch.href = thumbLink.href;
        watch.target = "_blank";
        watch.rel = "noopener noreferrer";
        body.appendChild(watch);

        card.append(thumbLink, body);
        liveGrid.appendChild(card);
    });
}

async function loadLive() {
    try {
        const res = await fetch("/api/live");
        if (!res.ok) throw new Error(res.status);
        renderLive(await res.json());
        liveUpdated.textContent = "Updated " + new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    } catch (e) {
        liveGrid.innerHTML = "";
        liveGrid.appendChild(el("p", "muted center", "Couldn't load live creators. Try refreshing."));
    }
}

loadLive();
setInterval(loadLive, 60000);
