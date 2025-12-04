/**
 * Browser Yakyuu-ban Game
 */

const canvas = document.getElementById('game-board');
const ctx = canvas.getContext('2d');

// Game Constants
const BOARD_WIDTH = canvas.width;
const BOARD_HEIGHT = canvas.height;
const BALL_RADIUS = 8;
const BAT_LENGTH = 60;
const BAT_WIDTH = 10;
const FENCE_RADIUS = 550; // Radius for the curved outfield

// Game State
const gameState = {
    score: { player: 0, cpu: 0 },
    inning: 1,
    isTop: true,
    outs: 0,
    runners: [false, false, false], // 1st, 2nd, 3rd
    phase: 'IDLE', // IDLE, PITCHING, BATTING, RESULT
    message: 'PLAY BALL!',
    messageTimer: 0
};

// Physics Objects
const ball = {
    x: BOARD_WIDTH / 2,
    y: BOARD_HEIGHT - 150,
    vx: 0,
    vy: 0,
    speed: 0,
    active: false
};

const bat = {
    x: BOARD_WIDTH / 2,
    y: BOARD_HEIGHT - 50,
    angle: 0,
    swingSpeed: 0,
    isSwinging: false,
    swingTimer: 0
};

// Pockets (Hit zones)
const pockets = [];
function initPockets() {
    const center = { x: BOARD_WIDTH / 2, y: -100 }; // Center of the arc (off-screen top)
    const radius = 750; // Large radius for the arc
    const startAngle = Math.PI * 0.25;
    const endAngle = Math.PI * 0.75;
    const numPockets = 7;

    for (let i = 0; i < numPockets; i++) {
        const angle = startAngle + (endAngle - startAngle) * (i / (numPockets - 1));
        const x = center.x + Math.cos(angle) * radius;
        const y = center.y + Math.sin(angle) * radius;

        let type = 'OUT';
        let color = '#f44336'; // Red for OUT

        if (i === 0 || i === 6) { type = '2B'; color = '#2196f3'; } // Corners
        else if (i === 3) { type = 'HR'; color = '#ffca28'; } // Center
        else if (i === 2 || i === 4) { type = '1B'; color = '#4caf50'; }

        pockets.push({ x, y, radius: 25, type, color });
    }
}
initPockets();

// Event Listeners
document.getElementById('pitch-btn').addEventListener('click', pitchBall);
document.getElementById('bat-btn').addEventListener('click', swingBat);

window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
        e.preventDefault(); // Prevent scrolling
        pitchBall();
    }
    if (e.code === 'Enter') swingBat();
});

function pitchBall() {
    if (gameState.phase !== 'IDLE') return;

    gameState.phase = 'PITCHING';
    ball.x = BOARD_WIDTH / 2;
    ball.y = 200; // Pitcher mound area
    ball.vx = (Math.random() - 0.5) * 4; // Random curve
    ball.vy = 6 + Math.random() * 4; // Speed variation
    ball.active = true;

    showMessage('');
}

function swingBat() {
    if (bat.isSwinging || gameState.phase !== 'PITCHING') return;
    bat.isSwinging = true;
    bat.swingTimer = 10; // Frames to swing
}

function showMessage(text, duration = 0) {
    const overlay = document.getElementById('message-overlay');
    const msgText = document.getElementById('message-text');

    if (text) {
        msgText.textContent = text;
        overlay.classList.remove('hidden');
        if (duration > 0) {
            setTimeout(() => overlay.classList.add('hidden'), duration);
        }
    } else {
        overlay.classList.add('hidden');
    }
}

