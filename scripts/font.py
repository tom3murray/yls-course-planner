"""Cuts the web font down to what this site shows. Run by hand, only for a new font file (pip install fonttools brotli):
python3 scripts/font.py <original.woff2> site/fonts/<name>.woff2
Keeps Latin letters with their accents, for names, and the marks the copy uses. Kerning is kept too, but is the same at
every weight: its fine-tuning per weight was a third of the file."""
import sys
from fontTools import subset

options = subset.Options(layout_features=['kern', 'tnum'], hinting=False, name_IDs=[], flavor='woff2')
font = subset.load_font(sys.argv[1], options)
cut = subset.Subsetter(options)
cut.populate(unicodes=[*range(0x20, 0x7F), *range(0xA0, 0x100), 0x131, 0x152, 0x153, *range(0x2010, 0x2015), *range(0x2018, 0x201E), 0x2022, 0x2026, 0x2212])
cut.subset(font)
for lookup in font['GPOS'].table.LookupList.Lookup:
    for table in [getattr(t, 'ExtSubTable', t) for t in lookup.SubTable]:
        table.ValueFormat1 &= 0xF
        table.ValueFormat2 &= 0xF
        pairs = [r for s in getattr(table, 'PairSet', None) or [] for r in s.PairValueRecord] + [r for c in getattr(table, 'Class1Record', None) or [] for r in c.Class2Record]
        for value in [v for r in pairs for v in (r.Value1, r.Value2) if v]:
            for key in [k for k in vars(value) if k.endswith('Device')]:
                delattr(value, key)
subset.save_font(font, sys.argv[2], options)
