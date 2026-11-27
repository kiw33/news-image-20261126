# BUILD-NOTE — news-image-20261126

- Competition: `news-image-20261126`
- Prize: $100 shared by top 50 (1st $20, 2nd $12, 3rd $6, 4th–10th $2, 11th–50th $1.20)
- Deadline: 2026-11-28 00:00 UTC (07:00 WIB 28 Nov 2026)
- Opens: 2026-11-26T00:00:00Z — built 26 Nov 2026 after opening
- Gate: whole PNG or JPEG, at most 1 MiB and 1024×1024 pixels; program runs twice, both runs byte-identical.
- Entrypoint: `main.ts` at repo root (Node 22, standard library only).

## Entry image

- File: `entry.png`, 1024×1024 RGB
- Size: 18,746 bytes (limit 1,048,576)
- SHA-256: `8e213ae6d927f4e577fa903df164a82b9934cfc971835aac5d99ea2ce965379c`
- Layout: header naming the date ("THURSDAY 26 NOVEMBER 2026"), six panels
  (2 columns × 3 rows), each with a drawn pictogram, a headline and a
  three-line caption; footer points to SOURCES.md.
- Six stories, all first reported 26 November 2026 (see SOURCES.md):
  Kim's tactical-nuclear call, US tariffs / Nasdaq −4%, Ukraine's air-base
  strike, birthright order blocked by a second judge, Lebanon's second
  airport, Bangladesh garment wage +36%.

## Why this image

It names the day up front (judge criterion 1), covers six consequential
stories across regions and beats — security, trade/markets, war, law,
infrastructure, labour (criterion 2) — each readable from its picture plus a
short label with nothing self-contradictory (criterion 3), stays to what was
reported without hype (criterion 4), and is one clean composition, legible
at small size, with no garbled text (criterion 5).

## Technique (new for this day)

Unlike the 24/25 November entries, which used Python + Pillow, this entry is
a Node `main.ts` written fresh: a hand-rolled RGB pixel canvas, a 5×7 bitmap
font drawn from glyph tables, six pictograms built from filled shapes
(rocket, falling chart, blast + jet, scales, control tower, banknote), and a
minimal PNG encoder (filter-0 scanlines, zlib deflate level 9, CRC32). No
file from any earlier entry was read or copied; the layout concept follows
the same newspaper-front-page pattern as the 24 November build, all code
and all pixels are new.

The entrypoint was revised twice after its first write: once to uppercase
all copy (the bitmap font carries capitals only), and once to shorten the
Lebanon caption after the first render showed its fourth line clipped.

## Verification (local, run 2026-11-26)

1. Rendered with `MAKEFUN_OUTPUT_DIR=/tmp/news26a node main.ts` → entry.png written.
2. Rendered a second time to a clean directory; both runs byte-identical
   (SHA-256 `8e213ae6…5379c` on both runs).
3. Gate check passed: PNG magic bytes, 1024×1024, RGB, 18,746 bytes ≤ 1 MiB.
4. Visual check of the render: header, six panels, pictograms, headlines and
   captions all legible, no overlap, no clipped or garbled text.

Run the check yourself:

```sh
rm -rf /tmp/news26a /tmp/news26b && mkdir -p /tmp/news26a /tmp/news26b
MAKEFUN_OUTPUT_DIR=/tmp/news26a node main.ts && sha256sum /tmp/news26a/entry.png
MAKEFUN_OUTPUT_DIR=/tmp/news26b node main.ts && sha256sum /tmp/news26b/entry.png
python3 -c "from PIL import Image; im=Image.open('/tmp/news26a/entry.png'); print(im.size, im.mode)"
```

## Repo note for the submitter

- Repo must be created after the competition opened (2026-11-26T00:00:00Z) and carry `.makefun/owner.json` naming the linked wallet (included).
- Push the text files via push_files; upload `entry.png` via the browser (push_files rejects binary files).
- README badges use `kiw33/news-image-20261126` as the repo name; adjust the rank/reward badge URLs if the repo is created under a different name.
- GitHub About must have a website on make.fun and the topic `makefun` before submitting (kit check `repo_about`).
- UTC submit quota for 26 Nov is already used up (5/5) — submit this entry on 27 Nov UTC at the earliest.
- Title for submit: "The World in One Image".
