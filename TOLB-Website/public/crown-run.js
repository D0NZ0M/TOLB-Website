/* CROWN RUN: a tiny runner game shown on Live Now when nobody is live.
   Jump the glitch pillars, grab gold crowns. Space / ↑ / tap to jump. */
const CrownRun = (function () {
    const W = 900, H = 260, GROUND = 214;
    let canvas, ctx, section, scoreEl, bestEl;
    let state = "idle";            // idle | running | over
    let bonus = 0, startedAt = 0, onOver = null, player, obstacles, crowns, sparks, speed, score, distance, nextSpawn, flash, last, raf, best;
    const logo = new Image();
    logo.src = "/img/logo-small.webp";

    function reset() {
        player = { x: 90, y: GROUND - 44, vy: 0, size: 44, onGround: true, holding: false };
        obstacles = []; crowns = []; sparks = [];
        speed = 360; score = 0; bonus = 0; distance = 0; nextSpawn = 0.9; flash = 0;
    }

    function jump() {
        if (state !== "running") { start(); return; }
        if (player.onGround) { player.vy = -720; player.onGround = false; player.holding = true; }
    }

    function start() {
        reset();
        state = "running";
        last = performance.now();
        startedAt = last;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(loop);
    }

    function gameOver() {
        state = "over";
        if (score > best) { best = score; try { localStorage.setItem("tolb-crownrun-best", String(best)); } catch (e) {} }
        updateHud();
        draw();
        if (onOver) onOver(score, Math.round(performance.now() - startedAt));
    }

    function spawn() {
        const tall = Math.random() < 0.35;
        const w = 22 + Math.random() * 18;
        const h = tall ? 62 + Math.random() * 18 : 32 + Math.random() * 22;
        obstacles.push({ x: W + 20, w, h });
        if (Math.random() < 0.25) obstacles.push({ x: W + 20 + w + 10, w: 20, h: 30 + Math.random() * 14 });
        if (Math.random() < 0.55) crowns.push({ x: W + 160 + Math.random() * 120, y: GROUND - 90 - Math.random() * 60, got: false });
        const gap = Math.max(0.55, 1.25 - speed / 1400);
        nextSpawn = gap + Math.random() * 0.7;
    }

    function hit(a, b) {
        return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    }

    function update(dt) {
        speed += dt * 9;
        distance += speed * dt;
        score = Math.floor(distance / 40) + bonus;
        // player physics (hold to jump a bit higher)
        const gravity = player.holding && player.vy < 0 ? 1500 : 2600;
        player.vy += gravity * dt;
        player.y += player.vy * dt;
        if (player.y >= GROUND - player.size) { player.y = GROUND - player.size; player.vy = 0; player.onGround = true; }

        nextSpawn -= dt;
        if (nextSpawn <= 0) spawn();
        obstacles.forEach(o => { o.x -= speed * dt; });
        crowns.forEach(c => { c.x -= speed * dt; });
        obstacles = obstacles.filter(o => o.x + o.w > -10);
        crowns = crowns.filter(c => c.x > -30 && !c.got);

        const pb = { x: player.x + 7, y: player.y + 7, w: player.size - 14, h: player.size - 12 };
        for (const o of obstacles) {
            if (hit(pb, { x: o.x, y: GROUND - o.h, w: o.w, h: o.h })) { flash = 0.25; gameOver(); return; }
        }
        for (const c of crowns) {
            if (!c.got && hit(pb, { x: c.x - 12, y: c.y - 10, w: 24, h: 20 })) {
                c.got = true;
                bonus += 25;
                for (let i = 0; i < 10; i++) sparks.push({ x: c.x, y: c.y, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.8) * 300, life: 0.5 });
            }
        }
        sparks.forEach(s => { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 600 * dt; s.life -= dt; });
        sparks = sparks.filter(s => s.life > 0);
        if (Math.random() < dt * 0.15) flash = 0.12;
        flash = Math.max(0, flash - dt);
    }

    function drawCrown(x, y, s) {
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = "#F7C948";
        ctx.shadowColor = "#F7C948"; ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(-12 * s, 8 * s); ctx.lineTo(-12 * s, -6 * s); ctx.lineTo(-6 * s, 0); ctx.lineTo(0, -10 * s);
        ctx.lineTo(6 * s, 0); ctx.lineTo(12 * s, -6 * s); ctx.lineTo(12 * s, 8 * s); ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    function draw() {
        ctx.clearRect(0, 0, W, H);
        // sky
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, "#0B0614"); g.addColorStop(1, "#1C1033");
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        if (flash > 0) { ctx.fillStyle = `rgba(181,108,255,${flash})`; ctx.fillRect(0, 0, W, H); }
        // far skyline
        ctx.fillStyle = "rgba(139,44,245,0.18)";
        const off = (distance * 0.15) % 120;
        for (let x = -off; x < W + 120; x += 120) { ctx.fillRect(x, GROUND - 70, 50, 70); ctx.fillRect(x + 60, GROUND - 45, 40, 45); }
        // ground
        ctx.strokeStyle = "#8B2CF5"; ctx.lineWidth = 3; ctx.shadowColor = "#B56CFF"; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.moveTo(0, GROUND); ctx.lineTo(W, GROUND); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(181,108,255,0.25)"; ctx.lineWidth = 1;
        const goff = distance % 40;
        for (let x = -goff; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, GROUND + 4); ctx.lineTo(x - 30, H); ctx.stroke(); }
        // pillars
        obstacles.forEach(o => {
            const pg = ctx.createLinearGradient(o.x, 0, o.x + o.w, 0);
            pg.addColorStop(0, "#4B148F"); pg.addColorStop(1, "#8B2CF5");
            ctx.fillStyle = pg; ctx.fillRect(o.x, GROUND - o.h, o.w, o.h);
            ctx.fillStyle = "#F7C948"; ctx.fillRect(o.x, GROUND - o.h, o.w, 3);
        });
        crowns.forEach(c => { if (!c.got) drawCrown(c.x, c.y + Math.sin((distance + c.x) / 30) * 3, 1); });
        sparks.forEach(s => { ctx.fillStyle = `rgba(247,201,72,${s.life * 2})`; ctx.fillRect(s.x, s.y, 3, 3); });
        // player: the ToLB crest
        const p = player;
        ctx.save();
        ctx.shadowColor = "#8B2CF5"; ctx.shadowBlur = 16;
        ctx.beginPath(); ctx.arc(p.x + p.size / 2, p.y + p.size / 2, p.size / 2, 0, Math.PI * 2); ctx.closePath();
        ctx.fillStyle = "#140B24"; ctx.fill();
        ctx.clip();
        if (logo.complete && logo.naturalWidth) ctx.drawImage(logo, p.x, p.y, p.size, p.size);
        ctx.restore();
        ctx.strokeStyle = "#F7C948"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x + p.size / 2, p.y + p.size / 2, p.size / 2, 0, Math.PI * 2); ctx.stroke();

        // text overlays
        ctx.textAlign = "center";
        if (state === "idle") overlay("CROWN RUN", "Press Space or tap to start");
        if (state === "over") overlay("GG! " + score + " POINTS", score >= best && score > 0 ? "New best! Tap or press Space to run it back" : "Tap or press Space to run it back");
    }

    function overlay(title, sub) {
        ctx.fillStyle = "rgba(5,3,10,0.55)"; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#F7C948"; ctx.font = "34px 'Russo One', 'Arial Black', sans-serif";
        ctx.fillText(title, W / 2, H / 2 - 10);
        ctx.fillStyle = "#ECEAF2"; ctx.font = "600 18px 'Rajdhani', sans-serif";
        ctx.fillText(sub, W / 2, H / 2 + 24);
    }

    function updateHud() {
        scoreEl.textContent = String(score).padStart(5, "0");
        bestEl.textContent = String(best).padStart(5, "0");
    }

    function loop(now) {
        if (state !== "running") return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        update(dt);
        if (state !== "running") return;
        updateHud();
        draw();
        raf = requestAnimationFrame(loop);
    }

    function pause() {
        if (state === "running") { cancelAnimationFrame(raf); state = "over"; draw(); }
    }

    function init() {
        section = document.getElementById("arcade");
        canvas = document.getElementById("crownRun");
        if (!canvas) return false;
        scoreEl = document.getElementById("crScore");
        bestEl = document.getElementById("crBest");
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = W * dpr; canvas.height = H * dpr;
        ctx = canvas.getContext("2d");
        ctx.scale(dpr, dpr);
        try { best = Number(localStorage.getItem("tolb-crownrun-best")) || 0; } catch (e) { best = 0; }
        reset();
        canvas.addEventListener("pointerdown", (e) => { e.preventDefault(); canvas.focus(); jump(); });
        canvas.addEventListener("pointerup", () => { if (player) player.holding = false; });
        canvas.addEventListener("keydown", (e) => {
            if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") { e.preventDefault(); if (!e.repeat) jump(); }
        });
        canvas.addEventListener("keyup", (e) => {
            if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") player.holding = false;
        });
        canvas.addEventListener("blur", pause);
        document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
        logo.onload = () => { if (state !== "running") draw(); };
        updateHud();
        draw();
        if (document.fonts) document.fonts.ready.then(() => { if (state !== "running") draw(); });
        return true;
    }

    let ready = false;
    return {
        onGameOver(fn) { onOver = fn; },
        show() {
            if (!ready) ready = init();
            if (section) section.hidden = false;
        },
        hide() {
            if (section) section.hidden = true;
            if (ready) pause();
        },
    };
})();

