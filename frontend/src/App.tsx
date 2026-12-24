import { useCallback, useEffect, useMemo, useState } from 'react';
import { AICoachDrawer } from './components/AICoachDrawer';
import { DocViewerModal } from './components/DocViewerModal';
import { Header, type AppView } from './components/Header';
import { FALLBACK_DOCS } from './data/docsFallback';
import { FALLBACK_MISSIONS } from './data/missions';
import { radioAudioEngine } from './engines/audioEngine';
import { Archive } from './pages/Archive';
import { Home } from './pages/Home';
import { Simulator } from './pages/Simulator';
import { fetchDocById, fetchDocs, fetchMissions } from './services/api';
import type {
  DiagnoseResponse,
  Difficulty,
  HistoricalDoc,
  MissionConfig,
  TelemetryPayload,
} from './types';

const STORAGE_COMPLETED_KEY = 'redcomm_completed_missions_v1';
const STORAGE_UNLOCKED_DOCS_KEY = 'redcomm_unlocked_docs_v1';

function readStoredIds(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function App() {
  const [view, setView] = useState<AppView>('home');
  const [missions, setMissions] = useState<MissionConfig[]>(FALLBACK_MISSIONS);
  const [docs, setDocs] = useState<HistoricalDoc[]>(FALLBACK_DOCS);
  const [activeMissionId, setActiveMissionId] = useState<string | null>(
    FALLBACK_MISSIONS[0]?.id ?? null,
  );
  const [drillNumber, setDrillNumber] = useState(0);
  const [freePracticeText, setFreePracticeText] = useState('RED ARMY');
  const [difficulty, setDifficulty] = useState<Difficulty>('immersive');
  const [busy, setBusy] = useState(false);
  const canLeave = () =>
    view !== 'simulator' ||
    !busy ||
    window.confirm('当前练习还未完成，切换后将清空本次电文和计时。是否继续？');
  const [volume, setVolume] = useState(0.72);
  const [poweredOn, setPoweredOn] = useState(false);

  const [completedMissions, setCompletedMissions] = useState<string[]>(() =>
    readStoredIds(STORAGE_COMPLETED_KEY),
  );
  const [unlockedDocIds, setUnlockedDocIds] = useState<string[]>(() =>
    readStoredIds(STORAGE_UNLOCKED_DOCS_KEY),
  );

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'coach' | 'historian'>('historian');
  const [latestDiagnosis, setLatestDiagnosis] = useState<DiagnoseResponse | null>(null);
  const [latestTelemetry, setLatestTelemetry] = useState<TelemetryPayload | null>(null);
  const [hasUnreadDiagnosis, setHasUnreadDiagnosis] = useState(false);

  const [modalDoc, setModalDoc] = useState<HistoricalDoc | null>(null);
  const [highlightedDocId, setHighlightedDocId] = useState<string | null>(null);

  // Hydrate missions & docs from backend (silently falls back to offline curated data)
  useEffect(() => {
    let active = true;
    void fetchMissions().then((list) => {
      if (active && list.length > 0) setMissions(list);
    });
    void fetchDocs().then((list) => {
      if (active && list.length > 0) setDocs(list);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist progress to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_COMPLETED_KEY, JSON.stringify(completedMissions));
    } catch {
      // Ignore storage quota errors
    }
  }, [completedMissions]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_UNLOCKED_DOCS_KEY, JSON.stringify(unlockedDocIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [unlockedDocIds]);

  const activeMission = useMemo(
    () => (activeMissionId ? (missions.find((m) => m.id === activeMissionId) ?? null) : null),
    [missions, activeMissionId],
  );

  const handlePowerOn = useCallback(async (muted: boolean) => {
    radioAudioEngine.init();
    setVolume(muted ? 0 : 0.72);
    radioAudioEngine.setVolume(muted ? 0 : 0.72);
    await radioAudioEngine.powerOn();
    setPoweredOn(true);
    // Subtle crisp power-on beep
    if (!muted) {
      void radioAudioEngine.playMorseSequence('R', 55).promise;
    }
  }, []);

  const handleTogglePower = useCallback(() => {
    if (poweredOn) {
      radioAudioEngine.powerOff();
      setPoweredOn(false);
    } else {
      void handlePowerOn(false);
    }
  }, [handlePowerOn, poweredOn]);

  const handleStartMission = useCallback((missionId: string) => {
    setActiveMissionId(missionId);
    setView('simulator');
  }, []);

  const handleStartFreePractice = useCallback(() => {
    setActiveMissionId(null);
    setView('simulator');
  }, []);

  const handleMissionVictory = useCallback((mission: MissionConfig) => {
    setCompletedMissions((prev) => (prev.includes(mission.id) ? prev : [...prev, mission.id]));
    setUnlockedDocIds((prev) => {
      const next = new Set(prev);
      for (const id of mission.relatedDocIds) next.add(id);
      return Array.from(next);
    });
  }, []);

  const handleDiagnosisReady = useCallback(
    (diagnosis: DiagnoseResponse, telemetry: TelemetryPayload) => {
      setLatestDiagnosis(diagnosis);
      setLatestTelemetry(telemetry);
      setHasUnreadDiagnosis(true);
    },
    [],
  );

  const handleOpenDrawer = useCallback((tab: 'coach' | 'historian' = 'historian') => {
    setDrawerTab(tab);
    setDrawerOpen(true);
    if (tab === 'coach') setHasUnreadDiagnosis(false);
  }, []);

  const handleLaunchDrill = useCallback((word: string) => {
    const cleaned = word
      .toUpperCase()
      .replace(/[^A-Z0-9 ]/g, '')
      .trim();
    if (cleaned) {
      setFreePracticeText(cleaned);
    }
    setDrillNumber((n) => n + 1);
    setActiveMissionId(null);
    setDrawerOpen(false);
    setView('simulator');
  }, []);

  const handleOpenDoc = useCallback(
    async (docId: string) => {
      const local = docs.find((d) => d.doc_id === docId);
      if (local) {
        setModalDoc(local);
        return;
      }
      const fetched = await fetchDocById(docId);
      if (fetched) {
        setModalDoc(fetched);
      }
    },
    [docs],
  );

  const handleJumpToArchive = useCallback((docId: string) => {
    setHighlightedDocId(docId);
    setDrawerOpen(false);
    setView('archive');
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (view !== 'simulator') {
      radioAudioEngine.powerOff();
      setBusy(false);
      setPoweredOn(false);
    }
  }, [view]);

  return (
    <div className={`app min-h-screen flex flex-col view-${view}`}>
      <Header
        view={view}
        onChangeView={(next) => {
          if (next !== view && canLeave()) setView(next);
        }}
        difficulty={difficulty}
        onChangeDifficulty={(next) => {
          if (canLeave()) setDifficulty(next);
        }}
        poweredOn={poweredOn}
        onTogglePower={handleTogglePower}
        hasUnreadDiagnosis={hasUnreadDiagnosis}
        onOpenDrawer={handleOpenDrawer}
      />

      <main className="flex-1">
        {view === 'home' && (
          <Home
            missions={missions}
            completedMissions={completedMissions}
            onStartMission={handleStartMission}
            onStartFreePractice={handleStartFreePractice}
          />
        )}

        {view === 'simulator' && (
          <Simulator
            key={drillNumber}
            missions={missions}
            activeMissionId={activeMissionId}
            onBusyChange={setBusy}
            onSelectMission={(next) => {
              if (next !== activeMissionId && canLeave()) setActiveMissionId(next);
            }}
            freePracticeText={freePracticeText}
            onChangeFreePracticeText={setFreePracticeText}
            difficulty={difficulty}
            volume={volume}
            setVolume={setVolume}
            poweredOn={poweredOn}
            overlayOpen={drawerOpen || modalDoc !== null}
            onPowerOn={handlePowerOn}
            allDocs={docs}
            onMissionVictory={handleMissionVictory}
            onDiagnosisReady={handleDiagnosisReady}
            onLaunchDrill={handleLaunchDrill}
            onOpenDoc={(docId) => void handleOpenDoc(docId)}
            onOpenHistorian={() => handleOpenDrawer('historian')}
            onBackHome={() => setView('home')}
          />
        )}

        {view === 'archive' && (
          <Archive
            docs={docs}
            missions={missions}
            unlockedDocIds={unlockedDocIds}
            highlightedDocId={highlightedDocId}
            onClearHighlight={() => setHighlightedDocId(null)}
            onStartMission={handleStartMission}
          />
        )}
      </main>

      <footer className="credit">1919 — 1949　★　致敬红色通信先辈</footer>

      {/* AI Coach & Historian Slide-Out Drawer */}
      <AICoachDrawer
        open={drawerOpen}
        tab={drawerTab}
        onChangeTab={(tab) => {
          setDrawerTab(tab);
          if (tab === 'coach') setHasUnreadDiagnosis(false);
        }}
        onClose={() => setDrawerOpen(false)}
        activeMission={
          drawerTab === 'coach' && latestTelemetry
            ? (missions.find((m) => m.id === latestTelemetry.missionId) ?? null)
            : activeMission
        }
        allDocs={docs}
        latestDiagnosis={latestDiagnosis}
        latestTelemetry={latestTelemetry}
        onLaunchDrill={(word) => {
          if (canLeave()) handleLaunchDrill(word);
        }}
        onOpenDoc={(docId) => void handleOpenDoc(docId)}
      />

      {/* Historical Document Citation Viewer Modal */}
      <DocViewerModal
        doc={modalDoc}
        onClose={() => setModalDoc(null)}
        onJumpToArchive={(id) => {
          if (canLeave()) handleJumpToArchive(id);
        }}
      />
    </div>
  );
}

export default App;
