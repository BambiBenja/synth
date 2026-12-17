# FM-1 player beta: the screen on a Tether FM-1

This branch (`claude/project-thread-neq6jq`) holds a version of the FM-1 player that is published at
<https://synth.benja.at/fm1-beta/> while the live player at <https://synth.benja.at/fm1/> stays as it is.

## What the beta does

- **The screen, from the firmware's own 240 × 240 picture.** A converted firmware (VIBE SDK 25 or later) exports
  `vibe_wasm_link_screen()`: `{ uint32 serial, uint32 px }`, where `px` points at the picture the firmware drew for
  the FM-1's screen and `serial` goes up when it changes. The worklet sends that picture; the page blows it up by whole
  pixels to at least the canvas's size on the display, and the browser shrinks that smoothly, so the pixels are crisp
  and even at any size. A firmware without it (of the 210, only `osr-1`, Blop) still sends the 320 × 320 picture
  the converter scaled up.
- **That picture on a real FM-1 running Tether.** With the controller set to Tether, the page sends the picture as
  Tether SCREEN frames (`site/fm1/tether.js`, FM1.Pocket's encoder, MIT): 16 × 16 tiles, only the ones that changed,
  one frame in flight, the next after the unit's ACK, a keyframe after NEED KEY, a new HELLO or 500 ms without an answer.
  "Show this screen on the FM-1" (under the Controller choice, on by default, kept in `fm1.tetherScreen`) switches it;
  off, the page sends HELLO and the unit shows its own screen again. While the tab is hidden the worklet draws by itself
  (15 times a second), so the FM-1 keeps up.
- Tests: `node --test fm1/tests/tether.test.mjs` (needs BambiBenja/fm1-firmwares checked out beside this repository,
  or `FM1_FW=<its fw/ folder>/`). It runs three firmwares in Node, sends their screens through the encoder to a
  pretend unit (`fm1/tests/tether-unit.mjs`, written from the protocol) and checks the unit's screen pixel for pixel,
  also after a lost message.

## Updating the beta

Commit on this branch, then `./deploy-beta.sh`. It replaces only `fm1-beta/` on gh-pages.

## Making /fm1 this version

1. `git checkout main && git pull && git merge --no-ff claude/project-thread-neq6jq`. Conflicts can only come from
   changes to `site/fm1/` on main since the branch was made; keep both sides.
2. `git rm deploy-beta.sh fm1/BETA.md` and drop the `deploy-beta.sh` mention from README.md's gh-pages paragraph
   if no other beta is left; commit.
3. `node --test fm1/tests/tether.test.mjs`.
4. `git push origin main && ./deploy.sh`. `/fm1/` is now this version.
5. Turn `/fm1-beta/` into a redirect, so links to the beta keep working: in a gh-pages worktree, replace
   `fm1-beta/` with a single `index.html` that sends `location.search` along to `../fm1/`, commit and push.
6. The getting started guide (project files, `fm1-starter-guide/`) links to `/fm1/` already, so its links need no
   change. Its Tether section can then say that the player shows its screen on the FM-1; rebuild the PDF with
   `build.py` afterwards.
