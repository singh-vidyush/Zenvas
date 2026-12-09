<div align="center">
  <img src="public/zenvas-mark.svg" alt="Zenvas logo" width="96" height="96">
  <h1>Zenvas</h1>
  <p><strong>Think visually. Work offline.</strong><br>A calm desktop space for whiteboards, code, and ideas.</p>

  <p>
    <a href="https://github.com/singh-vidyush/Zenvas/releases/latest/download/Zenvas-macOS-arm64.dmg"><img alt="Download for macOS Apple silicon" src="https://img.shields.io/badge/Download-macOS%20(Apple%20silicon)-14213D?style=for-the-badge&logo=apple&logoColor=white"></a>
    <a href="https://github.com/singh-vidyush/Zenvas/releases/latest/download/Zenvas-Windows-x64-Setup.exe"><img alt="Download for Windows x64" src="https://img.shields.io/badge/Download-Windows%20(x64)-0078D4?style=for-the-badge&logo=windows&logoColor=white"></a>
    <a href="https://github.com/singh-vidyush/Zenvas/releases/latest/download/Zenvas-Linux-x64.AppImage"><img alt="Download for Linux x64 AppImage" src="https://img.shields.io/badge/Download-Linux%20(x64)-E95420?style=for-the-badge&logo=linux&logoColor=white"></a>
    <a href="https://github.com/singh-vidyush/Zenvas/releases/latest/download/Zenvas-Linux-x64.deb"><img alt="Download for Debian and Ubuntu x64" src="https://img.shields.io/badge/Download-Debian%20%2F%20Ubuntu%20(.deb)-A81D33?style=for-the-badge&logo=debian&logoColor=white"></a>
  </p>

  <p>
    <a href="https://github.com/singh-vidyush/Zenvas/blob/main/LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-7c5cff?style=for-the-badge&labelColor=171923"></a>
    <img alt="macOS, Windows, and Linux desktop app" src="https://img.shields.io/badge/macOS%20%7C%20Windows%20%7C%20Linux-desktop-45d6b5?style=for-the-badge&labelColor=171923">
    <a href="https://github.com/singh-vidyush/Zenvas/issues"><img alt="Suggestions and bug reports welcome" src="https://img.shields.io/badge/Ideas%20%26%20bugs-welcome-ff9d72?style=for-the-badge&labelColor=171923"></a>
  </p>

  <p><a href="#get-started">Get started</a> · <a href="#what-you-can-do">Features</a> · <a href="DOCUMENTATION.md">User guide</a> · <a href="CONTRIBUTE.md">Contribute</a></p>
</div>

---

<p align="center">
  <img src="docs/screenshots/zenvas-workspace.png" alt="Zenvas whiteboard with its drawing toolbar, canvas add-ons, overview map, and zoom controls" width="100%">
</p>

## A workspace that feels like a blank page

Zenvas is an offline-first desktop whiteboard with a lightweight code workspace beside it. Sketch a lesson, map out a project, try a code example, or record an explanation—all in one place.

The app is designed to work locally on your computer. Your canvas is saved on your device, and code stays in the folder you choose. Zenvas does not require an account or cloud sync.

## What you can do

| Whiteboard | Code space | Share and explain |
| --- | --- | --- |
| Draw freely, add shapes, arrows, text, sticky notes, images, audio, and video. Select, move, resize, group, undo, and redo objects. | Open a project folder, edit files with syntax highlighting, and preview supported documents. Run selected languages using tools installed on your computer. | Save a whiteboard page as PDF or record the Zenvas window to MP4 with microphone audio and an optional camera view. |

More canvas tools include a temporary red pointer, tables, checklists, smart connectors, automatic object arrangement, pan and zoom, an overview map, and Jump to object. Choose light or dark mode to suit your workspace.

See the [beginner-friendly user guide](DOCUMENTATION.md) for step-by-step instructions and current limits.

## Take a closer look

