// js/matrix.js
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d');
let animationId;

// --- SPEED CONTROL ---
let frameCount = 0;
let speedLimit = 5; // INCREASE this to make rain SLOWER (1 = Max speed, 3 = Chill/Sexy)

export const matrixSettings = {
    rainOn: true,
    japaneseOn: true,          // kept for old callers; `mode` is the source of truth
    mode: "kanji",             // "kanji" | "binary" | "mixed"
    flashOn: true,
    isFlashing: false
};

/** Rain brightness 10–100 (%). Applied as canvas opacity so the board stays readable. */
export function setMatrixGlow(pct) {
    const v = Math.min(100, Math.max(10, Number(pct) || 40));
    canvas.style.opacity = String(v / 100);
}

function pickChar() {
    const m = matrixSettings.mode || (matrixSettings.japaneseOn ? "kanji" : "binary");
    const set = m === "binary" ? binary : m === "kanji" ? japanese : (Math.random() < 0.5 ? binary : japanese);
    return set.charAt(Math.floor(Math.random() * set.length));
}

const binary = "01";
const japanese = "アァカサタナハマヤャラワガザダバパイィキシチニヒミリヰギジヂビピウゥクスツヌフムユュルグズヅブプエェケセテネヘメレヱゲゼデベペオォコソトノホモヨョロヲゴゾドボポヴッン";

export function initMatrix() {
    canvas.id = 'matrixCanvas';
    canvas.style.position = 'fixed';
    canvas.style.top = '0';
    canvas.style.left = '0';
    canvas.style.width = '100vw';
    canvas.style.height = '100vh';
    canvas.style.zIndex = '-1'; 
    canvas.style.pointerEvents = 'none';
    document.body.appendChild(canvas);
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
}

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const fontSize = 18;
    const columns = Math.floor(canvas.width / fontSize);
    window.drops = Array(columns).fill(1); // Maintain positions globally
}

const fontSize = 18;

export function drawMatrix() {
    // --- THE SPEED BRAKE ---
    // This skips frames to slow down the animation (doubled on Low graphics)
    const lowGfx = window.__gfxTier === "low";
    frameCount++;
    if (frameCount < (lowGfx ? speedLimit * 2 : speedLimit)) {
        animationId = requestAnimationFrame(drawMatrix);
        return;
    }
    frameCount = 0; // Reset for the next cycle

    if (!matrixSettings.rainOn) {
        ctx.fillStyle = "rgba(0, 0, 0, 1)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        animationId = requestAnimationFrame(drawMatrix);
        return;
    }

    ctx.fillStyle = "rgba(0, 0, 0, 0.05)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Switch to White surge if "Flash: ON" and a blast happened
    ctx.fillStyle = matrixSettings.isFlashing ? "#fff" : "#00ff41";
    ctx.font = fontSize + "px monospace";

    for (let i = 0; i < window.drops.length; i += (lowGfx ? 2 : 1)) {  // Low: half the rain columns
        const text = pickChar();
        ctx.fillText(text, i * fontSize, window.drops[i] * fontSize);
        
        if (window.drops[i] * fontSize > canvas.height && Math.random() > 0.975) {
            window.drops[i] = 0;
        }
        window.drops[i]++;
    }
    animationId = requestAnimationFrame(drawMatrix);
}

export function stopMatrix() {
    cancelAnimationFrame(animationId);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
}

export function triggerMatrixFlash() {
    if (!matrixSettings.flashOn) return;
    matrixSettings.isFlashing = true;
    setTimeout(() => matrixSettings.isFlashing = false, 100); 
}