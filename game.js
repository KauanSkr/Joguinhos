// ==========================================
//  AYRTON DASH — Game Engine v2.0
//  Multiple Levels + Level Select
// ==========================================
(function () {
    'use strict';

    // ──── Canvas ────
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const W = canvas.width;   // 960
    const H = canvas.height;  // 480

    // ──── Config ────
    const GRAVITY = 0.30;
    const JUMP_FORCE = -10.8;
    const PLAYER_SIZE = 30;
    const GROUND_Y = H - 60;
    const SPIKE_W = 26;
    const SPIKE_H = 26;
    const CAM_OFFSET = 200;
    const SAVE_KEY = 'ayrtonDash_maxLevel';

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
    function sfxSelect() { beep(520, 0.08, 'square', 680); }
    function sfxLocked() { beep(120, 0.15, 'sawtooth', 80); }
    function sfxWin() {
        // "Tema da Vitória" – primeiros 20s reais (8-bit chiptune)
        const bpm = 140;
        const q = 60 / bpm;
        const e = q / 2;
        function hit(freq, time, dur) {
            setTimeout(() => {
                beep(freq, dur, 'square');
                beep(freq * 2, dur * 0.8, 'square');
            }, time * 1000);
        }
        const C = 523, D = 587, E = 659, F = 698, G = 784, A = 880, B = 988;
        let t = 0;
        const intro = [
            [E, e], [E, e], [D, q + e],
            [D, e], [D, e], [C, q + e],
            [E, e], [E, e], [D, q + e],
            [D, e], [D, e], [C, q + e],
        ];
        const melody = [
            [E, e], [E, e], [F, e], [G, e], [F, e], [E, e], [D, q],
            [F, e], [G, e], [A, e], [F, e], [D, q + e],
            [D, e], [E, e], [F, e], [E, e], [D, e], [D, e], [E, e], [C, q],
            [C, e], [A / 2 * 2, e], [B / 2 * 2, e], [C, e], [B / 2 * 2, e], [A / 2 * 2, e], [B / 2 * 2, q],
            [G / 2 * 2, e], [A / 2 * 2, e], [B / 2 * 2, e], [A / 2 * 2, e], [G / 2 * 2, e], [A / 2 * 2, q],
        ];
        for (const [f, d] of intro) { hit(f, t, d * 0.9); t += d; }
        t += e;
        for (const [f, d] of melody) { hit(f, t, d * 0.9); t += d; }
    }

    // ──── Assets (procedurally generated sprites) ────
    function makeSprite(size, drawFn) {
        const c = document.createElement('canvas');
        c.width = size; c.height = size;
        drawFn(c.getContext('2d'), size);
        return c;
    }

    // Ayrton Senna player sprite – iconic yellow helmet with green/blue stripes
    const imgPlayer = makeSprite(64, (c, s) => {
        const hg = c.createLinearGradient(0, 0, s, s);
        hg.addColorStop(0, '#f5d300'); hg.addColorStop(1, '#e6b800');
        c.fillStyle = hg;
        c.beginPath(); c.arc(s / 2, s / 2 + 2, s / 2 - 6, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#009739'; c.fillRect(8, s / 2 - 4, s - 16, 7);
        c.fillStyle = '#002776'; c.fillRect(8, s / 2 + 5, s - 16, 5);
        c.fillStyle = '#1a1a2e';
        c.beginPath();
        c.moveTo(s / 2 - 16, s / 2 + 14); c.lineTo(s / 2 + 16, s / 2 + 14);
        c.lineTo(s / 2 + 12, s / 2 + 22); c.lineTo(s / 2 - 12, s / 2 + 22);
        c.closePath(); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(s / 2 - 8, s / 2 + 15, 10, 2);
        c.strokeStyle = '#c8a800'; c.lineWidth = 2;
        c.beginPath(); c.arc(s / 2, s / 2 + 2, s / 2 - 6, 0, Math.PI * 2); c.stroke();
    });

    // Trophy sprite
    const imgTrophy = makeSprite(64, (c, s) => {
        c.shadowColor = '#ffd700'; c.shadowBlur = 6;
        const tg = c.createLinearGradient(8, 4, 56, 4);
        tg.addColorStop(0, '#daa520'); tg.addColorStop(0.5, '#ffd700'); tg.addColorStop(1, '#daa520');
        c.fillStyle = tg;
        c.beginPath(); c.moveTo(10, 6); c.lineTo(54, 6); c.lineTo(48, 34); c.lineTo(16, 34); c.closePath(); c.fill();
        c.strokeStyle = '#daa520'; c.lineWidth = 3;
        c.beginPath(); c.arc(10, 18, 8, Math.PI * 0.5, Math.PI * 1.5); c.stroke();
        c.beginPath(); c.arc(54, 18, 8, -Math.PI * 0.5, Math.PI * 0.5); c.stroke();
        c.fillStyle = '#c8960c'; c.fillRect(28, 34, 8, 10);
        c.fillStyle = '#daa520'; c.fillRect(18, 44, 28, 6); c.fillRect(14, 50, 36, 4);
        c.fillStyle = '#fff'; c.font = 'bold 14px Arial'; c.textAlign = 'center'; c.fillText('★', 32, 24);
        c.shadowBlur = 0;
    });

    // Lock sprite
    const imgLock = makeSprite(48, (c, s) => {
        c.fillStyle = '#555';
        c.fillRect(s * 0.25, s * 0.45, s * 0.5, s * 0.42);
        c.strokeStyle = '#555'; c.lineWidth = 4;
        c.beginPath(); c.arc(s / 2, s * 0.42, s * 0.18, Math.PI, 0); c.stroke();
        c.fillStyle = '#333'; c.beginPath(); c.arc(s / 2, s * 0.62, 3, 0, Math.PI * 2); c.fill();
    });

    // ──── Level Definitions ────
    const LEVELS = [
        {
            name: 'Interlagos',
            subtitle: 'Aquecimento',
            speed: 2.0,
            color: '#009739',
            obstacles: [
                { x: 600, t: 'spike' },
                { x: 1100, t: 'spike' },
                { x: 1650, t: 'spike' }, { x: 1690, t: 'spike' },
                { x: 2100, t: 'block', w: 120, h: 20, y: GROUND_Y - 55 },
                { x: 2400, t: 'spike' },
                { x: 2900, t: 'block', w: 50, h: 30, y: GROUND_Y - 30 },
                { x: 3150, t: 'spike' },
                { x: 3600, t: 'spike' }, { x: 3650, t: 'spike' },
                { x: 4050, t: 'block', w: 90, h: 18, y: GROUND_Y - 50 },
                { x: 4350, t: 'spike' },
                { x: 4800, t: 'spike' },
                { x: 5300, t: 'trophy' }
            ]
        },
        {
            name: 'Mônaco',
            subtitle: 'Curvas Apertadas',
            speed: 2.3,
            color: '#e63946',
            obstacles: [
                { x: 500, t: 'spike' },
                { x: 850, t: 'spike' }, { x: 890, t: 'spike' },
                { x: 1300, t: 'block', w: 80, h: 20, y: GROUND_Y - 50 },
                { x: 1550, t: 'spike' }, { x: 1590, t: 'spike' },
                { x: 1950, t: 'spike' },
                { x: 2250, t: 'block', w: 40, h: 40, y: GROUND_Y - 40 },
                { x: 2500, t: 'spike' }, { x: 2540, t: 'spike' },
                { x: 2900, t: 'block', w: 100, h: 18, y: GROUND_Y - 60 },
                { x: 3150, t: 'spike' }, { x: 3190, t: 'spike' }, { x: 3230, t: 'spike' },
                { x: 3600, t: 'block', w: 50, h: 30, y: GROUND_Y - 30 },
                { x: 3850, t: 'spike' },
                { x: 4200, t: 'spike' }, { x: 4240, t: 'spike' },
                { x: 4600, t: 'spike' },
                { x: 5300, t: 'trophy' }
            ]
        },
        {
            name: 'Silverstone',
            subtitle: 'Alta Velocidade',
            speed: 2.6,
            color: '#457b9d',
            obstacles: [
                { x: 450, t: 'spike' }, { x: 490, t: 'spike' },
                { x: 850, t: 'block', w: 70, h: 18, y: GROUND_Y - 55 },
                { x: 1100, t: 'spike' }, { x: 1140, t: 'spike' }, { x: 1180, t: 'spike' },
                { x: 1550, t: 'block', w: 60, h: 16, y: GROUND_Y - 50 },
                { x: 1720, t: 'block', w: 60, h: 16, y: GROUND_Y - 90 },
                { x: 1950, t: 'spike' }, { x: 1990, t: 'spike' },
                { x: 2350, t: 'block', w: 40, h: 50, y: GROUND_Y - 50 },
                { x: 2600, t: 'spike' }, { x: 2640, t: 'spike' }, { x: 2680, t: 'spike' },
                { x: 3050, t: 'block', w: 80, h: 20, y: GROUND_Y - 65 },
                { x: 3300, t: 'spike' }, { x: 3340, t: 'spike' },
                { x: 3700, t: 'spike' }, { x: 3740, t: 'spike' }, { x: 3780, t: 'spike' },
                { x: 4100, t: 'block', w: 50, h: 35, y: GROUND_Y - 35 },
                { x: 4400, t: 'spike' }, { x: 4440, t: 'spike' },
                { x: 4800, t: 'spike' },
                { x: 5300, t: 'trophy' }
            ]
        },
        {
            name: 'Suzuka',
            subtitle: 'Desafio Oriental',
            speed: 2.9,
            color: '#f4845f',
            obstacles: [
                { x: 400, t: 'spike' }, { x: 440, t: 'spike' },
                { x: 750, t: 'spike' }, { x: 790, t: 'spike' }, { x: 830, t: 'spike' },
                { x: 1150, t: 'block', w: 60, h: 18, y: GROUND_Y - 55 },
                { x: 1350, t: 'block', w: 60, h: 18, y: GROUND_Y - 95 },
                { x: 1600, t: 'spike' }, { x: 1640, t: 'spike' },
                { x: 1950, t: 'block', w: 40, h: 55, y: GROUND_Y - 55 },
                { x: 2200, t: 'spike' }, { x: 2240, t: 'spike' }, { x: 2280, t: 'spike' },
                { x: 2600, t: 'block', w: 90, h: 20, y: GROUND_Y - 60 },
                { x: 2850, t: 'spike' }, { x: 2890, t: 'spike' },
                { x: 3200, t: 'spike' }, { x: 3240, t: 'spike' }, { x: 3280, t: 'spike' }, { x: 3320, t: 'spike' },
                { x: 3700, t: 'block', w: 40, h: 45, y: GROUND_Y - 45 },
                { x: 3950, t: 'spike' }, { x: 3990, t: 'spike' },
                { x: 4300, t: 'spike' }, { x: 4340, t: 'spike' }, { x: 4380, t: 'spike' },
                { x: 4700, t: 'block', w: 50, h: 25, y: GROUND_Y - 25 },
                { x: 4900, t: 'spike' },
                { x: 5300, t: 'trophy' }
            ]
        },
        {
            name: 'Ímola',
            subtitle: 'Corrida Final',
            speed: 3.2,
            color: '#d4a017',
            obstacles: [
                { x: 350, t: 'spike' }, { x: 390, t: 'spike' }, { x: 430, t: 'spike' },
                { x: 700, t: 'block', w: 40, h: 45, y: GROUND_Y - 45 },
                { x: 900, t: 'spike' }, { x: 940, t: 'spike' },
                { x: 1200, t: 'block', w: 60, h: 18, y: GROUND_Y - 55 },
                { x: 1380, t: 'block', w: 60, h: 18, y: GROUND_Y - 95 },
                { x: 1600, t: 'spike' }, { x: 1640, t: 'spike' }, { x: 1680, t: 'spike' },
                { x: 1950, t: 'block', w: 40, h: 60, y: GROUND_Y - 60 },
                { x: 2150, t: 'spike' }, { x: 2190, t: 'spike' }, { x: 2230, t: 'spike' }, { x: 2270, t: 'spike' },
                { x: 2600, t: 'block', w: 80, h: 20, y: GROUND_Y - 65 },
                { x: 2800, t: 'spike' }, { x: 2840, t: 'spike' }, { x: 2880, t: 'spike' },
                { x: 3150, t: 'block', w: 50, h: 18, y: GROUND_Y - 50 },
                { x: 3320, t: 'block', w: 50, h: 18, y: GROUND_Y - 90 },
                { x: 3550, t: 'spike' }, { x: 3590, t: 'spike' }, { x: 3630, t: 'spike' }, { x: 3670, t: 'spike' },
                { x: 3950, t: 'block', w: 40, h: 50, y: GROUND_Y - 50 },
                { x: 4150, t: 'spike' }, { x: 4190, t: 'spike' },
                { x: 4450, t: 'spike' }, { x: 4490, t: 'spike' }, { x: 4530, t: 'spike' }, { x: 4570, t: 'spike' },
                { x: 4850, t: 'spike' }, { x: 4890, t: 'spike' },
                { x: 5300, t: 'trophy' }
            ]
        }
    ];

    // ──── Level Management ────
    let currentLevel = 0;
    let selectedLevel = 0;
    let maxUnlocked = loadProgress();
    let level = [];
    let playerSpeed = LEVELS[0].speed;

    function loadProgress() {
        try { return parseInt(localStorage.getItem(SAVE_KEY)) || 0; }
        catch (e) { return 0; }
    }
    function saveProgress() {
        try { localStorage.setItem(SAVE_KEY, maxUnlocked.toString()); }
        catch (e) { /* silently fail */ }
    }
    function buildLevel(idx) {
        const def = LEVELS[idx];
        playerSpeed = def.speed;
        level = def.obstacles.map(o => {
            if (o.t === 'spike') return { x: o.x, y: GROUND_Y, w: SPIKE_W, h: SPIKE_H, type: 'spike' };
            if (o.t === 'block') return { x: o.x, y: o.y, w: o.w || 60, h: o.h || 28, type: 'block' };
            return { x: o.x, y: GROUND_Y - 44, w: 34, h: 44, type: 'trophy' };
        });
    }

    // ──── State ────
    let state = 'START';   // START | MENU | PLAYING | DEAD | WIN
    let attempts = 0;
    let t0 = 0;
    let tEnd = 0;
    let deathTimer = 0;
    let shake = 0;
    let frame = 0;
    let menuAnim = 0;

    // ──── Player ────
    const player = { x: 100, y: GROUND_Y - PLAYER_SIZE, vy: 0, onGround: true, rot: 0 };

    function resetPlayer() {
        player.x = 100; player.y = GROUND_Y - PLAYER_SIZE;
        player.vy = 0; player.onGround = true; player.rot = 0;
        particles.length = 0; shake = 0;
    }

    // ──── Particles ────
    let particles = [];
    function addTrail() {
        if (frame % 3) return;
        particles.push({
            x: player.x + 2, y: player.y + PLAYER_SIZE - 4,
            vx: -Math.random() * 1.2 - 0.4, vy: -Math.random() * 0.8,
            s: Math.random() * 3.5 + 1.5, life: 1, d: 0.035,
            c: Math.random() > 0.5 ? '#f5d300' : '#009739', k: 'trail'
        });
    }
    function addDeath() {
        for (let i = 0; i < 28; i++) {
            const a = Math.PI * 2 * i / 28, sp = 2 + Math.random() * 3.5;
            particles.push({
                x: player.x + PLAYER_SIZE / 2, y: player.y + PLAYER_SIZE / 2,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
                s: Math.random() * 5 + 2, life: 1, d: 0.018,
                c: ['#f5d300', '#009739', '#002776', '#e6b800'][i % 4], k: 'death'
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

    // ──── Menu slot geometry ────
    const SLOT_W = 140, SLOT_H = 160, SLOT_GAP = 20;
    const TOTAL_MENU_W = LEVELS.length * SLOT_W + (LEVELS.length - 1) * SLOT_GAP;
    const MENU_X0 = (W - TOTAL_MENU_W) / 2;
    const MENU_Y0 = H / 2 - SLOT_H / 2 + 15;

    function getSlotRect(i) {
        return {
            x: MENU_X0 + i * (SLOT_W + SLOT_GAP),
            y: MENU_Y0,
            w: SLOT_W,
            h: SLOT_H
        };
    }

    // ──── Input ────
    function handleInput(key) {
        ensureAudio();

        if (state === 'START') {
            state = 'MENU';
            menuAnim = 0;
            return;
        }

        if (state === 'MENU') {
            if (key === 'left') {
                selectedLevel = Math.max(0, selectedLevel - 1);
                sfxSelect();
            } else if (key === 'right') {
                selectedLevel = Math.min(LEVELS.length - 1, selectedLevel + 1);
                sfxSelect();
            } else if (key === 'action') {
                if (selectedLevel <= maxUnlocked) {
                    currentLevel = selectedLevel;
                    buildLevel(currentLevel);
                    state = 'PLAYING';
                    attempts = 1;
                    t0 = performance.now();
                    resetPlayer();
                    sfxSelect();
                } else {
                    sfxLocked();
                }
            }
            return;
        }

        if (state === 'PLAYING' && player.onGround) {
            player.vy = JUMP_FORCE;
            player.onGround = false;
            sfxJump();
            return;
        }

        if (state === 'DEAD' && deathTimer <= 0) {
            state = 'PLAYING';
            attempts++;
            resetPlayer();
            return;
        }

        if (state === 'WIN') {
            if (key === 'menu') {
                state = 'MENU';
                menuAnim = 0;
                resetPlayer();
                return;
            }
            // Space/action = next level or back to menu
            if (currentLevel < LEVELS.length - 1) {
                currentLevel++;
                selectedLevel = currentLevel;
                buildLevel(currentLevel);
                state = 'PLAYING';
                attempts = 1;
                t0 = performance.now();
                resetPlayer();
            } else {
                state = 'MENU';
                menuAnim = 0;
                resetPlayer();
            }
        }
    }

    document.addEventListener('keydown', e => {
        if (e.code === 'Space' || e.code === 'ArrowUp') {
            e.preventDefault();
            handleInput('action');
        } else if (e.code === 'ArrowLeft') {
            e.preventDefault();
            handleInput('left');
        } else if (e.code === 'ArrowRight') {
            e.preventDefault();
            handleInput('right');
        } else if (e.code === 'KeyM') {
            handleInput('menu');
        }
    });

    canvas.addEventListener('click', e => {
        if (state === 'MENU') {
            const rect = canvas.getBoundingClientRect();
            const scaleX = W / rect.width;
            const scaleY = H / rect.height;
            const mx = (e.clientX - rect.left) * scaleX;
            const my = (e.clientY - rect.top) * scaleY;
            for (let i = 0; i < LEVELS.length; i++) {
                const s = getSlotRect(i);
                if (mx >= s.x && mx <= s.x + s.w && my >= s.y && my <= s.y + s.h) {
                    selectedLevel = i;
                    handleInput('action');
                    return;
                }
            }
        } else {
            handleInput('action');
        }
    });
    canvas.addEventListener('touchstart', e => {
        e.preventDefault();
        if (state === 'MENU') {
            const rect = canvas.getBoundingClientRect();
            const touch = e.touches[0];
            const scaleX = W / rect.width;
            const scaleY = H / rect.height;
            const mx = (touch.clientX - rect.left) * scaleX;
            const my = (touch.clientY - rect.top) * scaleY;
            for (let i = 0; i < LEVELS.length; i++) {
                const s = getSlotRect(i);
                if (mx >= s.x && mx <= s.x + s.w && my >= s.y && my <= s.y + s.h) {
                    selectedLevel = i;
                    handleInput('action');
                    return;
                }
            }
        } else {
            handleInput('action');
        }
    }, { passive: false });

    // ──── Collision ────
    function die() { state = 'DEAD'; deathTimer = 55; shake = 10; addDeath(); sfxDeath(); }
    function win() {
        state = 'WIN';
        tEnd = performance.now();
        if (currentLevel >= maxUnlocked && currentLevel < LEVELS.length - 1) {
            maxUnlocked = currentLevel + 1;
            saveProgress();
        } else if (currentLevel === LEVELS.length - 1 && maxUnlocked < LEVELS.length) {
            maxUnlocked = LEVELS.length;
            saveProgress();
        }
        sfxWin();
    }

    function collisions() {
        for (const o of level) {
            const px = player.x, py = player.y, ps = PLAYER_SIZE;
            if (o.type === 'spike') {
                const pad = 9;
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
        menuAnim += 0.02;
        if (state === 'PLAYING') {
            player.x += playerSpeed;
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
        g.addColorStop(0, '#050a08'); g.addColorStop(0.5, '#0a1a10'); g.addColorStop(1, '#0d1f15');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        for (const s of stars) {
            const sx = ((s.x - cameraX * 0.04) % (W + 300)) - 150;
            if (sx < -5 || sx > W + 5) continue;
            ctx.globalAlpha = 0.35 + 0.35 * Math.sin(s.phase + frame * 0.025);
            ctx.fillStyle = '#fff';
            ctx.beginPath(); ctx.arc(sx, s.y, s.s, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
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
        gg.addColorStop(0, '#1a1a1a'); gg.addColorStop(1, '#0d0d0d');
        ctx.fillStyle = gg; ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
        ctx.save();
        ctx.shadowColor = '#f5d300'; ctx.shadowBlur = 8;
        ctx.strokeStyle = '#f5d300'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, GROUND_Y); ctx.lineTo(W, GROUND_Y); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = 'rgba(245,211,0,0.15)';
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
                ctx.drawImage(imgTrophy, sx - 5, o.y - 6, 44, 52);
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
        ctx.shadowColor = '#f5d300'; ctx.shadowBlur = 14;
        ctx.drawImage(imgPlayer, -PLAYER_SIZE / 2, -PLAYER_SIZE / 2, PLAYER_SIZE, PLAYER_SIZE);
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
        const LEVEL_END = 5600;
        const prog = Math.max(0, Math.min(1, (player.x - 100) / (LEVEL_END - 100)));
        const bw = 220, bh = 8, bx = W / 2 - bw / 2, by = 16;
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        roundRect(bx, by, bw, bh, 4); ctx.fill();
        const fg = ctx.createLinearGradient(bx, by, bx + bw, by);
        fg.addColorStop(0, '#009739'); fg.addColorStop(1, '#f5d300');
        ctx.fillStyle = fg;
        roundRect(bx, by, Math.max(bh, bw * prog), bh, 4); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.font = '10px "Orbitron", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(Math.floor(prog * 100) + '%', W / 2, by + bh + 14);
        // level name + attempts
        ctx.textAlign = 'left';
        ctx.fillText(LEVELS[currentLevel].name + '  |  Tentativa ' + attempts, 16, 28);
    }

    // ──── Screen draws ────
    function drawStart() {
        ctx.fillStyle = 'rgba(5,10,8,0.78)'; ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.shadowColor = '#f5d300'; ctx.shadowBlur = 35;
        ctx.fillStyle = '#f5d300'; ctx.font = '900 52px "Orbitron", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('AYRTON', W / 2, H / 2 - 30);
        ctx.shadowColor = '#009739'; ctx.fillStyle = '#009739';
        ctx.font = '700 38px "Orbitron", sans-serif';
        ctx.fillText('DASH', W / 2, H / 2 + 22);
        ctx.restore();
        const b = Math.sin(frame * 0.05) * 6;
        ctx.drawImage(imgPlayer, W / 2 - 26, H / 2 - 100 + b, 52, 52);
        ctx.globalAlpha = 0.45 + 0.45 * Math.sin(frame * 0.05);
        ctx.fillStyle = '#fff'; ctx.font = '15px "Orbitron", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SPACE  ou  TOQUE para jogar', W / 2, H / 2 + 80);
        ctx.globalAlpha = 1;
    }

    function drawMenu() {
        // Background
        ctx.fillStyle = 'rgba(5,10,8,0.92)'; ctx.fillRect(0, 0, W, H);

        // Title
        ctx.save();
        ctx.shadowColor = '#f5d300'; ctx.shadowBlur = 20;
        ctx.fillStyle = '#f5d300'; ctx.font = '700 28px "Orbitron", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('SELECIONE A PISTA', W / 2, 55);
        ctx.restore();

        // Slots
        for (let i = 0; i < LEVELS.length; i++) {
            const s = getSlotRect(i);
            const unlocked = i <= maxUnlocked;
            const selected = i === selectedLevel;
            const completed = i < maxUnlocked;
            const lv = LEVELS[i];

            // Slot animation
            const aOff = Math.sin(menuAnim + i * 0.5) * 3;
            const sy = s.y + aOff;

            // Background
            ctx.save();
            if (selected) {
                ctx.shadowColor = unlocked ? lv.color : '#333';
                ctx.shadowBlur = 18;
            }
            ctx.fillStyle = unlocked ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.02)';
            roundRect(s.x, sy, s.w, s.h, 12);
            ctx.fill();

            // Border
            if (selected) {
                ctx.strokeStyle = unlocked ? lv.color : '#444';
                ctx.lineWidth = 3;
            } else {
                ctx.strokeStyle = unlocked ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.06)';
                ctx.lineWidth = 1.5;
            }
            roundRect(s.x, sy, s.w, s.h, 12);
            ctx.stroke();
            ctx.restore();

            // Content
            const cx = s.x + s.w / 2;
            ctx.textAlign = 'center';

            if (unlocked) {
                // Level number
                ctx.save();
                ctx.shadowColor = lv.color; ctx.shadowBlur = 12;
                ctx.fillStyle = lv.color;
                ctx.font = '900 36px "Orbitron", sans-serif';
                ctx.fillText((i + 1).toString(), cx, sy + 52);
                ctx.restore();

                // Checkmark if completed
                if (completed) {
                    ctx.fillStyle = '#009739';
                    ctx.font = '22px Arial';
                    ctx.fillText('✓', cx, sy + 78);
                }

                // Name
                ctx.fillStyle = '#fff';
                ctx.font = '600 13px "Orbitron", sans-serif';
                ctx.fillText(lv.name, cx, sy + 105);

                // Subtitle
                ctx.fillStyle = 'rgba(255,255,255,0.45)';
                ctx.font = '10px "Orbitron", sans-serif';
                ctx.fillText(lv.subtitle, cx, sy + 122);

                // Speed indicator
                const bars = Math.round(lv.speed);
                ctx.fillStyle = 'rgba(255,255,255,0.3)';
                ctx.font = '9px "Orbitron", sans-serif';
                ctx.fillText('VEL ' + '▮'.repeat(bars) + '▯'.repeat(5 - bars), cx, sy + 145);
            } else {
                // Lock icon
                ctx.drawImage(imgLock, cx - 18, sy + 35, 36, 36);

                // Locked text
                ctx.fillStyle = 'rgba(255,255,255,0.25)';
                ctx.font = '600 13px "Orbitron", sans-serif';
                ctx.fillText(lv.name, cx, sy + 105);
                ctx.fillStyle = 'rgba(255,255,255,0.15)';
                ctx.font = '9px "Orbitron", sans-serif';
                ctx.fillText('BLOQUEADO', cx, sy + 122);
            }
        }

        // Instructions
        ctx.globalAlpha = 0.4 + 0.3 * Math.sin(frame * 0.04);
        ctx.fillStyle = '#fff'; ctx.font = '12px "Orbitron", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('← →  para navegar   |   SPACE para jogar', W / 2, H - 35);
        ctx.globalAlpha = 1;
    }

    function drawDead() {
        if (deathTimer > 25) {
            ctx.fillStyle = `rgba(200,0,0,${(deathTimer - 25) / 60})`;
            ctx.fillRect(0, 0, W, H);
        }
        if (deathTimer <= 0) {
            ctx.fillStyle = 'rgba(8,6,20,0.72)';
            ctx.fillRect(0, 0, W, H);
            ctx.save();
            ctx.shadowColor = '#ff4444'; ctx.shadowBlur = 30;
            ctx.fillStyle = '#ff4444'; ctx.font = '900 48px "Orbitron", sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('VOCÊ MORREU!', W / 2, H / 2 - 20);
            ctx.restore();
            ctx.globalAlpha = 0.45 + 0.45 * Math.sin(frame * 0.05);
            ctx.fillStyle = '#fff'; ctx.font = '16px "Orbitron", sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('Aperte ESPAÇO para nova tentativa', W / 2, H / 2 + 30);
            ctx.globalAlpha = 1;
        }
    }

    function drawWin() {
        ctx.fillStyle = 'rgba(5,10,8,0.78)'; ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.shadowColor = '#f5d300'; ctx.shadowBlur = 35;
        ctx.fillStyle = '#f5d300'; ctx.font = '900 54px "Orbitron", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('VITÓRIA!', W / 2, H / 2 - 50);
        ctx.restore();

        // Level name
        ctx.fillStyle = LEVELS[currentLevel].color;
        ctx.font = '700 20px "Orbitron", sans-serif';
        ctx.fillText(LEVELS[currentLevel].name + ' completado!', W / 2, H / 2 - 10);

        const sec = ((tEnd - t0) / 1000).toFixed(1);
        ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.font = '15px "Orbitron", sans-serif';
        ctx.fillText('Tempo: ' + sec + 's  |  Tentativas: ' + attempts, W / 2, H / 2 + 20);

        ctx.globalAlpha = 0.45 + 0.45 * Math.sin(frame * 0.05);
        ctx.fillStyle = '#fff'; ctx.font = '13px "Orbitron", sans-serif';
        if (currentLevel < LEVELS.length - 1) {
            ctx.fillText('SPACE → Próxima Pista  |  M → Menu', W / 2, H / 2 + 60);
        } else {
            ctx.fillText('🏆 Todas as pistas completas! SPACE → Menu', W / 2, H / 2 + 60);
        }
        ctx.globalAlpha = 1;
    }

    // ──── Render ────
    function render() {
        ctx.save();
        if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        drawBg(); drawGround();
        if (state === 'PLAYING' || state === 'DEAD' || state === 'WIN') {
            drawObstacles(); drawParticles(); drawPlayer();
        }
        if (state === 'PLAYING') drawHUD();
        else if (state === 'START') drawStart();
        else if (state === 'MENU') drawMenu();
        else if (state === 'DEAD') drawDead();
        else if (state === 'WIN') drawWin();
        ctx.restore();
    }

    // ──── Loop ────
    (function loop() { update(); render(); requestAnimationFrame(loop); })();
})();