/* Weekly Crown Run board */
const CrownBoard = (function () {
    let loaded = false;
    const $ = (id) => document.getElementById(id);

    async function load() {
        let data;
        try { data = await ToLB.get("/api/arcade"); } catch (e) { return; }
        loaded = true;
        const list = $("crBoard");
        list.innerHTML = "";
        if (!data.top.length) list.appendChild(ToLB.el("li", "muted small board-empty", "No scores yet this week. Be the first!"));
        data.top.forEach((r, i) => {
            const li = ToLB.el("li", r.me ? "me" : "");
            li.appendChild(ToLB.el("span", "board-rank", i === 0 ? "👑" : String(i + 1)));
            li.appendChild(ToLB.memberAvatar(r, "tiny"));
            li.appendChild(ToLB.link("/member/" + encodeURIComponent(r.slug), "board-name", r.name));
            li.appendChild(ToLB.el("span", "board-score", String(r.score)));
            list.appendChild(li);
        });
        const note = $("crBoardNote");
        note.innerHTML = "";
        if (!data.signedIn) {
            note.append("Want on the board? ", ToLB.link("/auth/discord/login", "text-link", "Sign in with Discord"), ".");
        } else if (!data.canSave) {
            note.textContent = "Join the ToLB Discord to get on the board.";
        } else if (data.mine) {
            note.textContent = `Your best this week: ${data.mine.score} (rank #${data.mine.rank})`;
        } else {
            note.textContent = "Your best run this week saves automatically.";
        }
        return data;
    }

    async function submit(score, ms) {
        if (!ToLB.me || !ToLB.me.signedIn || !ToLB.me.memberSlug || score < 1) return;
        try { await ToLB.send("/api/arcade", "POST", { score, ms }); } catch (e) { return; }
        load();
    }

    return { load, submit, get loaded() { return loaded; } };
})();
