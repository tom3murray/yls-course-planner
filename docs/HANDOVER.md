# Looking after the course planner

For the student who takes this over. You do not need to program. You need a free GitHub account.

**The site runs by itself.** Several times a day it reads Yale's public course catalog, checks it, and publishes it. It also moves to the next semester. What cannot be read stays as it was, with its date.

If something needs you, the site writes a **note**: an entry under **Issues** on the repository's page, in the same row as **Code**, **Actions** and **Settings**. The owner is the account whose name is in the address.

## What needs a person, and how often

| When | What |
|---|---|
| Never | **Do not delete or rename the GitHub account or the repository**, and do not transfer it. The web address contains both names, and students' plans are stored under it. They would be out of reach, and a stranger could take the old name and put any page there. Publish no other website from this account: it could read or erase the plans. Do not give the site a domain of its own (such as `ylsplanner.com`) either: once nobody pays for it, a stranger can buy it and read the plans. |
| An email from GitHub comes | Open the newest note and do what it says. Most close by themselves. |
| August and January, five minutes | Open the site. Is it the right semester? Does **About this site** say that the list was read today? Send yourself a test. Then open `.github/workflows/health.yml` and press **History**: was the last change of its `cron` line made by one of you two? GitHub sends real alarms to that person only, and the test does not show it. |
| Once a year | **Code**, **Download ZIP**, and keep the file. It is a copy of everything, also of semesters that Yale no longer lists. Students' plans are not in it. |
| Before you graduate | Find the next person, and go through the list below together. |

Optional, once a term: someone who can sign in to the catalog may add class sizes, with Claude Code (docs/ARCHITECTURE.md, "Refreshing enrollment").

**Send yourself a test.** **Actions**, **Self-check**, **Run workflow**, tick the box, **Run workflow**. Two emails come within minutes: one to everyone in `MAINTAINERS` (below), and one about a failed run to you, because you started it. In a real alarm the second one goes to whoever last changed the time of the self-check (step 5 below). The red cross is on purpose. Look in spam too.

## When you inherit the site
1. **Be a second person, and have one.** The owner opens **Settings**, **Collaborators**, **Add people**. That person accepts by email.
2. Only the owner can change the settings. So the owner keeps the account for good, with an email address that works after Yale. Turn on two-factor sign-in, save its **recovery codes** where you will find them in five years (without them GitHub cannot let you back in), and name the other person under your own **Settings**, **Account**, **Successor settings**. Only an organization gives two people full rights, and that means "Moving".
3. Both of you: on the repository's page press **Watch** and choose **Participating and @mentions**. Then GitHub writes to you when a note needs you, and not each time one opens and closes by itself. What other people write under **Issues** sends no email then, so look there on the dates in the table above.
4. The owner: **Settings**, **Secrets and variables**, **Actions**, **Variables**, **New repository variable**. Name `MAINTAINERS`, value the GitHub names of both, for example `ann ben`.
5. The email about a failed run goes to whoever last changed its time. To become that person, open `.github/workflows/health.yml`, press the pencil, change only the `43` in the line with `cron` to another number below 60, and press **Commit changes**.
6. Send yourself a test.

If the owner cannot be reached, make a copy: press **Fork**, keep the name, tick **Issues** under **Settings**, **General**, choose **GitHub Actions** under **Settings**, **Pages**, set the timer (**Settings**, **Environments**, **New environment**, name it exactly `timer`, tick **Wait timer**, enter `60`, and save), enable all workflows under **Actions**, and run "Update and publish". It has an address of its own, and the old site stays. Students' plans stay at the old address: each student opens the old address with `#/data/backup` at its end, presses **Download backup**, and does the same on the new address with **Load a backup**. Say so wherever you announce the new address.

