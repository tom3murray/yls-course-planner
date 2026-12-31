#!/usr/bin/env python3
"""Reads the class lists out of Yale Law School's yearly bulletins (PDF) and writes facts only.

    python3 -I scripts/bulletins/parse.py <folder with the PDFs> <output folder>

Needs `pdftohtml` (poppler). Run by hand, once a year; the site is built from the files it writes (data/bulletins/<term>.json),
never from the PDFs. No course descriptions are kept. How the rows are used: scripts/bulletins/match.mjs. Accuracy: node scripts/bulletins/measure.mjs.
"""
import collections, html, json, os, re, subprocess, sys, unicodedata

URL = 'https://bulletin.yale.edu/sites/default/files/'
DASH = '\u2013\u2014\u2012'

# ---------------------------------------------------------------- PDF -> lines of (bold, text)
def lines_of(pdf):
    x = subprocess.run(['pdftohtml', '-xml', '-i', '-stdout', pdf], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True).stdout.decode('utf8', 'replace')
    fonts, out = {}, []
    for page in re.split(r'<page ', x)[1:]:
        n = int(re.search(r'number="(\d+)"', page).group(1))
        for i, s in re.findall(r'<fontspec id="(\d+)" size="(-?\d+)"', page): fonts[i] = int(s)
        frags = []
        for t, l, w, ht, f, s in re.findall(r'<text top="(-?\d+)" left="(-?\d+)" width="(-?\d+)" height="(-?\d+)" font="(\d+)">(.*?)</text>', page, re.S):
            frags.append((int(t) + int(ht), int(l), int(w), fonts.get(f, 0), s))
        rows = []
        for f in sorted(frags, key=lambda a: a[:2]):
            if rows and abs(rows[-1][0] - f[0]) <= 6: rows[-1][1].append(f)
            else: rows.append((f[0], [f]))
        for i in range(len(rows) - 1, 0, -1): # a line that opens with a small raised fraction stands a little higher than the bold title on its left
            (y, up), (z, low) = rows[i - 1], rows[i]
            if z - y <= 10 and min(f[1] for f in up) >= max(f[1] + f[2] for f in low) - 2 and up[0][3] < low[0][3]: rows[i - 1:i + 1] = [(z, low + up)]
        for bottom, fs in rows:
            fs.sort(key=lambda a: a[1])
            runs, end = [], None
            for _, l, w, _, s in fs:
                if end is not None and l - end >= 2 and runs and not runs[-1][1].endswith(' '): runs.append((False, ' '))
                end = l + w
                for b, plain in re.findall(r'<b>(.*?)</b>|([^<]+|<[^>]+>)', s, re.S):
                    txt = html.unescape(re.sub(r'<[^>]+>', '', b or plain))
                    if txt: runs.append((bool(b), txt))
            text = ''.join(t for _, t in runs)
            if text.strip(): out.append({'page': n, 'y': bottom, 'size': fs[0][3], 'runs': runs, 'text': text.strip()})
    return out

def fix(s):
    """The bulletins' fonts draw ff and ffi with other characters, and old-style zeros with the letter o."""
    s = s.replace('\u02d8s', 'š').replace('\u02c7s', 'š').replace('s\u02c7', 'š')
    s = s.replace('\u2260', 'ff').replace('\u221e', 'ffi').replace('\u00a0', ' ').replace('\u2019', "'").replace('\u2018', "'").replace('s\u0306', 'š')
    s = re.sub(r'(?<=\d)[oO]+(?=[\doO]*\b)|\b[oO]+(?=\d)', lambda m: '0' * len(m.group()), s) if re.search(r'\d', s) else s
    return unicodedata.normalize('NFC', unicodedata.normalize('NFKC', s.replace('\u2044', '/').replace('\u00bd', ' 1/2')) if re.search('[\ufb00-\ufb06\u00bd]', s) else s)

