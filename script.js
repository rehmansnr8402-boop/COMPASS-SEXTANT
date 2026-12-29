/**
 * COMPASS SEXTANT - Cartographer 2D Ocean Environment (Phase 3)
 * Renders animated ocean waves, sea chart graticules, rhumb lines,
 * islands with contours, and navigation markers.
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
        ROTATION_SPEED: 120
    };

    // Normalized (0..1) island definitions for responsive placement
    const ISLANDS = [
        {
            name: 'Isle of Astrolabe',
            nx: 0.22,
            ny: 0.34,
            rx: 58,
            ry: 40,
            rotation: -0.25,
            hasBeacon: true
        },
        {
            name: 'Coral Atoll',
            nx: 0.76,
            ny: 0.28,
            rx: 46,
            ry: 32,
            rotation: 0.4,
            hasBeacon: false
        },
        {
            name: 'Cape Meridian',
            nx: 0.72,
            ny: 0.74,
            rx: 68,
            ry: 44,
            rotation: -0.15,
            hasBeacon: true
        }
    ];

    // Normalized (0..1) navigation buoys / waypoints
    const MARKERS = [
        { label: 'W-1', nx: 0.38, ny: 0.48 },
        { label: 'N-4', nx: 0.54, ny: 0.25 },
        { label: 'E-7', nx: 0.62, ny: 0.58 }
    ];

    // -------------------------------------------------------------------------
    // 2. Game State
    // -------------------------------------------------------------------------
    const state = {
        screen: 'MENU', // 'MENU' | 'INSTRUCTIONS' | 'LEVELS' | 'PLAYING'
        selectedLevel: 1,
        selectedLevelName: 'Calm Waters',
        lastTimestamp: 0,
        elapsedTime: 0,
        width: 0,
        height: 0,
        dpr: window.devicePixelRatio || 1,
        headingDeg: 0,
        latitudeDeg: 14.5,
        keys: new Set()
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
    const hudStatus = document.getElementById('hud-status');

    const startScreen = document.getElementById('start-screen');
    const instructionsScreen = document.getElementById('instructions-screen');
    const levelsScreen = document.getElementById('levels-screen');
    const menuSelectedLevel = document.getElementById('menu-selected-level');

    const btnPlay = document.getElementById('btn-play');
    const btnInstructions = document.getElementById('btn-instructions');
    const btnLevels = document.getElementById('btn-levels');
    const btnInstructionsBack = document.getElementById('btn-instructions-back');
    const btnLevelsBack = document.getElementById('btn-levels-back');
    const levelButtons = document.querySelectorAll('.level-btn');

    // -------------------------------------------------------------------------
    // 4. Screen & Menu Management
    // -------------------------------------------------------------------------
    function setScreen(nextScreen) {
        state.screen = nextScreen;
        startScreen.classList.toggle('hidden', nextScreen !== 'MENU');
        instructionsScreen.classList.toggle('hidden', nextScreen !== 'INSTRUCTIONS');
        levelsScreen.classList.toggle('hidden', nextScreen !== 'LEVELS');

        hudStatus.textContent = nextScreen === 'PLAYING' ? 'SAILING' : 'MENU';
    }

    function bindMenuEvents() {
        btnPlay.addEventListener('click', () => setScreen('PLAYING'));
        btnInstructions.addEventListener('click', () => setScreen('INSTRUCTIONS'));
        btnLevels.addEventListener('click', () => setScreen('LEVELS'));
        btnInstructionsBack.addEventListener('click', () => setScreen('MENU'));
        btnLevelsBack.addEventListener('click', () => setScreen('MENU'));

        levelButtons.forEach((btn) => {
            btn.addEventListener('click', () => {
                levelButtons.forEach((b) => b.classList.remove('active'));
                btn.classList.add('active');

                state.selectedLevel = Number(btn.dataset.level);
                state.selectedLevelName = btn.dataset.name;

                menuSelectedLevel.textContent = `Level ${state.selectedLevel} — ${state.selectedLevelName}`;
                hudLevel.textContent = `${state.selectedLevel} - ${state.selectedLevelName}`;
            });
        });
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
    }

    // -------------------------------------------------------------------------
    // 6. Update Logic
    // -------------------------------------------------------------------------
    function update(dt) {
        state.elapsedTime += dt;

        if (state.screen === 'PLAYING') {
            const turnLeft = state.keys.has('arrowleft') || state.keys.has('a');
            const turnRight = state.keys.has('arrowright') || state.keys.has('d');

            if (turnLeft) {
                state.headingDeg = (state.headingDeg - CONFIG.ROTATION_SPEED * dt + 360) % 360;
            }
            if (turnRight) {
                state.headingDeg = (state.headingDeg + CONFIG.ROTATION_SPEED * dt) % 360;
            }
        }

        hudHeading.textContent = `${String(Math.round(state.headingDeg)).padStart(3, '0')}°`;
        hudLat.textContent = `${state.latitudeDeg.toFixed(1)}° N`;
    }

    // -------------------------------------------------------------------------
    // 7. Rendering: Ocean, Sea Chart, Islands, Markers, Compass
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

        // Rhumb lines radiating from chart center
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

        // Shallow reef halo
        ctx.fillStyle = 'rgba(76, 201, 240, 0.16)';
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 1.28, ry * 1.28, 0, 0, Math.PI * 2);
        ctx.fill();

        // Sandy shoreline
        ctx.fillStyle = '#c2a878';
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        // Lush interior
        ctx.fillStyle = '#2d6a4f';
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 0.78, ry * 0.75, 0, 0, Math.PI * 2);
        ctx.fill();

        // Topographic contour
        ctx.strokeStyle = 'rgba(212, 166, 74, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 0.45, ry * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.restore();

        // Island label
        ctx.fillStyle = 'rgba(238, 243, 248, 0.85)';
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(island.name.toUpperCase(), x, y + ry + 18);

        // Lighthouse / Beacon pulse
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
        // Dotted sea route connecting markers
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

        // Buoy markers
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

    function drawCompassRose(cx, cy, radius) {
        ctx.save();
        ctx.translate(cx, cy);

        ctx.strokeStyle = CONFIG.COMPASS_COLOR;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.85, 0, Math.PI * 2);
        ctx.stroke();

        ctx.rotate((state.headingDeg * Math.PI) / 180);

        ctx.fillStyle = CONFIG.NEEDLE_NORTH_COLOR;
        ctx.beginPath();
        ctx.moveTo(0, -radius * 0.72);
        ctx.lineTo(8, 0);
        ctx.lineTo(-8, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = CONFIG.NEEDLE_SOUTH_COLOR;
        ctx.beginPath();
        ctx.moveTo(0, radius * 0.72);
        ctx.lineTo(8, 0);
        ctx.lineTo(-8, 0);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
    }

    function render() {
        drawOceanBackground();
        drawSeaChart();

        if (state.screen === 'PLAYING') {
            ISLANDS.forEach(drawIsland);
            drawNavigationMarkers();

            const cx = state.width / 2;
            const cy = state.height / 2;
            const radius = Math.min(state.width, state.height) * 0.16;
            drawCompassRose(cx, cy, radius);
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
