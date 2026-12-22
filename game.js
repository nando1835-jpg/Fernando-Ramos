const COLS = 10;
const ROWS = 20;
const SIZE = 32;

const SHAPES = {
  I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
  J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
  L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
  O: [[1, 1], [1, 1]],
  S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
  T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
  Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
};

const COLORS = {
  I: '#4cc9f0',
  J: '#4361ee',
  L: '#f77f00',
  O: '#ffd166',
  S: '#06d6a0',
  T: '#b388eb',
  Z: '#ef476f',
};

const ITEMS = [
  { id: 'meditacao', icon: '🧘', name: 'Meditação' },
  { id: 'diario', icon: '📓', name: 'Diário' },
  { id: 'apoio', icon: '🤝', name: 'Apoio' },
];

const LINE_SCORES = { 1: 100, 2: 300, 3: 500, 4: 800 };
const LINE_ENERGY = { 1: 10, 2: 22, 3: 35, 4: 50 };
const ENERGY_DRAIN_MS = 3000;
const ENERGY_DRAIN_PIECE = 3;
const STABLE_THRESHOLD = 50;

const el = (id) => document.getElementById(id);
const boardCanvas = el('board');
boardCanvas.width = COLS * SIZE;
boardCanvas.height = ROWS * SIZE;
const ctx = boardCanvas.getContext('2d');
const nextCanvases = [el('next0'), el('next1'), el('next2')];
const nextLabels = [el('next-label0'), el('next-label1'), el('next-label2')];
const holdCanvas = el('hold');
const scoreEl = el('score');
const linesEl = el('lines');
const levelEl = el('level');
const energyFill = el('energy-fill');
const energyText = el('energy-text');
const mentalStateEl = el('mental-state');
const slowmoNote = el('slowmo-note');
const messageEl = el('message');
const overlay = el('overlay');
const overlayTitle = el('overlay-title');
const overlayText = el('overlay-text');
const ghostBtn = el('ghost-btn');

let board;
let current;
let queue;
let bag;
let held;
let canHold;
let score;
let lines;
let level;
let energy;
let piecesSinceItem;
let itemsUntilNext;
let slowmoUntil;
let nextFlowAt;
let wasStruggling;
let ghostOn;
let paused;
let over;
let lastTime;
let dropCounter;
let energyCounter;
let messageTimer;

function isStruggling() {
  return energy < STABLE_THRESHOLD;
}

function slowmoActive() {
  return performance.now() < slowmoUntil;
}

function nextFromBag() {
  if (bag.length === 0) {
    bag = Object.keys(SHAPES);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }
  return bag.pop();
}

function makePiece(type) {
  piecesSinceItem++;
  let item = null;
  if (piecesSinceItem >= itemsUntilNext) {
    item = ITEMS[Math.floor(Math.random() * ITEMS.length)];
    piecesSinceItem = 0;
    itemsUntilNext = (isStruggling() ? 7 : 12) + Math.floor(Math.random() * 3);
  }
  return { type, item };
}

function collide(piece, matrix, x, y) {
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (!matrix[r][c]) continue;
      const nx = x + c;
      const ny = y + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function setCurrent(piece) {
  const shape = SHAPES[piece.type];
  current = {
    type: piece.type,
    item: piece.item,
    matrix: shape.map((row) => row.slice()),
    x: Math.floor((COLS - shape[0].length) / 2),
    y: piece.type === 'O' ? 0 : -1,
  };
  if (collide(current, current.matrix, current.x, current.y)) {
    endGame('topo');
  }
}

function spawnPiece() {
  setCurrent(queue.shift());
  while (queue.length < 3) queue.push(makePiece(nextFromBag()));
  canHold = true;
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every((cell) => cell)) {
      board.splice(r, 1);
      board.unshift(Array(COLS).fill(null));
      cleared++;
      r++;
    }
  }
  return cleared;
}

function applyItem(item) {
  if (item.id === 'meditacao') {
    slowmoUntil = performance.now() + 15000;
    showMessage('🧘 Meditação: o tempo abranda durante 15s.');
  } else if (item.id === 'diario') {
    energy = Math.min(100, energy + 30);
    showMessage('📓 Diário: +30 de energia.');
  } else if (item.id === 'apoio') {
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r].some((cell) => cell)) {
        board.splice(r, 1);
        board.unshift(Array(COLS).fill(null));
        break;
      }
    }
    showMessage('🤝 Apoio: a linha mais baixa foi limpa.');
  }
}

function lockPiece() {
  const m = current.matrix;
  for (let r = 0; r < m.length; r++) {
    for (let c = 0; c < m[r].length; c++) {
      if (!m[r][c]) continue;
      const ny = current.y + r;
      if (ny < 0) {
        endGame('topo');
        return;
      }
      board[ny][current.x + c] = current.type;
    }
  }
  if (current.item) applyItem(current.item);
  const cleared = clearLines();
  if (cleared > 0) {
    score += LINE_SCORES[cleared] * level;
    lines += cleared;
    level = Math.floor(lines / 10) + 1;
    let gain = LINE_ENERGY[cleared];
    if (isStruggling()) gain *= 2;
    energy = Math.min(100, energy + gain);
  } else {
    energy = Math.max(0, energy - ENERGY_DRAIN_PIECE);
    if (energy === 0) {
      endGame('epuitamento');
      return;
    }
  }
  spawnPiece();
}

