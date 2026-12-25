import type { RedcommAppOption } from '../../app';
import type { HistoricalDoc, MissionConfig } from '../../types/index';

const CATEGORIES = [
  '全部',
  '初创探索',
  '反围剿与苏区',
  '长征通信',
  '延安电波',
  '隐蔽战线',
  '通信技术与密电',
];

interface ArchiveDocView extends HistoricalDoc {
  unlocked: boolean;
  highlighted: boolean;
  keywordsText: string;
  missionButtons: { id: string; title: string }[];
}

Page({
  data: {
    categories: CATEGORIES,
    activeCategory: '全部',
    query: '',
    totalDocs: 0,
    unlockedCount: 0,
    linkedTotal: 0,
    filteredDocs: [] as ArchiveDocView[],
    highlightedDocId: '',
    scrollIntoId: '',
  },

  onShow() {
    const app = getApp<RedcommAppOption>();
    const pendingDocId = app.globalData.pendingHighlightDocId;
    if (pendingDocId) {
      app.globalData.pendingHighlightDocId = null;
      this.setData({
        activeCategory: '全部',
        query: '',
        highlightedDocId: pendingDocId,
      });
    }
    this.refreshList(pendingDocId || '');
  },

  refreshList(scrollToDocId = '') {
    const app = getApp<RedcommAppOption>();
    const docs = app.globalData.docs;
    const missions = app.globalData.missions;
    const unlockedSet = new Set(app.globalData.unlockedDocIds);

    const missionMap = new Map<string, MissionConfig>();
    for (const m of missions) missionMap.set(m.id, m);

    const linkedIds = new Set<string>();
    for (const m of missions) {
      for (const id of m.relatedDocIds) linkedIds.add(id);
    }
    const linkedDocs = docs.filter((d) => linkedIds.has(d.doc_id));
    const unlockedCount = linkedDocs.filter((d) => unlockedSet.has(d.doc_id)).length;

    const q = this.data.query.trim().toLowerCase();
    const cat = this.data.activeCategory;
    const hl = this.data.highlightedDocId;

    const filteredDocs: ArchiveDocView[] = docs
      .filter((doc) => {
        if (cat !== '全部' && doc.category !== cat) return false;
        if (!q) return true;
        return (
          doc.title.toLowerCase().includes(q) ||
          doc.content.toLowerCase().includes(q) ||
          doc.period.toLowerCase().includes(q) ||
          doc.doc_id.toLowerCase().includes(q) ||
          doc.keywords.some((kw) => kw.toLowerCase().includes(q))
        );
      })
      .map((doc) => ({
        ...doc,
        unlocked: unlockedSet.has(doc.doc_id),
        highlighted: hl === doc.doc_id,
        keywordsText: doc.keywords.slice(0, 5).join(' · '),
        missionButtons: doc.mission_ids
          .map((id) => missionMap.get(id))
          .filter((m): m is MissionConfig => Boolean(m))
          .map((m) => ({ id: m.id, title: m.title })),
      }));

    this.setData({
      totalDocs: docs.length,
      unlockedCount,
      linkedTotal: linkedDocs.length,
      filteredDocs,
      scrollIntoId: scrollToDocId ? `doc-${scrollToDocId}` : '',
    });
  },

  onQueryInput(e: WechatMiniprogram.Input) {
    this.setData({ query: e.detail.value, highlightedDocId: '' });
    this.refreshList();
  },

  onClearQuery() {
    this.setData({ query: '' });
    this.refreshList();
  },

  onSelectCategory(e: WechatMiniprogram.TouchEvent) {
    const cat = e.currentTarget.dataset.cat as string;
    this.setData({ activeCategory: cat, highlightedDocId: '' });
    this.refreshList();
  },

  onTapDoc(e: WechatMiniprogram.TouchEvent) {
    const docId = e.currentTarget.dataset.docid as string;
    if (this.data.highlightedDocId && this.data.highlightedDocId === docId) {
      this.setData({ highlightedDocId: '' });
      this.refreshList();
    }
  },

  onStartMission(e: WechatMiniprogram.TouchEvent) {
    const missionId = e.currentTarget.dataset.id as string;
    if (!missionId) return;
    const app = getApp<RedcommAppOption>();
    app.globalData.pendingMissionId = missionId;
    app.globalData.pendingFreePracticeText = null;
    wx.switchTab({ url: '/pages/simulator/index' });
  },
});
