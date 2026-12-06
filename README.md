<div align="center">
  <img src="public/zenvas-mark.svg" alt="Zenvas logo" width="112" height="112">
  <h1>zenvas</h1>
  <p><strong>Think visually. Work offline.</strong><br>An offline whiteboard for teaching, sketching, and organizing ideas.</p>

  <p>
    <a href="https://github.com/singh-vidyush/Zenvas/blob/main/LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-7c5cff?style=for-the-badge&labelColor=171923"></a>
    <img alt="macOS, Windows, and Linux supported" src="https://img.shields.io/badge/macOS%20%7C%20Windows%20%7C%20Linux-desktop-45d6b5?style=for-the-badge&labelColor=171923">
    <img alt="Open source" src="https://img.shields.io/badge/Open%20source-Contributions%20welcome-ff9d72?style=for-the-badge&labelColor=171923">
  </p>

  <p><a href="#get-started">Get started</a> · <a href="#features">Features</a> · <a href="#contributing">Contribute</a></p>
</div>

---

## Your canvas, ready for class

Zenvas is an offline desktop whiteboard built around an open canvas, with a code workspace beside it. Sketch ideas, explain concepts, and record a walkthrough—all in one local app.

## Features

| Draw | Navigate | Present |
| --- | --- | --- |
| Freehand drawing, shapes, arrows, text, grouping, and undo/redo. | Pan and zoom around the canvas, rotate your view, and use the Overview map or Jump to object list to navigate. | Record the app window to MP4 with microphone audio and an optional movable, resizable camera preview. |

Zenvas also includes a lightweight code workspace with a file browser, editor, and preview for supported languages. Switch the whole app between light and dark mode with one click. Open PDF, DOCX, and PPTX files from the workspace to preview them locally; presentations include slide navigation.

## Platform support

Zenvas targets macOS, Windows, and Linux from the same lightweight Electron app. macOS builds can be created on a Mac; Windows and Linux installers are built on native GitHub Actions runners so each platform receives its own package. The app is not code-signed/notarized on macOS or code-signed on Windows, so those operating systems may show first-run security prompts.

The Windows package is an NSIS installer (`.exe`). Linux builds include an AppImage and Debian package (`.deb`). AppImage and `.deb` builds are produced on Ubuntu; the Windows installer is produced on Windows.

## Get started

You’ll need a recent version of Node.js and npm.

```sh
git clone https://github.com/singh-vidyush/Zenvas.git
cd Zenvas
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

On Windows, run `npm run desktop:win` to create an NSIS installer. On Linux, run `npm run desktop:linux` to create AppImage and `.deb` packages. Builds are written to `release/` and use the architecture of the native build machine. Pushing to `main` also starts the cross-platform packaging workflow; the Windows and Linux installers are available as workflow artifacts when it finishes.

## Recording and privacy

Zenvas captures its own app window, not the whole desktop. Recordings go where you choose. The camera preview is off until enabled. Screen recording, camera, and microphone permissions depend on the operating system; macOS may require enabling them in Privacy & Security settings.

## Contributing

Zenvas is free and open source, and contributions are welcome. Bug reports, feature ideas, documentation updates, and pull requests all help. Please open an [issue](https://github.com/singh-vidyush/Zenvas/issues) before larger changes so we can align on the approach.

1. Fork the repository and create a branch.
2. Install dependencies with `npm ci`.
3. Make your change and run `npm run build`.
4. Open a pull request with a clear summary and, where useful, screenshots or reproduction steps.

## License

Zenvas is released under the [MIT License](LICENSE).
