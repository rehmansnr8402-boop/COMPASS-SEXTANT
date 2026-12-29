/**
 * COMPASS SEXTANT - Player-Controlled Exploration Ship (Phase 4)
 * Smooth WASD/Arrow movement, velocity-based rotation, boundary clamping,
 * and animated wake trails.
 */

(() => {
    'use strict';

    // -------------------------------------------------------------------------
    // 1. Configuration & Constants
    // -------------------------------------------------------------------------
    const CONFIG = {
        OCEAN_TOP: '#041426',
        OCEAN_BOTTOM: '#082c4c',
        WAVE_COLORS: [
            'rgba(76, 201, 240, 0.08)',
            'rgba(56, 163, 219, 0.11)',
            'rgba(212, 166, 74, 0.06)'
        ],
        CHART_GRID_COLOR: 'rgba(212, 166, 74, 0.13)',
        RHUMB_LINE_COLOR: 'rgba(212, 166, 74, 0.09)',
        COMPASS_COLOR: '#d4a64a',
        NEEDLE_NORTH_COLOR: '#ef476f',
        NEEDLE_SOUTH_COLOR: '#eef3f8',
        SHIP_MAX_SPEED: 210,
        DASH_SPEED_MULTIPLIER: 2.0,
        BATTERY_DRAIN_RATE: 38,
        BATTERY_RECHARGE_RATE: 14,
        SHIP_ACCEL: 8.5,
        SHIP_DASH_ACCEL: 15,
        SHIP_TURN_SPEED: 10,
        SHIP_RADIUS: 20
    };

    const ISLANDS = [
        { name: 'Isle of Astrolabe', nx: 0.22, ny: 0.34, rx: 58, ry: 40, rotation: -0.25, hasBeacon: true },
        { name: 'Coral Atoll', nx: 0.76, ny: 0.28, rx: 46, ry: 32, rotation: 0.4, hasBeacon: false },
        { name: 'Cape Meridian', nx: 0.72, ny: 0.74, rx: 68, ry: 44, rotation: -0.15, hasBeacon: true }
    ];

    const MARKERS = [
        { label: 'W-1', nx: 0.38, ny: 0.48 },
        { label: 'N-4', nx: 0.54, ny: 0.25 },
        { label: 'E-7', nx: 0.62, ny: 0.58 }
    ];

    const HORIZON_MIRRORS = [
        { id: 'M-1', nx: 0.32, ny: 0.62, angle: 0.2, targetAngle: 0.9, aligned: false, minLevel: 1 },
        { id: 'M-2', nx: 0.52, ny: 0.35, angle: 1.8, targetAngle: 0.4, aligned: false, minLevel: 1 },
        { id: 'M-3', nx: 0.78, ny: 0.52, angle: 0.5, targetAngle: 2.1, aligned: false, minLevel: 1 },
        { id: 'M-4', nx: 0.44, ny: 0.80, angle: 1.1, targetAngle: 2.5, aligned: false, minLevel: 3 }
    ];

    // Moving shoals with distinct movement patterns (placed away from spawn & mirrors)
    const SHOALS = [
        { pattern: 'horizontal', baseNx: 0.42, baseNy: 0.72, amp: 0.08, speed: 1.2, phase: 0, radius: 22, x: 0, y: 0, minLevel: 1 },
        { pattern: 'vertical', baseNx: 0.64, baseNy: 0.42, amp: 0.09, speed: 1.4, phase: 1.5, radius: 20, x: 0, y: 0, minLevel: 1 },
        { pattern: 'orbit', baseNx: 0.26, baseNy: 0.50, amp: 0.05, speed: 1.1, phase: 0.7, radius: 18, x: 0, y: 0, minLevel: 1 },
        { pattern: 'horizontal', baseNx: 0.55, baseNy: 0.22, amp: 0.10, speed: 1.6, phase: 2.1, radius: 20, x: 0, y: 0, minLevel: 2 },
        { pattern: 'orbit', baseNx: 0.70, baseNy: 0.66, amp: 0.07, speed: 1.5, phase: 1.1, radius: 19, x: 0, y: 0, minLevel: 2 }
    ];

    // Dynamic declination storms (scaled by selectedLevel)
    const STORMS = [
        { baseNx: 0.36, baseNy: 0.44, radius: 52, speed: 0.55, phase: 0, x: 0, y: 0, status: 'CALM' },
        { baseNx: 0.66, baseNy: 0.58, radius: 58, speed: 0.7, phase: 2.2, x: 0, y: 0, status: 'CALM' },
        { baseNx: 0.54, baseNy: 0.28, radius: 62, speed: 0.85, phase: 4.1, x: 0, y: 0, status: 'CALM' }
    ];
    // Safe sea lanes threading between moving shoals
    const SEA_LANES = [
        {
            name: 'Western Channel',
            points: [
                { nx: 0.14, ny: 0.62 },
                { nx: 0.34, ny: 0.58 },
                { nx: 0.46, ny: 0.44 }
            ],
            progress: 0,
            cleared: false,
            reward: 100
        },
        {
            name: 'Northern Passage',
            points: [
                { nx: 0.48, ny: 0.20 },
                { nx: 0.58, ny: 0.26 },
                { nx: 0.72, ny: 0.18 }
            ],
            progress: 0,
            cleared: false,
            reward: 150
        },
        {
            name: 'Eastern Strait',
            points: [
                { nx: 0.56, ny: 0.64 },
                { nx: 0.74, ny: 0.58 },
                { nx: 0.88, ny: 0.46 }
            ],
            progress: 0,
            cleared: false,
            reward: 150,
            minLevel: 1
        },
        {
            name: 'Trade Split North',
            points: [
                { nx: 0.20, ny: 0.26 },
                { nx: 0.40, ny: 0.16 },
                { nx: 0.62, ny: 0.20 }
            ],
            progress: 0,
            cleared: false,
            reward: 200,
            minLevel: 2
        },
        {
            name: 'Tempest Crossing',
            points: [
                { nx: 0.18, ny: 0.78 },
                { nx: 0.50, ny: 0.82 },
                { nx: 0.82, ny: 0.78 }
            ],
            progress: 0,
            cleared: false,
            reward: 250,
            minLevel: 3
        }
    ];

    // -------------------------------------------------------------------------
    // 2. Game State
    // -------------------------------------------------------------------------
    const state = {
        screen: 'MENU',
        selectedLevel: 1,
        selectedLevelName: 'Calm Waters',
        unlockedLevel: 1,
        lastTimestamp: 0,
        elapsedTime: 0,
        width: 0,
        height: 0,
        dpr: window.devicePixelRatio || 1,
        headingDeg: 0,
        needleAngleRad: -Math.PI / 2,
        latitudeDeg: 14.5,
        shoalHitTimer: 0,
        stormActiveHit: false,
        laneRewardTimer: 0,
        lastRewardText: '',
        score: 0,
        hull: 100,
        timeRemaining: 120,
        levelCompleteShown: false,
        batteries: { a: 100, b: 100 },
        dashActive: false,
        soundMuted: false,
        particles: [],
        keys: new Set(),
        ship: {
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            angle: -Math.PI / 2,
            initialized: false,
            wake: []
        }
    };

    // -------------------------------------------------------------------------
    // 3. DOM References
    // -------------------------------------------------------------------------
    const canvas = document.getElementById('game-canvas');
    const ctx = canvas.getContext('2d');
    const container = document.getElementById('canvas-container');

    const hudLevel = document.getElementById('hud-level');
    const hudHeading = document.getElementById('hud-heading');
    const hudLat = document.getElementById('hud-lat');
    const hudMirrors = document.getElementById('hud-mirrors');
    const hudLanes = document.getElementById('hud-lanes');
    const hudScore = document.getElementById('hud-score');
    const hudTime = document.getElementById('hud-time');
    const hudHull = document.getElementById('hud-hull');
    const hudBatA = document.getElementById('hud-bat-a');
    const hudBatB = document.getElementById('hud-bat-b');
    const batAFill = document.getElementById('bat-a-fill');
    const batBFill = document.getElementById('bat-b-fill');
    const hudStatus = document.getElementById('hud-status');

    const startScreen = document.getElementById('start-screen');
    const instructionsScreen = document.getElementById('instructions-screen');
    const levelsScreen = document.getElementById('levels-screen');
    const levelCompleteScreen = document.getElementById('level-complete-screen');
    const gameOverScreen = document.getElementById('game-over-screen');
    const victoryScreen = document.getElementById('victory-screen');
    const gameoverReason = document.getElementById('gameover-reason');
    const completeTitle = document.getElementById('complete-title');
    const completeMessage = document.getElementById('complete-message');
    const completeScore = document.getElementById('complete-score');
    const victoryScore = document.getElementById('victory-score');
    const menuSelectedLevel = document.getElementById('menu-selected-level');

    const btnPlay = document.getElementById('btn-play');
    const btnInstructions = document.getElementById('btn-instructions');
    const btnLevels = document.getElementById('btn-levels');
    const btnInstructionsBack = document.getElementById('btn-instructions-back');
    const btnLevelsBack = document.getElementById('btn-levels-back');
    const btnNextLevel = document.getElementById('btn-next-level');
    const btnCompleteMenu = document.getElementById('btn-complete-menu');
    const btnRetry = document.getElementById('btn-retry');
    const btnGameoverMenu = document.getElementById('btn-gameover-menu');
    const btnRestartGame = document.getElementById('btn-restart-game');
    const btnVictoryMenu = document.getElementById('btn-victory-menu');
    const btnSound = document.getElementById('btn-sound');
    const levelButtons = document.querySelectorAll('.level-btn');

    // -------------------------------------------------------------------------
    // 3b. Web Audio Sound Engine & Visual Particles
    // -------------------------------------------------------------------------
    const Sound = (() => {
        let audioCtx = null;

        function ensureCtx() {
            if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
                audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            }
            if (audioCtx && audioCtx.state === 'suspended') {
                audioCtx.resume().catch(() => {});
            }
            return audioCtx;
        }

        function playTone(freq, duration, type = 'sine', gainVal = 0.08) {
            if (state.soundMuted) return;
            const ac = ensureCtx();
            if (!ac) return;
            const osc = ac.createOscillator();
            const gain = ac.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, ac.currentTime);
            gain.gain.setValueAtTime(gainVal, ac.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);
            osc.connect(gain);
            gain.connect(ac.destination);
            osc.start();
            osc.stop(ac.currentTime + duration);
        }

        return {
            click: () => playTone(520, 0.06, 'triangle', 0.06),
            mirrorAligned: () => {
                playTone(587.33, 0.14, 'sine', 0.08);
                setTimeout(() => playTone(880, 0.22, 'sine', 0.08), 80);
            },
            hit: () => playTone(130, 0.18, 'sawtooth', 0.07),
            victory: () => {
                [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
                    setTimeout(() => playTone(f, 0.25, 'triangle', 0.08), i * 110);
                });
            }
        };
    })();

    function spawnBurst(x, y, color, count = 16) {
        for (let i = 0; i < count; i++) {
            const a = (Math.PI * 2 * i) / count + Math.random() * 0.3;
            const spd = 45 + Math.random() * 90;
            state.particles.push({
                x,
                y,
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd,
                life: 0.7 + Math.random() * 0.4,
                maxLife: 1.1,
                color
            });
        }
    }

    // -------------------------------------------------------------------------
    // 4. Screen & Menu Management
    // -------------------------------------------------------------------------
    function setScreen(nextScreen) {
        state.screen = nextScreen;
        startScreen.classList.toggle('hidden', nextScreen !== 'MENU');
        instructionsScreen.classList.toggle('hidden', nextScreen !== 'INSTRUCTIONS');
        levelsScreen.classList.toggle('hidden', nextScreen !== 'LEVELS');
        levelCompleteScreen.classList.toggle('hidden', nextScreen !== 'LEVEL_COMPLETE');
        gameOverScreen.classList.toggle('hidden', nextScreen !== 'GAME_OVER');
        victoryScreen.classList.toggle('hidden', nextScreen !== 'VICTORY');

        hudStatus.textContent = nextScreen === 'PLAYING'
            ? 'SAILING'
            : nextScreen === 'LEVEL_COMPLETE' || nextScreen === 'VICTORY'
                ? 'COMPLETE'
                : nextScreen === 'GAME_OVER'
                    ? 'FAILED'
                    : 'MENU';
    }

    function triggerGameOver(reason) {
        gameoverReason.textContent = reason;
        setScreen('GAME_OVER');
    }

    function resetLevelState() {
        state.levelCompleteShown = false;
        state.timeRemaining = 120;
        state.hull = 100;
        state.shoalHitTimer = 0;
        state.stormActiveHit = false;
        state.batteries.a = 100;
        state.batteries.b = 100;
        state.ship.x = state.width * 0.5;
        state.ship.y = state.height * 0.5;
        state.ship.vx = 0;
        state.ship.vy = 0;
        HORIZON_MIRRORS.forEach((m) => { m.aligned = false; });
        SEA_LANES.forEach((l) => { l.progress = 0; l.cleared = false; });
    }

    function syncLevelButtons() {
        levelButtons.forEach((btn) => {
            const lvl = Number(btn.dataset.level);
            const locked = lvl > state.unlockedLevel;
            btn.disabled = locked;
            btn.style.opacity = locked ? '0.45' : '1';
            btn.style.cursor = locked ? 'not-allowed' : 'pointer';
        });
    }

    function selectLevel(lvl) {
        if (lvl > state.unlockedLevel) return;
        const targetBtn = Array.from(levelButtons).find((b) => Number(b.dataset.level) === lvl);
        if (!targetBtn) return;

        levelButtons.forEach((b) => b.classList.remove('active'));
        targetBtn.classList.add('active');

        state.selectedLevel = lvl;
        state.selectedLevelName = targetBtn.dataset.name;

        menuSelectedLevel.textContent = `Level ${state.selectedLevel} — ${state.selectedLevelName}`;
        hudLevel.textContent = `${state.selectedLevel} - ${state.selectedLevelName}`;
    }

    function bindMenuEvents() {
        btnPlay.addEventListener('click', () => {
            resetLevelState();
            setScreen('PLAYING');
        });
        btnInstructions.addEventListener('click', () => setScreen('INSTRUCTIONS'));
        btnLevels.addEventListener('click', () => setScreen('LEVELS'));
        btnInstructionsBack.addEventListener('click', () => setScreen('MENU'));
        btnLevelsBack.addEventListener('click', () => setScreen('MENU'));
        btnCompleteMenu.addEventListener('click', () => setScreen('MENU'));
        btnRetry.addEventListener('click', () => {
            resetLevelState();
            setScreen('PLAYING');
        });
        btnGameoverMenu.addEventListener('click', () => setScreen('MENU'));
        btnVictoryMenu.addEventListener('click', () => setScreen('MENU'));
        btnRestartGame.addEventListener('click', () => {
            state.score = 0;
            selectLevel(1);
            resetLevelState();
            setScreen('PLAYING');
        });
        btnNextLevel.addEventListener('click', () => {
            if (state.selectedLevel === 1 && state.unlockedLevel >= 2) {
                selectLevel(2);
            } else if (state.selectedLevel === 2 && state.unlockedLevel >= 3) {
                selectLevel(3);
            } else {
                selectLevel(1);
            }
            resetLevelState();
            setScreen('PLAYING');
        });

        levelButtons.forEach((btn) => {
            btn.addEventListener('click', () => {
                selectLevel(Number(btn.dataset.level));
            });
        });

        btnSound.addEventListener('click', () => {
            state.soundMuted = !state.soundMuted;
            btnSound.textContent = state.soundMuted ? 'SOUND: OFF' : 'SOUND: ON';
            if (!state.soundMuted) Sound.click();
        });

        document.querySelectorAll('button').forEach((b) => {
            if (b.id !== 'btn-sound') {
                b.addEventListener('click', () => Sound.click());
            }
        });

        syncLevelButtons();
    }

    // -------------------------------------------------------------------------
    // 5. Responsive Canvas Setup & Input
    // -------------------------------------------------------------------------
    function resizeCanvas() {
        const rect = container.getBoundingClientRect();
        state.dpr = window.devicePixelRatio || 1;
        state.width = Math.max(1, Math.floor(rect.width));
        state.height = Math.max(1, Math.floor(rect.height));

        canvas.width = Math.floor(state.width * state.dpr);
        canvas.height = Math.floor(state.height * state.dpr);

        ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

        if (!state.ship.initialized) {
            state.ship.x = state.width * 0.5;
            state.ship.y = state.height * 0.5;
            state.ship.initialized = true;
        } else {
            state.ship.x = Math.min(Math.max(CONFIG.SHIP_RADIUS, state.ship.x), state.width - CONFIG.SHIP_RADIUS);
            state.ship.y = Math.min(Math.max(CONFIG.SHIP_RADIUS, state.ship.y), state.height - CONFIG.SHIP_RADIUS);
        }
    }

    function bindInput() {
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && state.screen === 'PLAYING') {
                setScreen('MENU');
                return;
            }
            state.keys.add(e.key.toLowerCase());
        });

        window.addEventListener('keyup', (e) => {
            state.keys.delete(e.key.toLowerCase());
        });

        window.addEventListener('resize', resizeCanvas);

        // Mobile / Touch button bindings
        document.querySelectorAll('.touch-btn[data-key]').forEach((btn) => {
            const key = btn.dataset.key;
            const press = (e) => {
                e.preventDefault();
                state.keys.add(key);
            };
            const release = (e) => {
                e.preventDefault();
                state.keys.delete(key);
            };
            btn.addEventListener('pointerdown', press);
            btn.addEventListener('pointerup', release);
            btn.addEventListener('pointercancel', release);
            btn.addEventListener('pointerleave', release);
        });
    }

    // -------------------------------------------------------------------------
    // 6. Update Logic (Ship Movement, Rotation, Boundary & Wake)
    // -------------------------------------------------------------------------
    function lerpAngle(current, target, t) {
        let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        return current + diff * Math.min(1, t);
    }

    function updateShip(dt) {
        const ship = state.ship;
        let ix = 0;
        let iy = 0;

        if (state.keys.has('arrowleft') || state.keys.has('a')) ix -= 1;
        if (state.keys.has('arrowright') || state.keys.has('d')) ix += 1;
        if (state.keys.has('arrowup') || state.keys.has('w')) iy -= 1;
        if (state.keys.has('arrowdown') || state.keys.has('s')) iy += 1;

        const mag = Math.hypot(ix, iy);
        if (mag > 0) {
            ix /= mag;
            iy /= mag;
        }

        const wantsDash = state.keys.has(' ') && mag > 0;
        const hasEnergy = state.batteries.a > 0 || state.batteries.b > 0;
        state.dashActive = wantsDash && hasEnergy;

        if (state.dashActive) {
            if (state.batteries.a > 0) {
                state.batteries.a = Math.max(0, state.batteries.a - CONFIG.BATTERY_DRAIN_RATE * dt);
            } else {
                state.batteries.b = Math.max(0, state.batteries.b - CONFIG.BATTERY_DRAIN_RATE * dt);
            }
        } else {
            state.batteries.a = Math.min(100, state.batteries.a + CONFIG.BATTERY_RECHARGE_RATE * dt);
            state.batteries.b = Math.min(100, state.batteries.b + CONFIG.BATTERY_RECHARGE_RATE * dt);
        }

        const speedMult = state.dashActive ? CONFIG.DASH_SPEED_MULTIPLIER : 1;
        const accel = state.dashActive ? CONFIG.SHIP_DASH_ACCEL : CONFIG.SHIP_ACCEL;
        const targetVx = ix * CONFIG.SHIP_MAX_SPEED * speedMult;
        const targetVy = iy * CONFIG.SHIP_MAX_SPEED * speedMult;

        ship.vx += (targetVx - ship.vx) * Math.min(1, accel * dt);
        ship.vy += (targetVy - ship.vy) * Math.min(1, accel * dt);

        ship.x += ship.vx * dt;
        ship.y += ship.vy * dt;

        // Boundary detection & clamping
        const pad = CONFIG.SHIP_RADIUS + 6;
        if (ship.x < pad) {
            ship.x = pad;
            ship.vx = 0;
        } else if (ship.x > state.width - pad) {
            ship.x = state.width - pad;
            ship.vx = 0;
        }

        if (ship.y < pad) {
            ship.y = pad;
            ship.vy = 0;
        } else if (ship.y > state.height - pad) {
            ship.y = state.height - pad;
            ship.vy = 0;
        }

        const speed = Math.hypot(ship.vx, ship.vy);
        if (speed > 8) {
            const velocityAngle = Math.atan2(ship.vy, ship.vx);
            ship.angle = lerpAngle(ship.angle, velocityAngle, CONFIG.SHIP_TURN_SPEED * dt);
            state.needleAngleRad = lerpAngle(state.needleAngleRad, velocityAngle, 12 * dt);

            // Spawn wake particles behind the stern
            if (Math.random() < 0.65) {
                ship.wake.push({
                    x: ship.x - Math.cos(ship.angle) * 16,
                    y: ship.y - Math.sin(ship.angle) * 16,
                    radius: 3,
                    alpha: 0.55
                });
            }
        }

        // Update wake particles
        for (let i = ship.wake.length - 1; i >= 0; i--) {
            const w = ship.wake[i];
            w.radius += 14 * dt;
            w.alpha -= 0.7 * dt;
            if (w.alpha <= 0) {
                ship.wake.splice(i, 1);
            }
        }

        // Convert azimuth needle angle to nautical heading (0° = North / Up)
        const deg = ((state.needleAngleRad * 180) / Math.PI + 90 + 360) % 360;
        state.headingDeg = deg;
        state.latitudeDeg = 14.5 + (0.5 - ship.y / Math.max(1, state.height)) * 10;
    }

    function update(dt) {
        state.elapsedTime += dt;

        if (state.screen === 'PLAYING') {
            state.timeRemaining = Math.max(0, state.timeRemaining - dt);
            updateShip(dt);
            updateMirrors(dt);
            updateShoals(dt);
            updateSeaLanes();
            updateStorms(dt);
        }
        updateParticles(dt);

        const activeMirrors = HORIZON_MIRRORS.filter((m) => (m.minLevel || 1) <= state.selectedLevel);
        const alignedCount = activeMirrors.filter((m) => m.aligned).length;
        const activeLanes = SEA_LANES.filter((l) => (l.minLevel || 1) <= state.selectedLevel);
        const clearedLanes = activeLanes.filter((l) => l.cleared).length;
        hudMirrors.textContent = `${alignedCount} / ${activeMirrors.length}`;
        hudLanes.textContent = `${clearedLanes} / ${activeLanes.length}`;
        hudScore.textContent = String(state.score);

        const mins = Math.floor(state.timeRemaining / 60);
        const secs = Math.floor(state.timeRemaining % 60);
        hudTime.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        hudHull.textContent = `${Math.max(0, Math.round(state.hull))}%`;

        if (state.screen === 'PLAYING') {
            if (state.hull <= 0) {
                triggerGameOver('Your vessel hull was destroyed by ocean hazards.');
            } else if (state.timeRemaining <= 0) {
                triggerGameOver('Time expired before charting the course.');
            }
        }

        const batA = Math.round(state.batteries.a);
        const batB = Math.round(state.batteries.b);
        hudBatA.textContent = `${batA}%`;
        hudBatB.textContent = `${batB}%`;
        batAFill.style.width = `${batA}%`;
        batBFill.style.width = `${batB}%`;
        batAFill.classList.toggle('low', batA <= 25);
        batBFill.classList.toggle('low', batB <= 25);

        if (state.screen === 'PLAYING') {
            if (state.shoalHitTimer > 0) {
                state.shoalHitTimer -= dt;
                hudStatus.textContent = 'SHOAL HIT!';
            } else if (state.stormActiveHit) {
                hudStatus.textContent = 'DECLINATION STORM!';
            } else if (state.laneRewardTimer > 0) {
                state.laneRewardTimer -= dt;
                hudStatus.textContent = state.lastRewardText;
            } else if (alignedCount === activeMirrors.length && clearedLanes === activeLanes.length) {
                hudStatus.textContent = 'VOYAGE COMPLETE';
                if (!state.levelCompleteShown) {
                    state.levelCompleteShown = true;
                    Sound.victory();
                    spawnBurst(state.width * 0.5, state.height * 0.5, '#ffd166', 28);
                    if (state.selectedLevel === 1) {
                        state.unlockedLevel = Math.max(state.unlockedLevel, 2);
                        btnSound.addEventListener('click', () => {
            state.soundMuted = !state.soundMuted;
            btnSound.textContent = state.soundMuted ? 'SOUND: OFF' : 'SOUND: ON';
            if (!state.soundMuted) Sound.click();
        });

        document.querySelectorAll('button').forEach((b) => {
            if (b.id !== 'btn-sound') {
                b.addEventListener('click', () => Sound.click());
            }
        });

        syncLevelButtons();
                        completeTitle.textContent = 'LEVEL 1 COMPLETED';
                        completeMessage.textContent = 'You mastered basic navigation, compass alignment, and safe sea lanes!';
                        btnNextLevel.textContent = 'Next Level (Level 2)';
                        completeScore.textContent = String(state.score);
                        setScreen('LEVEL_COMPLETE');
                    } else if (state.selectedLevel === 2) {
                        state.unlockedLevel = Math.max(state.unlockedLevel, 3);
                        btnSound.addEventListener('click', () => {
            state.soundMuted = !state.soundMuted;
            btnSound.textContent = state.soundMuted ? 'SOUND: OFF' : 'SOUND: ON';
            if (!state.soundMuted) Sound.click();
        });

        document.querySelectorAll('button').forEach((b) => {
            if (b.id !== 'btn-sound') {
                b.addEventListener('click', () => Sound.click());
            }
        });

        syncLevelButtons();
                        completeTitle.textContent = 'LEVEL 2 COMPLETED';
                        completeMessage.textContent = 'You conquered Trade Winds!';
                        btnNextLevel.textContent = 'Next Level (Level 3)';
                        completeScore.textContent = String(state.score);
                        setScreen('LEVEL_COMPLETE');
                    } else {
                        victoryScore.textContent = String(state.score);
                        setScreen('VICTORY');
                    }
                }
            } else {
                hudStatus.textContent = alignedCount === activeMirrors.length ? 'COURSE CHARTED' : 'SAILING';
            }
        }

        hudHeading.textContent = `${String(Math.round(state.headingDeg)).padStart(3, '0')}°`;
        hudLat.textContent = `${state.latitudeDeg.toFixed(1)}° N`;
    }

    function updateSeaLanes() {
        const ship = state.ship;
        const checkpointRadius = 34;

        SEA_LANES.forEach((lane) => {
            if ((lane.minLevel || 1) > state.selectedLevel || lane.cleared) return;

            const targetPt = lane.points[lane.progress];
            const tx = targetPt.nx * state.width;
            const ty = targetPt.ny * state.height;

            if (Math.hypot(ship.x - tx, ship.y - ty) <= checkpointRadius) {
                lane.progress += 1;
                if (lane.progress >= lane.points.length) {
                    lane.cleared = true;
                    state.score += lane.reward;
                    state.laneRewardTimer = 1.6;
                    state.lastRewardText = `${lane.name.toUpperCase()} +${lane.reward}`;
                }
            }
        });
    }

    function updateStorms(dt) {
        const level = state.selectedLevel;
        const activeCount = level; // 1 storm in L1, 2 in L2, 3 in L3
        const t = state.elapsedTime;
        const ship = state.ship;
        state.stormActiveHit = false;

        for (let i = 0; i < STORMS.length; i++) {
            const st = STORMS[i];
            if (i >= activeCount) {
                st.status = 'INACTIVE';
                continue;
            }

            const speedMult = 1 + (level - 1) * 0.35;
            const cycle = (t * 0.25 * speedMult + st.phase) % 3;
            st.status = cycle < 1 ? 'WARNING' : cycle < 2.2 ? 'ACTIVE' : 'CALM';

            const amp = 0.08 * Math.min(state.width, state.height);
            st.x = st.baseNx * state.width + Math.cos(t * st.speed * speedMult + st.phase) * amp;
            st.y = st.baseNy * state.height + Math.sin(t * st.speed * speedMult + st.phase) * amp * 0.6;

            if (st.status === 'ACTIVE') {
                const effRadius = st.radius + (level - 1) * 8;
                const dist = Math.hypot(ship.x - st.x, ship.y - st.y);
                if (dist < effRadius) {
                    state.stormActiveHit = true;
                    state.hull = Math.max(0, state.hull - 22 * dt);
                    ship.vx *= Math.max(0, 1 - 2.2 * dt);
                    ship.vy *= Math.max(0, 1 - 2.2 * dt);
                    state.needleAngleRad += Math.sin(t * 18) * 1.4 * dt;
                }
            }
        }
    }

    function updateShoals() {
        const ship = state.ship;
        const t = state.elapsedTime;
        const levelSpeedScale = state.selectedLevel === 1 ? 0.7 : 1 + (state.selectedLevel - 1) * 0.25;

        SHOALS.forEach((s) => {
            if ((s.minLevel || 1) > state.selectedLevel) return;
            const cx = s.baseNx * state.width;
            const cy = s.baseNy * state.height;
            const ampPx = s.amp * Math.min(state.width, state.height);
            const spd = s.speed * levelSpeedScale;

            if (s.pattern === 'horizontal') {
                s.x = cx + Math.sin(t * spd + s.phase) * ampPx;
                s.y = cy;
            } else if (s.pattern === 'vertical') {
                s.x = cx;
                s.y = cy + Math.sin(t * spd + s.phase) * ampPx;
            } else {
                s.x = cx + Math.cos(t * spd + s.phase) * ampPx;
                s.y = cy + Math.sin(t * spd + s.phase) * ampPx;
            }

            // Accurate circle-to-circle ship-to-shoal collision detection
            const dx = ship.x - s.x;
            const dy = ship.y - s.y;
            const dist = Math.hypot(dx, dy);
            const minDist = CONFIG.SHIP_RADIUS + s.radius;

            if (dist < minDist && dist > 0.001) {
                const nx = dx / dist;
                const ny = dy / dist;
                const overlap = minDist - dist;

                ship.x += nx * overlap;
                ship.y += ny * overlap;
                ship.vx = nx * 120;
                ship.vy = ny * 120;
                if (state.shoalHitTimer <= 0) {
                    state.hull = Math.max(0, state.hull - 34);
                    Sound.hit();
                }
                state.shoalHitTimer = 0.6;
            }
        });
    }

    function updateMirrors(dt) {
        const ship = state.ship;
        const rotSpeed = 1.8;
        const interactRange = 75;

        HORIZON_MIRRORS.forEach((m) => {
            if ((m.minLevel || 1) > state.selectedLevel) return;
            const mx = m.nx * state.width;
            const my = m.ny * state.height;
            const dist = Math.hypot(ship.x - mx, ship.y - my);

            if (dist <= interactRange) {
                if (state.keys.has('q')) m.angle -= rotSpeed * dt;
                if (state.keys.has('e')) m.angle += rotSpeed * dt;
            }

            const wasAligned = m.aligned;
            let diff = Math.abs(((m.angle - m.targetAngle + Math.PI) % (Math.PI * 2)) - Math.PI);
            if (diff > Math.PI) diff = Math.PI * 2 - diff;
            m.aligned = diff < 0.16;
            if (m.aligned && !wasAligned) {
                Sound.mirrorAligned();
                spawnBurst(mx, my, '#4cc9f0', 18);
            }
        });
    }

    // -------------------------------------------------------------------------
    // 7. Rendering
    // -------------------------------------------------------------------------
    function drawOceanBackground() {
        const grad = ctx.createLinearGradient(0, 0, 0, state.height);
        grad.addColorStop(0, CONFIG.OCEAN_TOP);
        grad.addColorStop(1, CONFIG.OCEAN_BOTTOM);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, state.width, state.height);

        CONFIG.WAVE_COLORS.forEach((color, idx) => {
            const amplitude = 10 + idx * 6;
            const frequency = 0.008 + idx * 0.003;
            const speed = 1.0 + idx * 0.4;
            const baseY = state.height * (0.45 + idx * 0.16);

            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(0, state.height);

            for (let x = 0; x <= state.width; x += 14) {
                const y = baseY + Math.sin(x * frequency + state.elapsedTime * speed) * amplitude;
                ctx.lineTo(x, y);
            }

            ctx.lineTo(state.width, state.height);
            ctx.closePath();
            ctx.fill();
        });
    }

    function drawSeaChart() {
        const step = 64;
        ctx.save();
        ctx.strokeStyle = CONFIG.CHART_GRID_COLOR;
        ctx.lineWidth = 1;

        for (let x = step; x < state.width; x += step) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, state.height);
            ctx.stroke();
        }

        for (let y = step; y < state.height; y += step) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(state.width, y);
            ctx.stroke();
        }

        const cx = state.width * 0.5;
        const cy = state.height * 0.5;
        const maxR = Math.hypot(state.width, state.height);
        ctx.strokeStyle = CONFIG.RHUMB_LINE_COLOR;

        for (let i = 0; i < 16; i++) {
            const angle = (i * Math.PI) / 8;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(angle) * maxR, cy + Math.sin(angle) * maxR);
            ctx.stroke();
        }

        ctx.restore();
    }

    function drawIsland(island) {
        const x = island.nx * state.width;
        const y = island.ny * state.height;
        const scale = Math.min(state.width, state.height) / 720;
        const rx = island.rx * Math.max(0.65, scale);
        const ry = island.ry * Math.max(0.65, scale);

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(island.rotation);

        ctx.fillStyle = 'rgba(76, 201, 240, 0.16)';
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 1.28, ry * 1.28, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#c2a878';
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#2d6a4f';
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 0.78, ry * 0.75, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(212, 166, 74, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 0.45, ry * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.restore();

        ctx.fillStyle = 'rgba(238, 243, 248, 0.85)';
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(island.name.toUpperCase(), x, y + ry + 18);

        if (island.hasBeacon) {
            const pulse = 0.5 + 0.5 * Math.sin(state.elapsedTime * 3);
            ctx.fillStyle = `rgba(255, 209, 102, ${0.35 + pulse * 0.55})`;
            ctx.beginPath();
            ctx.arc(x, y - ry * 0.2, 4 + pulse * 3, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function drawNavigationMarkers() {
        ctx.save();
        ctx.strokeStyle = 'rgba(76, 201, 240, 0.35)';
        ctx.setLineDash([5, 6]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        MARKERS.forEach((m, idx) => {
            const mx = m.nx * state.width;
            const my = m.ny * state.height;
            if (idx === 0) ctx.moveTo(mx, my);
            else ctx.lineTo(mx, my);
        });
        ctx.stroke();
        ctx.setLineDash([]);

        MARKERS.forEach((m, idx) => {
            const mx = m.nx * state.width;
            const my = m.ny * state.height;
            const pulse = 0.5 + 0.5 * Math.sin(state.elapsedTime * 2.5 + idx);

            ctx.strokeStyle = `rgba(76, 201, 240, ${0.25 + pulse * 0.4})`;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(mx, my, 8 + pulse * 4, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = '#4cc9f0';
            ctx.beginPath();
            ctx.arc(mx, my, 3.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = 'rgba(147, 171, 196, 0.9)';
            ctx.font = '600 10px ui-monospace, monospace';
            ctx.textAlign = 'left';
            ctx.fillText(m.label, mx + 10, my + 3);
        });

        ctx.restore();
    }

    function drawShip() {
        const ship = state.ship;

        // Wake ripples
        ship.wake.forEach((w) => {
            ctx.strokeStyle = `rgba(76, 201, 240, ${w.alpha})`;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
            ctx.stroke();
        });

        const bob = Math.sin(state.elapsedTime * 3.5) * 1.5;

        ctx.save();
        ctx.translate(ship.x, ship.y + bob);
        ctx.rotate(ship.angle);

        // High-speed dash wake aura
        if (state.dashActive) {
            ctx.strokeStyle = 'rgba(76, 201, 240, 0.85)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(26, 0);
            ctx.lineTo(-14, 15);
            ctx.moveTo(26, 0);
            ctx.lineTo(-14, -15);
            ctx.stroke();
        }

        // Wooden hull
        ctx.fillStyle = '#8d5b2d';
        ctx.strokeStyle = '#d4a64a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(20, 0);
        ctx.quadraticCurveTo(6, 11, -16, 8);
        ctx.lineTo(-18, -8);
        ctx.quadraticCurveTo(6, -11, 20, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Main sail
        ctx.fillStyle = '#eef3f8';
        ctx.beginPath();
        ctx.moveTo(4, -12);
        ctx.quadraticCurveTo(10, 0, 4, 12);
        ctx.lineTo(-2, 10);
        ctx.quadraticCurveTo(3, 0, -2, -10);
        ctx.closePath();
        ctx.fill();

        // Mast
        ctx.fillStyle = '#d4a64a';
        ctx.beginPath();
        ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    function drawCompassRose(cx, cy, radius) {
        ctx.save();
        ctx.translate(cx, cy);

        // Sextant / Azimuth bezel
        ctx.fillStyle = 'rgba(4, 13, 24, 0.72)';
        ctx.beginPath();
        ctx.arc(0, 0, radius + 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = CONFIG.COMPASS_COLOR;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();

        // Degree ticks
        for (let i = 0; i < 12; i++) {
            const a = (i * Math.PI) / 6;
            const inner = i % 3 === 0 ? radius * 0.78 : radius * 0.86;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
            ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
            ctx.stroke();
        }

        // Cardinal labels
        ctx.fillStyle = CONFIG.COMPASS_COLOR;
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('N', 0, -radius * 0.62);
        ctx.fillText('S', 0, radius * 0.62);
        ctx.fillText('E', radius * 0.62, 0);
        ctx.fillText('W', -radius * 0.62, 0);

        // Dynamic azimuth needle driven by Math.atan2(ship.vy, ship.vx)
        ctx.rotate(state.needleAngleRad + Math.PI / 2);

        ctx.fillStyle = CONFIG.NEEDLE_NORTH_COLOR;
        ctx.beginPath();
        ctx.moveTo(0, -radius * 0.76);
        ctx.lineTo(5, 0);
        ctx.lineTo(-5, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = CONFIG.NEEDLE_SOUTH_COLOR;
        ctx.beginPath();
        ctx.moveTo(0, radius * 0.76);
        ctx.lineTo(5, 0);
        ctx.lineTo(-5, 0);
        ctx.closePath();
        ctx.fill();

        // Center pivot pin
        ctx.fillStyle = CONFIG.COMPASS_COLOR;
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    function drawHorizonMirrors() {
        const ship = state.ship;
        const interactRange = 75;

        HORIZON_MIRRORS.forEach((m) => {
            if ((m.minLevel || 1) > state.selectedLevel) return;
            const mx = m.nx * state.width;
            const my = m.ny * state.height;
            const near = Math.hypot(ship.x - mx, ship.y - my) <= interactRange;

            ctx.save();
            ctx.translate(mx, my);

            // Interaction radius ring
            ctx.strokeStyle = m.aligned
                ? 'rgba(76, 201, 240, 0.55)'
                : near
                    ? 'rgba(212, 166, 74, 0.65)'
                    : 'rgba(212, 166, 74, 0.2)';
            ctx.lineWidth = near ? 2 : 1;
            ctx.beginPath();
            ctx.arc(0, 0, 26, 0, Math.PI * 2);
            ctx.stroke();

            // Target alignment guide
            ctx.save();
            ctx.rotate(m.targetAngle);
            ctx.strokeStyle = 'rgba(76, 201, 240, 0.35)';
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(-22, 0);
            ctx.lineTo(22, 0);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();

            // Rotatable mirror bar
            ctx.save();
            ctx.rotate(m.angle);
            ctx.strokeStyle = m.aligned ? '#4cc9f0' : '#d4a64a';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(-16, 0);
            ctx.lineTo(16, 0);
            ctx.stroke();
            ctx.restore();

            ctx.restore();

            // Label / prompt
            ctx.font = '600 10px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = m.aligned ? '#4cc9f0' : '#eef3f8';
            const statusText = m.aligned ? `${m.id} ALIGNED` : near ? `${m.id} [Q/E]` : m.id;
            ctx.fillText(statusText, mx, my + 38);
        });
    }

    function drawShoals() {
        SHOALS.forEach((s) => {
            if ((s.minLevel || 1) > state.selectedLevel) return;
            ctx.save();
            ctx.translate(s.x, s.y);

            // Outer foam warning ring
            ctx.strokeStyle = 'rgba(239, 71, 111, 0.45)';
            ctx.setLineDash([4, 4]);
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(0, 0, s.radius + 4, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            // Shallow sandbar body
            ctx.fillStyle = 'rgba(194, 168, 120, 0.72)';
            ctx.beginPath();
            ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
            ctx.fill();

            // Inner shoal core
            ctx.fillStyle = 'rgba(239, 71, 111, 0.35)';
            ctx.beginPath();
            ctx.arc(0, 0, s.radius * 0.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.restore();
        });
    }

    function drawSeaLanes() {
        SEA_LANES.forEach((lane) => {
            if ((lane.minLevel || 1) > state.selectedLevel) return;
            ctx.save();

            // Safe corridor band
            ctx.strokeStyle = lane.cleared
                ? 'rgba(76, 201, 240, 0.22)'
                : 'rgba(6, 214, 160, 0.16)';
            ctx.lineWidth = 24;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            lane.points.forEach((p, idx) => {
                const px = p.nx * state.width;
                const py = p.ny * state.height;
                if (idx === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            });
            ctx.stroke();

            // Centerline guidance
            ctx.strokeStyle = lane.cleared
                ? 'rgba(76, 201, 240, 0.6)'
                : 'rgba(6, 214, 160, 0.55)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([6, 6]);
            ctx.stroke();
            ctx.setLineDash([]);

            // Waypoint checkpoints & next target pulse
            lane.points.forEach((p, idx) => {
                const px = p.nx * state.width;
                const py = p.ny * state.height;
                const completed = lane.cleared || idx < lane.progress;
                const isNext = !lane.cleared && idx === lane.progress;

                ctx.fillStyle = completed
                    ? '#4cc9f0'
                    : isNext
                        ? '#06d6a0'
                        : 'rgba(238, 243, 248, 0.45)';
                ctx.beginPath();
                ctx.arc(px, py, isNext ? 6 : 4, 0, Math.PI * 2);
                ctx.fill();

                if (isNext) {
                    const pulse = 0.5 + 0.5 * Math.sin(state.elapsedTime * 4);
                    ctx.strokeStyle = `rgba(6, 214, 160, ${0.4 + pulse * 0.5})`;
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(px, py, 12 + pulse * 5, 0, Math.PI * 2);
                    ctx.stroke();
                }
            });

            // Lane label
            const mid = lane.points[1];
            ctx.fillStyle = lane.cleared ? '#4cc9f0' : 'rgba(6, 214, 160, 0.9)';
            ctx.font = '600 10px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(
                lane.cleared ? `${lane.name} ✓` : `${lane.name} (${lane.progress}/${lane.points.length})`,
                mid.nx * state.width,
                mid.ny * state.height - 18
            );

            ctx.restore();
        });
    }

    function drawStorms() {
        const level = state.selectedLevel;
        STORMS.forEach((st) => {
            if (st.status === 'INACTIVE' || st.status === 'CALM') return;

            const effRadius = st.radius + (level - 1) * 8;
            const pulse = 0.5 + 0.5 * Math.sin(state.elapsedTime * 6);

            ctx.save();
            ctx.translate(st.x, st.y);

            if (st.status === 'WARNING') {
                ctx.strokeStyle = `rgba(255, 209, 102, ${0.45 + pulse * 0.45})`;
                ctx.setLineDash([6, 6]);
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(0, 0, effRadius, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);

                ctx.fillStyle = '#ffd166';
                ctx.font = '700 10px ui-monospace, monospace';
                ctx.textAlign = 'center';
                ctx.fillText('STORM APPROACHING', 0, -effRadius - 8);
            } else if (st.status === 'ACTIVE') {
                ctx.fillStyle = `rgba(114, 9, 183, ${0.22 + pulse * 0.14})`;
                ctx.beginPath();
                ctx.arc(0, 0, effRadius, 0, Math.PI * 2);
                ctx.fill();

                ctx.strokeStyle = 'rgba(239, 71, 111, 0.75)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(0, 0, effRadius, 0, Math.PI * 2);
                ctx.stroke();

                ctx.fillStyle = '#ef476f';
                ctx.font = '700 10px ui-monospace, monospace';
                ctx.textAlign = 'center';
                ctx.fillText('DECLINATION STORM', 0, -effRadius - 8);
            }

            ctx.restore();
        });
    }

    function updateParticles(dt) {
        for (let i = state.particles.length - 1; i >= 0; i--) {
            const p = state.particles[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt;
            if (p.life <= 0) {
                state.particles.splice(i, 1);
            }
        }
    }

    function drawParticles() {
        state.particles.forEach((p) => {
            ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
            ctx.fill();
        });
        ctx.globalAlpha = 1;
    }

    function render() {
        drawOceanBackground();
        drawSeaChart();

        if (state.screen === 'PLAYING') {
            ISLANDS.forEach(drawIsland);
            drawSeaLanes();
            drawNavigationMarkers();
            drawShoals();
            drawStorms();
            drawHorizonMirrors();
            drawShip();
            drawParticles();
            drawCompassRose(54, 54, 28);

            if (state.selectedLevel === 1) {
                ctx.fillStyle = 'rgba(238, 243, 248, 0.85)';
                ctx.font = '600 11px ui-monospace, monospace';
                ctx.textAlign = 'center';
                ctx.fillText(
                    'TUTORIAL: Sail with WASD/Arrows • Align Mirrors [Q/E] • Follow Green Sea Lanes',
                    state.width * 0.5,
                    state.height - 16
                );
            }
        }
    }

    // -------------------------------------------------------------------------
    // 8. Main Loop & Init
    // -------------------------------------------------------------------------
    function gameLoop(timestamp) {
        const dt = Math.min(0.05, (timestamp - state.lastTimestamp) / 1000 || 0);
        state.lastTimestamp = timestamp;

        update(dt);
        render();

        requestAnimationFrame(gameLoop);
    }

    function init() {
        resizeCanvas();
        bindInput();
        bindMenuEvents();
        setScreen('MENU');
        state.lastTimestamp = performance.now();
        requestAnimationFrame(gameLoop);
    }

    window.addEventListener('DOMContentLoaded', init);
})();
