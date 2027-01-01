# APL Player Auction 2026

A simple one-screen auction tool for the auctioneer. Runs entirely in the browser — no backend. Progress is saved automatically in the browser (LocalStorage), so a refresh does not lose anything.

## Run it

```
npm install        # first time only
npm run dev        # then open the link shown (http://localhost:5173)
```

For the auction day you can also run `npm run build` and then `npm run preview`.

## Auction workflow

1. **Upload the player master and the team master** (two Excel files) → check the preview (to correct anything, edit the file and upload it again) → **Next: Round setup** → set the purse, max players per team, and per category the base price and bid step → **START AUCTION**.
2. **NEXT PLAYER** → click the team that bought the player → set the **final price** with − / + (it starts at 500, moves only in the rule steps and stops at the team's max bid; there is no typing) → **SOLD** → confirm.
   There is no UNSOLD button: every player must be sold, and each player category is one round. The last player of a round goes to the only team still allowed, starting at the base price.
3. When every player in the round is sold, click **NEXT ROUND**. After Round 6 click **FINISH AUCTION**.
4. On the results screen click **DOWNLOAD FINAL EXCEL**.

**UNDO** reverses the last action (sale, next player, next round), including purse and squad changes. Clicking a team card when no player is on stage (or the ⓘ icon at any time) shows that team's squad.

## Rules enforced

Teams, players and rounds come from the uploaded file; each category in the player master is a round, which goes live only when the auctioneer picks it (its players are then shuffled, and keep that order until it is made inactive); each team buys exactly one player per round, and a squad is at most 8 (captain + retained + rounds). Each team's purse comes from the Round setup screen, one amount for all teams (default 10,000); each round's base price and bid step are set on the Round setup screen after the upload (defaults: 500 and the standard ladder). The team master has `Team Name`, `Captain Name` and `Retained Players` (comma separated); `Retained Mentor` is optional. An `Image` column in the player master takes a web link, or the name of a file placed in `public/photos/`. Mentor, captain and retained players are free and are not auctioned; there is no Captain Round. Optional player columns: `Sabha Attended (Nov-Dec, of 9)`, `Last Sabha Attended Date`. Standard
increments +100 (500–1,900), +250 (2,000–4,750), +500 (5,000+) ·
Max bid = purse − (slots left after this purchase × 500) ·
one player per round per team (teams that already bought in this round are greyed out).
The final price must be a valid step on the ladder and within the team's max bid.

## Excel format

The importer reads column headers (case-insensitive, any order, header row can be below a title):

| Data | Recognised header words |
|---|---|
| Player name | `Player`, `Player Name`, `Name` |
| Category | `Category`, `Role`, `Type` |
| Follow-up | anything containing `Follow` |
| Round | anything containing `Round` (values like `Captain`, `1`, `R2`, `Round 3`) |
| Team | anything containing `Team` |
| Mentor | anything containing `Mentor` or `Retain` |

Supported layouts: a players sheet plus a teams sheet (`Team Name` + `Mentor`), or a single sheet where mentors have category `Mentor` and a `Team` value. Rounds can also come from sheet names (`Round 1` …) or from section rows like `ROUND 2`.

## Tests

`npm test` checks the bid ladder, reserve/max-bid rule, full-squad block, a complete 35-player auction, undo, re-auction and the Excel export.

## Reset and backup

**Reset auction** asks for the admin password again. Before clearing, it saves a backup in the browser (last 3 resets) and downloads an Excel copy. To bring an auction back, press **Restore** on the import screen in the same browser.

## Player photos

Photos are off by default and everyone sees a cartoon. Press **Photos: OFF (tap to show)** on the admin screen to load them (viewers still tap to open one). A player with no image, or a link that does not open, shows the cartoon. Google Drive files must be shared as **Anyone with the link**.

For captains and retained players, put the picture link in the column right after the name in the team master: `Team Name | Captain Name | Captain Image | Retained Player | Retained Player Image`.

## Changing round setup during the auction

Press **Setup** on the auction screen to change the purse, base price or bid step. Sold players keep their price. A change is refused if a team could no longer afford its remaining rounds. **Undo** reverses it.