function update() {
    // Bat Swing Logic
    if (bat.isSwinging) {
        bat.swingTimer--;
        if (bat.swingTimer <= 0) {
            bat.isSwinging = false;
        }
    }

    // Ball Physics
    if (ball.active) {
        ball.x += ball.vx;
        ball.y += ball.vy;

        // 1. Bat Collision
        if (bat.isSwinging && ball.y > bat.y - BAT_LENGTH && ball.y < bat.y && Math.abs(ball.x - bat.x) < BAT_WIDTH * 2) {
            // Hit!
            gameState.phase = 'BATTING';
            ball.vy = -Math.abs(ball.vy) * 1.5; // Reflect up with boost
            ball.vx += (ball.x - bat.x) * 0.5; // Add side velocity based on hit point

            // Cap speed
            const maxSpeed = 15;
            const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
            if (speed > maxSpeed) {
                ball.vx = (ball.vx / speed) * maxSpeed;
                ball.vy = (ball.vy / speed) * maxSpeed;
            }
        }

        // 2. Wall Collisions
        if (ball.x < BALL_RADIUS || ball.x > BOARD_WIDTH - BALL_RADIUS) {
            ball.vx *= -1;
            ball.x = Math.max(BALL_RADIUS, Math.min(ball.x, BOARD_WIDTH - BALL_RADIUS));
        }

        // Top Wall
        if (ball.y < BALL_RADIUS) {
            ball.vy *= -1;
        }

        // 3. Pocket Collisions
        for (let p of pockets) {
            const dx = ball.x - p.x;
            const dy = ball.y - p.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < p.radius) {
                handlePocket(p.type);
                ball.active = false;
                return;
            }
        }

        // 4. Missed Ball (Strike/Out?)
        if (ball.y > BOARD_HEIGHT + BALL_RADIUS) {
            ball.active = false;
            handlePocket('OUT'); // Treat as Out for simplicity if missed
        }
    }
}

function handlePocket(type) {
    gameState.phase = 'RESULT';
    showMessage(type, 1500);

    if (type === 'OUT') {
        gameState.outs++;
        if (gameState.outs >= 3) {
            changeInning();
        }
    } else {
        advanceRunners(type);
    }

    updateScoreboard();

    if (gameState.outs < 3) {
        setTimeout(() => {
            gameState.phase = 'IDLE';
        }, 1500);
    }
}

function advanceRunners(hitType) {
    // Simplified runner advancement
    // 0: 1st, 1: 2nd, 2: 3rd
    let runs = 0;
    let newRunners = [...gameState.runners];

    if (hitType === 'HR') {
        runs = 1 + newRunners.filter(r => r).length;
        newRunners = [false, false, false];
    } else {
        const advance = hitType === '1B' ? 1 : (hitType === '2B' ? 2 : 3);

        // Move existing runners
        for (let i = 2; i >= 0; i--) {
            if (newRunners[i]) {
                if (i + advance >= 3) {
                    runs++;
                    newRunners[i] = false;
                } else {
                    newRunners[i + advance] = true;
                    newRunners[i] = false;
                }
            }
        }
        // Batter becomes runner
        if (advance < 4) {
            if (advance - 1 >= 3) {
                runs++;
            } else {
                newRunners[advance - 1] = true;
            }
        }
    }

    gameState.score.player += runs;
    gameState.runners = newRunners;
}

function changeInning() {
    showMessage('CHANGE!', 2000);
    setTimeout(() => {
        gameState.outs = 0;
        gameState.runners = [false, false, false];
        if (gameState.isTop) {
            gameState.isTop = false; // Bottom
        } else {
            gameState.isTop = true; // Top
            gameState.inning++;
        }
        gameState.phase = 'IDLE';
        updateScoreboard();
    }, 2000);
}

