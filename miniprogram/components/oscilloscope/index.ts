import { radioAudioEngine } from '../../engines/audioEngine';

interface Canvas2DNode {
  width: number;
  height: number;
  getContext: (type: '2d') => CanvasRenderingContext2D;
  requestAnimationFrame: (cb: () => void) => number;
  cancelAnimationFrame: (id: number) => void;
}

interface CanvasRenderingContext2D {
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  shadowColor: string;
  shadowBlur: number;
  scale: (x: number, y: number) => void;
  fillRect: (x: number, y: number, w: number, h: number) => void;
  beginPath: () => void;
  moveTo: (x: number, y: number) => void;
  lineTo: (x: number, y: number) => void;
  stroke: () => void;
  save: () => void;
  restore: () => void;
}

function toPct(val: number, min: number, max: number): number {
  if (max <= min) return 50;
  return Math.max(2, Math.min(98, ((val - min) / (max - min)) * 100));
}

Component({
  properties: {
    freqHz: { type: Number, value: 680 },
    snr: { type: Number, value: 0.92 },
    mode: { type: String, value: 'IDLE' },
    poweredOn: { type: Boolean, value: false },
    isJamming: { type: Boolean, value: false },
    difficulty: { type: String, value: 'immersive' },
    freqMinMhz: { type: Number, value: 7.0 },
    freqMaxMhz: { type: Number, value: 7.3 },
    currentFreqMhz: { type: Number, value: 7.15 },
    jammingFreqMhz: { type: Number, value: 7.12 },
    clearFreqMhz: { type: Number, value: 7.24 },
    signalLocked: { type: Boolean, value: true },
  },

  data: {
    snrPct: 92,
    snrLevel: 'good',
    modeLabel: '守听',
    modeCls: 'mode-idle',
    freqMinText: '7.00',
    freqMaxText: '7.30',
    currentFreqText: '7.150',
    jammingFreqText: '7.12',
    clearFreqText: '7.24',
    jamPct: 40,
    clearPct: 80,
    needlePct: 50,
    freqHzRound: 680,
    bars: [
      { h: 8, lit: true },
      { h: 12, lit: true },
      { h: 16, lit: true },
      { h: 20, lit: true },
      { h: 24, lit: true },
    ],
  },

  observers: {
    'freqHz, snr, mode, isJamming, freqMinMhz, freqMaxMhz, currentFreqMhz, jammingFreqMhz, clearFreqMhz':
      function (
        freqHz: number,
        snr: number,
        mode: string,
        _isJamming: boolean,
        freqMinMhz: number,
        freqMaxMhz: number,
        currentFreqMhz: number,
        jammingFreqMhz: number,
        clearFreqMhz: number,
      ) {
        const snrPct = Math.round((snr ?? 0) * 100);
        const snrLevel = snr >= 0.68 ? 'good' : snr >= 0.45 ? 'warn' : 'bad';
        const modeLabel = mode === 'TX' ? '发报' : mode === 'RX' ? '收报' : '守听';
        const modeCls = mode === 'TX' ? 'mode-tx' : mode === 'RX' ? 'mode-rx' : 'mode-idle';
        const thresholds = [0.1, 0.3, 0.5, 0.7, 0.9];
        const bars = thresholds.map((v, i) => ({
          h: 6 + i * 4,
          lit: snr >= v,
        }));
        this.setData({
          freqHzRound: Math.round(freqHz || 680),
          snrPct,
          snrLevel,
          modeLabel,
          modeCls,
          bars,
          freqMinText: (freqMinMhz || 7.0).toFixed(2),
          freqMaxText: (freqMaxMhz || 7.3).toFixed(2),
          currentFreqText: (currentFreqMhz || 7.15).toFixed(3),
          jammingFreqText: (jammingFreqMhz || 7.12).toFixed(2),
          clearFreqText: (clearFreqMhz || 7.24).toFixed(2),
          jamPct: toPct(jammingFreqMhz, freqMinMhz, freqMaxMhz),
          clearPct: toPct(clearFreqMhz, freqMinMhz, freqMaxMhz),
          needlePct: toPct(currentFreqMhz, freqMinMhz, freqMaxMhz),
        });
      },
  },

  lifetimes: {
    ready() {
      this.initCanvas();
    },
    detached() {
      this.stopLoop();
    },
  },

  methods: {
    initCanvas() {
      const query = this.createSelectorQuery();
      query
        .select('#crtCanvas')
        .fields({ node: true, size: true })
        .exec((res) => {
          const item = res && res[0];
          if (!item || !item.node) return;
          const canvas = item.node as Canvas2DNode;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          const winInfo =
            typeof wx.getWindowInfo === 'function'
              ? wx.getWindowInfo()
              : { pixelRatio: 2 };
          const dpr = Math.min(winInfo.pixelRatio || 2, 2);
          const cssW = item.width || 320;
          const cssH = item.height || 92;
          canvas.width = Math.round(cssW * dpr);
          canvas.height = Math.round(cssH * dpr);
          ctx.scale(dpr, dpr);

          const self = this as unknown as {
            _canvas: Canvas2DNode | null;
            _rafId: number;
            _alive: boolean;
          };
          self._canvas = canvas;
          self._alive = true;

          const samples = new Uint8Array(128);
          let frameTick = 0;

          const render = () => {
            if (!self._alive) return;
            frameTick += 1;
            // ~30fps saves battery while remaining smooth on mobile CRT
            if (frameTick % 2 === 0) {
              const isOn = this.properties.poweredOn;
              const liveSnr = this.properties.snr;
              const activeMode = this.properties.mode;
              const isJam = this.properties.isJamming;

              // Background
              ctx.fillStyle = '#302922';
              ctx.fillRect(0, 0, cssW, cssH);

              // Graticule grid
              ctx.strokeStyle = 'rgba(241, 191, 120, 0.12)';
              ctx.lineWidth = 1;
              const cols = 10;
              const rows = 4;
              for (let i = 1; i < cols; i += 1) {
                const x = (cssW / cols) * i;
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, cssH);
                ctx.stroke();
              }
              for (let j = 1; j < rows; j += 1) {
                const y = (cssH / rows) * j;
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(cssW, y);
                ctx.stroke();
              }

              // Center crosshair
              ctx.strokeStyle = 'rgba(241, 191, 120, 0.24)';
              ctx.beginPath();
              ctx.moveTo(0, cssH / 2);
              ctx.lineTo(cssW, cssH / 2);
              ctx.moveTo(cssW / 2, 0);
              ctx.lineTo(cssW / 2, cssH);
              ctx.stroke();

              // Synthetic waveform
              if (isOn) {
                radioAudioEngine.fillSyntheticWaveform(samples);
              } else {
                samples.fill(128);
              }

              ctx.save();
              const isAlert = liveSnr < 0.45 && activeMode !== 'IDLE' && isJam;
              ctx.strokeStyle = !isOn
                ? 'rgba(241, 191, 120, 0.25)'
                : isAlert
                  ? '#ffae71'
                  : '#ffcf83';
              ctx.lineWidth = isOn ? 2 : 1.2;
              ctx.shadowColor = isAlert ? '#ffae71' : '#ffcf83';
              ctx.shadowBlur = isOn ? 6 : 0;

              ctx.beginPath();
              const sliceW = cssW / samples.length;
              const midY = cssH / 2;
              const ampScale = cssH * 0.4;

              for (let i = 0; i < samples.length; i += 1) {
                const v = (samples[i] - 128) / 128;
                const x = i * sliceW;
                const y = midY + v * ampScale;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              }
              ctx.stroke();
              ctx.restore();
            }

            self._rafId = canvas.requestAnimationFrame(render);
          };

          self._rafId = canvas.requestAnimationFrame(render);
        });
    },

    stopLoop() {
      const self = this as unknown as {
        _canvas?: Canvas2DNode | null;
        _rafId?: number;
        _alive?: boolean;
      };
      self._alive = false;
      if (self._canvas && self._rafId) {
        try {
          self._canvas.cancelAnimationFrame(self._rafId);
        } catch {
          // Ignore
        }
      }
      self._canvas = null;
    },
  },
});
