from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


class RadioParams(BaseModel):
    baseFreqHz: int
    unitMs: int
    noiseLevel: float
    qsbDepth: float


class MissionMechanics(BaseModel):
    timeLimitSec: int
    exposureRisePerSec: float | None = None
    exposureCoolPerSec: float | None = None
    batteryDrainPerSec: float | None = None
    batteryIdleDrainPerSec: float | None = None
    crankChargePerTap: float | None = None
    jammingFreqMhz: float | None = None
    clearFreqMhz: float | None = None
    freqMinMhz: float | None = None
    freqMaxMhz: float | None = None
    snrThreshold: float | None = None


class MissionConfig(BaseModel):
    id: str
    order: int
    title: str
    subtitle: str
    date: str
    location: str
    mode: Literal["receive_only", "transmit_power", "transmit_jamming", "transmit_stealth"]
    briefing: str
    historicalContext: str
    targetMessage: str
    displayHint: str
    radioParams: RadioParams
    mechanics: MissionMechanics
    relatedDocIds: list[str]


class ConfusedChar(BaseModel):
    expected: str
    actual: str
    expectedCode: str
    actualCode: str


class MissionMetrics(BaseModel):
    maxExposure: float | None = None
    powerOutages: int | None = None
    avgSnr: float | None = None
    replayCount: int | None = None
    crankCount: int | None = None


class TelemetryPayload(BaseModel):
    missionId: str
    mode: str = "free_practice"
    difficulty: Literal["immersive", "pro"] = "immersive"
    targetText: str
    decodedText: str
    durationSec: float
    wpm: float
    dotAvgMs: float
    dashAvgMs: float
    dashToDotRatio: float
    accuracy: float = Field(ge=0.0, le=1.0)
    confusedChars: list[ConfusedChar] = Field(default_factory=list)
    missionMetrics: MissionMetrics = Field(default_factory=MissionMetrics)


class DrillItem(BaseModel):
    word: str
    reason: str


class DiagnoseResponse(BaseModel):
    score: int = Field(ge=0, le=100)
    badge: str
    diagnosis: list[str]
    drills: list[DrillItem]
    historyComment: str
    source: Literal["llm", "fallback"]


class HistoricalDoc(BaseModel):
    doc_id: str
    title: str
    period: str
    category: str
    mission_ids: list[str]
    keywords: list[str]
    content: str
    source: str


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    missionId: str | None = None
    question: str
    history: list[ChatMessage] = Field(default_factory=list)
