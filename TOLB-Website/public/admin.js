/* TOLB admin: list creators and hide/show their pages. */

const body = document.getElementById("adminBody");

function cell(text, className) {
    const td = document.createElement("td");
    if (className) td.className = className;
    if (text !== undefined) td.textContent = text;
    return td;
}

function message(text) {
    body.innerHTML = "";
    const tr = document.createElement("tr");
    const td = cell(text, "muted");
    td.colSpan = 6;
    tr.appendChild(td);
    body.appendChild(tr);
}

async function setHidden(id, hidden, button) {
    button.disabled = true;
    const res = await fetch("/api/admin/creators/" + encodeURIComponent(id), {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ hidden }),
    });
    if (!res.ok) {
        button.disabled = false;
        button.textContent = "ERROR";
        return;
    }
    load();
}

async function load() {
    const res = await fetch("/api/admin/creators");
    if (res.status === 403) {
        message("You need to be signed in as a TOLB admin to see this page.");
        return;
    }
    const list = await res.json();
    if (!list.length) { message("No creators yet."); return; }

    body.innerHTML = "";
    list.forEach(c => {
        const tr = document.createElement("tr");
        tr.appendChild(cell(c.name));
        tr.appendChild(cell(c.twitch || "—"));
        tr.appendChild(cell(c.hasRole ? "✓ Has role" : "No role", c.hasRole ? "ok" : "warn"));
        tr.appendChild(cell(c.live ? "● LIVE" : "—", c.live ? "live-text" : ""));

        const pageTd = cell();
        if (c.hasRole && !c.hidden) {
            const a = document.createElement("a");
            a.href = "/creator/" + encodeURIComponent(c.slug);
            a.textContent = "/creator/" + c.slug;
            a.className = "text-link";
            a.target = "_blank";
            pageTd.appendChild(a);
        } else {
            pageTd.textContent = c.hidden ? "Hidden" : "Not shown";
            pageTd.className = "muted";
        }
        tr.appendChild(pageTd);

        const actionTd = cell();
        const button = document.createElement("button");
        button.className = "button secondary small-button";
        button.textContent = c.hidden ? "SHOW" : "HIDE";
        button.addEventListener("click", () => setHidden(c.id, !c.hidden, button));
        actionTd.appendChild(button);
        tr.appendChild(actionTd);

        body.appendChild(tr);
    });
}

load();
