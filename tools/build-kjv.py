"""Build kjv.json (King James Version, public domain) for the bilingual view
from the bolls.life KJV.json dump. Strong's numbers and translator footnotes are removed.

Output: {"version": "KJV", "books": [[ [verse1, verse2, ...] per chapter ] per book]}
where chapters[ci][v-1] is the text of verse v ("" if the source has no such verse).

Usage: python -I build-kjv.py <path/to/KJV.json> <out/kjv.json>
"""
import json
import re
import sys

EXPECTED = [50, 40, 27, 36, 34, 24, 21, 4, 31, 24, 22, 25, 29, 36, 10, 13, 10, 42, 150, 31,
            12, 8, 66, 52, 5, 48, 12, 14, 3, 9, 1, 4, 7, 3, 3, 3, 2, 14, 4,
            28, 16, 24, 21, 28, 16, 16, 13, 6, 6, 4, 4, 5, 3, 6, 4, 3, 1, 13, 5, 5, 3, 5, 1, 1, 1, 22]


def clean(t: str) -> str:
    t = re.sub(r"<S>.*?</S>", "", t)              # Strong's numbers
    t = re.sub(r"<sup>.*?</sup>", "", t, flags=re.S)  # translator footnotes
    t = re.sub(r"<[^>]+>", "", t)                 # keep text of <i>, <b>
    t = re.sub(r"\s+", " ", t)
    t = re.sub(r"\s+([,.;:?!)])", r"\1", t)
    return t.strip()


def main(src, out):
    rows = [r for r in json.load(open(src, encoding="utf-8")) if 1 <= r["book"] <= 66]
    books = {}
    for r in rows:
        books.setdefault(r["book"], {}).setdefault(r["chapter"], {})[r["verse"]] = clean(r["text"])
    result = []
    for i, b in enumerate(range(1, 67)):
        chs = books[b]
        assert max(chs) >= EXPECTED[i], (b, max(chs))  # some books carry apocryphal extra chapters; keep the canonical ones
        result.append([[chs[c].get(v, "") for v in range(1, max(chs[c]) + 1)] for c in range(1, EXPECTED[i] + 1)])
    result[16][9] = result[16][9][:3]  # Esther 10:4-13 in the source are apocryphal additions
    assert sum(len(c) for bk in result for c in bk) == 31102
    empty = sum(1 for bk in result for ch in bk for t in ch if not t)
    bad = [t for bk in result for ch in bk for t in ch if re.search(r"[<>]|�", t)]
    assert not bad, bad[:3]
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"version": "KJV", "books": result}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"books={len(result)} verses={sum(len(c) for bk in result for c in bk)} empty={empty}")
    print(result[42][2][15])


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
