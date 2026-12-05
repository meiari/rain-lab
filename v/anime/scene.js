import { CanvasScene, randomRange, pick } from "../../core/scene.js";

const ANGLE = 0.22;
const SKY = "#4a6fa5";
const SKY_LOW = "#7fa5c9";
const CLOUD = "#37527d";
const GROUND = "#2a3f63";
const INK = "#1c2c47";
const RAIN_COLORS = ["#eaf6ff", "#cfe6fb", "#ffffff"];

// Cel-animation look: everything is flat, hard-edged, and stepped at 12fps.
export class Scene extends CanvasScene {
  constructor(canvas) {
    super(canvas, { frameRate: 12 });
    this.strokes = [];
    this.speedLines = [];
    this.splashes = [];
    this.clouds = [];
  }

  onResize() {
    const area = this.width * this.height;
    this.strokes = Array.from({ length: Math.round(area * 0.00024) }, () => this._spawn(true));
    this.speedLines = Array.from({ length: Math.round(area * 0.000012) + 3 }, () =>
      this._spawnSpeedLine(true)
    );
    this.splashes = [];
    this.clouds = Array.from({ length: 4 }, (_, i) => ({
      x: (i / 4) * this.width + randomRange(-40, 40),
      y: randomRange(0.05, 0.3) * this.height,
      w: randomRange(0.3, 0.6) * this.width,
      h: randomRange(0.05, 0.1) * this.height,
    }));
  }

  _spawn(anywhere = false) {
    const near = Math.random() < 0.35;
    return {
      x: Math.random() * (this.width + 300) - 150,
      y: anywhere ? Math.random() * this.height : randomRange(-120, -20),
      length: near ? randomRange(46, 90) : randomRange(22, 46),
      width: near ? randomRange(2.5, 4) : randomRange(1.2, 2.2),
      speed: near ? randomRange(1500, 2000) : randomRange(900, 1300),
      color: pick(RAIN_COLORS),
      near,
    };
  }

  _spawnSpeedLine(anywhere = false) {
    return {
      x: Math.random() * (this.width + 400) - 200,
      y: anywhere ? Math.random() * this.height : -this.height * 0.5,
      length: randomRange(0.45, 0.9) * this.height,
      width: randomRange(1.5, 3),
      speed: randomRange(2400, 3400),
    };
  }

  update(dt) {
    const groundY = this.height * 0.88;
    const dx = Math.sin(ANGLE);
    const dy = Math.cos(ANGLE);

    for (const stroke of this.strokes) {
      stroke.x += dx * stroke.speed * dt;
      stroke.y += dy * stroke.speed * dt;
      if (stroke.y - stroke.length > groundY) {
        if (Math.random() < (stroke.near ? 0.6 : 0.12)) {
          this.splashes.push({
            x: stroke.x,
            y: groundY + randomRange(0, this.height * 0.1),
            frame: 0,
            scale: stroke.near ? randomRange(1.1, 1.8) : randomRange(0.6, 1),
          });
        }
        Object.assign(stroke, this._spawn());
      }
      if (stroke.x > this.width + 150) stroke.x = -150;
    }

    for (const line of this.speedLines) {
      line.y += line.speed * dt;
      line.x += dx * line.speed * dt;
      if (line.y - line.length > this.height) Object.assign(line, this._spawnSpeedLine());
    }

    // Splashes animate on threes, like a hand-drawn effect sheet.
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      this.splashes[i].frame += 1;
      if (this.splashes[i].frame > 3) this.splashes.splice(i, 1);
    }
  }

  draw(ctx) {
    const { width, height } = this;
    const groundY = height * 0.88;

    ctx.fillStyle = SKY;
    ctx.fillRect(0, 0, width, height * 0.55);
    ctx.fillStyle = SKY_LOW;
    ctx.fillRect(0, height * 0.55, width, groundY - height * 0.55);

    ctx.fillStyle = CLOUD;
    for (const cloud of this.clouds) {
      roundedBlob(ctx, cloud.x, cloud.y, cloud.w, cloud.h);
    }

    ctx.fillStyle = GROUND;
    ctx.fillRect(0, groundY, width, height - groundY);
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fillRect(0, groundY, width, 3);

    const dx = Math.sin(ANGLE);
    const dy = Math.cos(ANGLE);

    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = "#ffffff";
    ctx.lineCap = "butt";
    for (const line of this.speedLines) {
      ctx.lineWidth = line.width;
      ctx.beginPath();
      ctx.moveTo(line.x, line.y);
      ctx.lineTo(line.x - dx * line.length, line.y - line.length);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (const stroke of this.strokes) {
      const tailX = stroke.x - dx * stroke.length;
      const tailY = stroke.y - dy * stroke.length;
      // Foreground drops get a cel outline: dark line first, fill on top.
      if (stroke.near) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = stroke.width + 2.5;
        ctx.beginPath();
        ctx.moveTo(stroke.x, stroke.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
      }
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.beginPath();
      ctx.moveTo(stroke.x, stroke.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();
    }

    ctx.strokeStyle = "#ffffff";
    ctx.lineCap = "round";
    for (const splash of this.splashes) {
      drawSplash(ctx, splash);
    }
  }
}

function roundedBlob(ctx, x, y, w, h) {
  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 + r, y - r);
  ctx.lineTo(x + w / 2 - r, y - r);
  ctx.arc(x + w / 2 - r, y, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(x - w / 2 + r, y + r);
  ctx.arc(x - w / 2 + r, y, r, Math.PI / 2, -Math.PI / 2);
  ctx.fill();
}

const SPLASH_FRAMES = [
  { spread: 5, rise: 9, width: 3 },
  { spread: 11, rise: 15, width: 2.4 },
  { spread: 17, rise: 11, width: 1.6 },
  { spread: 23, rise: 5, width: 1 },
];

const SPLASH_TICKS = [-1, -0.45, 0.45, 1];

// A crown of ticks flicking up and outward — three drawn frames, no tweening.
function drawSplash(ctx, splash) {
  const frame = SPLASH_FRAMES[splash.frame];
  if (!frame) return;
  const scale = splash.scale;
  ctx.lineWidth = frame.width * scale;

  for (const dir of SPLASH_TICKS) {
    const baseX = splash.x + dir * frame.spread * 0.3 * scale;
    ctx.beginPath();
    ctx.moveTo(baseX, splash.y);
    ctx.lineTo(
      baseX + dir * frame.spread * scale,
      splash.y - frame.rise * scale * (1 - Math.abs(dir) * 0.4)
    );
    ctx.stroke();
  }
}
