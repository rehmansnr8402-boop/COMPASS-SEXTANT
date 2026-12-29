/**
 * COMPASS SEXTANT - Core Game Architecture (Phase 1)
 * Organized into modular namespaces: Config, State, Input, Renderer, GameLoop.
 */

(() => {
    'use strict';

    // -------------------------------------------------------------------------
    // 1. Configuration & Constants
    // -------------------------------------------------------------------------
    const CONFIG = {
        BACKGROUND_COLOR: '#040b14',
        GRID_COLOR: 'rgba(76, 201, 240, 0.08)',
        COMPASS_COLOR: '#c89b3c',
        NEEDLE_NORTH_COLOR: '#ef476f',
        NEEDLE_SOUTH_COLOR: '#e8eef5',
        GRID_SPACING: 48,
        ROTATION_SPEED: 120 // degrees per second
    };

    // -------------------------------------------------------------------------
    // 2. Game State
    // -------------------------------------------------------------------------
    const state = {
        running: false,
        lastTimestamp: 0,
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
    const hudHeading = document.getElementById('hud-heading');
    const hudLat = document.getElementById('hud-lat');
    const hudStatus = document.getElementById('hud-status');

    // -------------------------------------------------------------------------
    // 4. Responsive Canvas Setup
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

    // -------------------------------------------------------------------------
    // 5. Input Handling
    // -------------------------------------------------------------------------
    function bindInput() {
        window.addEventListener('keydown', (e) => {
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
        const turnLeft = state.keys.has('arrowleft') || state.keys.has('a');
        const turnRight = state.keys.has('arrowright') || state.keys.has('d');

        if (turnLeft) {
            state.headingDeg = (state.headingDeg - CONFIG.ROTATION_SPEED * dt + 360) % 360;
        }
        if (turnRight) {
            state.headingDeg = (state.headingDeg + CONFIG.ROTATION_SPEED * dt) % 360;
        }

        hudHeading.textContent = `${String(Math.round(state.headingDeg)).padStart(3, '0')}°`;
        hudLat.textContent = `${state.latitudeDeg.toFixed(1)}° N`;
    }

    // -------------------------------------------------------------------------
    // 7. Rendering
    // -------------------------------------------------------------------------
    function drawGrid() {
        ctx.strokeStyle = CONFIG.GRID_COLOR;
        ctx.lineWidth = 1;

        for (let x = 0; x < state.width; x += CONFIG.GRID_SPACING) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, state.height);
            ctx.stroke();
        }

        for (let y = 0; y < state.height; y += CONFIG.GRID_SPACING) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(state.width, y);
            ctx.stroke();
        }
    }

    function drawCompassRose(cx, cy, radius) {
        ctx.save();
        ctx.translate(cx, cy);

        // Outer brass ring
        ctx.strokeStyle = CONFIG.COMPASS_COLOR;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();

        // Inner ring
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.85, 0, Math.PI * 2);
        ctx.stroke();

        // Rotating needle
        ctx.rotate((state.headingDeg * Math.PI) / 180);

        // North pointer
        ctx.fillStyle = CONFIG.NEEDLE_NORTH_COLOR;
        ctx.beginPath();
        ctx.moveTo(0, -radius * 0.72);
        ctx.lineTo(8, 0);
        ctx.lineTo(-8, 0);
        ctx.closePath();
        ctx.fill();

        // South pointer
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
        ctx.fillStyle = CONFIG.BACKGROUND_COLOR;
        ctx.fillRect(0, 0, state.width, state.height);

        drawGrid();

        const cx = state.width / 2;
        const cy = state.height / 2;
        const radius = Math.min(state.width, state.height) * 0.22;
        drawCompassRose(cx, cy, radius);
    }

    // -------------------------------------------------------------------------
    // 8. Main Game Loop
    // -------------------------------------------------------------------------
    function gameLoop(timestamp) {
        if (!state.running) return;

        const dt = Math.min(0.05, (timestamp - state.lastTimestamp) / 1000 || 0);
        state.lastTimestamp = timestamp;

        update(dt);
        render();

        requestAnimationFrame(gameLoop);
    }

    // -------------------------------------------------------------------------
    // 9. Initialization
    // -------------------------------------------------------------------------
    function init() {
        resizeCanvas();
        bindInput();
        state.running = true;
        state.lastTimestamp = performance.now();
        hudStatus.textContent = 'ACTIVE';
        requestAnimationFrame(gameLoop);
    }

    window.addEventListener('DOMContentLoaded', init);
})();
