#!/usr/bin/env python3
"""
Convert Vol 9 & Vol 10 Reading JSON files (FULL_VOL_*.json) into the
standard reading/data-r/vol{v}-test{t}/vol{v}-test{t}-p{p}.json format
and generate reading/data-r/vol-catalog-extra.json with real titles.
"""

import argparse
import glob
import html
import json
import os
import re
from pathlib import Path

DEFAULT_SRC = r"C:\Users\ADMIN\Downloads"
REPO_ROOT = Path(__file__).resolve().parent.parent
DATA_R_DIR = REPO_ROOT / "reading" / "data-r"

FILENAME_RE = re.compile(r"^FULL_VOL_(\d+)_TEST_(\d+)_PASSAGE_(\d+)\.json$", re.IGNORECASE)
GAP_SPAN_RE = re.compile(r'<span[^>]*gap-placeholder[^>]*>.*?</span>', re.IGNORECASE | re.DOTALL)

TYPE_LABELS = {
    "TRUE_FALSE": "True/False/Not Given",
    "YES_NO": "Yes/No/Not Given",
    "MATCHING_INFO": "Matching Information",
    "MATCHING_FEATURES": "Matching Features",
    "MATCHING_ENDINGS": "Matching Sentence Endings",
    "MATCHING_HEADING": "Matching Headings",
    "MULTIPLE_CHOICE_ONE": "Multiple Choice",
    "MULTIPLE_CHOICE_MANY": "Multiple Choice (Multi)",
    "FILL_IN_THE_BLANK": "Diagram / Note Completion",
    "SUMMARY_COMPLETION": "Summary / Note Completion",
}


def clean_title(raw_title: str, fallback: str) -> str:
    if not raw_title:
        return fallback
    first_line = str(raw_title).strip().splitlines()[0].strip()
    return first_line or fallback


def build_passage_html(part: dict, passage_num: int, start_q: int, end_q: int) -> str:
    chunks = [f"<h2>READING PASSAGE {passage_num}</h2>"]

    instr = (part.get("instruction") or {}).get("content") or ""
    if instr:
        instr = instr.replace("{start_question}", str(start_q)).replace("{end_question}", str(end_q))
        chunks.append(instr)

    raw_title = (part.get("title") or "").strip()
    if raw_title:
        lines = [ln.strip() for ln in raw_title.splitlines() if ln.strip()]
        if lines:
            chunks.append(f"<h3>{html.escape(lines[0])}</h3>")
        for sub in lines[1:]:
            chunks.append(f"<p><em>{html.escape(sub)}</em></p>")

    for vocab in part.get("vocabs") or []:
        for child in vocab.get("children") or []:
            val = (child.get("value") or "").strip()
            if val:
                chunks.append(val)

    return "".join(chunks)


def format_options_box(options: list, heading: str = "") -> str:
    if not options:
        return ""
    items_html = "".join(
        f'<div style="margin:2px 0;"><b>{html.escape(str(opt.get("option", "")))}.</b> {html.escape(str(opt.get("text", "")))}</div>'
        for opt in options
    )
    title_html = f'<div style="font-weight:800; color:#4338CA; margin-bottom:6px;">{html.escape(heading)}</div>' if heading else ""
    return (
        '<div style="background:#F8FAFC; border:1.5px solid #CBD5E1; border-radius:10px; padding:10px 14px; margin:8px 0 12px 0; font-size:13.5px;">'
        f"{title_html}{items_html}</div>"
    )


def strip_first_heading_from_desc(desc: str) -> str:
    if not desc:
        return ""
    cleaned = re.sub(r"^\s*<h[1-6][^>]*>.*?</h[1-6]>\s*", "", desc, count=1, flags=re.IGNORECASE | re.DOTALL)
    cleaned = re.sub(r"^\s*<strong>\s*Questions?\s*\d+[^<]*</strong>\s*(?:<br\s*/?>)?\s*", "", cleaned, count=1, flags=re.IGNORECASE)
    return cleaned.strip()


