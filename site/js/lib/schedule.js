export const clashesWith = (o, list) => list.filter((x) => x.id !== o.id && x.m.some((a) => o.m.some((b) => a[0] === b[0] && a[1] < b[2] && b[1] < a[2])));
export const conflicts = (l) => l.flatMap((a, i) => clashesWith(a, l.slice(i + 1)).map((b) => [a, b]));
export const examIssues = () => [];
export const totals = (l) => ({ lo: l.reduce((s, o) => s + o.u, 0), hi: l.reduce((s, o) => s + (o.u2 ?? o.u), 0), count: l.length, graded: 0, days: new Set(l.flatMap((o) => o.m.map((m) => m[0]))), exams: 0, papers: 0 });
