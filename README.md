# Rithmomachia

**The Philosophers' Game**, a medieval battle of numbers, playable in your browser against the computer.

Rithmomachia (also spelled Rhythmomachia) was played in European monasteries and schools from the 11th century. Instead of rank, every piece carries a number, and you capture and win through arithmetic. This edition is built for people who have never played it: it has a guided first move, a Hint button, and a warning when the computer is about to win.

<img width="1600" height="1260" alt="screenshot-desktop" src="https://github.com/user-attachments/assets/46ff0f9e-2f7f-4ba6-945b-07134c53a088" />

<p align="center">
 <img width="300" alt="screenshot-phone" src="https://github.com/user-attachments/assets/92606c2a-70ad-444d-8f92-0709fa6dab8a" />
  &nbsp;&nbsp;
<img width="300" alt="screenshot-tour-phone" src="https://github.com/user-attachments/assets/16f3b22d-ba9f-4e63-adad-57d46d707496" />

</p>

## Play it

**[Play Rithmomachia in your browser](https://vincentkovar.github.io/rithmomachia/)**

It works on desktop and on phones, and there is nothing to install. The first time you play, a short guided tour walks you through your opening move.

To run it on your own computer instead, download this repository and open `index.html` in any modern browser. No internet connection is needed, because the fonts are bundled.

## What is in it

- **Medieval look:** parchment board with a gold halfway line, gilded and oxblood pieces drawn as SVG, illuminated banner, and bundled period-style fonts.
- **Medieval sound:** plucked lute notes, church bells, a war drum and a chanting choir chord, all synthesized in the browser (no audio files). Notes come from the Dorian mode on D. Tap **Sound** to open a volume slider (drag it to the far left to mute); your setting is remembered.
- **Made for beginners:** a guided first move, a Hint button from the "Court Mathematician", and a red **Danger** warning (with the pieces ringed) when the computer could complete a winning Harmony next move.
- **Two difficulty levels:** Apprentice (looks one move ahead, makes the odd mistake) and Scholar (looks two moves ahead).
- **Works on phones:** the header rolls up after your first move, the toolbar fits on one row, and a score strip shows captures (tap a total to see the captured pieces).
- **Fair draws:** the same position three times, or forty moves each with no capture, ends the game as a draw.

## How to play

You lead the **gold** army (mostly even numbers) from the bottom of the board. The computer leads the **oxblood** army (mostly odd numbers) from the top. Gold moves first. Tap one of your pieces, then tap a square.

### The armies

| | Circle | Triangle | Square | Pyramid | Square | Triangle | Circle | Circle |
|---|---|---|---|---|---|---|---|---|
| **Gold** (bottom row, a to h) | 2 | 14 | 18 | 36 | 34 | 12 | 8 | 10 |
| **Oxblood** (top row, a to h) | 7 | 15 | 17 | 36 | 19 | 12 | 11 | 13 |

Both sides field a 12 (Triangle) and a 36 (Pyramid). Those mirror pieces are the only ones that can take each other by Assault.

### Moving

Every piece moves an **exact** distance, in a straight line, in any of the 8 directions. It cannot jump over other pieces.

| Shape | Moves |
|---|---|
| Circle | exactly 1 square |
| Triangle | exactly 2 squares |
| Square | exactly 3 squares |
| Pyramid | exactly 1 square (the champion piece) |

### Capturing: the four stratagems

- **Assault:** move directly onto an enemy piece of exactly equal value.
- **Ambush:** surround an enemy piece with two or more of your own pieces (touching it, diagonals included) whose values add up to, or multiply to, its value. Example: a 5 and a 7 beside an enemy 12.
- **Siege:** if every open orthogonal side of an enemy piece (up, down, left, right) is occupied by your pieces, it is captured, boxed in with nowhere to go.
- **Sally:** a piece can strike along a row, column or diagonal without moving. Count the distance between the two pieces, including both squares. If your value times that distance equals the enemy's value (or divides evenly into it), you capture from afar. Example: your 8 beside an enemy 16 (8 x 2 = 16).

After your move, any Ambush, Siege or Sally captures that are available glow on the board. Tap a glowing enemy piece to claim it. You may take as many as are available before ending your turn.

### Winning

- **Elimination:** capture every enemy piece.
- **Harmony:** line up three of your own pieces, equally spaced on a row, column or diagonal, entirely on the opponent's side of the gold line, with values forming a progression and the middle value in the middle:
  - **arithmetic** (2, 4, 6),
  - **geometric** (4, 8, 16), or
  - **harmonic** (3, 4, 6).

  This was the medieval scholars' most celebrated way to win. In practice it is how most games here end.

### Draws

The game is drawn if the same position appears three times, or if forty moves each pass with no capture. The log warns you before either happens.

## How this edition differs from the classical game

The historical game varies a lot between sources and reconstructions, so these notes describe the simplifications made here.

- **Board:** 8 x 8 here, instead of the classical 8 x 16.
- **Pieces:** 8 per side instead of about 24. The Pyramid is a single piece with a fixed value, not the historical nested stack of numbered discs.
- **Numbers:** the values are chosen for this edition so the arithmetic stays approachable, rather than taken from the Boethian sequences. The mirrored 12 and 36 exist so Assault can actually happen.
- **Movement:** the Circle 1, Triangle 2, Square 3 convention, which some sources and digital versions change.
- **Captures:** no reanimation of captured pieces. Captures resolve after your move as one phase. Sally is single-shot, with no "reduce to zero" scoring.
- **Winning:** two paths (Elimination and one three-piece Harmony) replace the historical set of lesser victories and graded triumphs. All three Harmony pieces must be yours.
- **Added for this edition:** the draw rules, the Danger warning, the Hint button, the guided tour and the two computer difficulty levels.

## How the computer plays

It looks at every legal move (plus its follow-up captures) and scores the resulting position: material, how far pieces have advanced, how many sit in the enemy half, and a large bonus for completing a Harmony or wiping you out. Apprentice looks one move ahead with a good deal of randomness. Scholar looks two moves ahead with very little. Repeating positions is penalized so games keep moving.

Run `npm run simulate` to pit the computer against itself and print a balance report.

## Project layout

```
index.html          the page
css/styles.css      all styling, including the phone layout and bundled @font-face rules
js/engine.js        the rules: moves, captures, Harmony, draws, the computer player (no page code)
js/sound.js         the synthesized medieval sounds
js/ui.js            the page: drawing the board and pieces, clicks, hints, tour, popups
fonts/              Cinzel, Cinzel Decorative and EB Garamond (OFL licensed), with their licence files
tests/              rules, sound, page and offline-asset tests, plus the balance simulator
docs/               screenshots used in this README
```

The scripts load in order (engine, sound, interface) and share plain global names, so the game opens straight from the file system with no bundler.

## Running the tests

You need [Node.js](https://nodejs.org/) 18 or newer.

```
npm install
npm test
```

The tests cover the rules (movement, all four captures, Harmony in all three kinds, draws, the Danger finder checked against brute force, full computer-versus-computer games), every sound, the page itself in a simulated browser (the tour, the phone header, the score popup, a whole game played by clicking), and a check that nothing is fetched from the internet.

## Credits

Rules, history and inspiration came from these three sources. This is an independent implementation, and no code or artwork was copied from them:

- [rithmo.net](https://www.rithmo.net/)
- [Rhythmomachia applet at symbolaris.com](https://symbolaris.com/applet/Rhythmomachia.html)
- [Rithmomachy at Board and Pieces](https://sites.google.com/site/boardandpieces/list-of-games/rithmomachy)

All artwork (the pieces, board, banner emblem and icon) and all sounds were created for this project in code.

Fonts, bundled under the SIL Open Font License 1.1 (see `fonts/`), packaged via [Fontsource](https://fontsource.org/):

- **Cinzel** and **Cinzel Decorative** by Natanael Gama
- **EB Garamond** by Georg Duffner and Octavio Pardo

## License

The code and artwork are released under the MIT License (see `LICENSE`). The bundled fonts keep their own licences, in `fonts/`.
