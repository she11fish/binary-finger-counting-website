# Binary Finger Counting

Two 3D hands count from 0 to 1023 in binary, at the speed you choose. Follow along with your own.

**[Open the website](https://she11fish.github.io/binary-finger-counting-website/)**

![Two 3D hands showing 693 in binary, with raised fingers in orange](public/preview.jpg)

## How to read the hands

A raised finger is 1 and a folded finger is 0. The palms face you, so the fingers read left to right as a ten-digit binary number.

| Hand | Thumb | Index | Middle | Ring | Pinky |
| --- | --- | --- | --- | --- | --- |
| Left | 512 | 256 | 128 | 64 | 32 |
| Right | 1 | 2 | 4 | 8 | 16 |

Add up the raised fingers to get the number.

## Controls

| To | Use |
| --- | --- |
| Change speed | The slider, or the up and down arrow keys |
| Pause or resume | Space, or click the hands |
| Go back or forward 10 seconds | The two 10 buttons, or the left and right arrow keys |

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.12 or newer (20.19 or newer in the 20 series also works).

```sh
git clone https://github.com/she11fish/binary-finger-counting-website.git
cd binary-finger-counting-website
npm install
npm start
```

Your browser opens by itself, and the page updates as you edit.

To make a copy that works without a server or internet, run `npm run build` and open `dist/index.html`.

## Contributing

Ideas, bug reports and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) shows where everything lives.

## License

[MIT](LICENSE). The hand models come from [WebXR Input Profiles](https://github.com/immersive-web/webxr-input-profiles) and the 3D engine is [three.js](https://threejs.org), both MIT; see [their licenses](public/third-party-licenses.txt).