# ---------------------------------------------------------------- joining lines: is "Rose-/Ackerman" one word, or two?
class Joiner:
    def __init__(self): self.words = collections.Counter()
    def learn(self, lines):
        for t in lines:
            t = re.sub('\\S*[\ue000-\uf8ff]\\S*', ' ', fix(t)); w = re.findall(r"[^\W\d_]+(?:[-'][^\W\d_]+)*-?", t)
            for x in (w[:-1] if t.rstrip().endswith('-') else w): self.words[x.lower()] += 1
    def spell(self, s):
        """The 2026 file has private signs for ff, ffi and ffl, and not the same ones in every font. The other years know the word."""
        def one(m):
            tries = [re.sub('[\ue000-\uf8ff]', x, m[0]) for x in ('ff', 'ffi', 'ffl')]
            return max(tries, key=lambda w: self.words[w.lower()])
        return re.sub(r"[\w'\ue000-\uf8ff]*[\ue000-\uf8ff][\w'\ue000-\uf8ff]*", one, s)
    def join(self, a, b):
        if not a: return b
        m, n = re.search(r"([^\W\d_][\w'-]*)-\s*$", a), re.match(r"\s*([^\W\d_][\w']*(?:-[^\W\d_]+)*)", b)
        if not (m and n): return a.rstrip() + ('' if a.rstrip().endswith('-') else ' ') + b.lstrip()
        whole, split = self.words[(m[1] + n[1]).lower()], self.words[(m[1] + '-' + n[1]).lower()]
        keep = split > whole or (split == whole and n[1][0].isupper() and len(m[1]) > 3)
        return re.sub(r'-\s*$', '-' if keep else '', a) + b.lstrip()

# ---------------------------------------------------------------- lines -> entries
def entries(lines):
    """(term, page, title text in bold, the rest) for each class listed under Fall Term and Spring Term."""
    start = next(i for i, l in enumerate(lines) if l['text'].lower() == 'fall term' and l['size'] >= 19)
    season, out, cur = None, [], None
    for l in lines[start:]:
        if re.fullmatch(r'(First-Term|Advanced|First Term) Courses', l['text']): cur = None; continue
        if l['size'] >= 19:
            t = l['text'].lower()
            if t not in ('fall term', 'spring term'): break
            season, cur = t.split()[0], None; continue
        if l['y'] < 86 and re.search(r'Yale Law School|(Fall|Spring) (Term )?Courses', l['text']) or re.match(r'(Course O.{1,3}erings|Fall Courses|Spring Courses)\s+\d+$', l['text']): continue
        runs = [r for r in l['runs']]
        while runs and not runs[0][1].strip(' *\u2020\u2021+'): runs.pop(0)
        if len(runs) > 1 and runs[1][0] and re.fullmatch(r'[A-Z\[]', runs[0][1]): runs[0] = (True, runs[0][1]) # one light letter, or the bracket of "[The]", in a bold title
        starts = bool(runs) and runs[0][0] and not (cur and not cur['rest'])
        if starts: cur = {'season': season, 'page': l['page'], 'title': [], 'rest': []}; out.append(cur)
        if not cur: continue
        for part in ('title', 'rest'): cur[part].append('') if part == 'title' or cur['rest'] else None
        for b, t in runs:
            if b and not any(x.strip() for x in cur['rest']): cur['title'][-1] += t
            elif not t.strip() and not cur['rest']: cur['title'][-1] += t # a light space inside a bold title
            else:
                if not cur['rest']: cur['rest'].append('')
                cur['rest'][-1] += t
        cur['title'] = [t for t in cur['title'] if t.strip()]
        cur['rest'] = [t for t in cur['rest'] if t.strip()]
    return out

NUM = r'\(\s*([\doO]{5}|[\doO]{4})(?:-0?(\d))?\s*\)' # (21487-02) is section 2 of 21487
WORDS = {w: i for i, w in enumerate('zero one two three four five six seven eight nine ten'.split())}
def number(s): return WORDS[s.lower()] if s.lower() in WORDS else float(s) if '.' in s else int(s)

