# Degree rules in the audit

Implemented in `site/js/lib/requirements.js`. This is a planning aid. The registrar and Degree Audit (degreeaudit.yale.edu) have the final word.

Sources, read December 31, 2026 through a page reader that summarizes stored copies (not the original files):
- **B**: Bulletin, [Academic Requirements and Options](https://catalog.yale.edu/law/academic-requirements-options/) and its PDF. The copy refers to fall 2026 and spring 2027 dates. It prints no edition label that we could see.
- **W**: Registrar, [Writing Requirements](https://law.yale.edu/about-yale-law-school/offices-services/registrar/forms-policies/writing-requirements).

`bulletin.yale.edu/bulletins/law/...` showed the 2025-26 edition, so it was used only to cross-check.

| Rule | Source |
|---|---|
| 83 units; 66 after the first term; 64 in scheduled classes or direct instruction | B |
| Six full terms in residence; 12 to 16 units a term unless a dean and the registrar approve | B |
| First term: five credit/fail courses, 17 units | B |
| Criminal Law and Administration, after the first term | B |
| Professional responsibility: one course of at least 2 units | B |
| 6 experiential units | B |
| Two cross-cultural competency experiences if matriculating Fall 2023 or later: orientation, then a designated program, clinic, or placement. If a clinic or placement supplies it, it comes by the first one | B |
| Supervised Analytic Writing: 3 units, graded, Pass or higher, only one | B, W |
| Substantial Paper: 2 units, graded or credit/fail | B, W |
| One of the two certified with a final grade before registering for the penultimate term: August 1 for a fall penultimate term, last day of fall exams for a spring one. Usually the fifth term, the fourth for joint-degree students | B, W |
| 51 graded units after the first term, 9 of them in the second term | B |
| One course meets at most one of PR, SAW, Substantial Paper, experiential | B |
| Up to 5 ungraded units in student-directed programs | B |
| Supervised research, supervised reading, and reading groups: 10 units in total, 6 of research and reading a term, 3 of reading a term, 4 of reading groups in total | B (the 3-unit reading limit is also in the 2025-26 text) |
| Outside courses: up to 12 units, ordinarily one a term, never for a writing requirement | B |

## Our interpretations
- **64 units.** The Bulletin's footnote lists what counts and excludes field placements, co-curricular credit, and other schools. It does not name supervised research or reading groups, so we leave them out to be safe. An externship listing with no separate seminar is left out whole.
- **Graded units.** "Graded or credit/fail" courses count as graded. Outside courses do not, because the Bulletin does not say.
- **Student-directed programs** are not defined in that sentence. We count journals, moot court, and similar entries, not reading groups.
- **SAW and Substantial Paper** count only when the student sets `tag`. A listing cannot show which paper a supervisor accepted.
- **Criminal law** accepts any listing YLS:Courses flags as criminal law, though the Bulletin names only Criminal Law and Administration.
- **Shared PR and experiential courses** go wherever they satisfy the most requirements. `tag` overrides this.
- **Taken** means any term before the newest listed term. Future entries use the course's latest offering for units and flags, which may change.
- If the start term is set and has no courses, the 17 first-term units are credited.

## Not confirmed
- Which appointments may supervise a SAW or Substantial Paper. W says only instructors with particular appointments may, and the list is on a page that needs a Yale sign-in.
- The exact last day of fall exams, any separate unit rules for joint-degree and transfer students, and any cap on field placements.

## Plan entries without a listing
`{custom: title, u, kind?}`. `kind` is `research`, `reading`, `group`, `student`, `outside`, `field`, or `class`. Without it, the kind is guessed from the title.
