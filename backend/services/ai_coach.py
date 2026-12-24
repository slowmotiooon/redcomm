from __future__ import annotations

import json
import logging
import re
from pathlib import Path

from openai import AsyncOpenAI

from config import BACKEND_DIR, settings
from models import DiagnoseResponse, MissionConfig, TelemetryPayload
from services.fallback_rules import diagnose_with_rules

logger = logging.getLogger(__name__)

_PROMPT_PATH: Path = BACKEND_DIR / "prompts" / "coach_prompt.txt"
_JSON_FENCE_RE = re.compile(r"```(?:json)?\s*([\s\S]*?)```", re.IGNORECASE)


def _load_coach_prompt() -> str:
    return _PROMPT_PATH.read_text(encoding="utf-8").strip()


def _extract_json_object(raw: str) -> dict:
    text = raw.strip()
    fence_match = _JSON_FENCE_RE.search(text)
    if fence_match:
        text = fence_match.group(1).strip()
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        text = text[start : end + 1]
    return json.loads(text)


async def diagnose_telemetry(
    telemetry: TelemetryPayload,
    mission: MissionConfig | None,
) -> DiagnoseResponse:
    if not settings.llm_configured:
        return diagnose_with_rules(telemetry, mission)

    system_prompt = _load_coach_prompt()
    mission_info = (
        {
            "id": mission.id,
            "title": mission.title,
            "subtitle": mission.subtitle,
            "date": mission.date,
            "location": mission.location,
            "mode": mission.mode,
            "historicalContext": mission.historicalContext,
        }
        if mission is not None
        else {"id": telemetry.missionId, "mode": telemetry.mode}
    )

    user_content = json.dumps(
        {
            "mission": mission_info,
            "telemetry": telemetry.model_dump(),
        },
        ensure_ascii=False,
        indent=2,
    )

    try:
        async with AsyncOpenAI(
            api_key=settings.llm_api_key,
            base_url=settings.llm_base_url,
            timeout=settings.llm_timeout_sec,
        ) as client:
            completion = await client.chat.completions.create(
                model=settings.llm_model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_content},
                ],
                temperature=0.3,
                response_format={"type": "json_object"},
            )
            raw = completion.choices[0].message.content or ""
            data = _extract_json_object(raw)
            data["source"] = "llm"
            validated = DiagnoseResponse.model_validate(data)
            return validated
    except Exception as exc:
        logger.warning("LLM coach failed, falling back to rules: %s", exc)
        return diagnose_with_rules(telemetry, mission)
