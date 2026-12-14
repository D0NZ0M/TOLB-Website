/* Member profile editor. */
const $ = (id) => document.getElementById(id);
const form = $("profileForm");
const F = (n) => form.elements.namedItem(n);
const TIMEZONES = [
    ["America/New_York", "Eastern (ET)"],
    ["America/Chicago", "Central (CT)"],
    ["America/Denver", "Mountain (MT)"],
    ["America/Phoenix", "Arizona (MST)"],
    ["America/Los_Angeles", "Pacific (PT)"],
    ["America/Anchorage", "Alaska (AKT)"],
    ["Pacific/Honolulu", "Hawaii (HT)"],
    ["America/Toronto", "Toronto (ET)"],
    ["America/Sao_Paulo", "Brazil (BRT)"],
    ["Europe/London", "UK (GMT/BST)"],
    ["Europe/Berlin", "Central Europe (CET)"],
    ["Europe/Athens", "Eastern Europe (EET)"],
    ["Asia/Kolkata", "India (IST)"],
    ["Asia/Tokyo", "Japan (JST)"],
    ["Australia/Sydney", "Sydney (AET)"],
];

let options = { platforms: [], lookingFor: [] };

function fillTimezones(current) {
    const select = $("tz");
    select.innerHTML = "";
    const list = [["", "Not set"], ...TIMEZONES];
    const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    [current, browserTz].forEach(tz => {
        if (tz && !list.some(([v]) => v === tz)) list.push([tz, tz.replace(/_/g, " ")]);
    });
    list.forEach(([value, label]) => { const o = el("option", "", label); o.value = value; select.appendChild(o); });
    select.value = current || browserTz || "";
}

function fillLookingFor(selected) {
    const box = $("lookingFor");
    box.innerHTML = "";
    options.lookingFor.forEach(tag => {
        const label = el("label", "chip-option");
        const input = el("input");
        input.type = "checkbox"; input.value = tag; input.checked = selected.includes(tag);
        label.append(input, el("span", "", tag));
        box.appendChild(label);
    });
}

function fillPlatforms(values) {
    const box = $("platformFields");
    box.innerHTML = "";
    options.platforms.forEach(k => {
        const label = el("label", "", ToLB.PLATFORMS[k] || k);
        const input = el("input");
        input.maxLength = 40; input.dataset.platform = k; input.value = values[k] || "";
        input.placeholder = k === "riot" ? "Name#TAG" : "Your gamertag";
        label.appendChild(input);
        box.appendChild(label);
    });
}

function addLinkRow(label = "", url = "") {
    const list = $("linkList");
    if (list.children.length >= 8) return;
    const row = el("div", "social-row");
    const l = el("input"); l.maxLength = 24; l.placeholder = "Name (e.g. TikTok)"; l.value = label; l.setAttribute("aria-label", "Link name");
    const u = el("input"); u.type = "url"; u.placeholder = "https://..."; u.value = url; u.setAttribute("aria-label", "Link");
    const remove = el("button", "remove-button", "✕"); remove.type = "button"; remove.setAttribute("aria-label", "Remove link");
    remove.addEventListener("click", () => { row.remove(); updateAdd(); });
    row.append(l, u, remove);
    list.appendChild(row);
    updateAdd();
}
function updateAdd() { $("addLink").hidden = $("linkList").children.length >= 8; }

function fill(m) {
    F("name").value = m.name;
    F("slug").value = m.slug;
    F("bio").value = m.bio;
    F("games").value = m.games;
    F("playTimes").value = m.playTimes;
    fillTimezones(m.timezone);
    fillLookingFor(m.lookingFor || []);
    fillPlatforms(m.platforms || {});
    $("linkList").innerHTML = "";
    (m.links || []).forEach(l => addLinkRow(l.label, l.url));
    if (!(m.links || []).length) addLinkRow();
    $("viewProfile").href = "/member/" + encodeURIComponent(m.slug);
    $("bioCount").textContent = `${F("bio").value.length}/400`;
}

F("bio").addEventListener("input", () => { $("bioCount").textContent = `${F("bio").value.length}/400`; });
$("addLink").addEventListener("click", () => addLinkRow());

form.addEventListener("submit", async (e) => {
    e.preventDefault();
    $("saveError").hidden = true; $("saveOk").hidden = true;
    const platforms = {};
    $("platformFields").querySelectorAll("input").forEach(i => { if (i.value.trim()) platforms[i.dataset.platform] = i.value.trim(); });
    const links = [...$("linkList").children].map(row => {
        const [l, u] = row.querySelectorAll("input");
        return { label: l.value.trim(), url: u.value.trim() };
    }).filter(x => x.label || x.url);
    const payload = {
        name: F("name").value.trim(), slug: F("slug").value.trim().toLowerCase(), bio: F("bio").value.trim(),
        games: F("games").value.trim(), playTimes: F("playTimes").value.trim(), timezone: $("tz").value,
        lookingFor: [...$("lookingFor").querySelectorAll("input:checked")].map(i => i.value),
        platforms, links,
    };
    $("saveButton").disabled = true;
    try {
        const r = await ToLB.send("/api/me/member", "PUT", payload);
        fill(r.member);
        $("saveOk").hidden = false;
        ToLB.refreshBadge();
    } catch (err) {
        $("saveError").textContent = err.message;
        $("saveError").hidden = false;
    }
    $("saveButton").disabled = false;
});

(async function () {
    let m;
    try {
        m = await ToLB.get("/api/me/member");
    } catch (e) {
        showGate(Number(e.message));
        return;
    }
    options = m.options;
    fill(m);
    ToLB.picturesEditor($("pictures"), m.images);
    form.hidden = false;
    document.addEventListener("tolb:me", (ev) => { $("creatorNote").hidden = !ev.detail.creatorSlug; });
    if (ToLB.me) $("creatorNote").hidden = !ToLB.me.creatorSlug;
})();

$("deleteButton").addEventListener("click", async () => {
    $("deleteError").hidden = true;
    const confirm = $("deleteConfirm").value.trim();
    if (confirm !== "DELETE") { $("deleteError").textContent = "Type DELETE in the box first."; $("deleteError").hidden = false; return; }
    $("deleteButton").disabled = true;
    try {
        await ToLB.send("/api/me/delete", "POST", { confirm });
        location.href = "/?deleted=1";
    } catch (err) {
        $("deleteError").textContent = err.message; $("deleteError").hidden = false;
        $("deleteButton").disabled = false;
    }
});
