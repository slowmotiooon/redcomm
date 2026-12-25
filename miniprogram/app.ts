import { FALLBACK_DOCS } from './data/docsFallback';
import { FALLBACK_MISSIONS } from './data/missions';
import { fetchDocs, fetchMissions } from './services/api';
import {
  loadCompletedMissions,
  loadUnlockedDocIds,
  saveCompletedMissions,
  saveUnlockedDocIds,
} from './services/storage';
import type {
  DiagnoseResponse,
  Difficulty,
  HistoricalDoc,
  MissionConfig,
  TelemetryPayload,
} from './types/index';

export interface RedcommGlobalData {
  missions: MissionConfig[];
  docs: HistoricalDoc[];
  completedMissions: string[];
  unlockedDocIds: string[];
  difficulty: Difficulty;
  latestDiagnosis: DiagnoseResponse | null;
  latestTelemetry: TelemetryPayload | null;
  hasUnreadDiagnosis: boolean;
  // Cross-tab navigation intents (wx.switchTab does not support query strings)
  pendingMissionId: string | null | undefined;
  pendingFreePracticeText: string | null;
  pendingHighlightDocId: string | null;
}

export interface RedcommAppOption {
  globalData: RedcommGlobalData;
  markMissionVictory: (mission: MissionConfig) => void;
  setLatestDiagnosis: (diagnosis: DiagnoseResponse, telemetry: TelemetryPayload) => void;
  clearUnreadDiagnosis: () => void;
  setDifficulty: (difficulty: Difficulty) => void;
}

App<RedcommAppOption>({
  globalData: {
    missions: FALLBACK_MISSIONS,
    docs: FALLBACK_DOCS,
    completedMissions: [],
    unlockedDocIds: [],
    difficulty: 'immersive',
    latestDiagnosis: null,
    latestTelemetry: null,
    hasUnreadDiagnosis: false,
    pendingMissionId: undefined,
    pendingFreePracticeText: null,
    pendingHighlightDocId: null,
  },

  onLaunch() {
    this.globalData.completedMissions = loadCompletedMissions();
    this.globalData.unlockedDocIds = loadUnlockedDocIds();

    // Hydrate from remote backend if enabled, otherwise stays zero-cost offline
    void fetchMissions().then((list) => {
      if (list.length > 0) this.globalData.missions = list;
    });
    void fetchDocs().then((list) => {
      if (list.length > 0) this.globalData.docs = list;
    });
  },

  markMissionVictory(mission: MissionConfig) {
    const completed = this.globalData.completedMissions;
    if (!completed.includes(mission.id)) {
      this.globalData.completedMissions = [...completed, mission.id];
      saveCompletedMissions(this.globalData.completedMissions);
    }
    const unlocked = new Set(this.globalData.unlockedDocIds);
    for (const id of mission.relatedDocIds) unlocked.add(id);
    this.globalData.unlockedDocIds = Array.from(unlocked);
    saveUnlockedDocIds(this.globalData.unlockedDocIds);
  },

  setLatestDiagnosis(diagnosis: DiagnoseResponse, telemetry: TelemetryPayload) {
    this.globalData.latestDiagnosis = diagnosis;
    this.globalData.latestTelemetry = telemetry;
    this.globalData.hasUnreadDiagnosis = true;
  },

  clearUnreadDiagnosis() {
    this.globalData.hasUnreadDiagnosis = false;
  },

  setDifficulty(difficulty: Difficulty) {
    this.globalData.difficulty = difficulty;
  },
});
