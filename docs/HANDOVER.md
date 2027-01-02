# Looking after the course planner

For the student who takes this over. You do not need to program. You need a free GitHub account.

**The site runs by itself.** Several times a day it reads Yale's public course catalog, checks what it read, and publishes it. It moves to the next semester by itself. What cannot be read stays as it was, with its date.

## What needs a person, and how often

| When | What |
|---|---|
| Never | **Do not delete or rename the GitHub account or the repository**, and do not transfer it. The web address contains both names. Students' plans are stored under that address, and would be out of reach at once. The old name would also become free, and a stranger who takes it could put any page at the address that students have saved. |
| Once, when you inherit it | The list below. |
| An email from GitHub comes | Open **Issues** and do what the note says. Most notes close by themselves. |
| August and January, five minutes | Open the site. Is it the right semester? Does **About this site** say that the list was read today? Send yourself a test. |
| A note says that a degree rule changed | See "When a degree rule changes". |
| Once a year | **Code**, **Download ZIP**, and keep the file. It is a copy of everything, also of the semesters that Yale no longer lists (`data/raw`). |
| Before you graduate | Find the next person, and go through the list below together. |

Class sizes are optional. Someone who can sign in to the catalog may add them once a term (docs/ARCHITECTURE.md, "Refreshing enrollment"). Without them the site says where they stop.

**Send yourself a test.** **Actions**, **Self-check**, **Run workflow**, tick the box, **Run workflow**. Two emails come within minutes: one mentions you, one is about a failed run. The red cross is on purpose. Look in spam too.

## When you inherit the site
1. **Be a second person, and have one.** The owner opens **Settings**, **Collaborators**, **Add people**. That person accepts the email. Two people at all times.
2. A collaborator can change files and start updates, but only the owner can change the settings. For two people with full rights the site must belong to an organization, which has a new address: see "Moving". Until then the owner keeps the account for good, with an email address that works after Yale.
3. Both of you: **Watch**, **All Activity** on the repository's page.
4. The owner: **Settings**, **Secrets and variables**, **Actions**, **Variables**, **New repository variable**. Name `MAINTAINERS`, value the GitHub names of both, for example `ann ben`.
5. GitHub sends the email about a failed timed run to one person: whoever last changed its time. To become that person, open `.github/workflows/health.yml`, press the pencil, change the `43` in the line with `cron` to another number below 60, and commit.
6. Send yourself a test.

If the owner cannot be reached: press **Fork**, keep the name, tick **Issues** under **Settings**, **General**, choose **GitHub Actions** under **Settings**, **Pages**, enable all workflows under **Actions**, and run "Update and publish". Your copy has an address of its own. The old site stays where it is.

## When something is wrong
- **The site is old and there is no note.** **Actions**: open "Clock", "Update and publish" and "Self-check", and press **Enable workflow** wherever you see it. Then "Update and publish", **Run workflow**. Look again after half an hour.
- **A change made the site worse.** Undo the change, not the site: **Pull requests**, **Closed**, open it, **Revert**, and merge what GitHub proposes. If it was not a pull request, ask Claude Code to "undo this commit with a new one". It is live within about half an hour, after the tests. Students' plans stay. Never put an older `site/data` back: run "Update and publish" for a new list.
- **A note says to ask Claude Code or a developer.** Give them the address of the repository and the text of the note.
- **Someone without a GitHub account wants to write to you.** They can read **Issues** but not write there, and the site names no other way. Make a mailbox for the site, not your own, that both of you can open. Put it in the first lines of `README.md`, and ask Claude Code to show it under **About this site**.

## When a degree rule changes
The note names the rule and Yale's page, with the sentence as it was and as it is now. It also gives any other sentence about the degree that is new or changed, since that may be a requirement the site does not know. Open the page first.

1. Open `data/degree-rules.json` and press the pencil. The first lines explain the file.
2. Changed for everyone: change the number after `"is"`. Changed for new classes only: add a second entry, as in the examples there. Students who started earlier keep the old number. Nothing to change, or a rule without a number: the note says what to do.
   Then put today's date after `"is"` under `"compared"`, such as `"2029-08-15"`. That ends the note on the website.
3. **Commit changes**. The site has it within half an hour. After a mistake you get an email and a note that says what to correct, and the site uses the version before yours.

## Moving
Only for a good reason, such as an organization, and outside exams, bidding and add/drop. Follow docs/MOVING.md step by step: it copies the site and leaves a page at the old address that takes students and their plans along. The old account and repository stay for good.

## Ending it honestly
If nobody looks after it, you may simply leave it running. It says by itself how old its facts are. To stop it:
1. **Actions**: open "Update and publish", "Clock" and "Self-check", and **Disable workflow** for each.
2. Write in the first lines of `README.md` that it is no longer updated, and since when.
3. Leave the repository, the account and **Settings**, **Pages** as they are.

What students see: after a week, a line with the date of the list. Once the semester is over, or bidding for the next one begins, a box on every page: "This site is out of date", with a link to YLS:Courses. Their plans still open, and they can save them under **New device or backup**. If you delete the site instead, they lose them without a word.
