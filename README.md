# Singapore family events, checked every week

`events.json` is a list of things families can do in Singapore over the next
six weeks. The ROMP app's website reads it, so saving a new version here
updates the app.

- **When it runs:** every Monday and Thursday, about 7.20am Singapore time.
  The app hides events that haven't been checked for 7 days, so the second run
  is a spare in case one fails.
- **Run it now:** Actions → Check events → Run workflow.
- **If it breaks:** GitHub emails the owner, and the last good list stays.

| File | What it's for |
|---|---|
| `data/sources.json` | Sites read automatically: onePA, Changi and Jewel, Singapore EXPO, Babyland, Singapore Discovery Centre |
| `data/handpicked.json` | Events found by reading organisers' pages, added with `node scripts/add.mjs new.json`. Each stays while its page still mentions it. If the page can't be read from GitHub, it stays for 6 days after it was last confirmed |
| `data/places.json` | Venue locations already looked up |

Library events aren't here because the app reads NLB's calendar itself.

Run on a computer with Node 20 or later: `node --test`, then
`node scripts/update.mjs`. There is nothing to install.

Listings are facts with a link to each organiser. Check the organiser's page
before you go. Venue locations © OpenStreetMap contributors (ODbL).
