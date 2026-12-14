/* TOLB Creator Dashboard: profile, links and schedule editor. */

const $ = (id) => document.getElementById(id);
const form = $("stateEditor");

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

function show(id) {
    ["stateLoading", "stateSignedOut", "statePending", "stateEditor"].forEach(s => { $(s).hidden = s !== id; });
}

function el(tag, attrs = {}, text) {
    const node = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => {
        if (k === "className") node.className = v;
        else if (k === "checked") node.checked = v;
        else node.setAttribute(k, v);
    });
    if (text !== undefined) node.textContent = text;
    return node;
}

/* ---------- timezone ---------- */

function fillTimezones(current) {
    const select = $("timezone");
    select.innerHTML = "";
    const list = [...TIMEZONES];
    const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    [current, browserTz].forEach(tz => {
        if (tz && !list.some(([v]) => v === tz)) list.push([tz, tz.replace(/_/g, " ")]);
    });
    list.forEach(([value, label]) => select.appendChild(el("option", { value }, label)));
    select.value = current || browserTz || "America/New_York";
}

/* ---------- schedule ---------- */

function renderSchedule(schedule) {
    const body = $("scheduleBody");
    body.innerHTML = "";
    schedule.forEach((d, i) => {
        const tr = el("tr", { className: d.on ? "" : "day-off" });

        const dayCell = el("td");
        const toggle = el("label", { className: "toggle" });
        const box = el("input", { type: "checkbox", "data-field": "on", "data-index": i, checked: d.on });
        toggle.append(box, el("span", { className: "toggle-track" }), el("span", { className: "toggle-day" }, d.day));
        dayCell.appendChild(toggle);

        const start = el("input", { type: "time", value: d.start, "data-field": "start", "data-index": i, "aria-label": d.day + " start" });
        const end = el("input", { type: "time", value: d.end, "data-field": "end", "data-index": i, "aria-label": d.day + " end" });
        const content = el("input", { type: "text", maxlength: "40", value: d.content, placeholder: "GTA, Variety, Community Night...", "data-field": "content", "data-index": i, "aria-label": d.day + " content" });

        const startTd = el("td"); startTd.appendChild(start);
        const endTd = el("td"); endTd.appendChild(end);
        const contentTd = el("td"); contentTd.appendChild(content);

        [start, end, content].forEach(inp => { inp.disabled = !d.on; });
        box.addEventListener("change", () => {
            tr.className = box.checked ? "" : "day-off";
            [start, end, content].forEach(inp => { inp.disabled = !box.checked; });
        });

        tr.append(dayCell, startTd, endTd, contentTd);
        body.appendChild(tr);
    });
}

function readSchedule() {
    const rows = [...$("scheduleBody").querySelectorAll("tr")];
    const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    return rows.map((tr, i) => ({
        day: days[i],
        on: tr.querySelector('[data-field="on"]').checked,
        start: tr.querySelector('[data-field="start"]').value || "19:00",
        end: tr.querySelector('[data-field="end"]').value || "22:00",
        content: tr.querySelector('[data-field="content"]').value.trim(),
    }));
}

/* ---------- social links ---------- */

function addSocialRow(label = "", url = "") {
    const list = $("socialList");
    if (list.children.length >= 6) return;
    const row = el("div", { className: "social-row" });
    const labelInput = el("input", { maxlength: "24", placeholder: "Name (e.g. TikTok)", "aria-label": "Link name" });
    labelInput.value = label;
    const urlInput = el("input", { type: "url", placeholder: "https://...", "aria-label": "Link" });
    urlInput.value = url;
    const remove = el("button", { type: "button", className: "remove-button", "aria-label": "Remove link" }, "✕");
    remove.addEventListener("click", () => { row.remove(); updateAddButton(); });
    row.append(labelInput, urlInput, remove);
    list.appendChild(row);
    updateAddButton();
}

function updateAddButton() {
    $("addSocial").hidden = $("socialList").children.length >= 6;
}

function readSocials() {
    return [...$("socialList").children].map(row => {
        const [label, url] = row.querySelectorAll("input");
        return { label: label.value.trim(), url: url.value.trim() };
    }).filter(s => s.label || s.url);
}

/* ---------- form ---------- */

const FIELDS = ["displayName", "slug", "avatarUrl", "bio", "mainGames", "community", "kick", "youtube", "featuredVideo"];