function updateScoreboard() {
    document.getElementById('player-score').textContent = gameState.score.player;
    document.getElementById('cpu-score').textContent = gameState.score.cpu;
    document.getElementById('inning-display').textContent =
        `${gameState.inning}${gameState.inning === 1 ? 'st' : (gameState.inning === 2 ? 'nd' : (gameState.inning === 3 ? 'rd' : 'th'))} ${gameState.isTop ? 'Top' : 'Bot'}`;

    // Outs
    document.getElementById('out-1').className = `out-indicator ${gameState.outs >= 1 ? 'active' : ''}`;
    document.getElementById('out-2').className = `out-indicator ${gameState.outs >= 2 ? 'active' : ''}`;

    // Runners
    document.getElementById('base-1').className = `base ${gameState.runners[0] ? 'active' : ''}`;
    document.getElementById('base-2').className = `base ${gameState.runners[1] ? 'active' : ''}`;
    document.getElementById('base-3').className = `base ${gameState.runners[2] ? 'active' : ''}`;
}

function draw() {
    // Clear board
    ctx.clearRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);

    // 1. Draw Field Background
    ctx.fillStyle = '#2e7d32';
    ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);

    // 2. Draw Dirt Paths (Diamond)
    ctx.fillStyle = '#795548';
    ctx.beginPath();
    ctx.moveTo(BOARD_WIDTH / 2, BOARD_HEIGHT - 80); // Home
    ctx.lineTo(BOARD_WIDTH - 80, BOARD_HEIGHT / 2 + 50); // 1st
    ctx.lineTo(BOARD_WIDTH / 2, 200); // 2nd
    ctx.lineTo(80, BOARD_HEIGHT / 2 + 50); // 3rd
    ctx.fill();

    // 3. Draw Grass Inner Diamond
    ctx.fillStyle = '#2e7d32';
    ctx.beginPath();
    ctx.moveTo(BOARD_WIDTH / 2, BOARD_HEIGHT - 120);
    ctx.lineTo(BOARD_WIDTH - 120, BOARD_HEIGHT / 2 + 50);
    ctx.lineTo(BOARD_WIDTH / 2, 240);
    ctx.lineTo(120, BOARD_HEIGHT / 2 + 50);
    ctx.fill();

    // 4. Draw Bases
    ctx.fillStyle = 'white';
    const bases = [
        { x: BOARD_WIDTH - 80, y: BOARD_HEIGHT / 2 + 50 }, // 1st
        { x: BOARD_WIDTH / 2, y: 200 }, // 2nd
        { x: 80, y: BOARD_HEIGHT / 2 + 50 } // 3rd
    ];
    bases.forEach(b => ctx.fillRect(b.x - 10, b.y - 10, 20, 20));

    // Home Plate
    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.moveTo(BOARD_WIDTH / 2, BOARD_HEIGHT - 60);
    ctx.lineTo(BOARD_WIDTH / 2 + 10, BOARD_HEIGHT - 70);
    ctx.lineTo(BOARD_WIDTH / 2 + 10, BOARD_HEIGHT - 80);
    ctx.lineTo(BOARD_WIDTH / 2 - 10, BOARD_HEIGHT - 80);
    ctx.lineTo(BOARD_WIDTH / 2 - 10, BOARD_HEIGHT - 70);
    ctx.fill();

    // 5. Draw Pockets
    pockets.forEach(p => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#111'; // Hole
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = p.color;
        ctx.stroke();

        // Label
        ctx.fillStyle = 'white';
        ctx.font = 'bold 14px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.type, p.x, p.y);
    });

    // 6. Draw Ball
    if (ball.active) {
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2);
        ctx.fillStyle = 'white';
        ctx.fill();
        ctx.strokeStyle = '#ccc';
        ctx.stroke();
    }

    // 7. Draw Bat
    ctx.save();
    ctx.translate(bat.x, bat.y);
    if (bat.isSwinging) {
        ctx.rotate(-Math.PI / 3); // Swing
    }
    ctx.fillStyle = '#ffca28';
    // Draw flipper shape
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-10, -50);
    ctx.quadraticCurveTo(0, -60, 10, -50);
    ctx.lineTo(0, 0);
    ctx.fill();
    ctx.restore();
}

function gameLoop() {
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

// Start Game
updateScoreboard();
gameLoop();
