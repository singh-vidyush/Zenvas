# Contributing to Zenvas

Thank you for taking an interest in Zenvas. Contributions of all sizes are welcome, including bug reports, clear feature ideas, code improvements, and documentation.

This guide is written for first-time contributors as well as regular developers.

## Before you begin

- For a bug, search the [existing issues](https://github.com/singh-vidyush/Zenvas/issues) first. If you cannot find it, open a new issue with what happened and how to reproduce it.
- For a larger feature or a change to how the app works, open an issue or discussion before spending time on implementation. This helps us agree on the problem and direction.
- Small documentation fixes and focused bug fixes can usually go straight to a pull request.

## Set up the project

Zenvas is an Electron desktop app built with React, TypeScript, and Vite.

1. Install a recent [Node.js LTS release](https://nodejs.org/), which includes npm.
2. Fork the [Zenvas repository](https://github.com/singh-vidyush/Zenvas) on GitHub.
3. Clone your fork and enter the project folder:

   ```sh
   git clone https://github.com/YOUR-USERNAME/Zenvas.git
   cd Zenvas
   ```

4. Install the dependencies:

   ```sh
   npm ci
   ```

5. Start the desktop app:

   ```sh
   npm run desktop
   ```

For a quick browser view while working on the interface, use `npm run dev`. Features that depend on Electron, such as local project files and screen recording, need the desktop app.

## Make a focused change

Create a branch for your work so it is easy to review:

```sh
git switch -c fix/short-description
```

A few helpful guidelines:

- Keep changes focused and explain the user problem they solve.
- Follow the existing TypeScript and React patterns.
- Keep Zenvas lightweight. Discuss large dependencies or platform-specific services in an issue before adding them.
- Avoid committing generated installers, `node_modules/`, credentials, personal files, or local configuration.
- Do not include real personal information in screenshots, sample files, or issue reports.
- For changes to the interface, check that the affected area still works in both light and dark mode and at a narrow window size.

## Check your change

Before opening a pull request, build the app:

```sh
npm run build
```

If your change affects a desktop-only feature, also launch the desktop app with `npm run desktop` and check the relevant flow on your operating system. The project does not currently define a dedicated automated test command, so include clear manual verification notes when applicable.

## Open a pull request

Push your branch to your fork and open a pull request against the `main` branch of `singh-vidyush/Zenvas`.

A helpful pull request description includes:

- **What changed:** A short summary in everyday language.
- **Why:** The problem or use case.
- **How you checked it:** Commands run and manual steps completed.
- **Screenshots or a short recording:** For visible changes, include before/after images when useful.
- **Platform notes:** Mention which operating systems you checked and any platform-specific behavior.

Keep each pull request small enough to review comfortably. If your change is still in progress, mark the pull request as a draft.

## Reporting a security issue

Please do not post passwords, access tokens, private user data, or an unpatched security issue in a public issue. Contact the repository owner privately through GitHub to discuss a security-sensitive report.

## Release notes for maintainers

Release builds are prepared from version tags. Keep the version in `package.json` aligned with the tag, for example `1.1.0` and `v1.1.0`. Pushing a matching `v*` tag starts the GitHub Actions workflow, which builds macOS arm64, Windows x64, and Linux x64 packages and creates a draft GitHub Release for review.

The workflow uses GitHub's temporary `GITHUB_TOKEN`; do not add personal access tokens or signing credentials to the repository. See [GitHub's release workflow](.github/workflows/release.yml) for implementation details.
