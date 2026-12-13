/* Giveaways: list, enter, past winners. */
const el = ToLB.el;
const activeBox = document.getElementById("activeGiveaways");
const pastBox = document.getElementById("pastGiveaways");
let state = null;

function render() {
    document.getElementById("signinNote").hidden = state.signedIn || !state.active.length;

    activeBox.innerHTML = "";
    if (!state.active.length) {
        const empty = el("div", "creator-empty");
        empty.append(el("h3", "", "NO ACTIVE GIVEAWAYS"), el("p", "", "New giveaways drop in the Discord first. Join so you don't miss the next one."));
        empty.appendChild(ToLB.link("https://discord.gg/yWeCz85xPZ", "button primary", "JOIN THE DISCORD", true));
        activeBox.appendChild(empty);
    }
    state.active.forEach(g => {
        const card = el("article", "giveaway-card");
        card.append(el("span", "happening-label", "🎁 " + g.title), el("h3", "", g.prize));
        if (g.description) card.appendChild(el("p", "muted", g.description));
        const meta = el("div", "giveaway-meta");
        const cd = el("span", "countdown", ToLB.countdown(g.endsAt));
        cd.dataset.ends = g.endsAt;
        meta.append(cd, el("span", "", g.entries + (g.entries === 1 ? " entry" : " entries")));
        card.appendChild(meta);
        card.appendChild(el("p", "small muted", "Ends " + ToLB.when(g.endsAt)));

        const msg = el("p", "form-error");
        msg.hidden = true;
        if (g.entered) {
            card.appendChild(el("div", "entered-tag", "✓ YOU'RE ENTERED"));
        } else if (!state.signedIn) {
            card.appendChild(ToLB.link("/auth/discord/login", "button discord-button", "SIGN IN TO ENTER"));
        } else {
            const btn = el("button", "button primary", "ENTER GIVEAWAY");
            btn.type = "button";
            btn.addEventListener("click", async () => {
                btn.disabled = true; btn.textContent = "ENTERING...";
                try {
                    await ToLB.send(`/api/giveaways/${g.id}/enter`, "POST");
                    await load();
                } catch (e) {
                    msg.textContent = e.message; msg.hidden = false;
                    btn.disabled = false; btn.textContent = "ENTER GIVEAWAY";
                }
            });
            card.appendChild(btn);
        }
        card.appendChild(msg);
        activeBox.appendChild(card);
    });

    pastBox.innerHTML = "";
    if (!state.ended.length) {
        pastBox.appendChild(el("p", "muted", "No winners yet. Be the first!"));
    }
    state.ended.forEach(g => {
        const row = el("div", "winner-row");
        row.append(el("span", "winner-prize", g.prize), el("span", "muted small", ToLB.when(g.endsAt, { month: "short", day: "numeric" })));
        row.appendChild(el("span", g.winner ? "winner-name" : "muted", g.winner ? "🏆 " + g.winner : "Drawing soon"));
        pastBox.appendChild(row);
    });
}

async function load() {
    try {
        state = await ToLB.get("/api/giveaways");
        render();
    } catch (e) {
        activeBox.innerHTML = "";
        activeBox.appendChild(el("p", "muted", "Couldn't load giveaways. Try refreshing."));
    }
}

setInterval(() => {
    document.querySelectorAll(".countdown[data-ends]").forEach(n => { n.textContent = ToLB.countdown(n.dataset.ends); });
}, 30000);

load();