N = r'(\d+(?:\.\d+)?|(?<![\d.])\.\d+|one|two|three|four|five|six)'
def units(rest, season=None, title=''):
    """(lowest, highest) for one term, or None when the entry does not state it. title tells the seminar from the fieldwork when one entry lists both."""
    s = re.sub(r'(?<!\d)1\s*[/\u2044]\s*2(?!\d)', '0.5', rest[:160]); s = re.sub(r'(\d) (0)\.5', r'\1.5', s)
    year = re.search(rf'{N}(?: units?)?(?: in(?: the)?)? fall,? {N}(?: units?)?(?: in(?: the)?)? spring', s, re.I) # a full-year class: "4 units (2 fall, 2 spring)"
    if year and season: v = number(year[1 if season == 'fall' else 2]); return v, v
    each = re.search(rf'units? \({N} units? (?:per term|for each component)(, with an additional unit)?', s, re.I)
    if each: v = number(each[1]); return v, v + bool(each[2])
    part = re.search(r'\b(seminar|fieldwork)$', title, re.I)
    if part and re.search(r'\bseminar\b.*\bfieldwork\b', s, re.I):
        own = re.search(rf'{N}(?:\s*(?:to|or|[-{DASH}])\s*{N})? units?(?:, (?:graded|credit/fail))?,? ?(?:\(|for (?:the )?)?{part[1]}\b|{part[1]}(?: section)? is {N}(?:\s*(?:to|or|[-{DASH}])\s*{N})? units?', s, re.I)
        if own: v = [number(x) for x in own.groups() if x]; return min(v), max(v)
    m = re.search(rf'{N}(?:\s*(?:,|or|to|and|[-{DASH}])\s*{N})?(?:,? or {N})? (?:graded )?(?:units?\b|credits?\b)', s, re.I)
    if not m: return None
    more = re.search(rf'credit/fail,? or {N} graded units', s) # "2 units, credit/fail, or 3 graded units"
    v = [number(x) for x in (*m.groups(), more and more[1]) if x]
    return (min(v), max(v)) if 0 < max(v) <= 14 else None

# ---------------------------------------------------------------- who teaches it: initials and a surname
INI = r"(?:[A-ZÁÉÍÓÚÜ]\.?-?[A-Z]?\.[ ]?){1,4}"
PART = r"(?:(?:[Dd]e|[Dd]el|[Dd]i|[Dd]a|[Dd]u|[Ll]a|[Ll]e|[Vv]an|[Vv]on|[Dd]er|[Dd]en|St\.|Scott|Safdar|Lima|Munguia|Updike|Ghinaglia|Bhandary|Suk|El|Al|Abou El|[Dd]ella)[ ]|de(?=[A-Z]))*"
SUR = r"(?:[A-Z]|[dlO]['][A-Z]|[ÁÉÍÓÚÖÜÇŠ])[^\W\d_]*(?:['-][^\W\d_]+)*"
NAME = rf"{INI}\s*{PART}{SUR}(?:\s(?:{SUR}))?(?:,? (?:Jr\.?|Sr\.?|III|II|IV)(?![\w]))?"
SEC = r"\s*\((?:[Ss]ections?|Group|Sec\.|Small Group)\s*([A-Z\d]+|one|two|three)\)"
def tidy_name(n):
    n = re.sub(r'\s+', ' ', n).strip(' ,')
    n = re.sub(r',? (Jr|Sr)\.?$', r' \1.', n); n = re.sub(r', (III|II|IV)$', r' \1', n)
    ini = re.match(INI, n)[0]
    return re.sub(r'([A-Z])\.?(?=[A-Z])|([A-Z])\.\s*', lambda m: (m[1] or m[2]) + '.', ini).replace('. ', '.').strip() + ' ' + n[len(ini):].strip()
TAIL = rf"{NAME}(?:{SEC})?(?:(?:\s*,\s*and\s+|\s*,\s*|\s+and\s+|\s*;\s*|\s*;\s*and\s+|\s+with\s+|\s+\(with\s+){NAME}(?:{SEC})?)*(?:,? and (?:others|[Ss]taff|instructors? to be announced))?\)?"
def teachers(rest):
    """[(name, section)] from the signature that ends an entry. Empty when it has none."""
    s = re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]\s*$', '', rest)).strip()
    s = re.sub(r'\b([A-Z]\.[A-Z])(?= [A-Z][a-z])', r'\1.', s.replace(' .', '.'))
    m = re.search(rf"(?:^|(?<=[.;:)\]\"\u201d'?!])(?<!\b[A-Z]\.)|(?<=\d)|(?<=\d[ab])|(?<=units)|(?<=unit)|(?<=fail)|(?<=graded))\s*({TAIL})\s*\.?$", s)
    if not m:
        t = re.sub(r'(?<=\w) Note: .*$', '', re.sub(r'(?<=\. )([A-Z]) (?=[A-Z][a-z]+\.?$)', r'\1. ', s)) # a note after the name, or "K Stith"
        if t != s: return teachers(t)
        m = re.search(rf"[a-z,] ({TAIL})\s*\.?$", s) # no full stop before the name
        if not m: return []
    return [(tidy_name(x[0]), str(WORDS.get(x[1], x[1]))) for x in re.findall(rf"({NAME})(?:{SEC})?", m[1])]

