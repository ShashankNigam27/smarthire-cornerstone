"""Writes server/src/skillNames.json from the skill list, so the API can check that a written explanation only mentions skills
that are in the candidate's facts. Run again whenever skills.py changes:   python export_skills.py"""
import json
from pathlib import Path

from skills import GAZETTEER

out = Path(__file__).resolve().parent.parent / "server" / "src" / "skillNames.json"
out.write_text(json.dumps({canon: list(aliases) for canon, aliases in GAZETTEER.items()}, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"wrote {len(GAZETTEER)} skills to {out}")
