# Design: from first principles

A student comes with one of two questions, months apart in mood: "What am I taking next semester?" (urgent, exact) and "What should I take over law school?" (slow, approximate). The site is two places, and you always know which one you are in.

## Structure
| | Next semester | Long term |
|---|---|---|
| Look | navy header and accent | deep green header and accent (light and dark), so a switch is unmistakable |
| Tab 1 | **Schedule** `#/` : the week, my classes, exams, share; a second version of the schedule only if wanted | **Courses** `#/courses` : every course YLS has offered in the years we cover |
| Tab 2 | **Courses** `#/next` : only next term's classes, added to the schedule | **My plan** `#/plan` : the terms of law school and what the degree still needs |
| Tab 3 | **What changed** `#/changes` : updates to next term's classes | |

- The header holds the brand, a two-part switch (Next semester, Long term) and Menu. The tabs of the current place sit in a second row. On a phone the switch is at the top and the tabs are the bottom bar.
- **Courses is one page with two views.** The same list, search and filters. In "Next semester" a row is a class that runs next term (professor, times, units, last enrollment, seats, how to enroll unless it is open to anyone, exam or paper, Honors limit) and its button adds to the schedule. In "Long term" a row is a course across years (who teaches it, usual enrollment, when it has run and when to expect it) and its one button adds it to the plan: choose a term, or the list "Want to take". When a course runs next term, its row names next term's professor. The student's own classes are pinned to the top of the next-semester list and tinted, without a heading. The page title and a line under it always say which: "Spring 2027 classes" or "Every course from ... to ...". Each view keeps its own search and filters during a visit and never shows the other's. Next semester lists the largest classes first, after one line, "On my schedule", that opens. A class moves there as soon as it is added.
- **Filters sit behind one button** and show as words that come off with a press. Long term has seven, in the order the owner chooses by: when to expect it (with the box "Only if offered regularly" beside it), usual class size, counts toward, exam or paper; then my plan, kind, units. Class sizes are 15 or fewer, 16 to 30, 31 to 60 and over 60 on both pages, and the suggester's Large starts at 31. "Black letter (core legal rules)" is the one name for that kind of course. Next semester asks for free days, then class size. Each choice says how many courses it leaves. **Usual class size** judges each semester by itself: of the classes in the last four falls (or springs) it ran, in order of size, the middle one, and of two in the middle the smaller. So a course that passed 60 once is not "Over 60" (`typicalSize` in lib/longfilters.js). The semester that fits stays dark while the other is grey, and where its usual range would not show why it fits, it says "Typically 59 enrolled, from 10 to 91". A professor or a subject is a search, not a filter. What our record does not say never hides a course: it comes last, under a heading that says so. The address holds the filters, so a list can be shared and Back returns to it.
- **Order.** Long term starts with what most students take and what is likely to run again ("Most popular first"). Next semester lists classes that clash with the schedule after those that fit, except by name. In a search, a course that no longer runs comes after the current ones.
- **A search looks past the kind of course.** With Clinics chosen, a search for Administrative Law still shows it, under "Other courses that match".
- **The button's place says where a course stands**: Add, In plan (or Remove), or a quiet "Taken". A course already taken can be added again from its full record or its class details, not from the list. A row never changes its height when its button is pressed. A course that runs about as often in fall as in spring asks "Which semester?" in the message after it is added; no answer leaves it under Either.
- **The pane beside the list** ends its record with one line on the coming fall and spring, marked "Our estimate".
- Ancillary, in the Menu: Bidding and add/drop, Professors, Backup and evaluations, How this works. Professor names link to their pages everywhere.

- **The degree checklist** shows what is still open, each with what is missing in a few words, and folds what is done or planned. A line that gets planned while the page is open stays in its place. The date for the first paper stands once, under the two papers, because either one meets it. A course that is chosen but has no term reads "Chosen: Trial Practice. Not in a term yet", and never counts as units. Adding the course that completes a requirement closes the picker, so the line is seen to change. The picker offers only what can still run in time. A paper that comes after the date of the first one is offered apart, under "Too late for your first paper", because it can still be the second. One-offs wait in a fold.
- **Want to take** is the one place for courses without a year, because students choose the semester first (for its professor or its size) and the year later. It sits under the terms in My plan as three groups, Fall, Spring and Either, first choice on top, and an empty one is a single line. It counts toward no units or requirements, and never shows labels, stars or numbers. "Add to plan" puts a course there at once, in the semester the catalog suggests, and asks nothing. Its dialog shows both semesters side by side, with who teaches and how many enroll, then every term that is left, next semester among them when the course is listed. Without a class year it asks there, once: "What year of law school are you in now?" with 1L, 2L, 3L, and Other. Fall, Spring and Either never wait for the answer. What the dialog says against a semester, the message after the choice says too. Drag to sort or to give a course a term; the dialog does the same. A term with space offers the top of the list first. A plan card names the professor the student hopes for, or nobody; the likely professor is in the dialog.