def extract_answer(q: dict, is_multi_many: bool):
    ca_list = q.get("correct_answers")
    ca_single = str(q.get("correct_answer") or "").strip()
    if is_multi_many:
        if isinstance(ca_list, list) and ca_list:
            return [str(x).strip() for x in ca_list if str(x).strip()]
        return [ca_single] if ca_single else []
    if isinstance(ca_list, list) and len(ca_list) > 1:
        return [str(x).strip() for x in ca_list if str(x).strip()]
    if isinstance(ca_list, list) and len(ca_list) == 1 and not ca_single:
        return str(ca_list[0]).strip()
    return ca_single


def convert_passage(src_path: Path, vol: int, test: int, passage: int):
    with open(src_path, "r", encoding="utf-8") as fp:
        raw = json.load(fp)

    parts = (raw.get("content") or {}).get("parts") or []
    if not parts:
        raise ValueError(f"No parts found in {src_path}")
    part = parts[0]

    all_orders = []
    for qs in part.get("question_sets") or []:
        for q in qs.get("questions") or []:
            if q.get("order") is not None:
                all_orders.append(int(q["order"]))
    start_q = min(all_orders) if all_orders else 1
    end_q = max(all_orders) if all_orders else 13

    real_title = clean_title(part.get("title"), f"Passage {passage}")
    display_title = f"Vol {vol} Test {test} - Passage {passage}: {real_title}"

    answers = {}
    groups = []
    questions = {}
    qtype_labels = []

    for g_idx, qs in enumerate(part.get("question_sets") or [], start=1):
        qs_type = (qs.get("question_type") or "").upper()
        qs_list = qs.get("questions") or []
        if not qs_list:
            continue

        q_orders = [int(q.get("order")) for q in qs_list if q.get("order") is not None]
        g_start = min(q_orders) if q_orders else 1
        g_end = max(q_orders) if q_orders else g_start
        g_title = (qs.get("title") or "").strip() or (
            f"Questions {g_start}–{g_end}" if g_start != g_end else f"Question {g_start}"
        )
        g_instr = strip_first_heading_from_desc(qs.get("description") or "")
        q_ids = [f"q{int(q['order'])}" for q in qs_list]
        first_q_type = (qs_list[0].get("question_type") or "").upper()

        label = TYPE_LABELS.get(first_q_type)
        if label and label not in qtype_labels:
            qtype_labels.append(label)

        group_obj = {
            "id": f"g{g_idx}",
            "title": g_title,
            "instructions": g_instr,
            "questionIds": q_ids,
        }

        if qs_type == "SINGLE_SELECTION":
            group_obj["type"] = "yes_no_not_given" if first_q_type == "YES_NO" else "true_false_not_given"

        elif qs_type == "TABLE_SELECTION":
            group_obj["type"] = "matching_info"
            group_obj["paragraphs"] = [str(o.get("option", "")).strip() for o in (qs.get("options") or [])]

        elif qs_type in ("MATCHING_HEADINGS", "MATCHING_FEATURES"):
            group_obj["type"] = "matching_info"
            opts = qs.get("options") or []
            group_obj["paragraphs"] = [str(o.get("option", "")).strip() for o in opts]
            box_heading = "List of Headings" if qs_type == "MATCHING_HEADINGS" else "List of Options"
            group_obj["instructions"] = (g_instr + format_options_box(opts, box_heading)).strip()

        elif qs_type == "MATCHING_ENDINGS":
            group_obj["type"] = "matching_endings"
            group_obj["options"] = [
                f"{o.get('option', '')}. {o.get('text', '')}" for o in (qs.get("options") or [])
            ]

        elif qs_type == "SINGLE_CHOICE":
            group_obj["type"] = "mcq"

        elif qs_type == "MULTIPLE_CHOICE_MANY":
            group_obj["type"] = "mcq_multi"
            max_sel = qs.get("max_selections") or len(q_ids)
            group_obj["maxSelections"] = int(max_sel)
            group_obj["options"] = [
                f"{o.get('option', '')}. {o.get('text', '')}" for o in (qs.get("options") or [])
            ]
            # Append question prompt if present on first question
            q_prompt = (qs_list[0].get("text") or "").strip()
            if q_prompt and q_prompt.lower() not in g_instr.lower():
                group_obj["instructions"] = (g_instr + f"<p><strong>{html.escape(q_prompt)}</strong></p>").strip()

        else:
            # FILL_BLANK, GAP_FILLING, NOTE_COMPLETION, SUMMARY_COMPLETION
            group_obj["type"] = "summary"
            raw_content = (qs.get("content") or "").strip()
            opts = qs.get("options") or []
            word_box = format_options_box(opts, "Word Box") if opts else ""

            if raw_content and GAP_SPAN_RE.search(raw_content):
                q_iter = iter(qs_list)

                def _replace_gap(match):
                    try:
                        q_item = next(q_iter)
                        q_num = int(q_item["order"])
                        return f"<b>{q_num}.</b> {{{{q{q_num}}}}}"
                    except StopIteration:
                        return match.group(0)

                template_html = GAP_SPAN_RE.sub(_replace_gap, raw_content)
                group_obj["template"] = word_box + template_html
            elif raw_content:
                lines_html = "".join(
                    f"<p><b>{int(q['order'])}.</b> {html.escape(q.get('text') or '')} {{{{q{int(q['order'])}}}}}</p>"
                    for q in qs_list
                )
                group_obj["template"] = word_box + raw_content + lines_html
            else:
                lines_html = "".join(
                    f"<p><b>{int(q['order'])}.</b> {html.escape(q.get('text') or '')} {{{{q{int(q['order'])}}}}}</p>"
                    for q in qs_list
                )
                group_obj["template"] = word_box + lines_html

        groups.append(group_obj)

        is_multi_many = qs_type == "MULTIPLE_CHOICE_MANY"
        for q in qs_list:
            q_num = int(q["order"])
            q_key = f"q{q_num}"
            ans = extract_answer(q, is_multi_many)
            answers[q_key] = ans

            steps = []
            short_exp = (q.get("short_explain") or "").strip()
            full_exp = (q.get("explain") or "").strip()
            if short_exp:
                steps.append(short_exp)
            if full_exp:
                steps.append(full_exp)

            q_obj = {
                "num": q_num,
                "text": (q.get("text") or "").strip(),
                "finalAnswer": ans[0] if isinstance(ans, list) and ans else ans,
                "explanation": {"steps": steps},
            }

            if qs_type == "SINGLE_CHOICE" and q.get("options"):
                q_obj["options"] = [
                    f"{o.get('option', '')}. {o.get('text', '')}" for o in q["options"]
                ]

            if qs_type in ("FILL_BLANK", "GAP_FILLING", "NOTE_COMPLETION", "SUMMARY_COMPLETION"):
                q_obj["inputWidth"] = "90px" if qs.get("options") else "140px"

            questions[q_key] = q_obj

    out_data = {
        "title": display_title,
        "answers": answers,
        "passageHtml": build_passage_html(part, passage, start_q, end_q),
        "groups": groups,
        "questions": questions,
    }

    meta = {
        "title": real_title,
        "desc": ", ".join(qtype_labels) if qtype_labels else f"IELTS Reading Practice Passage {passage}",
    }
    return out_data, meta


