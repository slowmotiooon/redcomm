import type {
  DiagnoseResponse,
  DrillItem,
  HistoricalDoc,
  MissionConfig,
  TelemetryPayload,
} from '../types';
import { FALLBACK_DOCS } from '../data/docsFallback';
import { FALLBACK_MISSIONS } from '../data/missions';
import { charToMorse } from '../engines/morseCodec';

const REQUEST_TIMEOUT_MS = 8000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function fetchMissions(): Promise<MissionConfig[]> {
  try {
    const res = await fetchWithTimeout('/api/missions');
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as MissionConfig[] | { missions?: MissionConfig[] };
    const list = Array.isArray(data) ? data : data.missions;
    if (Array.isArray(list) && list.length > 0) {
      return list;
    }
    return FALLBACK_MISSIONS;
  } catch {
    return FALLBACK_MISSIONS;
  }
}

export async function fetchDocs(): Promise<HistoricalDoc[]> {
  try {
    const res = await fetchWithTimeout('/api/docs');
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as HistoricalDoc[] | { docs?: HistoricalDoc[] };
    const list = Array.isArray(data) ? data : data.docs;
    if (Array.isArray(list) && list.length > 0) {
      return list;
    }
    return FALLBACK_DOCS;
  } catch {
    return FALLBACK_DOCS;
  }
}

export async function fetchDocById(docId: string): Promise<HistoricalDoc | null> {
  try {
    const res = await fetchWithTimeout(`/api/docs/${encodeURIComponent(docId)}`);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as HistoricalDoc;
    if (data && data.doc_id) {
      return data;
    }
    return FALLBACK_DOCS.find((doc) => doc.doc_id === docId) ?? null;
  } catch {
    return FALLBACK_DOCS.find((doc) => doc.doc_id === docId) ?? null;
  }
}

function buildLocalFallbackDiagnosis(payload: TelemetryPayload): DiagnoseResponse {
  const accuracyPct = Math.round(payload.accuracy * 100);
  const ratio = payload.dashToDotRatio;
  let score = Math.round(payload.accuracy * 75 + 15);

  const diagnosis: string[] = [];
  const drills: DrillItem[] = [];

  if (payload.accuracy >= 0.95) {
    diagnosis.push(`电文准确率高达 ${accuracyPct}%，核心呼号与数字抄发准确清晰。`);
  } else if (payload.accuracy >= 0.75) {
    diagnosis.push(`电文准确率 ${accuracyPct}%，整体结构完整，个别字符存在误译或漏拍。`);
  } else {
    diagnosis.push(`电文准确率 ${accuracyPct}%，建议先放慢速率巩固基础字母的摩尔斯节奏。`);
  }

  if (payload.mode === 'receive_only') {
    const replays = payload.missionMetrics.replayCount ?? 0;
    if (replays <= 1) {
      score += 10;
      diagnosis.push('侦收耳力敏锐，重听次数极少，具备优秀侦收报务员潜质。');
    } else {
      diagnosis.push(`本次共重听 ${replays} 次，建议重点熟悉长码与数字 1/8 的音节区分。`);
    }
  } else if (ratio > 0) {
    if (ratio >= 2.5 && ratio <= 3.5) {
      score += 10;
      diagnosis.push(`点划比 ${ratio.toFixed(2)} 接近国际标准 1:3，发报手感沉稳均匀。`);
    } else if (ratio < 2.5) {
      diagnosis.push(`点划比偏低（${ratio.toFixed(2)}），“划”的按压略短，易与“点”混淆。`);
      drills.push({ word: 'TTT OOO', reason: '刻意拉长划（3T）按压时间，建立 1:3 肌肉记忆' });
    } else {
      diagnosis.push(`点划比偏高（${ratio.toFixed(2)}），“划”拖得偏长，建议适度加快抬键频率。`);
      drills.push({ word: 'EEE III', reason: '缩短点按压时长，保持清脆果断的起收节奏' });
    }
  }

  if (payload.missionMetrics.maxExposure !== undefined) {
    const exp = Math.round(payload.missionMetrics.maxExposure);
    diagnosis.push(`本次隐蔽发报峰值暴露度为 ${exp}%${exp < 75 ? '，静默控温意识良好。' : '，注意分段冷却防止测向锁定。'}`);
  }

  if (payload.missionMetrics.powerOutages !== undefined && payload.missionMetrics.powerOutages > 0) {
    diagnosis.push(`任务中发生 ${payload.missionMetrics.powerOutages} 次断电，建议电量降至 40% 时及时手摇补电。`);
  }

  if (payload.confusedChars.length > 0) {
    const uniqueExpected = Array.from(
      new Set(payload.confusedChars.map((c) => c.expected).filter(Boolean)),
    ).slice(0, 3);
    if (uniqueExpected.length > 0) {
      const sample = uniqueExpected.join(' ');
      const codeHint = uniqueExpected
        .map((c) => `${c}(${charToMorse(c)})`)
        .join('、');
      drills.push({
        word: sample,
        reason: `针对易混字符强化练习：${codeHint}`,
      });
    }
  }

  if (drills.length === 0) {
    drills.push({
      word: payload.targetText || 'CQ',
      reason: '以更高速度（老练档 16 WPM）复训本关目标电文',
    });
  }

  score = Math.max(40, Math.min(100, score));

  let badge = '见习报务员';
  if (score >= 92) {
    badge = '红军金牌译电员';
  } else if (score >= 80) {
    badge = '主力骨干报务员';
  } else if (score >= 65) {
    badge = '通信连合格战士';
  }

  const historyCommentMap: Record<string, string> = {
    mission_01_longgang:
      '1930年龙冈“半部电台”开启了人民军队无线电侦察事业，你在杂音中的每一次准确抄收，都在重温那段破晓岁月。',
    mission_02_longmarch:
      '长征路上电量告急、山高路险，红军通信兵正是靠着双手手摇发电与坚定信念，让电波飞越天险。',
    mission_03_yanan:
      '1940年延安窑洞中的 XNCR 呼号突破敌台封锁，今天你成功调谐滤波、避开干扰，重现了延安之声。',
    mission_04_shanghai:
      '致敬隐蔽战线上的无名英雄——冷静控速、精准发报，让“永不消逝的电波”穿透黎明前的黑暗。',
  };

  return {
    score,
    badge,
    diagnosis,
    drills,
    historyComment:
      historyCommentMap[payload.missionId] ??
      '无线电波穿越时空，每一次精确的嘀嗒都是对红色通信精神的致敬。（当前为离线智能评估）',
    source: 'fallback',
  };
}