<table>
  <tr>
    <th align="left">Drawing toolbar</th>
    <th align="left">Quick actions</th>
  </tr>
  <tr>
    <td><img src="docs/screenshots/zenvas-toolbar.png" alt="Whiteboard drawing tools, selection, undo, and redo" width="100%"></td>
    <td><img src="docs/screenshots/zenvas-actions.png" alt="Zenvas dark mode, Code Space, camera, and recording buttons" width="100%"></td>
  </tr>
  <tr>
    <td>Pick a drawing tool, select objects, and undo or redo changes from the top toolbar.</td>
    <td>Open Code Space, turn on the camera preview, or start a recording from the header.</td>
  </tr>
  <tr>
    <th align="left">Overview and navigation</th>
    <th align="left">Canvas tools</th>
  </tr>
  <tr>
    <td><img src="docs/screenshots/zenvas-overview.png" alt="Overview map, viewport, and canvas zoom controls" width="100%"></td>
    <td><img src="docs/screenshots/zenvas-addons.png" alt="Jump to object and the vertical canvas add-ons toolbar" width="100%"></td>
  </tr>
  <tr>
    <td>See the current viewport in context, then zoom, rotate, or reset your view.</td>
    <td>Reach Jump to object and the additional canvas tools from the right side of the board.</td>
  </tr>
</table>

## Download Zenvas

Choose the installer for your computer from the buttons above or visit [all Zenvas releases](https://github.com/singh-vidyush/Zenvas/releases).

| System | Available build | Notes |
| --- | --- | --- |
| macOS | Apple silicon (arm64) DMG | Intel Macs are not currently supported by the release build. |
| Windows | 64-bit (x64) installer | |
| Linux | 64-bit (x64) AppImage or Debian package | The `.deb` package is for Debian- and Ubuntu-based systems. |

### First launch and security prompts

The macOS and Windows installers are currently unsigned. Because of that, your computer may show a warning the first time you open Zenvas.

- **macOS:** Open the DMG and drag Zenvas to Applications. If Gatekeeper blocks it, Control-click Zenvas in Applications, choose **Open**, and confirm. Only continue if you downloaded it from the official Zenvas release page.
- **Windows:** Run the installer. If Microsoft Defender SmartScreen displays an unknown-publisher warning, choose **More info → Run anyway** only if you downloaded the installer from this repository.
- **Linux AppImage:** Make the downloaded file executable, then open it:
  ```sh
  chmod +x Zenvas-Linux-x64.AppImage
  ./Zenvas-Linux-x64.AppImage
  ```
- **Debian or Ubuntu:** In a terminal in the download folder, install the package:
  ```sh
  sudo apt install ./Zenvas-Linux-x64.deb
  ```

## Get started

### Run Zenvas from source

To work on Zenvas, install a recent [Node.js LTS release](https://nodejs.org/) with npm, then run:

```sh
git clone https://github.com/singh-vidyush/Zenvas.git
cd Zenvas
npm ci
npm run desktop
```

To open the web development view in a browser instead, use `npm run dev`. This browser view is useful while editing the interface; desktop-only features such as screen recording need the desktop app.

### Build an installer

Build on the operating system you are targeting:

```sh
npm run desktop:mac    # macOS disk image (run on a Mac)
npm run desktop:win    # Windows installer (run on Windows)
npm run desktop:linux  # Linux AppImage and .deb (run on Linux)
```

Build outputs go into `release/`. For release tagging and automation details, see [CONTRIBUTE.md](CONTRIBUTE.md).

## Your first few minutes

1. Open Zenvas and start drawing on the canvas.
2. Pick a tool from the toolbar: draw, text, a shape, an arrow, or the temporary pointer.
3. Use the selection tool to move or resize an object. Hold Shift or drag on empty canvas to select several items, then group them.
4. Pan or zoom to move around your board. Use **Overview** to see the whole canvas or **Jump to object** to find a particular item.
5. Switch to Code Space when you want to open a local project.
6. Use the PDF button to save the current whiteboard page, or **Record** to create a walkthrough.

The full [user guide](DOCUMENTATION.md) covers tools, keyboard shortcuts, code previews, recording, and troubleshooting.

## Privacy and local files

- Whiteboard content is saved locally on your computer.
- Code Space works with a project folder that you select; edits are saved back to that folder.
- PDF exports and recordings are written to the location you choose.
- Camera, microphone, and screen-recording permissions are requested only for the related features.

Zenvas currently does not sync content between devices or provide shared online boards. Back up important work using your usual file-backup tools.

## Help and community

- Found a bug? [Open an issue](https://github.com/singh-vidyush/Zenvas/issues/new/choose) with your operating system and steps to reproduce it.
- Have a feature idea? [Suggest it in an issue](https://github.com/singh-vidyush/Zenvas/issues/new).
- Want to improve Zenvas? Read [CONTRIBUTE.md](CONTRIBUTE.md) before sending a change.
- Need help using the app? Start with the [user guide](DOCUMENTATION.md).

## License

Zenvas is open source under the [MIT License](LICENSE).
