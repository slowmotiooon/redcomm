from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass

from models import HistoricalDoc

_ALNUM_RE = re.compile(r"[a-z0-9]+")
_ZH_SEQ_RE = re.compile(r"[\u4e00-\u9fff]+")

_ZH_STOP_CHARS = frozenset(
    "的了是在有和与及或也就都而但把被对向从到于以为之着过吗呢吧啊呀哦么什怎哪这那你我他她它们请给让很更最能会要可以不没无还又再已曾正"
)

_GENERIC_MISSION_TERMS = (
    "历史背景",
    "这一关",
    "本关",
    "这关",
    "当前关卡",
    "介绍一下",
    "介绍下",
    "讲讲",
    "说说",
    "背景",
    "发生了什么",
    "任务",
    "原型",
    "故事",
)


def tokenize(text: str) -> tuple[list[str], set[str]]:
    """Tokenize mixed Chinese/English text into BM25 tokens and strong tokens.

    Returns:
        (all_tokens, strong_tokens) where strong_tokens contains alphanumeric
        tokens (lowercase) and Chinese character bigrams.
    """
    lowered = text.lower()
    alnum_tokens = _ALNUM_RE.findall(lowered)

    zh_unigrams: list[str] = []
    zh_bigrams: list[str] = []
    for seq in _ZH_SEQ_RE.findall(lowered):
        for ch in seq:
            if ch not in _ZH_STOP_CHARS:
                zh_unigrams.append(ch)
        if len(seq) >= 2:
            for i in range(len(seq) - 1):
                pair = seq[i : i + 2]
                # Skip pairs composed solely of stop chars
                if not (pair[0] in _ZH_STOP_CHARS and pair[1] in _ZH_STOP_CHARS):
                    zh_bigrams.append(pair)

    all_tokens = alnum_tokens + zh_unigrams + zh_bigrams
    strong_tokens = set(alnum_tokens) | set(zh_bigrams)
    return all_tokens, strong_tokens


@dataclass
class _IndexedDoc:
    doc: HistoricalDoc
    tf: Counter[str]
    length: int
    vocab: set[str]
    strong_vocab: set[str]


class HistoricalRetriever:
    """Pure-Python BM25 retriever tailored for Chinese/English historical docs."""

    def __init__(self, docs: list[HistoricalDoc], k1: float = 1.5, b: float = 0.75) -> None:
        self.docs = docs
        self.k1 = k1
        self.b = b
        self._indexed: list[_IndexedDoc] = []
        self._df: Counter[str] = Counter()
        self._build_index()

    def _build_index(self) -> None:
        for doc in self.docs:
            kw_text = " ".join(doc.keywords)
            # Weight keywords 3x, title 2x, content/category/period 1x
            weighted_parts: list[str] = [
                kw_text,
                kw_text,
                kw_text,
                doc.title,
                doc.title,
                doc.category,
                doc.period,
                doc.content,
            ]
            combined_tokens: list[str] = []
            strong_vocab: set[str] = set()
            for part in weighted_parts:
                toks, strong = tokenize(part)
                combined_tokens.extend(toks)
                strong_vocab.update(strong)

            tf = Counter(combined_tokens)
            indexed = _IndexedDoc(
                doc=doc,
                tf=tf,
                length=len(combined_tokens),
                vocab=set(tf.keys()),
                strong_vocab=strong_vocab,
            )
            self._indexed.append(indexed)
            for term in indexed.vocab:
                self._df[term] += 1

        self._n = len(self._indexed)
        self._avg_dl = (
            sum(item.length for item in self._indexed) / self._n if self._n > 0 else 1.0
        )

    def _idf(self, term: str) -> float:
        df = self._df.get(term, 0)
        if df == 0:
            return 0.0
        return math.log((self._n - df + 0.5) / (df + 0.5) + 1.0)

    def _is_generic_mission_query(self, query: str) -> bool:
        stripped = query.strip()
        if not stripped:
            return False
        return any(term in stripped for term in _GENERIC_MISSION_TERMS)

    def retrieve(
        self,
        query: str,
        mission_id: str | None = None,
        top_k: int = 3,
        min_score: float = 2.2,
    ) -> list[HistoricalDoc]:
        if not query or not query.strip() or self._n == 0:
            return []

        q_tokens, q_strong = tokenize(query)
        q_unique = list(dict.fromkeys(q_tokens))
        is_generic = bool(mission_id) and self._is_generic_mission_query(query)

        # If the user asks a generic question about the current mission (no extra specific topic),
        # directly prioritize docs associated with that mission.
        remaining_strong: set[str] = set()
        if is_generic:
            residual = query
            for term in _GENERIC_MISSION_TERMS:
                residual = residual.replace(term, " ")
            _, remaining_strong = tokenize(residual)
            if not remaining_strong:
                mission_docs = [item.doc for item in self._indexed if mission_id in item.doc.mission_ids]
                return mission_docs[:top_k]

        scored: list[tuple[float, HistoricalDoc]] = []
        for item in self._indexed:
            base_score = 0.0
            matched_strong = 0
            matched_terms = 0
            for term in q_unique:
                freq = item.tf.get(term, 0)
                if freq <= 0:
                    continue
                matched_terms += 1
                if term in q_strong:
                    matched_strong += 1
                idf = self._idf(term)
                denom = freq + self.k1 * (1.0 - self.b + self.b * item.length / self._avg_dl)
                term_score = idf * (freq * (self.k1 + 1.0)) / denom
                # Slightly emphasize strong (bigram / alphanumeric) matches over bare unigrams
                if term in q_strong:
                    term_score *= 1.35
                base_score += term_score

            # Guard against false positives from isolated ultra-common single characters
            is_mission_doc = bool(mission_id and mission_id in item.doc.mission_ids)

            if is_generic and is_mission_doc and base_score > 0.0:
                scored.append((base_score + 6.0, item.doc))
                continue

            if base_score <= 0.0:
                continue

            if q_strong and matched_strong == 0:
                # Query had bigrams or English/digit terms, none matched this doc
                continue

            if not q_strong and matched_terms == 0:
                continue

            final_score = base_score
            if is_mission_doc:
                # Small tie-breaking boost only when the doc already has relevance
                final_score += 1.2

            if final_score >= min_score:
                scored.append((final_score, item.doc))

        scored.sort(key=lambda pair: pair[0], reverse=True)
        return [doc for _, doc in scored[:top_k]]