export async function diagnoseTelemetry(
  payload: TelemetryPayload,
): Promise<DiagnoseResponse> {
  try {
    const res = await fetchWithTimeout('/api/ai/diagnose', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as DiagnoseResponse;
    if (data && typeof data.score === 'number' && Array.isArray(data.diagnosis)) {
      return data;
    }
    return buildLocalFallbackDiagnosis(payload);
  } catch {
    return buildLocalFallbackDiagnosis(payload);
  }
}

export interface HistorianChatRequest {
  missionId?: string;
  question: string;
  history: { role: 'user' | 'assistant'; content: string }[];
}

export interface HistorianStreamCallbacks {
  onCitations: (docs: HistoricalDoc[]) => void;
  onChunk: (delta: string) => void;
  onDone: (meta: { source: 'llm' | 'fallback'; usedDocIds: string[] }) => void;
  onError: (msg: string) => void;
}

function searchOfflineDocs(question: string, missionId?: string): HistoricalDoc[] {
  const raw = question.trim().toLowerCase();
  if (!raw) return [];

  // 拆分为中文 2-gram / 英文词元，提高精确度并过滤无关提问
  const tokens = new Set<string>();
  const asciiMatches = raw.match(/[a-z0-9]{2,}/g) ?? [];
  for (const t of asciiMatches) tokens.add(t);
  const cjk = raw.replace(/[^\u4e00-\u9fa5]/g, '');
  for (let i = 0; i < cjk.length - 1; i += 1) {
    const bigram = cjk.slice(i, i + 2);
    if (!['请问', '什么', '如何', '怎样', '哪些', '为什么', '关于', '一下', '可以', '历史', '告诉我'].includes(bigram)) {
      tokens.add(bigram);
    }
  }

  const scored = FALLBACK_DOCS.map((doc) => {
    let textScore = 0;
    for (const kw of doc.keywords) {
      const kwLower = kw.toLowerCase();
      if (raw.includes(kwLower)) textScore += 5;
    }
    const titleLower = doc.title.toLowerCase();
    const contentLower = doc.content.toLowerCase();
    if (titleLower.includes(raw) && raw.length >= 2) textScore += 5;
    for (const token of tokens) {
      if (titleLower.includes(token)) textScore += 3;
      else if (contentLower.includes(token)) textScore += 1.5;
    }
    // 只有存在实际文本命中时才叠加关卡关联加分，确保无关问题返回空数组
    const score =
      textScore > 0 && missionId && doc.mission_ids.includes(missionId)
        ? textScore + 2.5
        : textScore;
    return { doc, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.filter((s) => s.score > 0).slice(0, 3).map((s) => s.doc);
}

async function runOfflineHistorianFallback(
  request: HistorianChatRequest,
  callbacks: HistorianStreamCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const citations = searchOfflineDocs(request.question, request.missionId);
  callbacks.onCitations(citations);

  let fullText: string;
  if (citations.length === 0) {
    fullText =
      '当前内置的红色通信史料库暂未收录这一具体细节，建议进一步查阅《中国工农红军通信史》等权威文献。';
  } else {
    const summary = citations
      .map(
        (doc) =>
          `• **${doc.title}**（${doc.period}）[${doc.doc_id}]\n${doc.content}`,
      )
      .join('\n\n');
    fullText = `根据当前离线红色通信史料库检索，关于“${request.question}”的权威史料记载如下：\n\n${summary}\n\n点击上方琥珀色引用编号可查看对应史料原文卡片。`;
  }

  // 分块温和输出以保持统一流式体验
  const chunkSize = 18;
  for (let i = 0; i < fullText.length; i += chunkSize) {
    if (signal?.aborted) return;
    callbacks.onChunk(fullText.slice(i, i + chunkSize));
    await new Promise((resolve) => setTimeout(resolve, 14));
  }

  callbacks.onDone({
    source: 'fallback',
    usedDocIds: citations.map((d) => d.doc_id),
  });
}

function dispatchSseFrame(
  rawFrame: string,
  callbacks: HistorianStreamCallbacks,
): boolean {
  const lines = rawFrame.split(/\r?\n/);
  let eventName = 'message';
  const dataLines: string[] = [];

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue;
    if (line.startsWith('event:')) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart());
    }
  }

  if (dataLines.length === 0) return false;
  const rawData = dataLines.join('\n');

  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = JSON.parse(rawData) as Record<string, unknown>;
  } catch {
    // Plain text SSE data fallback
  }

  switch (eventName) {
    case 'citations': {
      const docs = Array.isArray(parsed)
        ? (parsed as HistoricalDoc[])
        : Array.isArray(parsed?.citations)
          ? (parsed.citations as HistoricalDoc[])
          : Array.isArray(parsed?.docs)
            ? (parsed.docs as HistoricalDoc[])
            : [];
      callbacks.onCitations(docs);
      return false;
    }
    case 'chunk':
    case 'delta':
    case 'message': {
      const delta =
        typeof parsed?.delta === 'string'
          ? parsed.delta
          : typeof parsed?.content === 'string'
            ? parsed.content
            : typeof parsed?.text === 'string'
              ? parsed.text
              : parsed === null
                ? rawData
                : '';
      if (delta) {
        callbacks.onChunk(delta);
      }
      return false;
    }
    case 'done': {
      const source = parsed?.source === 'llm' ? 'llm' : 'fallback';
      const usedDocIds = Array.isArray(parsed?.usedDocIds)
        ? (parsed.usedDocIds as string[])
        : Array.isArray(parsed?.used_doc_ids)
          ? (parsed.used_doc_ids as string[])
          : [];
      callbacks.onDone({ source, usedDocIds });
      return true;
    }
    case 'error': {
      const msg =
        typeof parsed?.message === 'string'
          ? parsed.message
          : typeof parsed?.error === 'string'
            ? parsed.error
            : rawData;
      callbacks.onError(msg || 'AI 问答服务异常');
      return true;
    }
    default:
      return false;
  }
}

export async function streamHistorianChat(
  request: HistorianChatRequest,
  callbacks: HistorianStreamCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify(request),
      signal,
    });

    if (!res.ok || !res.body) {
      throw new Error(`HTTP ${res.status}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let completed = false;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() ?? '';

      for (const frame of frames) {
        if (frame.trim()) {
          const isTerminal = dispatchSseFrame(frame, callbacks);
          if (isTerminal) {
            completed = true;
          }
        }
      }
    }

    if (buffer.trim()) {
      const isTerminal = dispatchSseFrame(buffer, callbacks);
      if (isTerminal) {
        completed = true;
      }
    }

    if (!completed) {
      callbacks.onDone({ source: 'llm', usedDocIds: [] });
    }
  } catch (err) {
    if (signal?.aborted) {
      return;
    }
    try {
      await runOfflineHistorianFallback(request, callbacks, signal);
    } catch {
      const message = err instanceof Error ? err.message : '网络连接失败';
      callbacks.onError(message);
    }
  }
}
