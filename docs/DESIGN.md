# Design: from first principles

The first version did too much on every page. A student who helped plan it needed an hour to learn it. These rules win over anything older in the code or in ARCHITECTURE.md.

## What a student comes here to decide
1. **What am I taking next semester?** Everyone, for a few intense weeks each term. Needs: a week they can see, a quick way to add and remove classes, clashes, units, exams.
2. **What is this class really like?** Asked many times while doing 1. Needs: every past offering, side by side: professor, units, meets, exam or paper, enrollment type, Honors limit, ACTUAL ENROLLMENT, seat cap. Enrollment matters most in graded classes, because it is the number of people on the curve: 20 is a knife fight, 100 is far more comfortable.
3. **What should I take over three years?** A few times a year, calmly. Needs: terms on one board, courses that come back, what the degree still requires.
Nothing else is a reason to visit. Everything else is a detail inside one of these, or sits in the small menu.

## Two spaces, clearly apart
- **Next semester** (the front page, `#/`): the week schedule. Header: brand, "Spring 2027 schedule", then at the far right a quiet menu.
- **Long-term plan** (`#/plan`, `#/courses`): its own space with its own sub-menu "My terms" and "Course ideas". A single Save star replaces ratings, and it appears only here. Degree requirements exist only here.
- The header switch between the two spaces is the only top-level navigation. Course pages and professor pages are reached by clicking a course or professor, from either space, and always offer a way back.
- Menu (the same on both): Bidding and add/drop dates, What changed, Professors, Evaluations and backup, How this works.

## Rules for every screen
- One job per screen. One primary button per screen. If a control does not serve that job, it moves or goes.
- One way to do each thing. Never two controls that do the same thing (no quick filter chips next to a filter panel).
- The thing the page is for gets the most space. On the schedule page that is the week.
- Show a fact once. Show a warning only when something is wrong and the student can act on it. No tips, no nudges, no progress praise, no counts nobody asked for.
- Plain text before tags. At most one tag on a list row, and usually none. Color means a class on the grid, a problem, or an estimate. Nothing else.
- No setup before use. The schedule works on the first visit with no questions. The long-term plan asks one question (which class are you in) and only there.
- Power features (build a schedule for me, compare, share, calendar, print) sit behind one plain button each or in "More", never in the way.
- Say what a thing is in the words a student uses: "class", "professor", "exam", "Honors limit", "enrolled", "seats".
- An empty state says the one thing to do next.
- When you are unsure whether to keep something, leave it out.
