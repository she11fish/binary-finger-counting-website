# Contributing

Thanks for helping. For a bug or a small fix, go straight to a pull request. For a bigger change, [open an issue](https://github.com/she11fish/binary-finger-counting-website/issues) first so we can agree on it before you spend the time.

## Make a change

1. Fork the repo and clone your fork.
2. Run `npm install`, then `npm start`.
3. Make your change on a new branch.
4. Run `npm run build` to check that it still builds.
5. Open a pull request saying what changed and why. Add a screenshot if it changes how the site looks.

## Where things are

| File | What it does |
| --- | --- |
| `index.html` | The page, its controls and its search details |
| `src/main.js` | The scene, lights, counting, speed and keyboard controls |
| `src/hand.js` | Finger poses and movement. Joint angles are in `POSE` |
| `src/subdivide.js` | Smooths the hand models when the page loads |
| `src/style.css` | The controls' styling |
| `src/assets/` | The two hand models |

## Check a pose

While `npm start` is running, open the browser console and type `__dev.show(693)` to hold the hands at any number from 0 to 1023.

## Keep it simple

The site is two hands and a few controls, on purpose. New features should help someone practise without crowding the screen.