function getDropInterval() {
  const base = Math.max(100, 800 - (level - 1) * 70);
  return slowmoActive() ? base * 2 : base;
}

function update(delta) {
  if (paused || over) return;
  energyCounter += delta;
  if (energyCounter >= ENERGY_DRAIN_MS) {
    energyCounter -= ENERGY_DRAIN_MS;
    energy = Math.max(0, energy - 1);
    if (energy === 0) {
      endGame('epuitamento');
      return;
    }
  }
  dropCounter += delta;
  if (dropCounter >= getDropInterval()) {
    dropCounter = 0;
    if (!collide(current, current.matrix, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  if (!isStruggling() && lines >= nextFlowAt) {
    nextFlowAt += 10;
    slowmoUntil = performance.now() + 20000;
    showMessage('✨ Fluxo de claridade: o tempo abranda durante 20s!');
  }
}

function move(dir) {
  if (paused || over) return;
  if (!collide(current, current.matrix, current.x + dir, current.y)) {
    current.x += dir;
  }
}

function rotate() {
  if (paused || over) return;
  const m = current.matrix;
  const rotated = m[0].map((_, c) => m.map((row) => row[c]).reverse());
  for (const offset of [0, -1, 1, -2, 2]) {
    if (!collide(current, rotated, current.x + offset, current.y)) {
      current.matrix = rotated;
      current.x += offset;
      return;
    }
  }
}

function softDrop() {
  if (paused || over) return;
  if (!collide(current, current.matrix, current.x, current.y + 1)) {
    current.y++;
    score += 1;
  } else {
    lockPiece();
  }
}

function hardDrop() {
  if (paused || over) return;
  let dist = 0;
  while (!collide(current, current.matrix, current.x, current.y + 1)) {
    current.y++;
    dist++;
  }
  score += dist * 2;
  lockPiece();
}

function holdPiece() {
  if (paused || over || !canHold) return;
  const prev = { type: current.type, item: current.item };
  if (held) {
    const h = held;
    held = prev;
    setCurrent(h);
  } else {
    held = prev;
    while (queue.length < 3) queue.push(makePiece(nextFromBag()));
    setCurrent(queue.shift());
    queue.push(makePiece(nextFromBag()));
  }
  canHold = false;
}

function toggleGhost() {
  ghostOn = !ghostOn;
  ghostBtn.textContent = ghostOn ? 'Sombra: ligada (G)' : 'Sombra: desligada (G)';
  ghostBtn.setAttribute('aria-pressed', String(ghostOn));
}

function togglePause() {
  if (over) return;
  paused = !paused;
  if (paused) {
    overlayTitle.textContent = 'Pausa';
    overlayText.textContent = 'Prime P ou o botão Pausa para continuar.';
    overlay.hidden = false;
  } else {
    overlay.hidden = true;
  }
}

function endGame(reason) {
  over = true;
  const reasons = {
    topo: 'Chegaste ao topo do tabuleiro.',
    epuitamento: 'Ficaste sem energia — esgotamento.',
  };
  overlayTitle.textContent = 'Fim de jogo';
  overlayText.textContent = `${reasons[reason] || ''} Pontuação: ${score} · Linhas: ${lines}`;
  overlay.hidden = false;
}

function showMessage(text) {
  messageEl.textContent = text;
  messageEl.classList.add('show');
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => messageEl.classList.remove('show'), 4500);
}

function updateUI() {
  scoreEl.textContent = score;
  linesEl.textContent = lines;
  levelEl.textContent = level;
  energyText.textContent = energy;
  energyFill.style.width = `${energy}%`;
  energyFill.className = energy > 50 ? '' : energy > 25 ? 'mid' : 'low';
  const struggling = isStruggling();
  mentalStateEl.textContent = struggling ? '🌧️ Dia difícil' : '☀️ Estável';
  mentalStateEl.classList.toggle('dificil', struggling);
  document.body.classList.toggle('mood-dificil', struggling);
  slowmoNote.hidden = !slowmoActive();
  if (struggling !== wasStruggling) {
    wasStruggling = struggling;
    showMessage(struggling
      ? '🌧️ Dia difícil: itens mais frequentes e recuperação de energia dobrada.'
      : '☀️ Dia estável: a cada 10 linhas ativas o bónus Fluxo de claridade.');
  }
}

function paintCell(c, px, py, size, color, ghost) {
  if (ghost) {
    c.globalAlpha = 0.6;
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.strokeRect(px + 2, py + 2, size - 4, size - 4);
    c.globalAlpha = 1;
  } else {
    c.fillStyle = color;
    c.fillRect(px + 1, py + 1, size - 2, size - 2);
    c.fillStyle = 'rgba(255, 255, 255, 0.25)';
    c.fillRect(px + 1, py + 1, size - 2, 4);
  }
}

function paintMatrix(c, matrix, x, y, cellSize, color, ghost) {
  for (let r = 0; r < matrix.length; r++) {
    for (let col = 0; col < matrix[r].length; col++) {
      if (!matrix[r][col]) continue;
      const py = y + r;
      if (py < 0) continue;
      paintCell(c, (x + col) * cellSize, py * cellSize, cellSize, color, ghost);
    }
  }
}

function drawBoard() {
  ctx.clearRect(0, 0, boardCanvas.width, boardCanvas.height);
  ctx.fillStyle = '#14121f';
  ctx.fillRect(0, 0, boardCanvas.width, boardCanvas.height);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  for (let x = 1; x < COLS; x++) {
    ctx.beginPath();
    ctx.moveTo(x * SIZE, 0);
    ctx.lineTo(x * SIZE, boardCanvas.height);
    ctx.stroke();
  }
  for (let y = 1; y < ROWS; y++) {
    ctx.beginPath();
    ctx.moveTo(0, y * SIZE);
    ctx.lineTo(boardCanvas.width, y * SIZE);
    ctx.stroke();
  }
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (board[r][c]) paintCell(ctx, c * SIZE, r * SIZE, SIZE, COLORS[board[r][c]], false);
    }
  }
  if (current) {
    if (ghostOn) {
      let gy = current.y;
      while (!collide(current, current.matrix, current.x, gy + 1)) gy++;
      paintMatrix(ctx, current.matrix, current.x, gy, SIZE, COLORS[current.type], true);
    }
    paintMatrix(ctx, current.matrix, current.x, current.y, SIZE, COLORS[current.type], false);
    if (current.item) {
      ctx.font = '18px serif';
      ctx.fillStyle = '#ffd166';
      ctx.fillText(current.item.icon, current.x * SIZE, Math.max(20, current.y * SIZE));
    }
  }
}

