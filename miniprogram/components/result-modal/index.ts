import type { TelemetryPayload } from '../../types/index';

Component({
  properties: {
    open: { type: Boolean, value: false },
    victory: { type: Boolean, value: false },
    failReason: { type: String, value: '' },
    mission: { type: Object, value: null as unknown as Record<string, unknown> },
    hasNextMission: { type: Boolean, value: false },
    diagnosis: { type: Object, value: null as unknown as Record<string, unknown> },
    telemetry: { type: Object, value: null as unknown as Record<string, unknown> },
    unlockedDocs: { type: Array, value: [] },
  },

  data: {
    accuracyPct: 0,
    durationText: '0.0',
    ratioText: '—',
    dotMsText: '—',
    dashMsText: '—',
    extraMetricText: '节奏正常',
  },

  observers: {
    telemetry(t: TelemetryPayload | null) {
      if (!t) return;
      const m = t.missionMetrics || {};
      let extraMetricText = '节奏正常';
      if (m.maxExposure !== undefined) {
        extraMetricText = `峰值暴露 ${Math.round(m.maxExposure)}%`;
      } else if (m.powerOutages !== undefined) {
        extraMetricText = `断电 ${m.powerOutages} 次`;
      } else if (m.avgSnr !== undefined) {
        extraMetricText = `均信噪比 ${Math.round(m.avgSnr * 100)}%`;
      } else if (m.replayCount !== undefined) {
        extraMetricText = `重听 ${m.replayCount} 次`;
      }

      this.setData({
        accuracyPct: Math.round((t.accuracy || 0) * 100),
        durationText: (t.durationSec || 0).toFixed(1),
        ratioText: t.dashToDotRatio > 0 ? `${t.dashToDotRatio.toFixed(2)}:1` : '—',
        dotMsText: t.dotAvgMs > 0 ? `${Math.round(t.dotAvgMs)}ms` : '—',
        dashMsText: t.dashAvgMs > 0 ? `${Math.round(t.dashAvgMs)}ms` : '—',
        extraMetricText,
      });
    },
  },

  methods: {
    onClose() {
      this.triggerEvent('close');
    },
    onRetry() {
      this.triggerEvent('retry');
    },
    onNextMission() {
      this.triggerEvent('nextmission');
    },
    onAskHistorian() {
      this.triggerEvent('askhistorian');
    },
    onLaunchDrill(e: WechatMiniprogram.TouchEvent) {
      const word = e.currentTarget.dataset.word as string;
      if (word) this.triggerEvent('launchdrill', { word });
    },
    onOpenDoc(e: WechatMiniprogram.TouchEvent) {
      const docId = e.currentTarget.dataset.docid as string;
      if (docId) this.triggerEvent('opendoc', { docId });
    },
    noop() {
      // Stop tap propagation
    },
  },
});
