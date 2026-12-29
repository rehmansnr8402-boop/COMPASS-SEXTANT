/**
 * COMPASS SEXTANT - Core Game & Start Screen (Phase 2)
 * Includes animated ocean wave background, menu navigation, and compass gameplay.
 */

(() => {
    'use strict';

    // -------------------------------------------------------------------------
    // 1. Configuration & Constants
    // -------------------------------------------------------------------------
    const CONFIG = {
        OCEAN_TOP: '#041224',
        OCEAN_BOTTOM: '#082644',
        WAVE_COLORS: [
            'rgba(76, 201, 240, 0.10)',
            'rgba(56, 163, 219, 0.14)',
            'rgba(212, 166, 74, 0.08)'
        ],
        COMPASS_COLOR: '#d4a64a',
        NEEDLE_NORTH_COLOR: '#ef476f',
        NEEDLE_SOUTH_COLOR: '#eef3f8',
        ROTATION_SPEED: 120
    };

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
        btnPlay.addEventListener('click', () => {
            setScreen('PLAYING');
        });

        btnInstructions.addEventListener('click', () => {
            setScreen('INSTRUCTIONS');
        });

        btnLevels.addEventListener('click', () => {
            setScreen('LEVELS');
        });

        btnInstructionsBack.addEventListener('click', () => {
            setScreen('MENU');
        });

        btnLevelsBack.addEventListener('click', () => {
            setScreen('MENU');
        });

        levelButtons.forEach((btn) => {
            btn.addEventListener('click', () => {
                levelButtons.forEach((b) => b.classList.remove('active'));
                btn.classList.add('active');

                state.selectedLevel = Number(btn.dataset.level);
                state.selectedLevelName = btn.dataset.name;

                const label = `Level ${state.selectedLevel} — ${state.selectedLevelName}`;
                menuSelectedLevel.textContent = label;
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
    // 7. Rendering (Animated Ocean + Compass Rose)
    // -------------------------------------------------------------------------
    function drawOceanBackground() {
        const grad = ctx.createLinearGradient(0, 0, 0, state.height);
        grad.addColorStop(0, CONFIG.OCEAN_TOP);
        grad.addColorStop(1, CONFIG.OCEAN_BOTTOM);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, state.width, state.height);

        // Animated layered sine waves
        CONFIG.WAVE_COLORS.forEach((color, idx) => {
            const amplitude = 12 + idx * 7;
            const frequency = 0.008 + idx * 0.003;
            const speed = 1.1 + idx * 0.45;
            const baseY = state.height * (0.48 + idx * 0.14);

            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(0, state.height);

            for (let x = 0; x <= state.width; x += 12) {
                const y = baseY + Math.sin(x * frequency + state.elapsedTime * speed) * amplitude;
                ctx.lineTo(x, y);
            }

            ctx.lineTo(state.width, state.height);
            ctx.closePath();
            ctx.fill();
        });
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

        if (state.screen === 'PLAYING') {
            const cx = state.width / 2;
            const cy = state.height / 2;
            const radius = Math.min(state.width, state.height) * 0.22;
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