# ---------------------------------------------------------------- exam or paper, permission or limited: only in plain statements
NOT = r'(?:no|not|without|instead of|in lieu of|either)\b[^.;]{0,40}$'
def says(text, pattern):
    return any(not re.search(NOT, text[:m.start()] + (m[0][:1] if m[0][:1] in '.;?' else ''), re.I) for m in re.finditer(pattern, text, re.I))
def work(text):
    if says(text, r'paper (?:or|and/or) (?:\S+ )?exam(?:ination)?|exam(?:ination)? or (?:\S+ )?paper|(?:paper|examination) option|option (?:of|to) (?:writ|tak|submit)\w* (?:a|an|either)[^.]{0,40}(?:paper|exam)'): return 'either'
    exam = says(text, r'(?:^|[.;,?\u201d"] ?|\band )(?:(?:self-?\s?|open[- ]book,? |closed[- ]book,? |in-?class |final |\S+-hour )*(?:scheduled|take-?\s?home|in-class|final|open-book|closed-book),? )(?:\S+ ){0,2}exam(?:ination)?s?\b(?= required|[.,;]| and| \()|(?:^|[.;] )(?:Written |Final )?Examination(?=\.| and )|examination required|(?:will be|there is|have|by) (?:an?|the) (?:[\w-]+,? ){0,3}exam(?:ination)?(?= at the end|[.,;])')
    paper = says(text, r'exam(?:ination)? and (?:an? )?(?:\w+ ){0,2}papers?\b|paper(?:\(s\)|s)? (?:is |are |will be )?required|(?:paper requirement\b)|(?:requires?|required to (?:write|submit)|must (?:write|submit)) (?:an?|one) (?:[\w-]+ ){0,3}paper\b')
    return 'both' if exam and paper else 'exam' if exam else 'paper' if paper else None
def entry(text):
    out = []
    if says(text, r"permission of (?:the |an |one )?(?:instructors?|professors?)(?: is)? required|(?:requires?|only with)(?: the)? permission of (?:the )?instructors?|instructors?'?s? permission (?:is )?required"): out.append('permission')
    if says(text, r'enrollment (?:is |will be )?(?:strictly )?(?:limited|capped)|limited enrollment|limited to \S+ students'): out.append('limited')
    return out

# ---------------------------------------------------------------- entries -> rows
def tidy_title(t):
    t = re.sub(r'\s+', ' ', t).strip(' *\u2020\u2021+.,;')
    t = re.sub(r'^\[The\]\s*', 'The ', t); t = re.sub(r'\s+([,:;)?])', r'\1', t); t = re.sub(r'\(\s+', '(', t)
    t = re.sub(r'^u(?=[a-z])|(?<= )u(?=nited States|nfair\b|se$)', 'U', t) # one font's capital U reads as a small one
    t = re.sub(r'\b(Contracts|Law|Procedure|Torts) 1$', r'\1 I', t)
    t = re.sub(r'(?<=[a-z])(?=I{1,3}$)|(?<=\b[A-Z]{2})(?=[A-Z][a-z]{3})|(?<=[A-Z]\.)(?=(?:and|or|in)\b)', ' ', t) # a space the page only shows
    return re.sub(r'(?<=[a-z]):(?=[A-Z])', ': ', t).strip()
def titled(parts):
    """"Clinic: Seminar (1) and Fieldwork (2)" lists two classes in one entry. Gives [(title, number, section)]."""
    out = []
    for t, num, sec in parts:
        t = re.sub(r'^\s*(?:,|and|or|&|;)+\s*(?:and\s+)?', '', t) if out else t
        t = tidy_title(t)
        if out and re.match(r'(?:The )?(?:Advanced )?(?:Seminar|Fieldwork|Field Work|Clinic|Practicum|Instruction|Colloquium|Workshop|Lab)\b', t, re.I):
            base = re.sub(r':? (?:Seminar|Fieldwork|Field Work)$', '', out[0][0]) if re.search(r'(?:Seminar|Fieldwork|Field Work)$', out[0][0]) else out[0][0]
            t = f'{base}: {t}'
        out.append((t, num, sec))
    return out

