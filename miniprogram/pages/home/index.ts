import type { RedcommAppOption } from '../../app';
import type { MissionConfig } from '../../types/index';

interface MissionCardView {
  id: string;
  order: number;
  title: string;
  year: string;
  place: string;
  action: string;
  image: string;
  complete: boolean;
}

const MODE_META: Record<MissionConfig['mode'], { action: string; place: string }> = {
  receive_only: { action: '听音抄报', place: '龙冈' },
  transmit_power: { action: '手摇发电', place: '黔北' },
  transmit_jamming: { action: '调谐抗扰', place: '延安' },
  transmit_stealth: { action: '隐蔽发报', place: '上海' },
};

Page({
  data: {
    missionCards: [] as MissionCardView[],
    doneCount: 0,
    totalCount: 4,
    primaryLabel: '开始体验',
    nextMissionId: '',
  },

  onShow() {
    this.syncFromApp();
  },

  syncFromApp() {
    const app = getApp<RedcommAppOption>();
    const missions = app.globalData.missions;
    const completed = app.globalData.completedMissions;

    const pending = missions.filter((m) => !completed.includes(m.id));
    const next = pending[0] ?? missions[0];
    const doneCount = missions.length - pending.length;
    const primaryLabel = !pending.length ? '重新体验' : doneCount > 0 ? '继续体验' : '开始体验';

    const missionCards: MissionCardView[] = missions.map((m) => {
      const meta = MODE_META[m.mode];
      return {
        id: m.id,
        order: m.order,
        title: m.title,
        year: m.date.slice(0, 4),
        place: meta.place,
        action: meta.action,
        image: `/assets/scene-${m.order}.jpg`,
        complete: completed.includes(m.id),
      };
    });

    this.setData({
      missionCards,
      doneCount,
      totalCount: missions.length,
      primaryLabel,
      nextMissionId: next ? next.id : '',
    });
  },

  onStartPrimary() {
    if (!this.data.nextMissionId) return;
    this.openMission(this.data.nextMissionId);
  },

  onTapMission(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string;
    if (id) this.openMission(id);
  },

  openMission(missionId: string) {
    const app = getApp<RedcommAppOption>();
    app.globalData.pendingMissionId = missionId;
    app.globalData.pendingFreePracticeText = null;
    wx.switchTab({ url: '/pages/simulator/index' });
  },

  onStartFreePractice() {
    const app = getApp<RedcommAppOption>();
    app.globalData.pendingMissionId = null;
    app.globalData.pendingFreePracticeText = null;
    wx.switchTab({ url: '/pages/simulator/index' });
  },
});
