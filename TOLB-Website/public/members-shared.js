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

const REPORT_REASONS = ["Harassment or bullying", "Spam or scams", "Hate or slurs", "Inappropriate content", "Impersonation", "Other"];

// Small inline report form. Returns an element; call it from a "Report" link.
function reportForm(m, onDone) {
    const box = el("form", "report-box");
    box.appendChild(el("strong", "", "Report " + m.name));
    box.appendChild(el("p", "muted small", "Only ToLB admins see reports. The member isn't told who reported them."));
    const select = el("select");
    select.setAttribute("aria-label", "Reason");
    const first = el("option", "", "Pick a reason..."); first.value = ""; select.appendChild(first);
    REPORT_REASONS.forEach(r => { const o = el("option", "", r); o.value = r; select.appendChild(o); });
    const details = el("textarea");
    details.maxLength = 500; details.rows = 3; details.placeholder = "What happened? (optional)";
    details.setAttribute("aria-label", "Details");
    const msg = el("p", "form-error small"); msg.hidden = true;
    const row = el("div", "member-actions");
    const send = el("button", "button primary small-button", "SEND REPORT"); send.type = "submit";
    const cancel = el("button", "text-button", "Cancel"); cancel.type = "button";
    cancel.addEventListener("click", () => box.remove());
    row.append(send, cancel);
    box.append(select, details, row, msg);
    box.addEventListener("submit", async (e) => {
        e.preventDefault();
        msg.hidden = true;
        if (!select.value) { msg.textContent = "Pick a reason."; msg.hidden = false; return; }
        send.disabled = true;
        try {
            await ToLB.send("/api/reports", "POST", { memberId: m.id, reason: select.value, details: details.value.trim() });
            box.innerHTML = "";
            box.appendChild(el("p", "form-ok small", "Thanks. Your report was sent to the ToLB admins."));
            if (onDone) onDone();
        } catch (err) {
            msg.textContent = err.message; msg.hidden = false; send.disabled = false;
        }
    });
    return box;
}