## Rules
1. One question per page. If something does not help answer it, it goes elsewhere or away.
2. One way to do each thing. No control repeats another.
3. The week is the hero of the Schedule tab. It fills the page. **My classes** under it is a calm row for each class with what the week does not say: units, exam date (rows are in the order of the exams) or paper, last enrollment, what the class still needs from the student, and remove. Its one main button is "Add classes", which opens the Courses tab. While choosing there, a slim bar says where you stand ("13 units, 4 classes", with the schedule's name once there are two) and leads back.
4. Class size is always visible, with its term, because students choose graded classes by how many share the curve.
5. Facts are plain. Our estimates say so, in words.
6. On the course page every past offering shows professor, units, meets, exam or paper, enrollment type, Honors limit, enrolled, seats. What a source does not say is left out or "Not recorded", never guessed.
7. A course page starts with its record: one row for each school year, Fall and Spring side by side, then the coming year marked as our estimate (each professor with the size of their own past classes). Beside it is what a student can do: add next term's class to the schedule, or the course to the plan. What it usually is stands under the record, unless a class listed for next term says it. A course that was divided names its present parts under the title. Then every class it had with all its facts, where enrolled is the strongest number, and the description, folded when long. In the long-term list a click or a double click anywhere on a row, its title included, opens the same record beside the list, over its last two columns, so that no row moves; the title is still a link for a new tab. Course and professor pages wear the colours of the place the student came from, and belong to Long term when opened directly.
8. A shared link says whose list it is and, to someone new, what this site is. Copying never replaces the reader's own classes without asking, and the way to their own copy then takes the place of the button.
9. No page needs instructions. Defaults first, options behind one button. Prefer deleting to adding.

10. Class details answer in this order: name, professor and time, a short line for each fact, description, past terms. On a computer they stand beside the page, which stays in use. A past term there says who and how many, and otherwise only what was different.
11. A class of 3 to 4 units asks how many when it is added. Until that is answered, the total is a range, says the maximum if it could pass it, and says for how many classes to choose.
12. Two professors are "Witt and James", never "Witt, James".
10. **Compare** is for choosing between two or three schedules. Beside the small weeks, a row for each fact that differs, with what every schedule shares in grey and last; rows that are equal are named in one closed line at the end. It has one action, "Use this one", always in reach. A phone shows two columns, and with three schedules a choice of which two.
11. A new or different schedule starts with the whole class list. The same schedule keeps its search and filters.

## How it looks
- Space comes from one scale: 4, 8, 12, 16, 24, 40. Type: 28, 20, 16, 15, 14, 12. Corners: 6 for what sits inside something, 8 for controls, 12 for frames, 16 for dialogs.
- One filled button per page. A mark such as the close button has no frame until it is reached for. Every control has a hover, a pressed and a focus state.
- An icon never repeats the word beside it. On a wide screen the tabs, Menu and buttons are words; the bar at the bottom of a phone keeps its icons.
- A class is a fill with a slim bar in its color, everywhere: the week, the exams, classes without a set time, the table.
- In the dark, what floats is lighter than the page. The filled button and the chosen place are the only bright areas.
- An empty page says what to do next. The schedule prints with its classes and exams, on one page for a usual load.

## On a phone
`css/phone.css`, `css/sheet.css` and `lib/phone.js` load on small and touch screens only, so a change there cannot reach a computer.
- A dialog, and the filters, are a sheet from the bottom edge. Swipe its top down, tap outside or press Back to close it. It sits on top of the keyboard, and the keyboard opens only when a field is tapped.
- The top row leaves while you scroll down and returns when you scroll up. The tabs stay. A tab returns to your place in its list; a tap on the tab you are on goes to the top.
- No text under 12px, and fields use 16px, because iOS zooms into anything smaller.

- In the long-term list a row is the title with its units, then a line each for fall and spring: who teaches it, and the numbers under the heading "Enrolled". How often it ran is said only of a course that is not regular. The names there are not links, because the whole row opens the record.

## Kinds of course
Classes, Clinics, and Reading groups, workshops, research stand as buttons with their numbers above both lists, on a phone two by two. A heading far down the list was not enough: almost half of next semester's listings are clinics, and the owner had not found them. Each course has exactly one kind (`partOfCourse` in lib/filters.js), the numbers add up to All, and no filter in the panel asks the same thing again.
