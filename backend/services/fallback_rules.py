from __future__ import annotations

from models import (
    DiagnoseResponse,
    DrillItem,
    HistoricalDoc,
    MissionConfig,
    TelemetryPayload,
)

ANTI_HALLUCINATION_REFUSAL = (
    "当前内置的红色通信史料库暂未收录这一具体细节，建议进一步查阅《中国工农红军通信史》等权威文献。"
)

# Authentic revolutionary / radio drill words (3-6 uppercase ASCII letters)
_DRILL_WORD_BANK: list[str] = [
    "RED",
    "ARMY",
    "RADIO",
    "CODE",
    "WAVE",
    "SPARK",
    "SIGNAL",
    "YANAN",
    "ZUNYI",
    "VICTOR",
    "LONG",
    "XNCR",
    "STAR",
    "FLASH",
    "DAWN",
    "KEY",
    "TONE",
    "FLAG",
    "HERO",
    "FIRE",
    "NIGHT",
    "LIGHT",
    "PATH",
    "TEAM",
    "WIRE",
    "BEAM",
    "ECHO",
    "POST",
    "UNIT",
    "BASE",
    "MARK",
    "LINK",
    "CALL",
    "COPY",
    "SEND",
    "TIME",
    "HOPE",
    "WORD",
]

_MISSION_HISTORY_COMMENTS: dict[str, str] = {
    "mission_01_longgang": (
        "1930年12月龙冈战斗缴获的“半部电台”只能收不能发，却成为红军无线电事业的起点。"
        "你今天在噪声中辨音抄报的每一次专注，都在重温红军第一代侦听员的精神底色。"
    ),
    "mission_02_longmarch": (
        "长征途中无市电供应，通信战士轮流手摇发电机维持电台心跳。"
        "正如毛泽东盛赞军委二局“打着灯笼走夜路”，稳定可靠的电波正是红军千里机动的保障。"
    ),
    "mission_03_yanan": (
        "1940年12月30日，延安新华广播电台以呼号 XNCR 从王皮湾窑洞冲破封锁。"
        "学会在干扰频段中精准调谐，正是延安通信战士自力更生、坚持发声的真实写照。"
    ),
    "mission_04_shanghai": (
        "1948年冬上海阁楼里的每一次短促发报，都面临测向车与停电排查的生死考验。"
        "严守发报节奏、在危险来临时果断停键，是对李白、秦鸿钧等隐蔽战线先烈最深的致敬。"
    ),
}


def _assign_badge(score: int) -> str:
    if score >= 90:
        return "红军金牌报务员"
    if score >= 80:
        return "优秀报务员"
    if score >= 65:
        return "合格报务员"
    return "见习报务员"


def _pick_drills(
    telemetry: TelemetryPayload,
    is_receive_only: bool,
) -> list[DrillItem]:
    confused_letters: list[str] = []
    for item in telemetry.confusedChars:
        ch = (item.expected or "").strip().upper()
        if len(ch) == 1 and ch.isalpha() and ch not in confused_letters:
            confused_letters.append(ch)
        actual_ch = (item.actual or "").strip().upper()
        if len(actual_ch) == 1 and actual_ch.isalpha() and actual_ch not in confused_letters:
            confused_letters.append(actual_ch)

    selected: list[DrillItem] = []
    used_words: set[str] = set()

    # Prioritize words covering the user's confused letters
    for letter in confused_letters:
        if len(selected) >= 3:
            break
        candidates = [
            w for w in _DRILL_WORD_BANK if letter in w and w not in used_words
        ]
        # Prefer words that contain more of the confused letters overall
        candidates.sort(
            key=lambda w: (-sum(1 for c in confused_letters if c in w), len(w))
        )
        if candidates:
            word = candidates[0]
            used_words.add(word)
            matched = [c for c in confused_letters if c in word]
            matched_str = " / ".join(matched)
            if is_receive_only:
                reason = f"强化易混淆字母 {matched_str} 的听音分辨，巩固完整抄收手感。"
            else:
                reason = f"针对易混淆字母 {matched_str} 设计的专项点划节奏词组。"
            selected.append(DrillItem(word=word, reason=reason))

    # Fill remaining slots up to exactly 3 drills
    fallback_reasons = [
        ("RADIO", "巩固经典通信呼号节奏，保持点划清晰分明。"),
        ("SIGNAL", "训练长短划交替转换，提升连续拍发与抄收稳定性。"),
        ("VICTOR", "贴近实战电文长度，锻炼收尾阶段的点划精准度。"),
        ("YANAN", "以延安电波为题练习高频字母 A/N/Y 的节奏衔接。"),
    ]
    for word, reason in fallback_reasons:
        if len(selected) >= 3:
            break
        if word not in used_words:
            used_words.add(word)
            selected.append(DrillItem(word=word, reason=reason))

    return selected[:3]


