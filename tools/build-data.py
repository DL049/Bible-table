"""Build bible.json (whole Bible, Chinese Union Version 1919, Traditional, public domain)
from the bolls.life CUV.json dump.

Usage: python -I build-data.py <path/to/CUV.json> <out/bible.json>
"""
import json
import re
import sys

# (full name, short abbreviation) in canonical order, 1..66
NAMES = [
    ("創世記", "創"), ("出埃及記", "出"), ("利未記", "利"), ("民數記", "民"), ("申命記", "申"),
    ("約書亞記", "書"), ("士師記", "士"), ("路得記", "得"), ("撒母耳記上", "撒上"), ("撒母耳記下", "撒下"),
    ("列王紀上", "王上"), ("列王紀下", "王下"), ("歷代志上", "代上"), ("歷代志下", "代下"), ("以斯拉記", "拉"),
    ("尼希米記", "尼"), ("以斯帖記", "斯"), ("約伯記", "伯"), ("詩篇", "詩"), ("箴言", "箴"),
    ("傳道書", "傳"), ("雅歌", "歌"), ("以賽亞書", "賽"), ("耶利米書", "耶"), ("耶利米哀歌", "哀"),
    ("以西結書", "結"), ("但以理書", "但"), ("何西阿書", "何"), ("約珥書", "珥"), ("阿摩司書", "摩"),
    ("俄巴底亞書", "俄"), ("約拿書", "拿"), ("彌迦書", "彌"), ("那鴻書", "鴻"), ("哈巴谷書", "哈"),
    ("西番雅書", "番"), ("哈該書", "該"), ("撒迦利亞書", "亞"), ("瑪拉基書", "瑪"),
    ("馬太福音", "太"), ("馬可福音", "可"), ("路加福音", "路"), ("約翰福音", "約"),
    ("使徒行傳", "徒"), ("羅馬書", "羅"), ("哥林多前書", "林前"), ("哥林多後書", "林後"),
    ("加拉太書", "加"), ("以弗所書", "弗"), ("腓立比書", "腓"), ("歌羅西書", "西"),
    ("帖撒羅尼迦前書", "帖前"), ("帖撒羅尼迦後書", "帖後"), ("提摩太前書", "提前"),
    ("提摩太後書", "提後"), ("提多書", "多"), ("腓利門書", "門"), ("希伯來書", "來"),
    ("雅各書", "雅"), ("彼得前書", "彼前"), ("彼得後書", "彼後"), ("約翰一書", "約壹"),
    ("約翰二書", "約貳"), ("約翰三書", "約參"), ("猶大書", "猶"), ("啟示錄", "啟"),
]
EXPECTED = [50, 40, 27, 36, 34, 24, 21, 4, 31, 24, 22, 25, 29, 36, 10, 13, 10, 42, 150, 31,
            12, 8, 66, 52, 5, 48, 12, 14, 3, 9, 1, 4, 7, 3, 3, 3, 2, 14, 4,
            28, 16, 24, 21, 28, 16, 16, 13, 6, 6, 4, 4, 5, 3, 6, 4, 3, 1, 13, 5, 5, 3, 5, 1, 1, 1, 22]

# The source has a few undecodable characters (U+FFFD); restore them by verse.
FFFD_FIX = {(24, 29, 6): "裡", (40, 6, 19): "鏽", (40, 6, 20): "鏽", (51, 1, 29): "裡", (59, 5, 3): "鏽"}


def clean(t: str) -> str:
    t = re.sub(r"<[^>]+>", "", t)          # strip any markup
    t = t.replace(" ", "")                 # source puts ASCII spaces between characters
    return t.strip()


def main(src, out):
    rows = json.load(open(src, encoding="utf-8"))
    books = {}
    for r in rows:
        books.setdefault(r["book"], {}).setdefault(r["chapter"], []).append((r["verse"], clean(r["text"])))

    result = []
    for i, b in enumerate(range(1, 67)):
        chs = books[b]
        n = max(chs)
        assert sorted(chs) == list(range(1, n + 1)), f"book {b} chapters gap"
        assert n == EXPECTED[i], f"{NAMES[i][0]}: {n} chapters, expected {EXPECTED[i]}"
        chapters = []
        for c in range(1, n + 1):
            out_vs = []
            for v, t in sorted(chs[c]):
                # "a" marks a verse the CUV merged into the previous one: label it "1-2".
                if t == "a" and out_vs:
                    first = str(out_vs[-1][0]).split("-")[0]
                    out_vs[-1][0] = f"{first}-{v}"
                    continue
                # 3 John 1:14 carries verse 15 inline as "[(IIIJohn1:15)...]".
                m = re.search(r"\[\([A-Za-z]+\d+:(\d+)\)(.*)\]$", t)
                if m:
                    out_vs.append([v, t[: m.start()]])
                    out_vs.append([int(m.group(1)), m.group(2)])
                    continue
                t = re.sub(r"(?<=[一-鿿])[a-z](?=[一-鿿。])", "", t)  # stray footnote letters
                t = t.replace(".。", "。")
                if "�" in t:
                    t = t.replace("�", FFFD_FIX[(b, c, v)])
                out_vs.append([v, t])
            chapters.append(out_vs)
        result.append({"name": NAMES[i][0], "abbr": NAMES[i][1], "chapters": chapters})

    total = sum(len(b["chapters"]) for b in result)
    verses = sum(len(c) for b in result for c in b["chapters"])
    assert total == 1189, total
    bad = [(b["name"], ci + 1, v, t) for b in result for ci, c in enumerate(b["chapters"]) for v, t in c
           if re.search(r"[<>a-zA-Z\[\]�]", t) or not t]
    assert not bad, bad[:10]
    data = {"version": "和合本 (1919)", "books": result}
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print(f"books={len(result)} chapters={total} verses={verses}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
