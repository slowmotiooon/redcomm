import {
  parseChatSegments,
  streamHistorianChat,
  type StreamCancelHandle,
} from '../../services/api';
import type {
  ChatMessage,
  DiagnoseResponse,
  HistoricalDoc,
  MissionConfig,
  TelemetryPayload,
} from '../../types/index';

const DEFAULT_SUGGESTIONS: string[] = [
  '龙冈“半部电台”是如何缴获的？',
  '延安新华广播电台的呼号是什么？',
  '李白烈士在上海面临哪些危险？',
  '中文汉字是如何用摩斯电码发报的？',
];

const MISSION_SUGGESTIONS: Record<string, string[]> = {
  mission_01_longgang: [
    '龙冈“半部电台”是如何缴获的？',
    '王诤、刘寅是如何加入红军无线电队的？',
    '红军无线电训练班是在什么条件下创办的？',
  ],
  mission_02_longmarch: [
    '长征途中红军电台如何解决电池没电问题？',
    '“红军千里眼”军委二局发挥了什么作用？',
    '“豪密”密码是谁主持编制的？',
  ],
  mission_03_yanan: [
    '延安新华广播电台的呼号是什么？',
    '延安窑洞里是如何对抗敌台信号干扰的？',
    '延安通信网覆盖了哪些地区？',
  ],
  mission_04_shanghai: [
    '李白烈士在上海面临哪些危险？',
    '敌军测向车如何排查上海地下电台？',
    '秦鸿钧等隐蔽战线报务英烈有何事迹？',
  ],
};

Component({
  properties: {
    open: { type: Boolean, value: false },
    tab: { type: String, value: 'historian' },
    activeMission: { type: Object, value: null as unknown as Record<string, unknown> },
    allDocs: { type: Array, value: [] as HistoricalDoc[] },
    latestDiagnosis: { type: Object, value: null as unknown as Record<string, unknown> },
    latestTelemetry: { type: Object, value: null as unknown as Record<string, unknown> },
  },

  data: {
    messages: [] as ChatMessage[],
    input: '',
    streaming: false,
    suggestions: DEFAULT_SUGGESTIONS,
    scrollTargetId: '',
    accuracyPct: 0,
    durationText: '0.0',
    ratioText: '—',
  },

  observers: {
    activeMission(mission: MissionConfig | null) {
      const suggestions =
        (mission && MISSION_SUGGESTIONS[mission.id]) || DEFAULT_SUGGESTIONS;
      this.setData({ suggestions });
    },
    latestTelemetry(t: TelemetryPayload | null) {
      if (!t) {
        this.setData({ accuracyPct: 0, durationText: '0.0', ratioText: '—' });
        return;
      }
      this.setData({
        accuracyPct: Math.round((t.accuracy || 0) * 100),
        durationText: (t.durationSec || 0).toFixed(1),
        ratioText: t.dashToDotRatio > 0 ? `${t.dashToDotRatio.toFixed(2)}:1` : '—',
      });
    },
  },

  lifetimes: {
    detached() {
      this.stopStreaming();
    },
  },

  methods: {
    onClose() {
      this.stopStreaming();
      this.triggerEvent('close');
    },

    onSwitchTab(e: WechatMiniprogram.TouchEvent) {
      const nextTab = e.currentTarget.dataset.tab as 'coach' | 'historian';
      this.triggerEvent('changetab', { tab: nextTab });
    },

    onInput(e: WechatMiniprogram.Input) {
      this.setData({ input: e.detail.value });
    },

    onTapSuggestion(e: WechatMiniprogram.TouchEvent) {
      const question = e.currentTarget.dataset.q as string;
      if (question) {
        this.askQuestion(question);
      }
    },

    onSend() {
      this.askQuestion(this.data.input);
    },

    stopStreaming() {
      const self = this as unknown as { _streamHandle?: StreamCancelHandle | null };
      if (self._streamHandle) {
        self._streamHandle.abort();
        self._streamHandle = null;
      }
      if (this.data.streaming) {
        this.setData({ streaming: false });
      }
    },

    askQuestion(rawQuestion: string) {
      const question = (rawQuestion || '').trim();
      if (!question || this.data.streaming) return;

      const docs = (this.properties.allDocs || []) as HistoricalDoc[];
      const activeMission = this.properties.activeMission as unknown as MissionConfig | null;
      const prevMessages = this.data.messages;
      const history = prevMessages.map((m) => ({ role: m.role, content: m.content }));
      const assistantIndex = prevMessages.length + 1;

      const nextMessages: ChatMessage[] = [
        ...prevMessages,
        { role: 'user', content: question },
        {
          role: 'assistant',
          content: '',
          segments: [],
          citations: [],
          usedDocIds: [],
        },
      ];

      this.setData({
        messages: nextMessages,
        input: '',
        streaming: true,
        scrollTargetId: `msg-${assistantIndex}`,
      });

      const self = this as unknown as { _streamHandle?: StreamCancelHandle | null };
      let currentText = '';

      self._streamHandle = streamHistorianChat(
        {
          missionId: activeMission?.id,
          question,
          history,
        },
        {
          onCitations: (citedDocs) => {
            this.setData({
              [`messages[${assistantIndex}].citations`]: citedDocs,
            });
          },
          onChunk: (delta) => {
            currentText += delta;
            this.setData({
              [`messages[${assistantIndex}].content`]: currentText,
              [`messages[${assistantIndex}].segments`]: parseChatSegments(currentText, docs),
              scrollTargetId: `msg-${assistantIndex}`,
            });
          },
          onDone: ({ source, usedDocIds }) => {
            this.setData({
              [`messages[${assistantIndex}].source`]: source,
              [`messages[${assistantIndex}].usedDocIds`]: usedDocIds,
              streaming: false,
            });
            self._streamHandle = null;
          },
          onError: (msg) => {
            const text = currentText || `抱歉，史料问答服务暂不可用：${msg}`;
            this.setData({
              [`messages[${assistantIndex}].content`]: text,
              [`messages[${assistantIndex}].segments`]: parseChatSegments(text, docs),
              [`messages[${assistantIndex}].source`]: 'fallback',
              streaming: false,
            });
            self._streamHandle = null;
          },
        },
      );
    },

    onOpenDoc(e: WechatMiniprogram.TouchEvent) {
      const docId = e.currentTarget.dataset.docid as string;
      if (docId) {
        this.triggerEvent('opendoc', { docId });
      }
    },

    onLaunchDrill(e: WechatMiniprogram.TouchEvent) {
      const word = e.currentTarget.dataset.word as string;
      if (word) {
        this.triggerEvent('launchdrill', { word });
      }
    },

    noop() {
      // Prevent mask tap propagation
    },
  },
});
