/* Leaderboard: hours streamed, weekly and all time. */
const el = ToLB.el;
let data = null;
let board = "weekly";

function render() {
    const podium = document.getElementById("podium");
    const list = document.getElementById("board");
    podium.innerHTML = "";
    list.innerHTML = "";
    const rows = (data && data[board]) || [];

    if (!rows.length) {
        const empty = el("li", "creator-empty");
        empty.append(el("h3", "", "THE BOARD IS WIDE OPEN"),
            el("p", "", "Connect your channel in the creator dashboard and your live hours count automatically."));
        list.appendChild(empty);
        return;
    }

    const medals = ["🥇", "🥈", "🥉"];
    const order = [1, 0, 2]; // 2nd, 1st, 3rd
    order.forEach(i => {
        const c = rows[i];
        if (!c) return;
        const spot = ToLB.link("/creator/" + encodeURIComponent(c.slug), "podium-spot place-" + (i + 1));
        spot.append(el("span", "medal", medals[i]), ToLB.avatar(c, i === 0 ? "large" : ""), el("h3", "", c.name),
            el("span", "podium-hours", c.hours + " hrs"));
        spot.appendChild(el("div", "podium-block", "#" + (i + 1)));
        podium.appendChild(spot);
    });

    rows.slice(3).forEach((c, i) => {
        const li = el("li", "board-row");
        const a = ToLB.link("/creator/" + encodeURIComponent(c.slug), "board-link");
        a.append(el("span", "board-rank", "#" + (i + 4)), ToLB.avatar(c, "tiny"), el("span", "board-name", c.name),
            el("span", "board-hours", c.hours + " hrs"));
        li.appendChild(a);
        list.appendChild(li);
    });
}

document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => {
        board = tab.dataset.board;
        document.querySelectorAll(".tab").forEach(t => {
            t.classList.toggle("active", t === tab);
            t.setAttribute("aria-selected", t === tab ? "true" : "false");
        });
        render();
    });
});

(async function () {
    try { data = await ToLB.get("/api/leaderboard"); } catch (e) { data = null; }
    render();
})();