def rows(es, J):
    for e in es:
        title = rest = ''
        for t in e['title']: title = J.join(title, J.spell(fix(t)))
        for t in e['rest']: rest = J.join(rest, J.spell(fix(t)))
        title, rest = re.sub(r'\s+', ' ', title), re.sub(r'\s+', ' ', rest)
        if re.search(r'\([\doO]{5}$', title.strip()) and rest.lstrip().startswith(')'): title, rest = title.strip() + ')', rest.lstrip()[1:]
        both = re.search(r'\((\d{5}) \[F\]\) and \((\d{5}) \[Sp\]\)', title) # one entry for both terms
        if both: title = title[:both.start()] + f"({both[1 if e['season'] == 'fall' else 2]})" + title[both.end():]
        # Some years print the number in light type.
        if not re.search(NUM, title):
            m = re.match(rf'([^.]{{0,90}}?{NUM})', rest)
            if m: title, rest = f'{title} {m[1]}', rest[m.end():]
        parts, at = [], 0
        for m in re.finditer(NUM, title): parts.append((title[at:m.start()], re.sub('[oO]', '0', m[1]), m[2])); at = m.end()
        more = title[at:]
        if not parts:
            yield e, None, title, None, rest; continue
        if more.strip(' .*\u2020+'): rest = more.strip() + ' ' + rest
        yield e, titled(parts), title, None, rest.strip(' .')if len(rest) < 3 else rest.strip()

def read(pdf, year, J, lines, report):
    out = {f'{year}03': [], f'{year + 1}01': []}
    es = entries(lines)
    for e, titles, bold, _, rest in rows(es, J):
        term = f'{year}03' if e['season'] == 'fall' else f'{year + 1}01'
        where = f"{term} p.{e['page']}"
        if not titles: report.append((where, 'no number', bold[:80] + ' | ' + rest[:60])); continue
        us, who = [units(rest, e['season'], t) for t, _, _ in titles], teachers(rest)
        # From 2018 the list has no descriptions, so it does not say how a class is graded or entered.
        w, en = (work(rest), entry(rest)) if year < 2018 else (None, [])
        if None in us: report.append((where, 'no units', bold[:60] + ' | ' + rest[:80]))
        if not who: report.append((where, 'no teacher', bold[:60] + ' | ' + rest[-90:]))
        if re.search(r'\bnot (?:be )?offered\b|\bcancell?ed\b', rest, re.I) : report.append((where, 'NOT OFFERED?', bold[:60] + ' | ' + rest[-160:]))
        secs = collections.OrderedDict()
        for name, sec in who: secs.setdefault(sec, []).append(name)
        if len(secs) > 1 and '' in secs:  # "A and B (Section A)" is one class
            first = next(k for k in secs if k); secs[first] = secs.pop('') + secs[first]
        for (title, num, own), u in zip(titles, us):
            for sec, names in (secs or {'': []}).items():
                sec = sec or own
                r = {'num': num, 'title': title, **({'sec': sec} if sec else {}), 'prof': names, **({'u': u[0]} if u else {}), **({'u2': u[1]} if u and u[1] > u[0] else {}),
                     **({'ev': w} if w else {}), **({'en': en} if en else {}), 'page': e['page']}
                out[term].append(r)
    return out

def main(src, dst):
    J, years = Joiner(), {}
    for f in sorted(os.listdir(src)):
        m = re.fullmatch(r'(?:yale-)?law(?:-school)?-(20\d\d)-20\d\d\.pdf', f)
        if m: years[int(m[1])] = (f, lines_of(os.path.join(src, f)))
    for _, ls in years.values(): J.learn(l['text'] for l in ls)
    report = []; os.makedirs(dst, exist_ok=True)
    for y, (f, ls) in sorted(years.items()):
        for term, rs in read(f, y, J, ls, report).items():
            body = ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rs)
            with open(os.path.join(dst, term + '.json'), 'w', encoding='utf8') as h:
                h.write('{"term":"%s","source":"%s","rows":[\n%s\n]}\n' % (term, URL + f, body))
            print(term, len(rs), 'rows', sum('u' not in r for r in rs), 'without units', sum(not r['prof'] for r in rs), 'without teacher', sum('ev' in r for r in rs), 'exam/paper', sum('en' in r for r in rs), 'entry')
    for r in report: print(*r, sep=' | ', file=sys.stderr)

if __name__ == '__main__': main(*sys.argv[1:3])
