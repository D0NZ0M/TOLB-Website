/* Members directory with filters. */
let all = [];

function fillFilters() {
    const plat = document.getElementById("platform");
    Object.entries(ToLB.PLATFORMS).forEach(([k, v]) => { const o = el("option", "", v); o.value = k; plat.appendChild(o); });
    const looking = document.getElementById("looking");
    const tags = new Set();
    all.forEach(m => (m.lookingFor || []).forEach(t => tags.add(t)));
    [...tags].sort().forEach(t => { const o = el("option", "", t); o.value = t; looking.appendChild(o); });
}

function render() {
    const q = document.getElementById("q").value.toLowerCase().trim();
    const plat = document.getElementById("platform").value;
    const look = document.getElementById("looking").value;
    const grid = document.getElementById("memberGrid");
    const list = all.filter(m => {
        if (plat && !(m.platforms || {})[plat]) return false;
        if (look && !(m.lookingFor || []).includes(look)) return false;
        if (q && !(m.name + " " + m.games + " " + m.bio).toLowerCase().includes(q)) return false;
        return true;
    });
    grid.innerHTML = "";
    document.getElementById("count").textContent = `${list.length} member${list.length === 1 ? "" : "s"}`;
    if (!list.length) {
        const empty = el("div", "creator-empty");
        empty.append(el("h3", "", "NO MATCHES"), el("p", "", "Try a different game or filter."));
        grid.appendChild(empty);
        return;
    }
    list.forEach(m => grid.appendChild(memberCard(m)));
}

(async function () {
    try {
        all = await ToLB.get("/api/members");
    } catch (e) {
        showGate(Number(e.message));
        return;
    }
    document.getElementById("directory").hidden = false;
    fillFilters();
    ["q", "platform", "looking"].forEach(id => document.getElementById(id).addEventListener("input", render));
    render();
})();
