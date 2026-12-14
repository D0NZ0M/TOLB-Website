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

const FIELDS = ["displayName", "slug", "avatarUrl", "bio", "mainGames", "community", "twitch", "kick", "youtube", "featuredVideo"];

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
        showBanner(me.banner);
        show("stateEditor");
    } catch (e) {
        show("stateSignedOut");
    }
}

init();

/* ---------- banner ---------- */

function showBanner(url) {
    const box = $("bannerPreview");
    box.style.backgroundImage = url ? `url("${url}")` : "";
    box.classList.toggle("has-image", !!url);
    $("bannerRemove").hidden = !url;
}

function canvasBlob(canvas, type, quality) {
    return new Promise(resolve => canvas.toBlob(resolve, type, quality));
}

// Crop to 3:1 from the center and shrink to 1500x500.
async function makeBanner(file) {
    const img = await createImageBitmap(file);
    const W = 1500, H = 500;
    const scale = Math.max(W / img.width, H / img.height);
    const sw = W / scale, sh = H / scale;
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    canvas.getContext("2d").drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, W, H);
    for (const q of [0.85, 0.75, 0.6]) {
        let blob = await canvasBlob(canvas, "image/webp", q);
        if (!blob || blob.type !== "image/webp") blob = await canvasBlob(canvas, "image/jpeg", q);
        if (blob && blob.size <= 600 * 1024) return blob;
    }
    throw new Error("That image is too detailed to fit. Try a different one.");
}

$("bannerFile").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    $("bannerError").hidden = true; $("bannerOk").hidden = true;
    try {
        const blob = await makeBanner(file);
        const res = await fetch("/api/me/banner", { method: "PUT", credentials: "same-origin", headers: { "content-type": blob.type }, body: blob });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Upload failed.");
        showBanner(data.banner);
        $("bannerOk").hidden = false;
    } catch (err) {
        $("bannerError").textContent = err.message.includes("decode") || err.name === "InvalidStateError" ? "Couldn't read that image." : err.message;
        $("bannerError").hidden = false;
    }
});

$("bannerRemove").addEventListener("click", async () => {
    $("bannerError").hidden = true; $("bannerOk").hidden = true;
    try {
        await ToLB.send("/api/me/banner", "DELETE");
        showBanner(null);
    } catch (err) {
        $("bannerError").textContent = err.message;
        $("bannerError").hidden = false;
    }
});
