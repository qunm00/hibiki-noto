# hibiki-noto

hibiki-noto is a local-first daily note app. It stores one Markdown file per
day. As you write, it splits the note into blocks and records the start time
of each block. The time shows at the top of its block, in a highlight, and a
thin rule marks where the block starts.

## What it does

The app keeps one file per day, named `YYYY-MM-DD.md`. A block opens when you
start typing. When you stop typing for the idle time, your next keystroke
opens a new block. Each block keeps its start time, and editing an old block
does not move that time. Deleting text never opens a new block.

Press Ctrl+Shift+T, or Cmd+Shift+T on macOS, to place a time yourself. The note
splits at the caret, so the text above keeps its time and the text from the
caret down takes the current time. At the very start of a band the note does not
split, because a split there would leave an empty band above: that band takes
the current time instead. If you highlight text first, the highlighted blocks
take the current time and nothing splits, and a highlighted block that already
has a time keeps it.

The timestamps live inside the file as hidden comments:

    <!-- hibiki: HH:MM -->

The time is 24-hour local time. Other Markdown tools ignore these comments, so
the file stays plain Markdown.

The bar along the bottom of the window shows the word count for the open day,
on the right. The count follows the text as you write, and it never counts the
timestamp markers.

The app reads and writes only the journal folder you choose. It works offline.
You sync the folder yourself, for example with Syncthing.

On a new day the app creates the file for that day when it starts, so the note
exists in the folder before you type. If today's note is missing while you read
an older note, a line at the top of the editor offers to create it. The dismiss
button hides that line until you quit the app.

## Install the app

Version 0.1.0 runs on an Apple Silicon Mac (M1 or later) with macOS 11 or
later. Intel Macs and other platforms come in a later release.

1. Open the releases page:
   https://github.com/qunm00/hibiki-noto/releases/latest
2. Download the file whose name ends in `_aarch64.dmg`.
3. Open the dmg, then drag hibiki-noto into Applications.
4. Eject the dmg, then open hibiki-noto from Applications.

The build is not Apple code signed. On the first launch macOS warns that it
cannot check the app. Open it this way:

1. Control-click hibiki-noto in Applications.
2. Choose Open.
3. Choose Open in the warning.

If the warning has no Open button, open System Settings, then Privacy and
Security, then press Open Anyway. macOS remembers the choice, so later launches
open with a normal double-click.

On the first launch the app asks for a journal folder. Pick an empty folder, or
one that already holds your notes. The app reads and writes only that folder. It
then opens today's note and creates the file for today, named `YYYY-MM-DD.md`.

To update the app, open Settings and press Check for updates. The app downloads
the new version, checks its signature, installs it, and restarts. It does not
check for updates on its own.

## Requirements for development

You need Node.js, pnpm, and Rust stable. On macOS you also need the Xcode
command line tools. On Linux you need the Tauri system packages for your
distribution.

When one folder serves both a Mac and a Linux sandbox, read `SETUP.md` first.
It keeps each side from breaking the other's install.

## Install the toolchain

Run this command in the repository root:

    pnpm install

## Run in development

Run this command in the repository root:

    pnpm tauri dev

The command starts the Vite dev server and opens the desktop window. On the
first launch the app asks you to choose a folder for your journal.

## Build

Run this command in the repository root:

    pnpm tauri build

The bundles land in `src-tauri/target/release/bundle/`. On macOS this build is
not Apple code signed. macOS shows a "cannot verify developer" warning. To open
the app, Control-click it and choose Open.

## Change the app icon

`app-icon.svg` in the repository root holds the artwork on the Apple grid: a
1024 canvas with an 824 rounded square at corner radius 185.4. Run this command
in the repository root to rebuild every size in `src-tauri/icons` for every
platform:

    pnpm tauri icon app-icon.svg

## Check the work

Run this command in the repository root:

    bash scripts/verify.sh

The script runs the type check, the lint, the frontend tests, the frontend
build, rustfmt, clippy, and the Rust tests. It prints `verify: ok` when every
step passes.

Add `--package` to also run `tauri build`:

    bash scripts/verify.sh --package

## Release

A release is a tag. The pipeline does the rest.

1. Bump the version in `package.json`, `src-tauri/Cargo.toml`, and
   `src-tauri/tauri.conf.json`. The three must agree, and the tag must match
   them. The pipeline stops when they do not.
2. Check the bundles on a Mac with `bash scripts/verify.sh --package`.
3. Push the tag: `git tag -a v0.1.0 -m "hibiki-noto 0.1.0"`, then
   `git push origin v0.1.0`.

The workflow in `.github/workflows/release.yml` builds on a macOS runner and
publishes the dmg, the updater payload, its signature, and `latest.json`. To
build a tag that already exists, run the workflow by hand and give it the tag
name.

The build is not Apple code signed and not notarized, so the release notes and
the README carry the Control-click rule for a first launch.

## Settings

The Settings pane shows the journal folder, the two timings, and the update
check. The journal folder is the only place the app reads and writes. You change
it with the folder button in the sidebar footer. The newest note in the folder
opens as soon as you pick the folder. The debounce is the delay in milliseconds
before a save after you stop typing. The default is `1000`. The idle time is the
delay in milliseconds after which the next typing opens a new block. The default
is `300000`, or five minutes. The update check reads the release feed and
installs a newer version in place. It runs only when you press the button.

## Tech

The app uses Tauri 2 with a Svelte 5 and TypeScript frontend. The editor is
Tiptap 3. A small Rust backend owns the journal folder and saves each file
without leaving a half-written file behind.

## License

MIT. See `LICENSE`. The libraries the app bundles keep their own licenses.
