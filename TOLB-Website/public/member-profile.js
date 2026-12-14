/* One member's profile. */
(async function () {
    const slug = decodeURIComponent(location.pathname.split("/").filter(Boolean).pop() || "");
    const box = document.getElementById("profile");
    let m;
    try {
        m = await ToLB.get("/api/members/" + encodeURIComponent(slug));
    } catch (e) {
        if (e.message === "404") {
            box.hidden = false;
            const empty = el("div", "creator-empty");
            empty.append(el("h3", "", "MEMBER NOT FOUND"), el("p", "", "This profile doesn't exist or isn't available."));
            empty.appendChild(ToLB.link("/members", "button primary", "BROWSE MEMBERS"));
            box.appendChild(empty);
        } else showGate(Number(e.message));
        return;
    }
    document.title = m.name + " | ToLB Member";
    box.hidden = false;

    const hero = el("section", "profile-hero member-hero");
    if (m.banner) { hero.classList.add("has-banner"); hero.style.setProperty("--banner", `url("${m.banner}")`); }
    hero.appendChild(ToLB.memberAvatar(m, "large"));
    const intro = el("div", "profile-intro");
    intro.appendChild(el("span", "eyebrow", "TOLB MEMBER"));
    intro.appendChild(el("h1", "", m.name));
    if (m.games) intro.appendChild(el("p", "profile-games", "🎮 " + m.games));
    if (m.bio) intro.appendChild(el("p", "profile-bio", m.bio));
    const actions = el("div", "hero-buttons");
    if (m.connection === "self") {
        actions.appendChild(ToLB.link("/profile", "button primary", "EDIT MY PROFILE"));
    } else {
        actions.appendChild(ToLB.connectButton(m, () => {}));
        actions.appendChild(ToLB.link(m.discordUrl, "button secondary small-button", "DISCORD PROFILE", true));
    }
    if (m.creatorSlug) actions.appendChild(ToLB.link("/creator/" + encodeURIComponent(m.creatorSlug), "button secondary small-button", "📡 CREATOR PAGE"));
    intro.appendChild(actions);
    hero.appendChild(intro);
    box.appendChild(hero);

    const grid = el("div", "profile-grid");
    const left = el("section", "profile-block");
    left.appendChild(el("h2", "", "LOOKING FOR"));
    if (m.lookingFor.length) {
        const chips = el("div", "chips");
        m.lookingFor.forEach(t => chips.appendChild(el("span", "chip", t)));
        left.appendChild(chips);
    } else left.appendChild(el("p", "muted", "Not set yet."));
    left.appendChild(el("h2", "sub-block", "WHEN THEY PLAY"));
    left.appendChild(el("p", "", (m.playTimes || "Not set yet.") + (m.timezone ? " (" + m.timezone.replace(/_/g, " ") + ")" : "")));

    const plats = Object.entries(m.platforms || {});
    left.appendChild(el("h2", "sub-block", "GAMERTAGS"));
    if (plats.length) {
        const t = el("table", "schedule-table");
        const tb = el("tbody");
        plats.forEach(([k, v]) => {
            const tr = el("tr");
            tr.append(el("td", "", ToLB.PLATFORMS[k] || k), el("td", "", v));
            tb.appendChild(tr);
        });
        t.appendChild(tb);
        left.appendChild(t);
    } else left.appendChild(el("p", "muted", "None added."));

    const right = el("section", "profile-block");
    right.appendChild(el("h2", "", "LINKS"));
    if (m.links.length) {
        const links = el("div", "platform-links vertical");
        m.links.forEach(l => links.appendChild(ToLB.link(l.url, "platform-link social", l.label, true)));
        right.appendChild(links);
    } else right.appendChild(el("p", "muted", "No links yet."));
    right.appendChild(el("h2", "sub-block", "COMMUNITY"));
    right.appendChild(el("p", "", `${m.friendCount} friend${m.friendCount === 1 ? "" : "s"} on ToLB`));
    right.appendChild(el("p", "muted small", "Member since " + new Date(m.memberSince + "Z").toLocaleDateString([], { month: "long", year: "numeric" })));

    if (m.connection !== "self") {
        const block = el("button", "text-button", "Block this member");
        block.type = "button";
        let armed = false;
        block.addEventListener("click", async () => {
            if (!armed) { armed = true; block.textContent = "Click again to block. They won't be able to see or message you."; return; }
            await ToLB.send(`/api/friends/${encodeURIComponent(m.id)}/block`, "POST");
            location.href = "/members";
        });
        right.appendChild(block);
        const report = el("button", "text-button report-link", "Report this member");
        report.type = "button";
        report.addEventListener("click", () => {
            if (right.querySelector(".report-box")) return;
            right.appendChild(reportForm(m));
        });
        right.appendChild(report);
    }
    grid.append(left, right);
    box.appendChild(grid);
})();