def diagnose_with_rules(
    telemetry: TelemetryPayload,
    mission: MissionConfig | None,
) -> DiagnoseResponse:
    is_receive_only = (
        (mission is not None and mission.mode == "receive_only")
        or (telemetry.mode == "receive_only")
        or (telemetry.dotAvgMs <= 0 and telemetry.dashAvgMs <= 0)
    )

    acc_pct = telemetry.accuracy * 100.0
    score_f = acc_pct * 0.65

    diagnosis: list[str] = []
    metrics = telemetry.missionMetrics

    if is_receive_only:
        # Score based on accuracy + replay penalty + gentle speed factor
        replay_count = metrics.replayCount or 0
        replay_score = max(0.0, 25.0 - replay_count * 4.0)
        speed_bonus = 10.0 if telemetry.durationSec <= 60 else max(4.0, 10.0 - (telemetry.durationSec - 60) * 0.08)
        score_f += replay_score + speed_bonus

        diagnosis.append(
            f"本次只收不发抄报准确率为 {acc_pct:.0f}%，目标电文“{telemetry.targetText}”，"
            f"实抄“{telemetry.decodedText or '（空）'}”，用时 {telemetry.durationSec:.1f} 秒。"
        )
        if replay_count == 0:
            diagnosis.append("重听次数为 0，在静电噪声与衰落环境中一次性完成抄收，耳功扎实。")
        elif replay_count <= 2:
            diagnosis.append(
                f"共重听 {replay_count} 次完成译抄，听觉辨识稳健，后续可尝试在首次播放时同步记录骨架点划。"
            )
        else:
            diagnosis.append(
                f"共重听 {replay_count} 次，建议先熟悉数字与字母的首划特征，减少回听依赖。"
            )
    else:
        # Keying ratio closeness to 3:1 ideal
        ratio = telemetry.dashToDotRatio
        ratio_diff = abs(ratio - 3.0) if ratio > 0 else 2.5
        ratio_score = max(0.0, 20.0 - ratio_diff * 9.0)

        # WPM consistency (ideal beginner/immersive range: 6-22 WPM)
        wpm = telemetry.wpm
        if 8.0 <= wpm <= 24.0:
            wpm_score = 15.0
        elif wpm > 24.0:
            wpm_score = max(8.0, 15.0 - (wpm - 24.0) * 0.5)
        else:
            wpm_score = max(5.0, wpm * 1.6)

        score_f += ratio_score + wpm_score

        # Mission-specific deductions/bonuses
        if metrics.maxExposure is not None:
            if metrics.maxExposure >= 85:
                score_f -= 8.0
            elif metrics.maxExposure >= 65:
                score_f -= 4.0
        if metrics.powerOutages is not None and metrics.powerOutages > 0:
            score_f -= min(12.0, metrics.powerOutages * 4.0)
        if metrics.avgSnr is not None:
            if metrics.avgSnr < 0.65:
                score_f -= 8.0
            elif metrics.avgSnr < 0.72:
                score_f -= 3.0

        diagnosis.append(
            f"发报准确率 {acc_pct:.0f}%，平均速率 {wpm:.1f} WPM（用时 {telemetry.durationSec:.1f} 秒）。"
        )

        if ratio > 0:
            if ratio < 2.3:
                diagnosis.append(
                    f"点划比例偏短：平均点长 {telemetry.dotAvgMs:.0f} ms，划长 {telemetry.dashAvgMs:.0f} ms，"
                    f"划点比 {ratio:.2f}:1（标准为 3.00:1），建议适当延长“划”的按压保持时间。"
                )
            elif ratio > 3.8:
                diagnosis.append(
                    f"划声偏长：平均点长 {telemetry.dotAvgMs:.0f} ms，划长 {telemetry.dashAvgMs:.0f} ms，"
                    f"划点比 {ratio:.2f}:1（标准为 3.00:1），可加快长划收键以提升发报流畅度。"
                )
            else:
                diagnosis.append(
                    f"点划节奏均衡：平均点长 {telemetry.dotAvgMs:.0f} ms，划长 {telemetry.dashAvgMs:.0f} ms，"
                    f"划点比 {ratio:.2f}:1，已接近标准 3:1 比例。"
                )

    # Add mission-specific or confused-char diagnostic note (keep total 2-3 items)
    mission_note = ""
    if metrics.maxExposure is not None:
        if metrics.maxExposure >= 80:
            mission_note = (
                f"测向车最高暴露度达 {metrics.maxExposure:.0f}%，险些被锁定位置；发报时宜采取“短促拍发、间歇停键”的隐蔽纪律。"
            )
        else:
            mission_note = (
                f"隐蔽控制出色，测向车最高暴露度仅 {metrics.maxExposure:.0f}%，有效规避了交叉定位。"
            )
    elif metrics.powerOutages is not None:
        if metrics.powerOutages > 0:
            mission_note = (
                f"长征行军电台共发生 {metrics.powerOutages} 次断电（手摇 {metrics.crankCount or 0} 次），建议提前补摇蓄电再进入长字符拍发。"
            )
        else:
            mission_note = (
                f"能源管理稳健，全程零断电（手摇 {metrics.crankCount or 0} 次），保障了密令完整发报。"
            )
    elif metrics.avgSnr is not None:
        if metrics.avgSnr < 0.68:
            mission_note = (
                f"平均信噪比为 {metrics.avgSnr:.2f}，低于理想抗干扰门限，下次请先微调旋钮避开敌台干扰峰。"
            )
        else:
            mission_note = (
                f"调谐清晰，平均信噪比达 {metrics.avgSnr:.2f}，延安呼号信号顺利越过干扰带。"
            )

    if telemetry.confusedChars and len(diagnosis) < 3:
        pairs = "、".join(
            f"{c.expected}({c.expectedCode})→{c.actual}({c.actualCode})"
            for c in telemetry.confusedChars[:3]
        )
        diagnosis.append(f"易混淆字符：{pairs}，建议结合专项练习强化分辨。")
    elif mission_note and len(diagnosis) < 3:
        diagnosis.append(mission_note)

    if len(diagnosis) < 2:
        diagnosis.append(
            f"目标电文“{telemetry.targetText}”，实抄“{telemetry.decodedText or '（空）'}”。保持手腕放松，继续巩固。"
        )

    score = max(0, min(100, round(score_f)))
    badge = _assign_badge(score)
    drills = _pick_drills(telemetry, is_receive_only)

    mission_id = mission.id if mission else telemetry.missionId
    history_comment = _MISSION_HISTORY_COMMENTS.get(
        mission_id,
        "从“半部电台”到西柏坡电波，每一次稳健的点划都承载着革命通信兵沉着精准的职业信念。",
    )

    return DiagnoseResponse(
        score=score,
        badge=badge,
        diagnosis=diagnosis[:3],
        drills=drills,
        historyComment=history_comment,
        source="fallback",
    )


def answer_historian_fallback(
    question: str,
    retrieved_docs: list[HistoricalDoc],
) -> tuple[str, list[str]]:
    if not retrieved_docs:
        return ANTI_HALLUCINATION_REFUSAL, []

    used_ids: list[str] = [doc.doc_id for doc in retrieved_docs]
    parts: list[str] = ["根据内置红色通信史料库，与你提问相关的史实如下：\n"]

    for doc in retrieved_docs:
        # Clean concise summary strictly grounded in verified doc content
        parts.append(
            f"**{doc.title}**（{doc.period}）[{doc.doc_id}]\n"
            f"{doc.content} [{doc.doc_id}]\n"
            f"*参考来源：{doc.source}*\n"
        )

    return "\n".join(parts).strip(), used_ids
