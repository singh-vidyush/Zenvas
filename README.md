<div align="center">
  <img src="assets/teachit-mark.svg" alt="TeachIt logo" width="112" height="112">
  <h1>TeachIt</h1>
  <p><strong>Make the idea visible.</strong><br>A local whiteboard for teaching, sketching, and recording what you know.</p>

  <p>
    <a href="https://github.com/singh-vidyush/teachit/blob/main/LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-7c5cff?style=for-the-badge&labelColor=171923"></a>
    <img alt="macOS supported" src="https://img.shields.io/badge/macOS-Apple%20Silicon-45d6b5?style=for-the-badge&labelColor=171923">
    <img alt="Open source" src="https://img.shields.io/badge/Open%20source-Contributions%20welcome-ff9d72?style=for-the-badge&labelColor=171923">
  </p>

  <p><a href="#get-started">Get started</a> · <a href="#features">Features</a> · <a href="#contributing">Contribute</a></p>
</div>

---

## Your canvas, ready for class

TeachIt is a desktop whiteboard built around its own canvas, with a code workspace beside it. Sketch ideas, reuse your own saved shapes, and record a walkthrough—all in one local app.

## Features

| Draw | Reuse | Present |
| --- | --- | --- |
| Infinite canvas, hand-drawn shapes, arrows, text, grouping, rotation, and undo/redo. | Save selected drawings into a TeachIt library, import or export `.teachitlib` files, and keep your work on this Mac. | Record the TeachIt window to MP4 with microphone audio and an optional movable, resizable camera preview. |

TeachIt also includes a lightweight code workspace with a file browser, editor, and preview for supported languages. Switch the whole app between light and dark mode with one click. Open PDF, DOCX, and PPTX files from the workspace to preview them locally; presentations include slide navigation.

## Platform support

**macOS is supported today**, with an Apple Silicon build. The current app is not code-signed or notarized, so macOS may ask you to confirm before opening it.

**Windows is not packaged or verified yet.** Windows packaging, media capture, and file-opening support are tracked in the [Windows support issues](https://github.com/singh-vidyush/teachit/issues).

## Get started

You’ll need a recent version of Node.js and npm.

```sh
git clone https://github.com/singh-vidyush/teachit.git
cd teachit
npm ci
npm run dev
```

To run the desktop app during development:

```sh
npm run desktop
```

To build the macOS app and disk image on a Mac:

```sh
npm run desktop:mac
```

Builds are written to `release/`. The current build script targets the Mac architecture of the machine doing the build.

## Recording and privacy

TeachIt captures its own app window, not the whole desktop. Recordings go where you choose. The camera preview is off until enabled, and macOS requests screen recording, camera, and microphone access when needed.

## Contributing

TeachIt is free and open source, and contributions are welcome. Bug reports, feature ideas, documentation updates, and pull requests all help. Please open an [issue](https://github.com/singh-vidyush/teachit/issues) before larger changes so we can align on the approach.

1. Fork the repository and create a branch.
2. Install dependencies with `npm ci`.
3. Make your change and run `npm run build`.
4. Open a pull request with a clear summary and, where useful, screenshots or reproduction steps.

## License

TeachIt is released under the [MIT License](LICENSE).
