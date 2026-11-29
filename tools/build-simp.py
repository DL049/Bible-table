"""Build simp.json: a character map from Traditional to Simplified Chinese covering every
character used in bible.json (and the book introductions in app.js), for the 繁/简 switch.

Usage: python -I build-simp.py bible.json app.js simp.json   (needs: pip install zhconv)
"""
import json
import sys

import zhconv


def main(bible, appjs, out):
    text = open(bible, encoding="utf-8").read() + open(appjs, encoding="utf-8").read()
    chars = sorted({c for c in text if "㐀" <= c <= "鿿"})
    m = {}
    for c in chars:
        s = zhconv.convert(c, "zh-cn")
        if len(s) == 1 and s != c:
            m[c] = s
    # characters whose simplified form depends on context; keep the Bible's usual reading
    m.update({"乾": "干", "後": "后", "裡": "里", "裏": "里", "著": "着", "於": "于", "麼": "么"})
    m["乾"] = "干"
    with open(out, "w", encoding="utf-8") as f:
        json.dump(m, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(chars)} distinct characters, {len(m)} mapped")


if __name__ == "__main__":
    main(*sys.argv[1:4])