## When something is wrong
- **The site is old and there is no note.** **Actions**: open "Clock", "Update and publish" and "Self-check", and press **Enable workflow** wherever you see it. Then "Update and publish", **Run workflow**. Wait half an hour.
- **A change made the site worse.** **Pull requests**, **Closed**, open it, **Revert**, and merge what GitHub proposes once "Tests" is green. Often GitHub cannot: it says that the change cannot be reverted automatically, or "Tests" turns red, because later changes built on it. That is no harm and nothing to solve by hand. Close what GitHub proposed, if anything, and ask Claude Code (next point): "Undo what pull request 123 did, keep everything after it, and make the tests pass." Say also what looks wrong on the site. Do the same with its address where the change was not a pull request. It is live after the tests, usually within an hour. Students' plans stay. Never bring back an older `site/data`.
- **A note says to ask Claude Code or a developer.** Claude Code is an AI program that changes code when told in plain words (claude.ai/code, with a paid account). Connect it to GitHub, choose this repository, and paste the whole note. It proposes a pull request. Open it on GitHub, wait until "Tests" is green, and press **Merge**.
- **A course has a wrong name, professor or time.** All of them come from Yale's catalog. If YLS:Courses says the same, write to the registrar: once it is right there, it is right here within a few hours. If only this site is wrong, ask Claude Code, with both addresses. Do the same if one course stands here as two because Yale gave it a new name, or two courses as one.
- **Somebody asks you to take something down** (Yale, a professor, a student). Answer the same day, and ask what exactly and why. Have only that content removed, with Claude Code if need be, and say when it is gone. Class sizes are the likeliest case, since Yale shows them only after sign-in. To take them all down, open `site/data/enrollment.json`, delete the file (the trash can or the menu with three dots), and commit to `main`. Every page does without them from the next update on. The same numbers also stand in `tests/fixtures/enrollment.json` and in the repository's earlier versions: if those must go too, ask Claude Code. Do not delete the repository or the site: students would lose their plans. If GitHub itself writes to you, answer within the time it gives, or it may close the repository.
- **Someone without a GitHub account wants to write to you.** Make a mailbox that both of you can open, and ask Claude Code to show it under **About this site**.

## When a degree rule changes
The note gives Yale's page, with the old and the new sentence, and any other new sentence about the degree. Read the page first: for whom does it change, and from when?

1. Open `data/degree-rules.json` and press the pencil. Its first lines explain it.
2. Make the change:
   - **For everyone:** change the last number in the line of the rule. Only the total is more work, since the first term and those after it must add up to it, for every class of students. For 85 units instead of 83, write 85 in the line `"units"`, and in `"afterFirst"` add 2 to **each** number after `"is"`, so 67 becomes 69 and 66 becomes 68.
   - **For new classes only:** leave the old entry and add one behind it, after a comma. For 85 units from Fall 2029, the end of the line `"units"` becomes
     `[{ "is": 83 }, { "classes starting": "Fall 2029", "is": 85 }] },`
     The first term and those after it must add up to the total. So add `{ "classes starting": "Fall 2029", "is": 68 }` to `"afterFirst"` in the same way (17 + 68 = 85).
   - **A new or a dropped requirement:** put it between the brackets after `"added"` or `"dropped"` at the end of the file, as in the examples at the top. For hours, such as pro bono work, leave out "courses needed" and write the hours in "explain". The site tells students about it but cannot count it.
   - **Nothing to change, or a rule without a number:** do what the note says.
3. Put today's date after `"is"` under `"compared"`, such as `"2029-08-15"`. That ends every open question about Yale's rules, so deal with all of them first.
4. **Commit changes**, directly to the `main` branch. The site has it within about half an hour. After a mistake you get an email and a note that says what to correct, and the site uses the version before yours.

## Moving
Only for a good reason, and not during exams, bidding or add/drop. Follow docs/MOVING.md. The old account and repository stay for good.

## Ending it honestly
You may simply leave it running. It says by itself how old its facts are. To stop it:
1. **Actions**: open "Update and publish", "Clock" and "Self-check", and **Disable workflow** for each.
2. Write in the first lines of `README.md` that it is no longer updated, and since when.
3. Leave the repository, the account and **Settings**, **Pages** as they are.

What students see then: after a week, a line with the date of the list. Once bidding for the next semester begins, or the semester is over and a month passed, a box on every page: "This site is out of date", with a link to YLS:Courses. Their plans still open. If you delete the site, they lose them.

## If the whole site must come down
Only if you have to, for example because Yale insists. To move it, use docs/MOVING.md instead. Without the site, no student can reach their plan.
1. If you have a few days, ask Claude Code to put a line on top of every page: the day on which the site closes, and that everyone should press **Download backup** before, at the address with `#/data/backup` at its end. Without the site that file cannot be read comfortably, so they should print the plan too: **Share**, **Print or save as PDF**.
2. **Actions**: open "Update and publish", "Clock" and "Self-check", and **Disable workflow** for each. Do this first: the next update would put the site up again.
3. **Settings**, **Pages**: open the menu with the three dots beside the address, and press **Unpublish site**. A browser that opened the site before may still show its saved copy for about a week.
4. Write in the first lines of `README.md` that the site is closed, and since when. Keep the account and the repository, so that nobody else can take the address.

To bring it back, enable the three workflows and run "Update and publish". Plans are still in the browsers that held them, unless a student cleared the browser.
