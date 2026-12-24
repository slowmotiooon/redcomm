from __future__ import annotations

import asyncio
import json
import logging
import re
from collections.abc import AsyncIterator
from pathlib import Path

from openai import AsyncOpenAI

from config import BACKEND_DIR, settings
from models import ChatRequest, HistoricalDoc
from services.fallback_rules import ANTI_HALLUCINATION_REFUSAL, answer_historian_fallback
from services.retriever import HistoricalRetriever

logger = logging.getLogger(__name__)

_PROMPT_PATH: Path = BACKEND_DIR / "prompts" / "historian_prompt.txt"
_DOC_ID_RE = re.compile(r"\[(doc_[a-z0-9_]+)\]")


def _load_historian_prompt() -> str:
    return _PROMPT_PATH.read_text(encoding="utf-8").strip()


def _format_sse(event: str, payload: dict) -> str:
    data = json.dumps(payload, ensure_ascii=False)
    return f"event: {event}\ndata: {data}\n\n"


def _format_retrieved_context(docs: list[HistoricalDoc]) -> str:
    blocks: list[str] = []
    for doc in docs:
        blocks.append(
            f"【史料编号】{doc.doc_id}\n"
            f"【标题】{doc.title}\n"
            f"【时期】{doc.period}\n"
            f"【分类】{doc.category}\n"
            f"【内容】{doc.content}\n"
            f"【来源】{doc.source}"
        )
    return "\n\n---\n\n".join(blocks)


def _chunk_text(text: str, size: int = 18) -> list[str]:
    if not text:
        return []
    return [text[i : i + size] for i in range(0, len(text), size)]


async def stream_historian_chat(
    request: ChatRequest,
    retriever: HistoricalRetriever,
) -> AsyncIterator[str]:
    retrieved_docs = retriever.retrieve(
        query=request.question,
        mission_id=request.missionId,
        top_k=3,
    )

    # 1. Immediately emit retrieved citations
    yield _format_sse(
        "citations",
        {"citations": [doc.model_dump() for doc in retrieved_docs]},
    )

    # 2. Anti-hallucination guardrail when no relevant doc exists
    if not retrieved_docs:
        for part in _chunk_text(ANTI_HALLUCINATION_REFUSAL, size=18):
            yield _format_sse("chunk", {"delta": part})
        yield _format_sse("done", {"source": "fallback", "usedDocIds": []})
        return

    # 3. Try LLM streaming if configured
    if settings.llm_configured:
        system_prompt = _load_historian_prompt()
        context_block = _format_retrieved_context(retrieved_docs)
        messages: list[dict[str, str]] = [
            {
                "role": "system",
                "content": f"{system_prompt}\n\n【检索史料】\n{context_block}",
            }
        ]
        for msg in request.history[-6:]:
            messages.append({"role": msg.role, "content": msg.content})
        messages.append({"role": "user", "content": request.question})

        full_text_parts: list[str] = []
        valid_ids = {doc.doc_id for doc in retrieved_docs}

        try:
            async with AsyncOpenAI(
                api_key=settings.llm_api_key,
                base_url=settings.llm_base_url,
                timeout=settings.llm_timeout_sec,
            ) as client:
                stream = await client.chat.completions.create(
                    model=settings.llm_model,
                    messages=messages,
                    temperature=0.2,
                    stream=True,
                )
                async for chunk in stream:
                    if not chunk.choices:
                        continue
                    delta = chunk.choices[0].delta.content
                    if delta:
                        full_text_parts.append(delta)
                        yield _format_sse("chunk", {"delta": delta})

            full_text = "".join(full_text_parts).strip()
            if full_text:
                found_ids = [
                    doc_id
                    for doc_id in dict.fromkeys(_DOC_ID_RE.findall(full_text))
                    if doc_id in valid_ids
                ]
                yield _format_sse(
                    "done",
                    {"source": "llm", "usedDocIds": found_ids},
                )
                return
        except Exception as exc:
            logger.warning("LLM historian stream failed, falling back: %s", exc)
            if full_text_parts:
                # Avoid corrupting a partially streamed answer with duplicate text
                found_ids = [
                    doc_id
                    for doc_id in dict.fromkeys(
                        _DOC_ID_RE.findall("".join(full_text_parts))
                    )
                    if doc_id in valid_ids
                ]
                notice = "\n\n（连接中断，以下切换为内置史料摘要补充）\n\n"
                fallback_text, fallback_ids = answer_historian_fallback(
                    request.question, retrieved_docs
                )
                merged_ids = list(dict.fromkeys(found_ids + fallback_ids))
                yield _format_sse("chunk", {"delta": notice})
                for part in _chunk_text(fallback_text, size=24):
                    yield _format_sse("chunk", {"delta": part})
                yield _format_sse(
                    "done",
                    {"source": "fallback", "usedDocIds": merged_ids},
                )
                return

    # 4. Grounded deterministic fallback
    fallback_text, used_ids = answer_historian_fallback(
        request.question, retrieved_docs
    )
    for part in _chunk_text(fallback_text, size=24):
        yield _format_sse("chunk", {"delta": part})
        await asyncio.sleep(0)
    yield _format_sse("done", {"source": "fallback", "usedDocIds": used_ids})
