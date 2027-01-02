# Moving the site to another web address

Students' plans are stored in their browsers **under the old address**, and GitHub forwards no web page when a site moves. So the old address must keep showing a small page that sends people and their plans on. It is ready in `moved/`. Keep the old account, its name and the old repository for good: whoever gets that name could publish there and read the plans still saved under it.

**Copy the repository. Do not transfer it and do not rename the account.** With a copy, the old site stays up until the new one works.

In the steps, `old-owner` and `new-owner` are the two GitHub accounts. You must be signed in as an owner of each. Allow an afternoon.

1. **Copy.** Signed in to GitHub, open `https://github.com/new/import`. Give the address of the old repository (`https://github.com/old-owner/yls-course-planner`), choose the new owner, keep the name `yls-course-planner`, and make it public.
   *Check:* the new repository has the same files.
   Settings are not copied. Do "When you inherit the site" in docs/HANDOVER.md for the new repository too. `MAINTAINERS` is a must if the new owner is an organization.
2. **Switch it on.** In the new repository: Settings, Pages, Source: "GitHub Actions". Then the timer, which the updates run by: **Settings**, **Environments**, **New environment**, name it exactly `timer`, tick **Wait timer**, enter `60`, and save. Then the Actions tab: allow workflows if it asks.
3. **Set the new address.** In the new repository, open `site/index.html`, press the pencil, and put the new owner's name in place of the old one in **three** lines near the top: `rel="help"`, `og:url` and `og:image`. Change nothing else, and commit all three at once to `main`. That publishes the site.
   *Check:* under Actions, "Update and publish" ends green, usually within an hour. If it is red, look at the three lines again. If they are right, open the run, and in it the job whose name begins with "Tests" and has a red cross, for the reason.
4. **Try the new site.** Open `https://new-owner.github.io/yls-course-planner/`, choose a class, reload.
   *Check:* the class is still there. Under Actions, run "Clock" and "Self-check" once. Both end green.
5. **Stop the old updates.** In the old repository, Actions: open "Update and publish", "Clock" and "Self-check", and choose "Disable workflow" for each. All three, because the self-check switches the clock on again.
6. **Put up the page that sends people on.** In the old repository, open `moved/moved.yml` and press "Copy raw file". Then **Add file**, **Create new file**, type `.github/workflows/moved.yml` as its name, paste, and commit to `main`. Then Actions, "Show that the site has moved", Run workflow, and type the new address. It refuses if the new site does not answer.
   *Check:* in a private window the old address opens the new one. In the browser you used before, the old site may open once more: reload, and it offers to bring your plan. Open an old share link too.
7. **Say so** at the top of the old `README.md`, and tell students. Leave the old repository public, and its Settings, Pages as they are. To undo step 6, enable the three workflows in the old repository and run "Update and publish" there.

## If it was already transferred or renamed
The old address then shows GitHub's "not found" page. Plans are not lost: they wait in each browser until the page is up.
- **Transferred:** in the old account, create a public repository named `old-owner.github.io` (or use the one it has). Ask Claude Code (or a developer) to do the rest: in a copy of the repository that still has the old address in `site/index.html`, run `node scripts/moved.mjs <new address> out --live`, and upload the three files from `out` into a folder named `yls-course-planner` there. Under Settings, Pages, publish from the branch `main`. Do not create a repository with the old name: GitHub may refuse it, and it would end the forwarding of the old repository's address.
- **Repository renamed:** rename it back at once, under Settings, General. The old address works again after the next update, and the plans with it. Meanwhile, create no other repository with the old name.
- **Account or repository deleted:** the owner can bring back a deleted repository for 90 days, under the account's Settings, Repositories, Deleted repositories. GitHub's pages name no way to bring back a deleted account. Write to GitHub Support at once. After 90 days anyone can take its name, so somebody you trust should register it that day, and then do what is said under "Transferred".
- **Account renamed:** anyone can now take the old name. Register it again at once as a free account, then do the same.