function fillForm(c) {
    FIELDS.forEach(f => { form.elements[f].value = c[f] || ""; });
    $("bioCount").textContent = `${(c.bio || "").length}/500`;
    $("viewPage").href = "/creator/" + encodeURIComponent(c.slug);
    $("hiddenNotice").hidden = !c.hidden;
    fillTimezones(c.timezone);
    renderSchedule(c.schedule);
    $("socialList").innerHTML = "";
    (c.socials || []).forEach(s => addSocialRow(s.label, s.url));
    updateAddButton();
    renderTwitch(c);
}

form.elements.bio.addEventListener("input", () => {
    $("bioCount").textContent = `${form.elements.bio.value.length}/500`;
});
form.elements.slug.addEventListener("input", () => {
    form.elements.slug.value = form.elements.slug.value.toLowerCase().replace(/[^a-z0-9_-]/g, "");
});
$("addSocial").addEventListener("click", () => addSocialRow());

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    $("saveError").hidden = true;
    $("saveOk").hidden = true;
    $("saveButton").disabled = true;
    $("saveButton").textContent = "SAVING...";

    const payload = {};
    FIELDS.forEach(f => { payload[f] = form.elements[f].value.trim(); });
    payload.timezone = $("timezone").value;
    payload.schedule = readSchedule();
    payload.socials = readSocials();

    try {
        const res = await fetch("/api/me", {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) { show("stateSignedOut"); return; }
        if (!res.ok) throw new Error(data.error || "Couldn't save. Please try again.");
        fillForm(data.creator);
        $("saveOk").hidden = false;
        setTimeout(() => { $("saveOk").hidden = true; }, 3000);
    } catch (e) {
        $("saveError").textContent = e.message;
        $("saveError").hidden = false;
    } finally {
        $("saveButton").disabled = false;
        $("saveButton").textContent = "SAVE CHANGES";
    }
});

/* ---------- start ---------- */

async function init() {
    const err = new URLSearchParams(location.search).get("error");
    if (err === "setup") $("setupError").hidden = false;
    else if (err) $("signinError").hidden = false;
    try {
        const res = await fetch("/api/me");
        const me = await res.json();
        if (!me.signedIn) { show("stateSignedOut"); return; }
        
        if (!me.approved) {
            $("pendingName").textContent = (me.user.name || "CREATOR").toUpperCase();
            $("memberNote").hidden = !me.member;
            show("statePending");
            return;
        }
        $("adminLink").hidden = !me.admin;
        fillForm(me.creator);
        ToLB.picturesEditor($("pictures"), me.images, { avatarHint: "Square works best. Shown on your creator page, cards and member profile." });
        show("stateEditor");
    } catch (e) {
        show("stateSignedOut");
    }
}

init();

/* ---------- Twitch connection ---------- */

function renderTwitch(c) {
    const ok = c.twitch && c.twitchVerified;
    $("twitchStatus").innerHTML = "";
    if (ok) {
        $("twitchStatus").className = "twitch-ok";
        $("twitchStatus").append("✓ Connected as ", ToLB.link("https://www.twitch.tv/" + encodeURIComponent(c.twitch), "text-link", c.twitch, true));
    } else {
        $("twitchStatus").className = "muted";
        $("twitchStatus").textContent = c.twitch ? `${c.twitch} (not verified yet, connect to turn on live tracking)` : "Not connected";
    }
    $("twitchConnect").textContent = ok ? "SWITCH ACCOUNT" : "CONNECT TWITCH";
    $("twitchDisconnect").hidden = !c.twitch;
}

$("twitchDisconnect").addEventListener("click", async () => {
    try {
        await ToLB.send("/api/me/twitch", "DELETE");
        renderTwitch({ twitch: "", twitchVerified: false });
    } catch (err) {
        $("twitchMsg").textContent = err.message; $("twitchMsg").hidden = false;
    }
});

(function twitchNotice() {
    const t = new URLSearchParams(location.search).get("twitch");
    if (!t) return;
    const msg = { connected: "Twitch connected! Your LIVE badge will update within a few minutes.", failed: "Twitch connection didn't finish. Try again.", setup: "Twitch isn't set up on the site yet." }[t];
    if (!msg) return;
    $("twitchMsg").textContent = msg;
    $("twitchMsg").className = t === "connected" ? "form-ok small" : "form-error small";
    $("twitchMsg").hidden = false;
    history.replaceState(null, "", "/dashboard");
})();
