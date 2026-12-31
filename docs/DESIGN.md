# Design: from first principles

A student comes with one of two questions, months apart in mood: "What am I taking next semester?" (urgent, exact) and "What should I take over law school?" (slow, approximate). The site is two places, and you always know which one you are in.

## Structure
| | Next semester | Long term |
|---|---|---|
| Look | navy header and accent | deep green header and accent (light and dark), so a switch is unmistakable |
| Tab 1 | **Schedule** `#/` : the week, my classes, exams, schedules A/B/C, share | **Courses** `#/courses` : every course YLS has offered in the years we cover |
| Tab 2 | **Courses** `#/next` : only next term's classes, added to the schedule | **My plan** `#/plan` : the terms of law school and what the degree still needs |
| Tab 3 | **What changed** `#/changes` : updates to next term's classes | |

- The header holds the brand, a two-part switch (Next semester, Long term) and Menu. The tabs of the current place sit in a second row. On a phone the switch is at the top and the tabs are the bottom bar.
- **Courses is one page with two views.** The same list, search and filters. In "Next semester" a row is a class that runs next term (professor, times, units, exam or paper, how to enroll, enrollment, seats) and its button adds to the schedule. In "Long term" a row is a course across years (who teaches it, usual enrollment, when it has run and when to expect it) and its button adds to the plan or saves it. The page title and a line under it always say which: "Spring 2027 classes" or "All YLS courses, Fall 2001 to Spring 2027". Changing the view keeps the search words.
- Ancillary, in the Menu: Bidding and add/drop, Professors, Evaluations and backup, How this works. Professor names link to their pages everywhere.

## Rules
1. One question per page. If something does not help answer it, it goes elsewhere or away.
2. One way to do each thing. No control repeats another.
3. The week is the hero of the Schedule tab. It fills the page. Its one main button is "Add classes", which opens the Courses tab. While choosing there, a slim bar says where you stand ("Schedule A, 13 units, 4 classes") and leads back.
4. Class size is always visible, with its term, because students choose graded classes by how many share the curve.
5. Facts are plain. Our estimates say so, in words.
6. Every past offering shows professor, units, meets, exam or paper, enrollment type, Honors limit, enrolled, seats. What a source does not say is left out or "Not recorded", never guessed.
7. No page needs instructions. Defaults first, options behind one button. Prefer deleting to adding.
