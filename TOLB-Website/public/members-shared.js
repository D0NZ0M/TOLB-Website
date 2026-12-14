/* Shared by member pages: sign-in gate + member card. */
const el = ToLB.el;

function showGate(status, message) {
    const gate = document.getElementById("gate");
    if (!gate) return;
    if (status === 403) {
        document.getElementById("gateTitle").textContent = "JOIN THE DISCORD FIRST";
        document.getElementById("gateText").textContent = message ||
            "Member features are for people in the ToLB Discord. Join the server, then sign in again.";
    }
    gate.hidden = false;
}

function memberCard(m) {
    const card = el("article", "member-card");
    const top = ToLB.link("/member/" + encodeURIComponent(m.slug), "member-card-top");
    top.appendChild(ToLB.memberAvatar(m));
    const who = el("div", "member-who");
    who.appendChild(el("h3", "", m.name));
    if (m.isCreator) who.appendChild(el("span", "creator-tag", "📡 CREATOR"));
    if (m.games) who.appendChild(el("p", "creator-game", "🎮 " + m.games));
    top.appendChild(who);
    card.appendChild(top);

    if (m.lookingFor && m.lookingFor.length) {
        const chips = el("div", "chips");
        m.lookingFor.slice(0, 4).forEach(t => chips.appendChild(el("span", "chip", t)));
        card.appendChild(chips);
    }
    const plats = Object.keys(m.platforms || {});
    if (plats.length) {
        card.appendChild(el("p", "member-platforms", plats.map(k => ToLB.PLATFORMS[k] || k).join(" · ")));
    }
    const actions = el("div", "member-actions");
    actions.appendChild(ToLB.link("/member/" + encodeURIComponent(m.slug), "button secondary small-button", "VIEW"));
    actions.appendChild(ToLB.connectButton(m));
    card.appendChild(actions);
    return card;
}
