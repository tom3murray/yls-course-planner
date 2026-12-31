#!/usr/bin/env python3
"""Reads the lists of faculty and lecturers, with full names, from the front pages of the yearly bulletins (PDF).

    python3 -I scripts/bulletins/faculty.py <folder with the PDFs> data/bulletins

The class lists print only initials. match.mjs uses these names to tell who "M.J. Wishnie" is. Run by hand
after parse.py. Only people whose surname and first initial are printed in a class list are kept: the pages also list staff and student tutors.
"""
import importlib.util, json, os, re, sys, unicodedata
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('parse', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'parse.py'))
P = importlib.util.module_from_spec(spec); spec.loader.exec_module(P)

DEGREE = r"(?:[A-Za-z]{1,5}\.(?: ?[A-Za-z]{1,6}\.)*|B\.A|Lic\.|Doctorate|1st|LLB|LLM|JD|PhD|MA|BA|BS)"
NAME = re.compile(rf"^[^\w]*([^\W\d_][^,;:()\d]*?)(,? (?:Jr|Sr)\.?|,? (?:III|II|IV))?(?:, |\. (?=B\.A\.))({DEGREE})(?=[, ;.]|$)", re.I)

def names(lines, J):
    start = next(i for i, l in enumerate(lines) if re.fullmatch(r'of.{1,4}ers of administration', P.fix(l['text']), re.I) or re.fullmatch(r'faculty emeriti', P.fix(l['text']), re.I))
    out = []
    for l in lines[start:]:
        if l['page'] > lines[start]['page'] + 16: break
        m = NAME.match(re.sub(r'^H\.E\. ', '', J.spell(P.fix(l['text']))))
        if not m: continue
        n = re.sub(r'\s+', ' ', m[1]).strip()
        words = n.split(' ')
        if re.fullmatch(r'(?:[^\W\d_]\. ?)+[^. ]+', n): continue # initials alone say nothing new, and may come from the class lists that follow
        if not 2 <= len(words) <= 6 or not all(w[0].isupper() or re.fullmatch(r"de|del|di|da|du|la|le|van|von|der|den|d'\w+|al-\w+|y", w) for w in words): continue
        if re.search(r'\b(Professor|Law|School|Yale|Dean|University|Center|Fellow|Lecturer|Scholar|Director|Program|Clinic|Institute|Foundation|Professors|Of)\b', n): continue
        tail = re.sub(r'[,. ]', '', m[2] or ''); tail = {'jr': ' Jr.', 'sr': ' Sr.'}.get(tail.lower(), ' ' + tail.upper() if tail else '')
        if n + tail not in out: out.append(n + tail)
    return out

def keys(n):
    """First initial and last word of the surname. "R. Michael Fischl" may also be printed as M. Fischl."""
    s = re.sub(r' (Jr\.|Sr\.|II|III|IV)$', '', ''.join(c for c in unicodedata.normalize('NFD', n) if not unicodedata.combining(c)))
    w = [x for x in re.split(r'[ .-]+', s) if x]
    return {x[0].lower() + ' ' + w[-1].lower() for x in (w[:2] if len(w[0]) == 1 and len(w) > 2 and len(w[1]) > 1 else w[:1])}

def main(src, dst):
    taught = {k for f in os.listdir(dst) if re.fullmatch(r'\d{6}\.json', f) for r in json.load(open(os.path.join(dst, f), encoding='utf8'))['rows'] for n in r['prof'] for k in keys(n)}
    J, years = P.Joiner(), {}
    for f in sorted(os.listdir(src)):
        m = re.fullmatch(r'(?:yale-)?law(?:-school)?-(20\d\d)-20\d\d\.pdf', f)
        if m: years[int(m[1])] = P.lines_of(os.path.join(src, f))
    for ls in years.values(): J.learn(l['text'] for l in ls)
    body = ',\n'.join(f'"{y}":{json.dumps([n for n in names(ls, J) if keys(n) & taught], ensure_ascii=False, separators=(",", ":"))}' for y, ls in sorted(years.items()))
    open(os.path.join(dst, 'faculty.json'), 'w', encoding='utf8').write('{\n' + body + '\n}\n')

if __name__ == '__main__': main(*sys.argv[1:3])
