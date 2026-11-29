"""Build xref.json (cross references) from OpenBible.info's list, licensed CC BY:
https://www.openbible.info/labs/cross-references/  (file cross_references.txt inside cross-references.zip)

Output: {"source", "date", "d": d} where d[book][chapter][verse - 1] is a space separated string of
targets "book.chapter.verse" or "book.chapter.verse-last", strongest first. Books count from 0,
chapters and verses from 1 (chapter index in d counts from 0). Verse numbers follow the KJV.

Usage: python -I build-xref.py <cross_references.txt> <out/xref.json>
"""
import json
import sys

KEEP = 8        # targets kept per verse
MIN_VOTES = 2

BOOKS = ("Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song "
         "Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom "
         "1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev").split()
INDEX = {name: i for i, name in enumerate(BOOKS)}


def verse(text):
    book, chapter, number = text.split(".")
    return INDEX[book], int(chapter), int(number)


def main(source, out):
    found, date = {}, ""
    with open(source, encoding="utf-8") as f:
        header = f.readline()
        if "CC-BY" not in header:
            sys.exit("unexpected header, check the licence before using this file: " + header)
        date = header.split()[-1]
        for line in f:
            start, target, votes = line.split("\t")[:3]
            votes = int(votes)
            if votes < MIN_VOTES:
                continue
            first, _, last = target.partition("-")
            b, c, v = verse(first)
            ref = f"{b}.{c}.{v}"
            if last:
                lb, lc, lv = verse(last)
                if (lb, lc) == (b, c) and lv > v:   # ranges over several chapters keep only their start
                    ref += f"-{lv}"
            found.setdefault(verse(start), []).append((-votes, len(found), ref))

    d = [[] for _ in BOOKS]
    total = 0
    for (b, c, v), refs in sorted(found.items()):
        chapters = d[b]
        while len(chapters) < c:
            chapters.append([])
        verses = chapters[c - 1]
        while len(verses) < v:
            verses.append("")
        kept = [ref for _, _, ref in sorted(refs, key=lambda x: x[0])[:KEEP]]
        total += len(kept)
        verses[v - 1] = " ".join(kept)

    with open(out, "w", encoding="utf-8", newline="") as f:
        json.dump({"source": "OpenBible.info cross references, CC BY", "date": date, "d": d}, f, separators=(",", ":"))
    print(f"{len(found)} verses, {total} references")


if __name__ == "__main__":
    main(*sys.argv[1:3])
