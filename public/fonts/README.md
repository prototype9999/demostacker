# PDF export fonts

Subsets of **Noto Sans JP** and **Noto Sans KR** (© Google, licensed under the
[SIL Open Font License 1.1](https://openfontlicense.org)), embedded on demand by
the ROI calculator's jsPDF export when the app language is Japanese or Korean
(`lib/pdf-fonts.ts`). jsPDF re-subsets to the glyphs actually used, so shipped
PDFs stay small; these files only affect the one-time browser download.

Coverage (chosen to keep the download reasonable while covering real-world
names typed into the lead form):

- **JP**: Latin-1, punctuation, kana, fullwidth forms, and the CP932-encodable
  kanji set (≈6.7k ideographs — JIS X 0208 plus NEC/IBM extensions).
- **KR**: Latin-1, punctuation, jamo, and all 11,172 modern Hangul syllables.
  (Hanja are not included.)

Regenerate from the Google Fonts static TTFs with fontTools, e.g.:

```
python3 -m fontTools.subset NotoSansJP-Regular.ttf \
  --unicodes-file=jp-unicodes.txt --layout-features='' --no-hinting \
  --desubroutinize --name-IDs='1,2,3,4,6' --output-file=NotoSansJP-Regular.ttf
```
