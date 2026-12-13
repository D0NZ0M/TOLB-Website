/* =================================
   TOLB CREATOR DIRECTORY
   Approved creators now come from the website database
   (/api/creators). Creators manage their own profile at /dashboard.
================================= */

const creatorGrid = document.getElementById("creatorGrid");
const creatorSearch = document.getElementById("creatorSearch");
const platformFilter = document.getElementById("platformFilter");

let creators = [];

function initialsOf(name) {
    return name.split(/\s+/).map(w => w[0] || "").join("").slice(0, 2).toUpperCase();
}

function emptyMessage(title, text) {
    creatorGrid.innerHTML = "";
    const box = document.createElement("div");
    box.className = "creator-empty";
    const h = document.createElement("h3");
    h.textContent = title;
    const p = document.createElement("p");
    p.textContent = text;
    box.append(h, p);
    creatorGrid.appendChild(box);
}

function displayCreators() {
    if (!creatorGrid) return;

    const searchTerm = creatorSearch.value.toLowerCase();
    const selectedPlatform = platformFilter.value;

    const filtered = creators.filter(c => {
        const matchesSearch =
            c.name.toLowerCase().includes(searchTerm) ||
            c.games.toLowerCase().includes(searchTerm) ||
            c.bio.toLowerCase().includes(searchTerm);
        const matchesPlatform =
            selectedPlatform === "all" || c.platforms.includes(selectedPlatform);
        return matchesSearch && matchesPlatform;
    });

    if (filtered.length === 0) {
        emptyMessage(
            creators.length ? "NO MATCHES" : "CREATORS COMING SOON",
            creators.length
                ? "Try a different search or platform."
                : "Our TOLB Creator Network is growing. Check back soon to discover our creators."
        );
        return;
    }

    creatorGrid.innerHTML = "";

    filtered.forEach(c => {
        const card = document.createElement("a");
        card.className = "creator-card" + (c.live ? " is-live" : "");
        card.href = "/creator/" + encodeURIComponent(c.slug);

        const avatar = document.createElement("div");
        avatar.className = "creator-avatar";
        if (c.avatar) {
            const img = document.createElement("img");
            img.src = c.avatar;
            img.alt = "";
            img.referrerPolicy = "no-referrer";
            avatar.appendChild(img);
        } else {
            avatar.textContent = initialsOf(c.name);
        }
        if (c.live) {
            const badge = document.createElement("span");
            badge.className = "live-badge";
            badge.textContent = "LIVE";
            avatar.appendChild(badge);
        }

        const name = document.createElement("h3");
        name.textContent = c.name;

        const platform = document.createElement("div");
        platform.className = "creator-platform";
        platform.textContent = c.platforms.join(" · ") || "Creator";

        card.append(avatar, name, platform);

        if (c.games) {
            const game = document.createElement("p");
            game.className = "creator-game";
            game.textContent = "🎮 " + c.games;
            card.appendChild(game);
        }

        if (c.bio) {
            const description = document.createElement("p");
            description.className = "creator-description";
            description.textContent = c.bio.length > 110 ? c.bio.slice(0, 107) + "..." : c.bio;
            card.appendChild(description);
        }

        const link = document.createElement("span");
        link.className = "creator-link";
        link.textContent = c.live ? "WATCH LIVE" : "VIEW PROFILE";
        card.appendChild(link);

        creatorGrid.appendChild(card);
    });
}

async function loadCreators() {
    if (!creatorGrid) return;
    try {
        const res = await fetch("/api/creators");
        if (!res.ok) throw new Error(res.status);
        creators = await res.json();
    } catch (e) {
        creators = [];
    }
    displayCreators();
}

if (creatorSearch && platformFilter) {
    creatorSearch.addEventListener("input", displayCreators);
    platformFilter.addEventListener("change", displayCreators);
    loadCreators();
}
