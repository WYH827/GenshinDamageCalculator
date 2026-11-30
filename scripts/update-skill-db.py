"""Refresh the bundled Chinese talent parameters from a pinned genshin-db revision."""
import argparse
import concurrent.futures
import json
from pathlib import Path
from urllib.request import urlopen

REVISION = "8e5badd60b5d894284ccc927a56c9683529d2592"
ROOT = Path(__file__).resolve().parents[1]
BASE = f"https://raw.githubusercontent.com/theBowja/genshin-db/{REVISION}/"
parser = argparse.ArgumentParser()
parser.add_argument("--cache", type=Path, help="Optional directory containing cached source files")
args = parser.parse_args()

def source(path, name):
    cached = args.cache / name if args.cache else None
    if cached and cached.is_file():
        return cached.read_bytes()
    with urlopen(BASE + path, timeout=30) as response:
        return response.read()

def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"))+"\n", encoding="utf-8")

stats = json.loads(source("src/data/stats/talents.json", "stats.json"))
out = ROOT / "public/skill-data"
out.mkdir(exist_ok=True)

talent_icons = json.loads(source("src/data/image/talents.json", "talent-icons.json"))
rank_icons = json.loads(source("src/data/image/constellations.json", "rank-icons.json"))
def extract(key):
    data = json.loads(source(f"src/data/ChineseSimplified/talents/{key}.json", f"{key}.json"))
    groups = []
    for slot, params in stats[key].items():
        talent = data[slot]
        labels = talent.get("attributes", {}).get("labels", [])
        if labels:
            groups.append(dict(slot=slot, name=talent["name"], labels=labels, params=params))
    save(out / f"{key}.json", groups)
    return {"key": key, "name": data["name"]}

with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
    index = list(pool.map(extract, sorted(stats)))
save(ROOT / "src/data/skill-db-index.json", index)
save(ROOT / "src/data/ability-icons.json", {
    key: {
        "skills": {slot: talent_icons[key]["filename_" + slot] for slot in stats[key]},
        "ranks": [rank_icons[key]["filename_c" + str(rank)] for rank in range(1, 7)]
    } for key in sorted(stats)
})
(out / "LICENSE.txt").write_bytes(source("LICENSE", "license.txt"))
