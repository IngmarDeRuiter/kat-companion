// Bol wol: een eigen klein venster met eigen natuurkunde (vallen, rollen, stuiteren, gooien).
// Posities zijn schermcoördinaten (DIP), net als bij de kat. Het hoofdproces geeft de stand door aan de kat.
(async () => {
  const R = 16;             // straal van de bol op het scherm
  const GRAVITY = 2200;     // zelfde als de kat
  const THREAD = '#b3262b';
  const api = window.yarnApi;
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');

  const init = await api.getInit();
  let screens = init;
  const W = init.winW, H = init.winH;
  canvas.width = W;
  canvas.height = H;
  const img = new Image();
  await new Promise((res) => { img.onload = res; img.onerror = res; img.src = '../sprites/yarn.png'; });

  const primary = () => screens.displays.find((d) => d.id === screens.primaryId) || screens.displays[0];
  const floorAt = (x, y) => floorOf(displayAt(screens.displays, x, y)) - 1;

  function home(x) {
    const p = primary();
    const onScreen = x !== null && screens.displays.some((d) => inX(d, x));
    return onScreen ? x : p.bounds.x + p.bounds.width / 2;
  }

  // x, y = midden van de bol
  const ball = { x: home(init.x), y: 0, vx: 0, vy: 0, angle: 0, onFloor: false, held: false, dir: -1 };
  ball.y = floorAt(ball.x, primary().bounds.y) - R;

  let press = null;   // { sx, sy } waar de muis omlaag ging
  let cursor = null, prevCursor = null, cursorPending = 0;
  let over = false;
  let winPos = { x: NaN, y: NaN };
  let lastState = 0, wasRest = false;

  function setOver(o) {
    if (o === over) return;
    over = o;
    api.setIgnore(!o);
    document.body.classList.toggle('hover', o);
  }

  // Muis zelf opvragen, net als de kat: Windows stuurt bewegingen niet door naar een doorklikbaar venster.
  function pollCursor() {
    if (cursorPending && performance.now() - cursorPending < 1000) return;
    const id = cursorPending = performance.now();
    api.getCursor().then((p) => {
      if (id !== cursorPending) return;
      cursorPending = 0;
      prevCursor = cursor;
      cursor = { x: p.x, y: p.y, t: performance.now() };
      if (!press) { setOver(Math.hypot(cursor.x - ball.x, cursor.y - ball.y) < R + 4); return; }
      if (!ball.held && Math.hypot(cursor.x - press.sx, cursor.y - press.sy) > 4) {
        ball.held = true;
        document.body.classList.add('grab');
      }
      if (ball.held) {
        if (prevCursor) {
          const dt = Math.max(8, cursor.t - prevCursor.t) / 1000;
          ball.vx = ball.vx * 0.5 + ((cursor.x - prevCursor.x) / dt) * 0.5;
          ball.vy = ball.vy * 0.5 + ((cursor.y - prevCursor.y) / dt) * 0.5;
        }
        ball.x = cursor.x;
        ball.y = cursor.y;
      }
    });
  }

  window.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !cursor) return;
    press = { sx: cursor.x, sy: cursor.y };
    ball.vx = 0; ball.vy = 0;
  });

  window.addEventListener('mouseup', () => {
    if (!press) return;
    if (ball.held) {
      ball.vx = Math.max(-1200, Math.min(1200, ball.vx));
      ball.vy = Math.max(-1200, Math.min(1200, ball.vy));
    } else if (cursor) {
      // Klikken = een duwtje, weg van de muis.
      ball.vx = (ball.x >= cursor.x ? 1 : -1) * 320;
      ball.vy = -220;
    }
    ball.held = false;
    press = null;
    document.body.classList.remove('grab');
  });

  api.onKick((vx, vy) => {
    if (ball.held) return;
    ball.vx = vx;
    ball.vy = vy;
    ball.onFloor = false;
  });

  api.onDisplays((info) => {
    if (!info.displays.length) return;
    screens = info;
    if (!screens.displays.some((d) => inX(d, ball.x))) { ball.x = home(null); ball.y = primary().bounds.y + 100; }
    ball.onFloor = false;
  });

  function physics(dt) {
    if (ball.held) { ball.angle += ball.vx * dt / R; return; }
    ball.vy += GRAVITY * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    // Tegen de buitenranden van alle schermen stuiteren.
    const left = Math.min(...screens.displays.map((d) => d.bounds.x));
    const right = Math.max(...screens.displays.map((d) => d.bounds.x + d.bounds.width));
    if (ball.x < left + R) { ball.x = left + R; ball.vx = Math.abs(ball.vx) * 0.7; }
    if (ball.x > right - R) { ball.x = right - R; ball.vx = -Math.abs(ball.vx) * 0.7; }
    const floor = floorAt(ball.x, ball.y);
    ball.onFloor = ball.y + R >= floor;
    if (ball.onFloor) {
      ball.y = floor - R;
      ball.vy = ball.vy > 250 ? -ball.vy * 0.35 : 0; // stuiteren, steeds minder
      ball.vx *= Math.max(0, 1 - 1.4 * dt);         // uitrollen
      if (Math.abs(ball.vx) < 6) ball.vx = 0;
    }
    if (ball.vx) ball.dir = Math.sign(ball.vx);
    ball.angle += ball.vx * dt / R;
  }

  // Het losse draadje ligt achter de bol op de vloer; hoe harder hij rolt, hoe langer het lijkt.
  // shortcut: het draadje past binnen het kleine venster en blijft dus kort; voor een lang spoor over de taakbalk is een breder venster nodig.
  function drawThread(bx, by, t) {
    if (ball.held || !ball.onFloor) return;
    const back = -ball.dir;
    const len = 16 + Math.min(40, Math.abs(ball.vx) / 12);
    const floorY = by + R;
    const wiggle = ball.vx ? Math.sin(t * 14) * 3 : 0;
    ctx.strokeStyle = THREAD;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx + back * R * 0.6, by + R * 0.7);
    ctx.quadraticCurveTo(bx + back * (R + len * 0.45), floorY - 6 + wiggle, bx + back * (R + len), floorY - 1);
    ctx.stroke();
  }

  let prev = performance.now();
  function frame(now) {
    requestAnimationFrame(frame); // bovenaan: een fout in één frame mag de bol niet stilzetten
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    physics(dt);

    // Venster: bol midden-onder, met ruimte voor het draadje aan beide kanten.
    const wx = Math.round(ball.x - W / 2);
    const wy = Math.round(ball.y + R + 3 - H);
    if (wx !== winPos.x || wy !== winPos.y) { winPos = { x: wx, y: wy }; api.move(wx, wy); }

    const bx = ball.x - wx, by = ball.y - wy;
    ctx.clearRect(0, 0, W, H);
    drawThread(bx, by, now / 1000);
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ball.angle);
    ctx.drawImage(img, -R, -R, 2 * R, 2 * R);
    ctx.restore();

    // Stand naar de kat (via het hoofdproces): vaak als hij beweegt, anders af en toe.
    const rest = ball.onFloor && !ball.held && ball.vx === 0;
    if (now - lastState > (rest ? 1000 : 50) || rest !== wasRest) {
      lastState = now;
      wasRest = rest;
      api.state({ x: ball.x, y: ball.y + R, vx: ball.vx, onFloor: ball.onFloor, held: ball.held, rest });
    }

    pollCursor();
  }
  requestAnimationFrame(frame);
})();
