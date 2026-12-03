(function attachFace(globalScope) {
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  class LooiFace {
    constructor(canvas, onPoke) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.onPoke = onPoke;

      this.mood = 'idle';
      this.moodUntil = 0;

      // Current interpolated eye state
      this.gazeX = 0;
      this.gazeY = 0;
      this.targetGazeX = 0;
      this.targetGazeY = 0;

      this.openness = 1;
      this.targetOpenness = 1;
      this.eyeScale = 1;
      this.targetEyeScale = 1;
      this.tilt = 0;
      this.targetTilt = 0;
      this.happyCurve = 0;
      this.targetHappyCurve = 0;

      this.blinkProgress = 0;
      this.nextBlinkAt = performance.now() + 2200;
      this.nextWanderAt = performance.now() + 1800;
      this.pointerActive = false;

      this.resize();
      window.addEventListener('resize', () => this.resize());
      this.bindPointerEvents();
      this.loop = this.loop.bind(this);
      requestAnimationFrame(this.loop);
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = this.canvas.clientWidth || window.innerWidth;
      this.height = this.canvas.clientHeight || window.innerHeight;
      this.canvas.width = Math.floor(this.width * dpr);
      this.canvas.height = Math.floor(this.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    setMood(mood, durationMs = 0) {
      this.mood = mood || 'idle';
      this.moodUntil = durationMs > 0 ? performance.now() + durationMs : 0;
    }

    bindPointerEvents() {
      const updatePointerGaze = (clientX, clientY) => {
        const nx = ((clientX / this.width) - 0.5) * 2;
        const ny = ((clientY / this.height) - 0.5) * 2;
        this.targetGazeX = Math.max(-1, Math.min(1, nx));
        this.targetGazeY = Math.max(-1, Math.min(1, ny));
      };

      this.canvas.addEventListener('pointerdown', (e) => {
        this.pointerActive = true;
        updatePointerGaze(e.clientX, e.clientY);
        this.setMood('happy', 1800);
        if (typeof this.onPoke === 'function') {
          this.onPoke();
        }
      });

      this.canvas.addEventListener('pointermove', (e) => {
        if (this.pointerActive) {
          updatePointerGaze(e.clientX, e.clientY);
        }
      });

      const release = () => {
        this.pointerActive = false;
      };
      this.canvas.addEventListener('pointerup', release);
      this.canvas.addEventListener('pointercancel', release);
    }

    updateTargets(now) {
      if (this.moodUntil > 0 && now > this.moodUntil) {
        this.mood = 'idle';
        this.moodUntil = 0;
      }

      // Natural blinking
      if (now >= this.nextBlinkAt && this.mood !== 'happy') {
        this.blinkProgress = 1;
        this.nextBlinkAt = now + 2400 + Math.random() * 3600;
      }
      this.blinkProgress = Math.max(0, this.blinkProgress - 0.14);

      // Gentle autonomous gaze in idle
      if (!this.pointerActive && now >= this.nextWanderAt) {
        if (this.mood === 'idle') {
          this.targetGazeX = (Math.random() - 0.5) * 0.85;
          this.targetGazeY = (Math.random() - 0.5) * 0.45;
        }
        this.nextWanderAt = now + 1400 + Math.random() * 2400;
      }

      // Mood targets
      this.targetOpenness = 1;
      this.targetEyeScale = 1;
      this.targetTilt = 0;
      this.targetHappyCurve = 0;

      switch (this.mood) {
        case 'listening':
          this.targetEyeScale = 1.1;
          this.targetGazeX = 0;
          this.targetGazeY = 0;
          break;
        case 'thinking':
          this.targetGazeX = 0.55;
          this.targetGazeY = -0.55;
          this.targetOpenness = 0.82;
          break;
        case 'speaking':
          this.targetEyeScale = 1.04 + Math.sin(now * 0.018) * 0.04;
          break;
        case 'happy':
          this.targetHappyCurve = 1;
          this.targetOpenness = 0.45;
          break;
        case 'surprised':
          this.targetEyeScale = 1.24;
          this.targetOpenness = 1.12;
          break;
        case 'curious':
          this.targetTilt = 0.14;
          this.targetGazeX = 0.35;
          break;
        case 'sleepy':
          this.targetOpenness = 0.28;
          this.targetGazeY = 0.35;
          break;
        default:
          break;
      }

      // Smooth interpolation
      this.gazeX = lerp(this.gazeX, this.targetGazeX, 0.12);
      this.gazeY = lerp(this.gazeY, this.targetGazeY, 0.12);
      this.openness = lerp(this.openness, this.targetOpenness, 0.14);
      this.eyeScale = lerp(this.eyeScale, this.targetEyeScale, 0.14);
      this.tilt = lerp(this.tilt, this.targetTilt, 0.12);
      this.happyCurve = lerp(this.happyCurve, this.targetHappyCurve, 0.16);
    }

    drawEye(cx, cy, baseW, baseH, isRight) {
      const ctx = this.ctx;
      const blinkFactor = Math.sin(this.blinkProgress * Math.PI);
      const effectiveOpen = Math.max(0.06, this.openness * (1 - blinkFactor * 0.92));

      const scaleBoost = isRight && this.mood === 'curious' ? 1.12 : 1;
      const w = baseW * this.eyeScale * scaleBoost;
      const h = baseH * this.eyeScale * effectiveOpen * scaleBoost;

      const offsetX = this.gazeX * (baseW * 0.32);
      const offsetY = this.gazeY * (baseH * 0.24);

      ctx.save();
      ctx.translate(cx + offsetX, cy + offsetY);
      ctx.rotate(isRight ? this.tilt : -this.tilt * 0.4);

      const primaryColor = this.mood === 'listening' ? '#38bdf8' : '#22d3ee';
      ctx.shadowColor = primaryColor;
      ctx.shadowBlur = 28;
      ctx.fillStyle = primaryColor;

      if (this.happyCurve > 0.55) {
        // Happy ^ ^ arc eyes
        ctx.beginPath();
        ctx.lineWidth = Math.max(12, baseW * 0.16);
        ctx.lineCap = 'round';
        ctx.strokeStyle = primaryColor;
        ctx.arc(0, baseH * 0.15, w * 0.46, Math.PI * 1.12, Math.PI * 1.88, false);
        ctx.stroke();
      } else {
        const radius = Math.min(w, h) * 0.42;
        ctx.beginPath();
        ctx.roundRect(-w / 2, -h / 2, w, h, radius);
        ctx.fill();

        // Subtle inner highlight for depth
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
        ctx.beginPath();
        ctx.arc(-w * 0.18, -h * 0.22, Math.max(4, w * 0.08), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    loop(now) {
      this.updateTargets(now);

      const ctx = this.ctx;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, this.width, this.height);

      const minDim = Math.min(this.width, this.height);
      const eyeW = Math.max(76, minDim * 0.24);
      const eyeH = Math.max(96, minDim * 0.34);
      const spacing = Math.max(eyeW * 1.55, this.width * 0.26);
      const centerY = this.height * 0.46;

      this.drawEye(this.width / 2 - spacing / 2, centerY, eyeW, eyeH, false);
      this.drawEye(this.width / 2 + spacing / 2, centerY, eyeW, eyeH, true);

      requestAnimationFrame(this.loop);
    }
  }

  globalScope.LooiFace = LooiFace;
})(window);
