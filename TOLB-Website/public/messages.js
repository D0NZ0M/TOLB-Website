/* Private chat between friends. Polls for new messages while open. */
const $ = (id) => document.getElementById(id);
let convos = [];
let current = null;   // friend object
let lastId = 0;
let timer = null;

function timeLabel(at) {
    const d = new Date(at.replace(" ", "T") + "Z");
    const today = new Date().toDateString() === d.toDateString();
    return d.toLocaleString([], today ? { hour: "numeric", minute: "2-digit" } : { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function renderConvos() {
    const box = $("convos");
    box.innerHTML = "";
    if (!convos.length) {
        const p = el("p", "muted small", "No friends yet. Add people from the ");
        p.appendChild(ToLB.link("/members", "text-link", "Members directory"));
        p.appendChild(document.createTextNode(". Once they accept, you can chat here."));
        box.appendChild(p);
        return;
    }
    convos.forEach(f => {
        const b = el("button", "convo" + (current && current.id === f.id ? " active" : ""));
        b.type = "button";
        b.appendChild(ToLB.memberAvatar(f, "tiny"));
        const t = el("div", "convo-text");
        t.appendChild(el("strong", "", f.name));
        t.appendChild(el("span", "muted small", f.lastMessage ? f.lastMessage.slice(0, 50) : "Say hi 👋"));
        b.appendChild(t);
        if (f.unread) b.appendChild(el("span", "count-badge", String(f.unread)));
        b.addEventListener("click", () => openChat(f));
        box.appendChild(b);
    });
}

function addMessages(list) {
    const log = $("chatLog");
    const nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    list.forEach(msg => {
        if (msg.id <= lastId) return;
        lastId = msg.id;
        const bubble = el("div", "bubble " + (msg.mine ? "mine" : "theirs"));
        bubble.appendChild(el("p", "", msg.body));
        bubble.appendChild(el("time", "", timeLabel(msg.at)));
        log.appendChild(bubble);
    });
    if (nearBottom || list.some(m => m.mine)) log.scrollTop = log.scrollHeight;
}

async function poll() {
    if (!current || document.hidden) return;
    try {
        const list = await ToLB.get(`/api/messages/${encodeURIComponent(current.id)}?after=${lastId}`);
        if (list.length) addMessages(list);
    } catch (e) { /* keep quiet, try again next tick */ }
}

async function openChat(f) {
    current = f;
    lastId = 0;
    f.unread = 0;
    renderConvos();
    $("chatBox").classList.add("has-chat");
    const head = $("chatHead");
    head.innerHTML = "";
    const back = el("button", "chat-back", "←");
    back.type = "button"; back.setAttribute("aria-label", "Back to conversations");
    back.addEventListener("click", () => $("chatBox").classList.remove("has-chat"));
    const who = ToLB.link("/member/" + encodeURIComponent(f.slug), "chat-who");
    who.append(ToLB.memberAvatar(f, "tiny"), el("strong", "", f.name));
    const report = el("button", "text-button chat-report", "Report");
    report.type = "button";
    report.addEventListener("click", () => {
        const pane = document.querySelector(".chat-pane");
        if (pane.querySelector(".report-box")) return;
        pane.insertBefore(reportForm(f), $("chatLog"));
    });
    head.append(back, who, report);
    $("chatLog").innerHTML = "";
    document.querySelectorAll(".chat-pane .report-box").forEach(b => b.remove());
    $("chatError").hidden = true;
    $("chatForm").hidden = false;
    history.replaceState(null, "", "/messages?with=" + encodeURIComponent(f.id));
    try {
        const list = await ToLB.get(`/api/messages/${encodeURIComponent(f.id)}`);
        if (!list.length) $("chatLog").appendChild(el("p", "muted chat-empty", "No messages yet. Start the conversation!"));
        addMessages(list);
        $("chatLog").scrollTop = $("chatLog").scrollHeight;
    } catch (e) {
        $("chatError").textContent = "Couldn't load this chat.";
        $("chatError").hidden = false;
    }
    ToLB.refreshBadge();
    $("chatInput").focus();
    clearInterval(timer);
    timer = setInterval(poll, 6000);
}

$("chatForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = $("chatInput");
    const body = input.value.trim();
    if (!body || !current) return;
    $("chatError").hidden = true;
    input.disabled = true;
    try {
        await ToLB.send(`/api/messages/${encodeURIComponent(current.id)}`, "POST", { body });
        input.value = "";
        const empty = $("chatLog").querySelector(".chat-empty");
        if (empty) empty.remove();
        current.lastMessage = body;
        await poll();
    } catch (err) {
        $("chatError").textContent = err.message;
        $("chatError").hidden = false;
    }
    input.disabled = false;
    input.focus();
});

document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });

(async function () {
    try {
        convos = await ToLB.get("/api/messages");
    } catch (e) {
        showGate(Number(e.message));
        return;
    }
    $("chatBox").hidden = false;
    renderConvos();
    const want = new URLSearchParams(location.search).get("with");
    const f = convos.find(c => c.id === want);
    if (f) openChat(f);
    else if (convos.length && window.innerWidth > 800) openChat(convos[0]);
})();
