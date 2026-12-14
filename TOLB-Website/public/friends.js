/* Friends: requests, friends, sent requests. */
function row(m, buttons) {
    const item = el("div", "member-row");
    const who = ToLB.link("/member/" + encodeURIComponent(m.slug), "member-row-who");
    who.appendChild(ToLB.memberAvatar(m, "tiny"));
    const text = el("div");
    text.appendChild(el("strong", "", m.name));
    if (m.games) text.appendChild(el("span", "muted small", m.games));
    who.appendChild(text);
    const actions = el("div", "member-actions");
    buttons.forEach(b => actions.appendChild(b));
    item.append(who, actions);
    return item;
}

function button(label, cls, action, m) {
    const b = el("button", "button " + cls + " small-button", label);
    b.type = "button";
    b.addEventListener("click", async () => {
        b.disabled = true;
        try {
            await ToLB.send(`/api/friends/${encodeURIComponent(m.id)}/${action}`, "POST");
            ToLB.refreshBadge();
            load();
        } catch (e) { b.disabled = false; b.textContent = "ERROR"; b.title = e.message; }
    });
    return b;
}

function confirmRemove(m) {
    const b = el("button", "button secondary small-button", "REMOVE");
    b.type = "button";
    let armed = false;
    b.addEventListener("click", async () => {
        if (!armed) { armed = true; b.textContent = "SURE?"; setTimeout(() => { armed = false; b.textContent = "REMOVE"; }, 3000); return; }
        b.disabled = true;
        await ToLB.send(`/api/friends/${encodeURIComponent(m.id)}/remove`, "POST").catch(() => {});
        load();
    });
    return b;
}

function fillList(id, items, empty, make) {
    const box = document.getElementById(id);
    box.innerHTML = "";
    if (!items.length) { box.appendChild(el("p", "muted", empty)); return; }
    items.forEach(m => box.appendChild(make(m)));
}

async function load() {
    let data;
    try {
        data = await ToLB.get("/api/friends");
    } catch (e) {
        showGate(Number(e.message));
        return;
    }
    document.getElementById("friendsBox").hidden = false;
    fillList("incoming", data.incoming, "No new requests.", m => row(m, [
        button("✓ ACCEPT", "primary", "accept", m), button("DECLINE", "secondary", "remove", m),
    ]));
    fillList("friends", data.friends, "No friends yet. Find people in the Members directory and hit + ADD.", m => row(m, [
        ToLB.link("/messages?with=" + encodeURIComponent(m.id), "button primary small-button", "💬 MESSAGE"), confirmRemove(m),
    ]));
    fillList("outgoing", data.outgoing, "No pending requests.", m => row(m, [
        button("CANCEL", "secondary", "remove", m),
    ]));
}
load();
