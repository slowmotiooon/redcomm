from __future__ import annotations

import json
import pytest
from httpx import ASGITransport, AsyncClient

import main as app_module
from config import settings
from services.fallback_rules import ANTI_HALLUCINATION_REFUSAL


def _parse_sse(raw_text: str) -> list[tuple[str, dict]]:
    events: list[tuple[str, dict]] = []
    for block in raw_text.strip().split("\n\n"):
        if not block.strip():
            continue
        event_name = ""
        data_str = ""
        for line in block.splitlines():
            if line.startswith("event:"):
                event_name = line[len("event:") :].strip()
            elif line.startswith("data:"):
                data_str = line[len("data:") :].strip()
        if event_name and data_str:
            events.append((event_name, json.loads(data_str)))
    return events


@pytest.fixture
def force_fallback(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "llm_api_key", "")


@pytest.mark.asyncio
async def test_health_missions_and_docs() -> None:
    transport = ASGITransport(app=app_module.app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r_health = await client.get("/api/health")
        assert r_health.status_code == 200
        health = r_health.json()
        assert health["status"] == "ok"
        assert isinstance(health["llm_configured"], bool)
        assert health["missions_count"] == 4
        assert health["docs_count"] >= 20

        r_docs = await client.get("/api/docs")
        assert r_docs.status_code == 200
        docs = r_docs.json()
        assert len(docs) >= 20
        doc_ids = {d["doc_id"] for d in docs}

        r_missions = await client.get("/api/missions")
        assert r_missions.status_code == 200
        missions = r_missions.json()
        assert len(missions) == 4
        assert [m["order"] for m in missions] == [1, 2, 3, 4]
        for mission in missions:
            for ref_id in mission["relatedDocIds"]:
                assert ref_id in doc_ids, f"Missing related doc {ref_id} in {mission['id']}"

        r_doc = await client.get("/api/docs/doc_half_radio_01")
        assert r_doc.status_code == 200
        assert r_doc.json()["doc_id"] == "doc_half_radio_01"

        r_404 = await client.get("/api/docs/non_existent_doc_999")
        assert r_404.status_code == 404


def test_bm25_retriever_accuracy_and_guardrail() -> None:
    retriever = app_module.RETRIEVER

    res_longgang = retriever.retrieve("龙冈半部电台")
    assert res_longgang
    assert res_longgang[0].doc_id == "doc_half_radio_01"

    res_yanan = retriever.retrieve("延安新华广播电台呼号")
    assert res_yanan
    assert res_yanan[0].doc_id == "doc_yanan_xncr_01"

    res_libai = retriever.retrieve("李白烈士上海电台")
    assert res_libai
    assert res_libai[0].doc_id == "doc_libai_01"

    # Generic mission question should pull related docs for that mission
    res_generic = retriever.retrieve("介绍一下这一关的历史背景", mission_id="mission_02_longmarch")
    assert res_generic
    assert any("mission_02_longmarch" in d.mission_ids for d in res_generic)

    # Out-of-domain queries must return empty list
    assert retriever.retrieve("火星外星人烤披萨") == []
    assert retriever.retrieve("量子力学薛定谔方程") == []
    assert retriever.retrieve("怎么烤蛋糕") == []


@pytest.mark.asyncio
async def test_diagnose_fallback_transmit_and_receive(force_fallback: None) -> None:
    transport = ASGITransport(app=app_module.app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Transmit telemetry with short dash ratio & confused chars
        tx_payload = {
            "missionId": "mission_04_shanghai",
            "mode": "transmit_stealth",
            "difficulty": "immersive",
            "targetText": "VICTORY",
            "decodedText": "V1CTORY",
            "durationSec": 48.5,
            "wpm": 11.2,
            "dotAvgMs": 102.0,
            "dashAvgMs": 195.0,
            "dashToDotRatio": 1.91,
            "accuracy": 0.85,
            "confusedChars": [
                {
                    "expected": "I",
                    "actual": "S",
                    "expectedCode": "..",
                    "actualCode": "...",
                },
                {
                    "expected": "R",
                    "actual": "K",
                    "expectedCode": ".-.",
                    "actualCode": "-.-",
                },
            ],
            "missionMetrics": {
                "maxExposure": 88.0,
            },
        }
        r_tx = await client.post("/api/ai/diagnose", json=tx_payload)
        assert r_tx.status_code == 200
        tx_resp = r_tx.json()
        assert tx_resp["source"] == "fallback"
        assert 0 <= tx_resp["score"] <= 100
        assert tx_resp["badge"] in {"红军金牌报务员", "优秀报务员", "合格报务员", "见习报务员"}
        assert 2 <= len(tx_resp["diagnosis"]) <= 3
        assert any("1.91" in msg or "偏短" in msg for msg in tx_resp["diagnosis"])
        assert len(tx_resp["drills"]) == 3
        drill_words = [d["word"] for d in tx_resp["drills"]]
        assert all(w.isupper() and w.isalpha() and 3 <= len(w) <= 6 for w in drill_words)
        assert any("I" in w or "R" in w for w in drill_words)

        # Receive-only telemetry (dotAvgMs == 0)
        rx_payload = {
            "missionId": "mission_01_longgang",
            "mode": "receive_only",
            "difficulty": "immersive",
            "targetText": "LONG18",
            "decodedText": "LONG18",
            "durationSec": 35.0,
            "wpm": 10.0,
            "dotAvgMs": 0.0,
            "dashAvgMs": 0.0,
            "dashToDotRatio": 0.0,
            "accuracy": 1.0,
            "confusedChars": [],
            "missionMetrics": {
                "replayCount": 1,
            },
        }
        r_rx = await client.post("/api/ai/diagnose", json=rx_payload)
        assert r_rx.status_code == 200
        rx_resp = r_rx.json()
        assert rx_resp["source"] == "fallback"
        assert rx_resp["score"] >= 90
        assert rx_resp["badge"] == "红军金牌报务员"
        assert any("重听" in msg for msg in rx_resp["diagnosis"])
        assert not any("划点比" in msg for msg in rx_resp["diagnosis"])


@pytest.mark.asyncio
async def test_chat_sse_in_domain_and_out_of_domain(force_fallback: None) -> None:
    transport = ASGITransport(app=app_module.app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # In-domain query
        r_in = await client.post(
            "/api/ai/chat",
            json={
                "missionId": "mission_01_longgang",
                "question": "龙冈半部电台是怎么来的？",
                "history": [],
            },
        )
        assert r_in.status_code == 200
        assert "text/event-stream" in r_in.headers["content-type"]
        in_events = _parse_sse(r_in.text)
        assert in_events[0][0] == "citations"
        citations = in_events[0][1]["citations"]
        assert any(c["doc_id"] == "doc_half_radio_01" for c in citations)

        chunk_text = "".join(data["delta"] for name, data in in_events if name == "chunk")
        assert "[doc_half_radio_01]" in chunk_text

        assert in_events[-1][0] == "done"
        assert in_events[-1][1]["source"] == "fallback"
        assert "doc_half_radio_01" in in_events[-1][1]["usedDocIds"]

        # Out-of-domain query
        r_out = await client.post(
            "/api/ai/chat",
            json={
                "missionId": None,
                "question": "火星外星人烤披萨",
                "history": [],
            },
        )
        assert r_out.status_code == 200
        out_events = _parse_sse(r_out.text)
        assert out_events[0][0] == "citations"
        assert out_events[0][1]["citations"] == []

        out_text = "".join(data["delta"] for name, data in out_events if name == "chunk")
        assert out_text == ANTI_HALLUCINATION_REFUSAL

        assert out_events[-1][0] == "done"
        assert out_events[-1][1]["source"] == "fallback"
        assert out_events[-1][1]["usedDocIds"] == []
