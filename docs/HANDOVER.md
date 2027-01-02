# Looking after the course planner

For the student who takes this over. You do not need to program. You need a free GitHub account.

## What runs by itself
Several times a day the site reads Yale's public course catalog, checks what it read, and publishes it. It moves to the next semester by itself. About once a day it also reads exam dates, the school's calendar and the pages with the degree rules. What cannot be read stays as it was, and the site shows its date.

When something stays wrong for a day, GitHub emails you. One note under **Issues** says what happened and what to do, and closes by itself when all is well.

## What you do

| When | What |
|---|---|
| Once, at the start | On the repository's page: **Watch**, **All Activity**. In your GitHub settings, **Emails**: use an address you will still have after Yale. Then send yourself a test (below). |
| An email comes | Open **Issues** and do what the note says. Most notes end without you. |
| August and January, five minutes | Open the site. Is it the right semester? Does **About this site** say the list was read today? Send yourself a test. |
| Once a year | On the repository's page: **Code**, **Download ZIP**, and keep the file. It is a copy of everything. |
| Before you graduate | Hand over (below). |

**Send yourself a test.** **Actions**, **Self-check** on the left, **Run workflow**, tick the box, **Run workflow**. Within a few minutes two emails come: one that mentions you, one about a failed run. The red cross is on purpose. Look in spam too.

**The site is old and there is no note.** **Actions**. Open "Clock", "Update and publish" and "Self-check" on the left, and press **Enable workflow** wherever you see it. Then "Update and publish", **Run workflow**, **Run workflow**. Look at the site after half an hour.

**A note says to ask Claude Code or a developer.** Give them the address of the repository and the text of the note.

## When a degree rule changes
The note names the rule and Yale's page, with the sentence as it was and as it is now. Open the page first.

1. Open `data/degree-rules.json` on GitHub and press the pencil. The first lines explain the file.
2. Changed for everyone: change the number after `"is"`. Changed for new classes only: add a second entry, as in the examples there. Students who started earlier keep the old number. Nothing to change, or a rule without a number: the note says what to do.
   Then put today's date after `"is"` under `"compared"`, such as `"2029-08-15"`. That ends the note on the website.
3. **Commit changes**. The site has it within half an hour. If you made a mistake, you get an email and a note that says what to correct. Until then the site uses the version before yours.

## A second person
Have two people at all times.

1. **Settings**, **Collaborators**, **Add people**. The other person accepts the email, then chooses **Watch**, **All Activity**.
2. **Settings**, **Secrets and variables**, **Actions**, **Variables**, **New repository variable**. Name: `MAINTAINERS`. Value: the GitHub names of everyone to tell, for example `ann ben`. Without it, only the owner is told.
3. GitHub sends the email about a failed timed run to one person only: whoever last changed its time. To become that person, open `.github/workflows/health.yml`, press the pencil, change the `43` in the line with `cron` to another number below 60, and commit.

## Moving the site
The address contains the owner's GitHub name. **A new owner, or a shared organization, means a new address.** GitHub forwards the repository but not the site: the old address stops working at once. What students saved stays in their browser under the old address, and the new one cannot see it.

A shared organization is the best home, because it does not end when one person leaves. It is free: your picture, **Your organizations**, **New organization**. Give two people the role of owner.

1. Two weeks before, outside exams, bidding and add/drop: ask students to open **New device or backup** in the site's menu and press **Download backup**. At the new address they load that file on the same page.
2. **Settings**, at the bottom **Transfer**. Type the new owner or organization. Keep the name of the repository.
3. At the new place: **Settings**, **Pages**, and set the source to **GitHub Actions**.
4. An organization cannot get email, so set `MAINTAINERS` (above, step 2). Then do step 3 above.
5. **Actions**: enable all workflows, and run "Update and publish". The site finds its new address by itself. Send yourself a test, and tell students the new address.

With a web address of your own, also add a variable `SITE_URL` with that address.

If an account is renamed, the address changes in the same way. If it is deleted, the site is gone. So move first.

**If the owner cannot be reached,** press **Fork** on the repository's page and keep its name. In your copy open **Settings**, **General**, and tick **Issues**. Then do steps 3 to 5.

## Old semesters
Yale's catalog lists only the newest eight semesters. This repository keeps every one it has read, in `data/raw`, one file for each (`202603.json` is Fall 2026, `202701.json` is Spring 2027). Updates never delete them.

If one is ever damaged: open the file, **History**, choose a day before the damage, and **Download raw file**. Then go back to `data/raw`, **Add file**, **Upload files**, and commit.
