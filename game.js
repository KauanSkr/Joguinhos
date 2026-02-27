// ==========================================
//  MEMPHIS DASH — Game Engine v1.0
// ==========================================
(function () {
    'use strict';

    // ──── Canvas ────
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const W = canvas.width;   // 960
    const H = canvas.height;  // 480

    // ──── Config ────
    const GRAVITY = 0.52;
    const JUMP_FORCE = -10.8;
    const PLAYER_SPEED = 3.8;
    const PLAYER_SIZE = 30;
    const GROUND_Y = H - 60;   // 420
    const SPIKE_W = 26;
    const SPIKE_H = 26;
    const CAM_OFFSET = 200;
    const LEVEL_END = 5600;

    // ──── Audio (Web Audio API – procedural) ────
    let audioCtx = null;
    function ensureAudio() {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    function beep(freq, dur, type, rampTo) {
        if (!audioCtx) return;
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = type || 'square';
        o.connect(g); g.connect(audioCtx.destination);
        o.frequency.setValueAtTime(freq, audioCtx.currentTime);
        if (rampTo) o.frequency.exponentialRampToValueAtTime(rampTo, audioCtx.currentTime + dur);
        g.gain.setValueAtTime(0.13, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
        o.start(); o.stop(audioCtx.currentTime + dur);
    }
    function sfxJump() { beep(360, 0.12, 'square', 720); }
    function sfxDeath() { beep(180, 0.35, 'sawtooth', 40); }
    function sfxWin() {
        beep(523, 0.14, 'square');
        setTimeout(() => beep(659, 0.14, 'square'), 140);
        setTimeout(() => beep(784, 0.14, 'square'), 280);
        setTimeout(() => beep(1047, 0.28, 'square'), 420);
    }

    // ──── Assets (procedurally generated sprites) ────
    function makeSprite(size, drawFn) {
        const c = document.createElement('canvas');
        c.width = size; c.height = size;
        drawFn(c.getContext('2d'), size);
        return c;
    }

    // Memphis player sprite – orange jersey with number "10"
    const imgPlayer = makeSprite(64, (c, s) => {
        // Body (jersey)
        const jg = c.createLinearGradient(0, 0, s, s);
        jg.addColorStop(0, '#ff7b2e'); jg.addColorStop(1, '#e85d10');
        c.fillStyle = jg;
        c.fillRect(4, 4, s - 8, s - 8);
        // Border
        c.strokeStyle = '#ffd700'; c.lineWidth = 3;
        c.strokeRect(4, 4, s - 8, s - 8);
        // Number "10"
        c.fillStyle = '#fff'; c.font = 'bold 22px "Orbitron", Arial, sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('10', s / 2, s / 2 + 2);
        // Hair (mohawk)
        c.fillStyle = '#1a1a1a';
        for (let i = 0; i < 5; i++) {
            c.fillRect(18 + i * 6, 1, 4, 6);
        }
        // Eyes
        c.fillStyle = '#fff';
        c.fillRect(18, 18, 6, 5); c.fillRect(36, 18, 6, 5);
        c.fillStyle = '#111';
        c.fillRect(21, 19, 3, 3); c.fillRect(39, 19, 3, 3);
    });
    const playerLoaded = true;

    // Trophy sprite – golden cup
    const imgTrophy = makeSprite(64, (c, s) => {
        c.shadowColor = '#ffd700'; c.shadowBlur = 6;
        // Cup body
        const tg = c.createLinearGradient(8, 4, 56, 4);
        tg.addColorStop(0, '#daa520'); tg.addColorStop(0.5, '#ffd700'); tg.addColorStop(1, '#daa520');
        c.fillStyle = tg;
        c.beginPath();
        c.moveTo(10, 6); c.lineTo(54, 6);
        c.lineTo(48, 34); c.lineTo(16, 34);
        c.closePath(); c.fill();
        // Handles
        c.strokeStyle = '#daa520'; c.lineWidth = 3;
        c.beginPath(); c.arc(10, 18, 8, Math.PI * 0.5, Math.PI * 1.5); c.stroke();
        c.beginPath(); c.arc(54, 18, 8, -Math.PI * 0.5, Math.PI * 0.5); c.stroke();
        // Stem
        c.fillStyle = '#c8960c';
        c.fillRect(28, 34, 8, 10);
        // Base
        c.fillStyle = '#daa520';
        c.fillRect(18, 44, 28, 6);
        c.fillRect(14, 50, 36, 4);
        // Star
        c.fillStyle = '#fff'; c.font = 'bold 14px Arial';
        c.textAlign = 'center'; c.fillText('★', 32, 24);
        c.shadowBlur = 0;
    });
    const trophyLoaded = true;

    // ──── State ────
    let state = 'START';   // START | PLAYING | DEAD | WIN
    let attempts = 0;
    let t0 = 0;
    let tEnd = 0;
    let deathTimer = 0;
    let shake = 0;
    let frame = 0;

    // ──── Player ────
    const player = { x: 100, y: GROUND_Y - PLAYER_SIZE, vy: 0, onGround: true, rot: 0 };

    function resetPlayer() {
        player.x = 100; player.y = GROUND_Y - PLAYER_SIZE;
        player.vy = 0; player.onGround = true; player.rot = 0;
        particles.length = 0; shake = 0;
    }

    // ──── Level Data ────
    const raw = [
        // Sec 1 – tutorial singles
        { x: 550, t: 'spike' },
        { x: 950, t: 'spike' },
        // Sec 2 – doubles
        { x: 1350, t: 'spike' },
        { x: 1390, t: 'spike' },
        // Sec 3 – platform intro
        { x: 1750, t: 'block', w: 90, h: 20, y: GROUND_Y - 60 },
        { x: 1920, t: 'spike' },
        { x: 1960, t: 'spike' },
        // Sec 4 – triples
        { x: 2300, t: 'spike' },
        { x: 2340, t: 'spike' },
        { x: 2380, t: 'spike' },
        // Sec 5 – tall block
        { x: 2700, t: 'block', w: 38, h: 48, y: GROUND_Y - 48 },
        { x: 2850, t: 'spike' },
        { x: 2890, t: 'spike' },
        // Sec 6 – steps
        { x: 3200, t: 'block', w: 70, h: 16, y: GROUND_Y - 55 },
        { x: 3370, t: 'block', w: 70, h: 16, y: GROUND_Y - 95 },
        { x: 3530, t: 'spike' },
        { x: 3570, t: 'spike' },
        // Sec 7 – spike run
        { x: 3900, t: 'spike' },
        { x: 3940, t: 'spike' },
        { x: 3980, t: 'spike' },
        { x: 4020, t: 'spike' },
        // Sec 8 – final gauntlet
        { x: 4350, t: 'block', w: 38, h: 40, y: GROUND_Y - 40 },
        { x: 4520, t: 'spike' },
        { x: 4560, t: 'spike' },
        { x: 4600, t: 'spike' },
        // TROPHY
        { x: 5300, t: 'trophy' }
    ];

    // Normalise
    const level = raw.map(o => {
        if (o.t === 'spike') return { x: o.x, y: GROUND_Y, w: SPIKE_W, h: SPIKE_H, type: 'spike' };
        if (o.t === 'block') return { x: o.x, y: o.y, w: o.w || 60, h: o.h || 28, type: 'block' };
        return { x: o.x, y: GROUND_Y - 44, w: 34, h: 44, type: 'trophy' };
    });

    // ──── Particles ────
    let particles = [];
    function addTrail() {
        if (frame % 3) return;
        particles.push({
            x: player.x + 2, y: player.y + PLAYER_SIZE - 4,
            vx: -Math.random() * 1.2 - 0.4, vy: -Math.random() * 0.8,
            s: Math.random() * 3.5 + 1.5, life: 1, d: 0.035,
            c: Math.random() > 0.5 ? '#ff6b35' : '#ffd700', k: 'trail'
        });
    }
    function addDeath() {
        for (let i = 0; i < 28; i++) {
            const a = Math.PI * 2 * i / 28, sp = 2 + Math.random() * 3.5;
            particles.push({
                x: player.x + PLAYER_SIZE / 2, y: player.y + PLAYER_SIZE / 2,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
                s: Math.random() * 5 + 2, life: 1, d: 0.018,
                c: ['#ff4444', '#ff6b35', '#ffd700', '#ff8c00'][i % 4], k: 'death'
            });
        }
    }
    function addConfetti() {
        for (let i = 0; i < 4; i++) {
            particles.push({
                x: Math.random() * W + (cameraX || 0), y: -6,
                vx: (Math.random() - 0.5) * 2, vy: Math.random() * 1.8 + 0.8,
                s: Math.random() * 5 + 3, life: 1, d: 0.006,
                c: ['#ff4444', '#44ff44', '#4488ff', '#ffd700', '#ff44ff', '#44ffff'][i], k: 'conf', r: Math.random() * 6
            });
        }
    }
    function tickParticles() {
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += p.vx; p.y += p.vy; p.life -= p.d;
            if (p.k === 'death') p.vy += 0.1;
            if (p.k === 'conf') { p.r += 0.1; p.vx += (Math.random() - 0.5) * 0.08; }
            if (p.life <= 0) particles.splice(i, 1);
        }
    }

    // ──── Background decoration ────
    const stars = Array.from({ length: 90 }, () => ({
        x: Math.random() * 4000, y: Math.random() * (GROUND_Y - 40),
        s: Math.random() * 1.8 + 0.5, phase: Math.random() * Math.PI * 2
    }));
    const bldgs = Array.from({ length: 55 }, (_, i) => ({
        x: i * 130 + Math.random() * 50,
        w: 36 + Math.random() * 55,
        h: 50 + Math.random() * 110,
        hue: 240 + Math.random() * 25,
        wins: Array.from({ length: ~~(Math.random() * 5) + 2 }, () => ({
            ox: Math.random() * 0.65 + 0.12,
            oy: Math.random() * 0.65 + 0.12,
            lit: Math.random() > 0.45
        }))
    }));

    // ──── Camera ────
    let cameraX = 0;

    // ──── Helpers ────
    function roundRect(x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }

    // ──── Input ────
    function handleInput() {
        ensureAudio();
        if (state === 'START') { state = 'PLAYING'; attempts = 1; t0 = performance.now(); resetPlayer(); return; }
        if (state === 'PLAYING' && player.onGround) { player.vy = JUMP_FORCE; player.onGround = false; sfxJump(); return; }
        if (state === 'DEAD' && deathTimer <= 0) { state = 'PLAYING'; attempts++; resetPlayer(); return; }
        if (state === 'WIN') { state = 'START'; attempts = 0; resetPlayer(); }
    }
    document.addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); handleInput(); } });
    canvas.addEventListener('click', handleInput);
    canvas.addEventListener('touchstart', e => { e.preventDefault(); handleInput(); }, { passive: false });

    // ──── Collision ────
    function die() { state = 'DEAD'; deathTimer = 55; shake = 10; addDeath(); sfxDeath(); }
    function win() { state = 'WIN'; tEnd = performance.now(); sfxWin(); }

    function collisions() {
        for (const o of level) {
            const px = player.x, py = player.y, ps = PLAYER_SIZE;
            if (o.type === 'spike') {
                const pad = 5;
                if (px + ps > o.x + pad && px < o.x + o.w - pad &&
                    py + ps > o.y - o.h + pad && py < o.y) { die(); return; }
            } else if (o.type === 'block') {
                if (px + ps > o.x && px < o.x + o.w && py + ps > o.y && py < o.y + o.h) {
                    const ol = px + ps - o.x, or2 = o.x + o.w - px;
                    const ot = py + ps - o.y, ob = o.y + o.h - py;
                    const m = Math.min(ol, or2, ot, ob);
                    if (m === ot && player.vy >= 0) { player.y = o.y - ps; player.vy = 0; player.onGround = true; }
                    else { die(); return; }
                }
            } else if (o.type === 'trophy') {
                if (px + ps > o.x && px < o.x + o.w && py + ps > o.y && py < o.y + o.h) { win(); return; }
            }
        }
    }

    // ──── Update ────
    function update() {
        frame++;
        if (state === 'PLAYING') {
            player.x += PLAYER_SPEED;
            player.onGround = false;
            player.vy += GRAVITY;
            player.y += player.vy;
            if (player.y >= GROUND_Y - PLAYER_SIZE) {
                player.y = GROUND_Y - PLAYER_SIZE; player.vy = 0; player.onGround = true;
            }
            if (!player.onGround) player.rot += 0.08;
            else player.rot = Math.round(player.rot / (Math.PI / 2)) * (Math.PI / 2);
            cameraX = player.x - CAM_OFFSET;
            collisions();
            addTrail();
            if (player.y > H + 60) die();
        } else if (state === 'DEAD') {
            deathTimer--;
        } else if (state === 'WIN') {
            addConfetti();
        }
        if (shake > 0) { shake *= 0.88; if (shake < 0.4) shake = 0; }
        tickParticles();
    }

    // ──── Draw helpers ────
    function drawBg() {
        const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
        g.addColorStop(0, '#080620'); g.addColorStop(0.5, '#12103a'); g.addColorStop(1, '#18103e');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

        // stars
        for (const s of stars) {
            const sx = ((s.x - cameraX * 0.04) % (W + 300)) - 150;
            if (sx < -5 || sx > W + 5) continue;
            ctx.globalAlpha = 0.35 + 0.35 * Math.sin(s.phase + frame * 0.025);
            ctx.fillStyle = '#fff';
            ctx.beginPath(); ctx.arc(sx, s.y, s.s, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;

        // buildings
        for (const b of bldgs) {
            const bx = ((b.x - cameraX * 0.12) % (W * 1.6 + 200)) - 100;
            if (bx < -80 || bx > W + 80) continue;
            ctx.fillStyle = `hsl(${b.hue}, 22%, 9%)`;
            ctx.fillRect(bx, GROUND_Y - b.h, b.w, b.h);
            for (const wi of b.wins) {
                if (!wi.lit) continue;
                ctx.fillStyle = `rgba(255,220,100,${0.25 + 0.15 * Math.sin(frame * 0.018 + wi.ox * 12)})`;
                ctx.fillRect(bx + wi.ox * b.w, GROUND_Y - b.h + wi.oy * b.h, 4, 4);
            }
        }
    }

    function drawGround() {
        const gg = ctx.createLinearGradient(0, GROUND_Y, 0, H);
        gg.addColorStop(0, '#2a1a3e'); gg.addColorStop(1, '#150d24');
        ctx.fillStyle = gg; ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
        ctx.save();
        ctx.shadowColor = '#ff6b35'; ctx.shadowBlur = 8;
        ctx.strokeStyle = '#ff6b35'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, GROUND_Y); ctx.lineTo(W, GROUND_Y); ctx.stroke();
        ctx.restore();
        // grid dots
        ctx.fillStyle = 'rgba(255,107,53,0.12)';
        for (let x = -(cameraX % 24); x < W; x += 24) {
            ctx.fillRect(x, GROUND_Y + 10, 1.5, 1.5);
            ctx.fillRect(x + 12, GROUND_Y + 22, 1, 1);
        }
    }

    function drawObstacles() {
        for (const o of level) {
            const sx = o.x - cameraX;
            if (sx < -80 || sx > W + 80) continue;
            if (o.type === 'spike') {
                ctx.save(); ctx.shadowColor = '#ff3333'; ctx.shadowBlur = 10;
                const sg = ctx.createLinearGradient(sx, o.y, sx, o.y - o.h);
                sg.addColorStop(0, '#cc1111'); sg.addColorStop(1, '#ff5555');
                ctx.fillStyle = sg;
                ctx.beginPath();
                ctx.moveTo(sx + o.w / 2, o.y - o.h);
                ctx.lineTo(sx + o.w, o.y);
                ctx.lineTo(sx, o.y);
                ctx.closePath(); ctx.fill(); ctx.restore();
            } else if (o.type === 'block') {
                const bg2 = ctx.createLinearGradient(sx, o.y, sx, o.y + o.h);
                bg2.addColorStop(0, '#55507a'); bg2.addColorStop(1, '#302b50');
                ctx.fillStyle = bg2; ctx.fillRect(sx, o.y, o.w, o.h);
                ctx.strokeStyle = '#706a9a'; ctx.lineWidth = 1; ctx.strokeRect(sx, o.y, o.w, o.h);
                ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(sx, o.y, o.w, 3);
            } else if (o.type === 'trophy') {
                ctx.save();
                const p = 0.65 + 0.35 * Math.sin(frame * 0.06);
                ctx.shadowColor = '#ffd700'; ctx.shadowBlur = 22 * p;
                if (trophyLoaded) {
                    ctx.drawImage(imgTrophy, sx - 5, o.y - 6, 44, 52);
                } else {
                    ctx.fillStyle = '#ffd700';
                    ctx.beginPath();
                    ctx.moveTo(sx, o.y + 4); ctx.lineTo(sx + o.w, o.y + 4);
                    ctx.lineTo(sx + o.w - 5, o.y + 28); ctx.lineTo(sx + 5, o.y + 28);
                    ctx.closePath(); ctx.fill();
                    ctx.fillRect(sx + o.w / 2 - 3, o.y + 28, 6, 7);
                    ctx.fillRect(sx + 5, o.y + 35, o.w - 10, 4);
                }
                ctx.restore();
            }
        }
    }

    function drawPlayer() {
        if (state === 'DEAD') return;
        const sx = player.x - cameraX, sy = player.y;
        ctx.save();
        ctx.translate(sx + PLAYER_SIZE / 2, sy + PLAYER_SIZE / 2);
        ctx.rotate(player.rot);
        ctx.shadowColor = '#ff8c00'; ctx.shadowBlur = 14;
        if (playerLoaded) {
            ctx.drawImage(imgPlayer, -PLAYER_SIZE / 2, -PLAYER_SIZE / 2, PLAYER_SIZE, PLAYER_SIZE);
        } else {
            ctx.fillStyle = '#ff6b35';
            ctx.fillRect(-PLAYER_SIZE / 2, -PLAYER_SIZE / 2, PLAYER_SIZE, PLAYER_SIZE);
            ctx.strokeStyle = '#ffd700'; ctx.lineWidth = 2;
            ctx.strokeRect(-PLAYER_SIZE / 2, -PLAYER_SIZE / 2, PLAYER_SIZE, PLAYER_SIZE);
        }
        ctx.restore();
    }

    function drawParticles() {
        for (const p of particles) {
            const sx = p.x - cameraX;
            if (sx < -15 || sx > W + 15) continue;
            ctx.save(); ctx.globalAlpha = p.life; ctx.fillStyle = p.c;
            if (p.k === 'conf') {
                ctx.translate(sx, p.y); ctx.rotate(p.r);
                ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
            } else {
                ctx.beginPath(); ctx.arc(sx, p.y, p.s * p.life, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
        }
    }

    function drawHUD() {
        // progress bar
        const prog = Math.max(0, Math.min(1, (player.x - 100) / (LEVEL_END - 100)));
        const bw = 220, bh = 8, bx = W / 2 - bw / 2, by = 16;
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        roundRect(bx, by, bw, bh, 4); ctx.fill();
        const fg = ctx.createLinearGradient(bx, by, bx + bw, by);
        fg.addColorStop(0, '#ff6b35'); fg.addColorStop(1, '#ffd700');
        ctx.fillStyle = fg;
        roundRect(bx, by, Math.max(bh, bw * prog), bh, 4); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.font = '10px "Orbitron", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(Math.floor(prog * 100) + '%', W / 2, by + bh + 14);
        // attempts
        ctx.textAlign = 'left';
        ctx.fillText('Attempt ' + attempts, 16, 28);
    }

    function drawStart() {
        ctx.fillStyle = 'rgba(8,6,20,0.72)'; ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.shadowColor = '#ff6b35'; ctx.shadowBlur = 35;
        ctx.fillStyle = '#fff'; ctx.font = '900 52px "Orbitron", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('MEMPHIS', W / 2, H / 2 - 44);
        ctx.shadowColor = '#ffd700'; ctx.fillStyle = '#ffd700';
        ctx.font = '700 38px "Orbitron", sans-serif';
        ctx.fillText('DASH', W / 2, H / 2 + 8);
        ctx.restore();
        if (playerLoaded) {
            const b = Math.sin(frame * 0.05) * 6;
            ctx.drawImage(imgPlayer, W / 2 - 26, H / 2 - 116 + b, 52, 52);
        }
        ctx.globalAlpha = 0.45 + 0.45 * Math.sin(frame * 0.05);
        ctx.fillStyle = '#fff'; ctx.font = '15px "Orbitron", sans-serif';
        ctx.fillText('SPACE  ou  TOQUE para jogar', W / 2, H / 2 + 64);
        ctx.globalAlpha = 1;
    }

    function drawDead() {
        if (deathTimer > 25) {
            ctx.fillStyle = `rgba(200,0,0,${(deathTimer - 25) / 60})`;
            ctx.fillRect(0, 0, W, H);
        }
    }

    function drawWin() {
        ctx.fillStyle = 'rgba(8,6,20,0.72)'; ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.shadowColor = '#ffd700'; ctx.shadowBlur = 35;
        ctx.fillStyle = '#ffd700'; ctx.font = '900 54px "Orbitron", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('YOU WIN!', W / 2, H / 2 - 28);
        ctx.restore();
        const sec = ((tEnd - t0) / 1000).toFixed(1);
        ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.font = '17px "Orbitron", sans-serif';
        ctx.fillText('Tempo: ' + sec + 's  |  Tentativas: ' + attempts, W / 2, H / 2 + 18);
        ctx.globalAlpha = 0.45 + 0.45 * Math.sin(frame * 0.05);
        ctx.fillStyle = '#fff'; ctx.font = '13px "Orbitron", sans-serif';
        ctx.fillText('SPACE ou TOQUE para reiniciar', W / 2, H / 2 + 60);
        ctx.globalAlpha = 1;
    }

    // ──── Render ────
    function render() {
        ctx.save();
        if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        drawBg(); drawGround(); drawObstacles(); drawParticles(); drawPlayer();
        if (state === 'PLAYING') drawHUD();
        else if (state === 'START') drawStart();
        else if (state === 'DEAD') drawDead();
        else if (state === 'WIN') drawWin();
        ctx.restore();
    }

    // ──── Loop ────
    (function loop() { update(); render(); requestAnimationFrame(loop); })();
})();
