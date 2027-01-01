# Moving the site to another web address

Students' plans are stored in their browsers **under the old address**, and GitHub forwards no web page when a site moves. So the old address must keep showing a small page that sends people and their plans on. It is ready in `moved/`. Keep the old account, its name and the old repository for good: whoever gets that name could publish there and read the plans still saved under it.

**Copy the repository. Do not transfer it and do not rename the account.** With a copy, the old site stays up until the new one works.

In the steps, `old-owner` and `new-owner` are the two GitHub accounts.

1. **Copy.** Signed in to GitHub, open `https://github.com/new/import`. Give the address of the old repository, choose the new owner, keep the name `yls-course-planner`, and make it public.
   *Check:* the new repository has the same files.
2. **Switch it on.** In the new repository: Settings, Pages, Source: "GitHub Actions". Then the Actions tab: allow workflows if it asks.
3. **Set the new address.** In the new repository, change it in `site/index.html` (the lines `og:url` and `og:image`), then in `README.md` and `docs/ARCHITECTURE.md`. Nothing else names it. Saving to `main` publishes the site.
   *Check:* under Actions, "Update and publish" ends green. If it is red, the test names the file that still has the old address.
4. **Try the new site.** Open `https://new-owner.github.io/yls-course-planner/`, choose a class, reload.
   *Check:* the class is still there. Under Actions, run "Clock" and "Self-check" once. Both end green.
5. **Stop the old updates.** In the old repository, Actions: open "Update and publish", "Clock" and "Self-check", and choose "Disable workflow" for each. All three, because the self-check switches the clock on again.
6. **Put up the page that sends people on.** In the old repository, add the file `.github/workflows/moved.yml` with the contents of `moved/moved.yml`. Then Actions, "Show that the site has moved", Run workflow, and type the new address. It refuses if the new site does not answer.
   *Check:* in a private window the old address opens the new one. In the browser you used before, the old site may open once more: reload, and it offers to bring your plan. Open an old share link too.
7. **Say so** at the top of the old `README.md`, and tell students. Leave the old repository public. To undo step 6, enable the three workflows and run "Update and publish".

## If it was already transferred or renamed
The old address then shows GitHub's "not found" page. Plans are not lost: they wait in each browser until the page is up.
- **Transferred:** in the old account, create a public repository named `old-owner.github.io` (or use the one it has). On a computer with Node, in a copy of the repository that still has the old address in `site/index.html`, run `node scripts/moved.mjs <new address> out --live`, and upload the three files from `out` into a folder named `yls-course-planner` there. Under Settings, Pages, publish from the branch `main`. Do not create a repository with the old name: GitHub may refuse it, and it would end the forwarding of the old repository's address.
- **Account renamed:** anyone can now take the old name. Register it again at once as a free account, then do the same.