def main():
    parser = argparse.ArgumentParser(description="Convert Vol 9 & 10 Reading JSONs into web format.")
    parser.add_argument("--src", default=DEFAULT_SRC, help="Source directory containing FULL_VOL_*.json")
    args = parser.parse_args()

    src_files = sorted(glob.glob(os.path.join(args.src, "FULL_VOL_*.json")))
    catalog_extra = {}
    converted = 0

    for fp in src_files:
        name = os.path.basename(fp)
        m = FILENAME_RE.match(name)
        if not m:
            continue
        vol, test, passage = int(m.group(1)), int(m.group(2)), int(m.group(3))

        out_data, meta = convert_passage(Path(fp), vol, test, passage)
        out_dir = DATA_R_DIR / f"vol{vol}-test{test}"
        out_dir.mkdir(parents=True, exist_ok=True)
        out_path = out_dir / f"vol{vol}-test{test}-p{passage}.json"

        with open(out_path, "w", encoding="utf-8") as out_fp:
            json.dump(out_data, out_fp, ensure_ascii=False, indent=2)

        catalog_extra[f"vol{vol}-test{test}-p{passage}"] = meta
        converted += 1

    extra_path = DATA_R_DIR / "vol-catalog-extra.json"
    with open(extra_path, "w", encoding="utf-8") as fp:
        json.dump(catalog_extra, fp, ensure_ascii=False, indent=2)

    print(f"Converted {converted} passage files into {DATA_R_DIR}")
    print(f"Wrote catalog metadata to {extra_path}")


if __name__ == "__main__":
    main()
