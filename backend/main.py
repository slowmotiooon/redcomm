from __future__ import annotations

import json
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from config import BACKEND_DIR, settings
from models import (
    ChatRequest,
    DiagnoseResponse,
    HistoricalDoc,
    MissionConfig,
    TelemetryPayload,
)
from services.ai_coach import diagnose_telemetry
from services.ai_historian import stream_historian_chat
from services.retriever import HistoricalRetriever

KB_DIR: Path = BACKEND_DIR / "knowledge_base"


def _load_missions() -> list[MissionConfig]:
    raw = json.loads((KB_DIR / "missions.json").read_text(encoding="utf-8"))
    missions = [MissionConfig.model_validate(item) for item in raw]
    missions.sort(key=lambda m: m.order)
    return missions


def _load_docs() -> list[HistoricalDoc]:
    raw = json.loads((KB_DIR / "docs.json").read_text(encoding="utf-8"))
    return [HistoricalDoc.model_validate(item) for item in raw]


MISSIONS: list[MissionConfig] = _load_missions()
MISSIONS_BY_ID: dict[str, MissionConfig] = {m.id: m for m in MISSIONS}

DOCS: list[HistoricalDoc] = _load_docs()
DOCS_BY_ID: dict[str, HistoricalDoc] = {d.doc_id: d for d in DOCS}

RETRIEVER = HistoricalRetriever(DOCS)

app = FastAPI(
    title="《永不消逝的电波》红军通信仿真与AI训练平台 API",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health() -> dict:
    return {
        "status": "ok",
        "llm_configured": settings.llm_configured,
        "docs_count": len(DOCS),
        "missions_count": len(MISSIONS),
    }


@app.get("/api/missions", response_model=list[MissionConfig])
async def list_missions() -> list[MissionConfig]:
    return MISSIONS


@app.get("/api/docs", response_model=list[HistoricalDoc])
async def list_docs() -> list[HistoricalDoc]:
    return DOCS


@app.get("/api/docs/{doc_id}", response_model=HistoricalDoc)
async def get_doc(doc_id: str) -> HistoricalDoc:
    doc = DOCS_BY_ID.get(doc_id)
    if doc is None:
        raise HTTPException(status_code=404, detail=f"未找到史料：{doc_id}")
    return doc


@app.post("/api/ai/diagnose", response_model=DiagnoseResponse)
async def ai_diagnose(payload: TelemetryPayload) -> DiagnoseResponse:
    mission = MISSIONS_BY_ID.get(payload.missionId)
    return await diagnose_telemetry(payload, mission)


@app.post("/api/ai/chat")
async def ai_chat(request: ChatRequest) -> StreamingResponse:
    generator = stream_historian_chat(request, RETRIEVER)
    return StreamingResponse(
        generator,
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host=settings.backend_host,
        port=settings.backend_port,
        reload=True,
    )
