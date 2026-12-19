# TCG Draft Organizer

[![CI/CD](https://github.com/gnall/tcg-draft-organizer/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/gnall/tcg-draft-organizer/actions/workflows/ci-cd.yml)

**Open the app: https://gnall.github.io/tcg-draft-organizer/**

Run a trading card game draft from your phone: seat players, pair Swiss rounds, enter results, and track live standings with the official tiebreakers. Works for Magic, Lorcana, Pokémon, One Piece, Flesh and Blood, etc.

## Features

- **Players**: add one at a time or paste a whole list, reorder seats (or randomize), rename, drop, re-add, and add late players mid-event.
- **Rounds**: choose how many rounds (defaults to the recommended `ceil(log2(players))`), and add an extra round at the end if you want.
- **Results**: one-tap `2-0`, `2-1`, `1-1`, `1-2`, `0-2`, plus a picker for anything else (`3-0`, `0-3`, `2-0-1`, `1-1-1`, `1-0`, …).
- **Confirm results**: after every table is reported, review the round and confirm before the next round can be paired. Changing a score asks you to confirm again.
- **Round timer**: toggle a countdown on or off. Pick 30, 40, 50, or 60 minutes, then start, pause, or reset. It keeps counting if you refresh, and shows overtime when the round runs long.
- **Edit anything**: go back to any round and change a result; standings recalculate immediately. Undo button for the last 50 actions.
- **Smart pairings**: reroll the current round, or swap any two players by hand.
- **Live standings** at the bottom of the page, updating as results come in; tap a player to see their round-by-round history.
- **Final results**: podium, event stats (sweeps, three-game matches, draws), and awards.
- **Backup / restore**: copy a backup link, download a JSON file, share via the phone share sheet, or export standings as CSV. Restoring from any of them recreates the whole draft: players, seating, every round's pairings and results.
- Mobile-first, installable to the home screen, autosaves in the browser. No account, no server.

## How pairing works

This follows the Magic Tournament Rules for booster drafts, which most TCGs copy:

1. **Round 1** pairs players **across the table** (seat 1 vs seat 5 in an 8-person pod) so you don't play the neighbors you passed cards to. You can switch to neighbors or random.
2. **Later rounds** are Swiss: players with the same match points play each other, randomly within that group. If a group has an odd count, one player is paired up or down to the next group.
3. **No rematches.** Instead of greedy top-down pairing, which can paint itself into a corner, the app scores every possible pairing and picks the best with an exact minimum-cost matching. Score differences cost more the bigger they are, and rematches only happen if nothing else is possible.
4. **Byes** (odd player counts) go to the lowest-ranked player who hasn't had one. A bye counts as a 2-0 match win.
5. **Reroll** finds a different pairing of the same quality when one exists.

## How ranking works

Scoring: a match win is 3 points, a draw 1, a loss 0. For game points, a game win is 3 and a drawn game 1. Players are ordered by:

1. Match points
2. **OMW%**: opponents' average match-win %
3. **GW%**: game-win %
4. **OGW%**: opponents' average game-win %

Every percentage is floored at 33%, and byes are excluded from opponent averages (per MTR Appendix C). Players tied on all four share a rank.

## Development

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (pairing, tiebreakers, backups)
npm run build      # production build in dist/
```

Stack: React, TypeScript, Vite, and Vitest. There is no backend.

## CI/CD

`.github/workflows/ci-cd.yml` runs on every push and pull request: typecheck, tests, and build. Pushes to `main` then deploy to GitHub Pages. Dependabot keeps npm packages and GitHub Actions up to date.
