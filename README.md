<div align="center">
  <img src="public/zenvas-mark.svg" alt="Zenvas logo" width="112" height="112">
  <h1>zenvas</h1>
  <p><strong>Think visually. Work offline.</strong><br>An offline whiteboard for teaching, sketching, and organizing ideas.</p>

  <p>
    <a href="https://github.com/singh-vidyush/Zenvas/releases/latest/download/Zenvas-macOS-arm64.dmg"><img alt="Download Zenvas for macOS (Apple Silicon)" src="https://img.shields.io/badge/Download-macOS%20(Apple%20Silicon)-14213D?style=for-the-badge&logo=apple&logoColor=white"></a>
    <a href="https://github.com/singh-vidyush/Zenvas/releases/latest/download/Zenvas-Windows-x64-Setup.exe"><img alt="Download Zenvas for Windows (x64)" src="https://img.shields.io/badge/Download-Windows%20(x64)-0078D4?style=for-the-badge&logo=windows&logoColor=white"></a>
    <a href="https://github.com/singh-vidyush/Zenvas/releases/latest/download/Zenvas-Linux-x64.AppImage"><img alt="Download Zenvas for Linux (x64 AppImage)" src="https://img.shields.io/badge/Download-Linux%20(x64)-E95420?style=for-the-badge&logo=linux&logoColor=white"></a>
    <a href="https://github.com/singh-vidyush/Zenvas/releases/latest/download/Zenvas-Linux-x64.deb"><img alt="Download Zenvas for Debian or Ubuntu (x64)" src="https://img.shields.io/badge/Download-Debian%20%2F%20Ubuntu%20(.deb)-A81D33?style=for-the-badge&logo=debian&logoColor=white"></a>
  </p>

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

## Install Zenvas

The release builds target Apple Silicon (`arm64`) on macOS and x64 on Windows and Linux. The macOS app and Windows installer are currently unsigned, so the first launch may show an operating-system security warning.

### macOS (Apple Silicon)

1. Download `Zenvas-macOS-arm64.dmg`, open it, and drag Zenvas into Applications.
2. On first launch, Control-click Zenvas in Applications and choose **Open**, then confirm. If macOS blocks it, open **System Settings → Privacy & Security** and choose **Open Anyway** for Zenvas.

### Windows (x64)

1. Download and run `Zenvas-Windows-x64-Setup.exe`.
2. If Microsoft Defender SmartScreen warns that the publisher is unknown, choose **More info → Run anyway** only if you downloaded Zenvas from this repository’s Releases page.

### Linux (x64)

- **AppImage:** Download `Zenvas-Linux-x64.AppImage`, make it executable with `chmod +x Zenvas-Linux-x64.AppImage`, then run it.
- **Debian or Ubuntu:** Download `Zenvas-Linux-x64.deb`, then install it with `sudo apt install ./Zenvas-Linux-x64.deb`.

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

On Windows, run `npm run desktop:win` to create an NSIS installer. On Linux, run `npm run desktop:linux` to create AppImage and `.deb` packages. Builds are written to `release/` and use the architecture of the native build machine. Pushing a version tag such as `v1.1.0` starts the cross-platform release workflow, which creates a draft release with the platform installers attached for review.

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
