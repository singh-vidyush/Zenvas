# Zenvas User Guide

Welcome to Zenvas. This guide walks through the main parts of the app in plain language. You can use the whiteboard without creating an account or connecting to a cloud service.

## Contents

- [1. Open the app](#1-open-the-app)
- [2. Work on the whiteboard](#2-work-on-the-whiteboard)
- [3. Add and edit objects](#3-add-and-edit-objects)
- [4. Save and export your work](#4-save-and-export-your-work)
- [5. Record a walkthrough](#5-record-a-walkthrough)
- [6. Use Code Space](#6-use-code-space)
- [7. Privacy and storage](#7-privacy-and-storage)
- [8. Troubleshooting](#8-troubleshooting)

## 1. Open the app

Download the installer for your computer from the [latest Zenvas release](https://github.com/singh-vidyush/Zenvas/releases/latest).

- **macOS:** The current release is for Apple silicon (arm64). Open the DMG and drag Zenvas to Applications.
- **Windows:** Run the x64 Setup installer and follow the prompts.
- **Linux:** Use the x64 AppImage, or install the `.deb` package on Debian- or Ubuntu-based distributions.

The macOS and Windows builds are unsigned, so your operating system may show a first-launch warning. Check that you downloaded the installer from the official Zenvas Releases page before choosing to open it. The README has platform-specific first-launch steps.

## 2. Work on the whiteboard

The whiteboard is an open canvas for sketching and organizing ideas. Choose a tool from the toolbar, then work directly on the canvas.

### Move around

- **Pan:** Use the hand tool or the canvas navigation gesture to move your view.
- **Zoom:** Use the zoom controls or your trackpad/mouse wheel.
- **Overview:** Open the overview map to see the whole board and move to another area.
- **Jump to object:** Choose an item from the list to move the view to it.
- **Pages:** Use the page controls to move between pages in the current board.

Panning and zooming move your view; they do not change the objects on the canvas.

### Choose a drawing tool

The toolbar includes freehand drawing, rectangles, diamonds, ellipses, lines, arrows, text, eraser, and hand/pan tools. The pen options let you change color, line width, and drawing style. A temporary red pointer is useful while presenting: its marks fade after a short time, and clicking its active toolbar button turns it off.

Keyboard shortcuts include:

| Key | Action |
| --- | --- |
| `V` | Select |
| `R` | Rectangle |
| `D` | Diamond |
| `O` | Ellipse |
| `A` | Arrow |
| `L` | Line |
| `P` | Draw |
| `T` | Text |
| `E` | Eraser |
| `H` | Hand / pan |
| `⌘Z` on Mac or `Ctrl+Z` on Windows/Linux | Undo |
| `⌘⇧Z` on Mac or `Ctrl+Shift+Z` on Windows/Linux | Redo |
| `Ctrl+Y` | Redo |

## 3. Add and edit objects

Use the toolbar buttons to add objects to the board:

- **Text and shapes:** Add labels, simple diagrams, and callouts. Select an object to move, resize, rotate, or edit it.
- **Sticky notes:** Add a note, then edit its text.
- **Images and media:** Insert image, audio, or video files from your computer.
- **Tables and checklists:** Add a simple editable table or checklist for notes and planning.
- **Smart connectors:** Turn on smart connectors, choose the arrow tool, and connect arrows to objects.
- **Arrange:** Select objects and use automatic arrangement to space them neatly.
- **Group:** Select several objects and group them to move them together. Use undo if you need to reverse a recent action.

The selection tool is useful for editing existing items. To select several objects, drag a selection area around them. Use the toolbar actions to group or ungroup the selection.

## 4. Save and export your work

Zenvas saves the whiteboard locally as you work. You do not need to press a save button for each change.

To export the current page:

1. Choose **PDF** in the whiteboard toolbar.
2. Select a filename and folder in the save dialog.
3. Open the saved PDF with your usual PDF reader.

PDF export saves the current whiteboard page. It does not create an online share link. Embedded web content and audio/video may appear as a placeholder in the PDF.

## 5. Record a walkthrough

Use **Record** to capture the Zenvas window as an MP4. The recording can include microphone audio and an optional camera preview.

1. If you want your face shown, turn on the camera and position the floating preview.
2. Choose **Record** and allow screen-recording and microphone access if your system asks.
3. Present or draw on the canvas.
4. Stop the recording and choose where to save the MP4.

The camera is optional and off unless you enable it. Zenvas records its own app window, not the rest of your desktop. You can cancel a recording instead of saving it.

## 6. Use Code Space

Code Space is a lightweight editor for local project folders.

1. Open **Code Space**.
2. Choose a project folder on your computer.
3. Select a file in the file list, or create a new file.
4. Edit the contents. Zenvas saves changes back into the selected folder.
5. Use **Run** for supported languages, or open a supported document to preview it.

### Editing, running, and previewing

The editor recognizes many common source and text formats, including HTML, CSS, JavaScript, TypeScript, JSON, Markdown, Python, C, C++, Java, Go, Rust, PHP, SQL, Swift, Ruby, and more. Syntax highlighting depends on the file type.

Running a file is different from highlighting it. Zenvas currently has run commands for JavaScript/Node.js, Python, Java, C, C++, Rust, Ruby, Swift, Go, PHP, and TS/TSX/JSX through `tsx`. Install the matching language runtime or compiler on your computer and make sure it is available on your system `PATH`. Restart Zenvas after changing your PATH.

You can preview PDF, DOCX, and PPTX files in the selected project folder. PDF, DOCX, and PPTX previews are limited to 50 MB per file; editable text files and runnable source files are limited to 2 MB.

### Running code safely

Code runs on your own computer with the runtime or compiler installed there. Only run files from projects you trust. Zenvas does not provide a hosted or isolated online execution environment.

## 7. Privacy and storage

- Canvas content is stored locally by the Zenvas desktop app.
- Code Space opens a folder you choose and saves edits in that folder.
- Recordings and PDF exports are saved to a location you choose.
- Camera and microphone access are used only for the camera preview and recording features.
- Zenvas does not currently sync boards between devices or provide collaborative online editing.

Keep a separate backup of important boards and project files. Uninstalling or resetting app data may remove locally stored canvas content.

## 8. Troubleshooting

### Zenvas will not open on macOS

Confirm the app came from the official release. If macOS blocks the unsigned app, Control-click it in Applications and choose **Open**. You may also need to allow it under **System Settings → Privacy & Security**.

### Windows shows a SmartScreen warning

The current installer is unsigned. Verify the download came from the official Zenvas Releases page. If you choose to continue, select **More info → Run anyway**.

### AppImage does not launch

Make sure it is executable:

```sh
chmod +x Zenvas-Linux-x64.AppImage
./Zenvas-Linux-x64.AppImage
```

Some Linux distributions require FUSE support for AppImage files. If that does not suit your setup, use the `.deb` package on Debian or Ubuntu.

### A code file will not run

Check that the runtime or compiler for that language is installed and available on `PATH`. Zenvas reports an error if it cannot find the required command.

### Recording cannot start

Check that Zenvas has screen-recording and microphone permissions. Close other apps that might be using the camera or microphone, then try again. Ensure there is enough disk space for the MP4.

### Need more help?

Search or create an issue in the [Zenvas issue tracker](https://github.com/singh-vidyush/Zenvas/issues). Include your operating system, what you expected to happen, and the steps that led to the problem. Remove private information from screenshots and example files.