function drawPiecePreview(canvas, piece) {
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, canvas.width, canvas.height);
  if (!piece) return;
  const cell = 24;
  const matrix = SHAPES[piece.type];
  let minR = matrix.length;
  let maxR = 0;
  let minC = matrix[0].length;
  let maxC = 0;
  for (let r = 0; r < matrix.length; r++) {
    for (let col = 0; col < matrix[r].length; col++) {
      if (!matrix[r][col]) continue;
      minR = Math.min(minR, r);
      maxR = Math.max(maxR, r);
      minC = Math.min(minC, col);
      maxC = Math.max(maxC, col);
    }
  }
  const w = (maxC - minC + 1) * cell;
  const h = (maxR - minR + 1) * cell;
  const ox = Math.floor((canvas.width - w) / 2 / cell) - minC;
  const oy = Math.floor((canvas.height - h) / 2 / cell) - minR;
  paintMatrix(c, matrix, ox, oy, cell, COLORS[piece.type], false);
}

function drawNext() {
  for (let i = 0; i < 3; i++) {
    const piece = queue[i];
    drawPiecePreview(nextCanvases[i], piece);
    nextLabels[i].textContent = piece && piece.item ? `${piece.item.icon} ${piece.item.name}` : '';
  }
}

function drawHold() {
  drawPiecePreview(holdCanvas, held);
}

function drawAll() {
  drawBoard();
  drawNext();
  drawHold();
}

function resetGame() {
  board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  bag = [];
  queue = [];
  held = null;
  canHold = true;
  score = 0;
  lines = 0;
  level = 1;
  energy = 70;
  piecesSinceItem = 0;
  itemsUntilNext = 10;
  slowmoUntil = 0;
  nextFlowAt = 10;
  wasStruggling = false;
  paused = false;
  over = false;
  dropCounter = 0;
  energyCounter = 0;
  overlay.hidden = true;
  while (queue.length < 3) queue.push(makePiece(nextFromBag()));
  spawnPiece();
  updateUI();
  drawAll();
}

function loop(time) {
  const delta = Math.min(time - lastTime, 100);
  lastTime = time;
  if (!paused && !over) update(delta);
  drawAll();
  updateUI();
  requestAnimationFrame(loop);
}

document.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowleft', 'arrowright', 'arrowdown', 'arrowup', ' '].includes(k)) e.preventDefault();
  if (over) {
    if (k === 'enter') resetGame();
    return;
  }
  if (k === 'p' || k === 'escape') {
    togglePause();
    return;
  }
  if (paused) return;
  if (k === 'arrowleft' || k === 'a') move(-1);
  else if (k === 'arrowright' || k === 'd') move(1);
  else if (k === 'arrowdown' || k === 's') softDrop();
  else if (k === 'arrowup' || k === 'w') rotate();
  else if (k === ' ') hardDrop();
  else if (k === 'c' || k === 'shift') holdPiece();
  else if (k === 'g') toggleGhost();
});

el('hold-btn').addEventListener('click', holdPiece);
ghostBtn.addEventListener('click', toggleGhost);
el('pause-btn').addEventListener('click', togglePause);
el('restart-btn').addEventListener('click', resetGame);
el('overlay-restart').addEventListener('click', resetGame);

ghostOn = true;
lastTime = performance.now();
resetGame();
requestAnimationFrame(loop);
