# Setup

How to set up hibiki-noto on the two machines that share this folder: the
owner's Mac and the agent's Linux sandbox.

The sandbox mounts `/Users/quannm/Projects` from the Mac at the same path. Both
machines therefore see one working tree, one git history, one `node_modules`,
and one `src-tauri` source folder. They must not share build artifacts,
because those belong to one platform.

The steps below make an install on either machine leave the other machine
working. The first install after this setup needs `--force`.

The recipe is the same as in the desuku repo. Its `SETUP.md` and the card
`agent-workspace/desuku/02-done/2026-11-07-desuku-two-machine-setup.md` hold
the full reasoning.

## The rule

- Native Node packages must exist for both platforms. This is automatic,
  through `supportedArchitectures` in `pnpm-workspace.yaml`.
- Rust artifacts must stay out of the shared tree on the Linux side. The Mac
  uses the default `src-tauri/target`. The sandbox uses its own folder.
- Never repair a broken install with `rm -rf node_modules`. Run
  `pnpm install --force` instead. That command prepares both platforms.
- The release build runs on a GitHub macOS runner (`release.yml`), so the
  sandbox does not bundle a release. `scripts/verify.sh` without `--package`
  is the whole check it needs.

## Agent setup (Linux sandbox)

Do these steps once per sandbox.

### 1. System packages

```bash
sudo apt-get update
sudo apt-get install -y pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev \
  libayatana-appindicator3-dev librsvg2-dev libssl-dev build-essential \
  patchelf curl file
```

These are the Tauri 2 build prerequisites. The Rust crate does not build
without them. The `--package` step of `scripts/verify.sh` also needs `file`,
and downloads the bundling tools for `deb`, `rpm`, and `AppImage`.

### 2. Rust

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \
  | sh -s -- -y --no-modify-path --profile default
```

Use the default profile. The minimal profile has no `rustfmt` and no `clippy`,
and `scripts/verify.sh` needs both.

### 3. Node, pnpm, and lefthook

```bash
npm install -g pnpm
npm install -g --allow-scripts=lefthook lefthook
```

Pass `--allow-scripts`, because npm skips the install script that downloads
the real lefthook binary.

### 4. Shell setup

The sandbox reads `/etc/sandbox-persistent.sh` for every shell. It is sourced
by `/etc/bash.bashrc` and through the exported `BASH_ENV`. Put two lines in it:

```bash
case ":$PATH:" in
  *":$HOME/.cargo/bin:"*) ;;
  *) export PATH="$HOME/.cargo/bin:$PATH" ;;
esac

export CARGO_TARGET_DIR="$HOME/.cache/cargo-target"
```

The second line keeps the sandbox out of the shared `src-tauri/target` that
the Mac builds into. The path is absolute on purpose: a relative value would
depend on the folder the command starts in. The cost is that all Rust projects
in the sandbox share one artifact folder. Cargo handles that.

Check it in a new shell:

```bash
bash -c 'command -v cargo; echo "$CARGO_TARGET_DIR"'
```

### 5. Install the frontend dependencies

```bash
cd /Users/quannm/Projects/hibiki-noto
pnpm install
```

One install prepares native packages for macOS arm64 and Linux arm64, from
`pnpm-workspace.yaml`:

```yaml
supportedArchitectures:
  - darwin-arm64
  - linux-arm64
```

If an older install already filled `node_modules`, the first run after this
change must be `pnpm install --force`. A plain `pnpm install` prints "Already
up to date" and leaves the single-platform link set in place.

Make sure that both platforms arrived:

```bash
ls node_modules/.pnpm | grep -E "rollup-(darwin|linux)-arm64"
```

### 6. Git hooks

`.git/hooks` is per clone and is not in the repository, so run this once in
each clone:

```bash
lefthook install
```

The hooks come from `lefthook.yml`. Pre-commit runs Biome and rustfmt over the
staged files. Pre-push runs `svelte-check`, Vitest, clippy with `-D warnings`,
and the Rust tests. The hooks read `CARGO_TARGET_DIR` from the environment, so
step 4 must come first.

### 7. Verify

```bash
bash scripts/verify.sh
```

Add `--package` to also build the three desktop bundles. The script prints
`verify: ok` when every step passes. In this sandbox it takes about 146
seconds once the crate is built.

## Owner setup (macOS)

Nothing to configure.

```bash
pnpm install
pnpm tauri dev
```

Cargo uses the default `src-tauri/target`. pnpm installs both platforms'
native packages, so a sandbox install no longer breaks the Mac, and the
reverse holds.

## What is shared

- Shared: source files, `pnpm-lock.yaml`, `node_modules`, `.git`.
- Not shared: Rust artifacts. The Mac writes to `src-tauri/target`, the
  sandbox writes to `$CARGO_TARGET_DIR`.

## Troubleshooting

| Symptom                                                                                                                                   | Cause and fix                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `Cannot find module @rollup/rollup-linux-arm64-gnu`, or the same for `@biomejs/cli-linux-arm64`, `@esbuild/linux-arm64`, or the Tauri CLI | The other platform's install replaced yours. Run `pnpm install --force`.                                                           |
| `pnpm install` prints "Already up to date" and the error stays                                                                            | The install state file is stale. Run `pnpm install --force`.                                                                       |
| Cargo reports artifacts of the wrong format, or rebuilds everything                                                                       | The target folder was shared. Make sure that `CARGO_TARGET_DIR` is set in the sandbox.                                             |
| `verify: cargo is not on PATH`                                                                                                            | `/etc/sandbox-persistent.sh` is empty or was reset. Restore step 4.                                                                |
| The pre-push hook cannot find `cargo`                                                                                                     | The hook inherits the shell environment. Fix step 4, then retry the push.                                                          |
| `src-tauri/target` is large and holds dead Linux artifacts                                                                                | Left over from before this setup. Delete it with `rm -rf src-tauri/target`, or run `cargo clean` inside `src-tauri`, then rebuild. |

## Limits

- `supportedArchitectures` installs published platform packages. It does not
  cross-compile a native addon that builds inside an install script. No current
  dependency compiles at install time, so both platforms arrive from the
  registry. A dependency added later that compiles at install time needs one
  install on the platform that runs it.
- `node_modules` grows with the second platform, from about 203 MB to 312 MB.
- The shell setup file lives outside the repo, so a fresh sandbox needs step 4
  again.
- The sandbox has no display, so `pnpm tauri dev` is the owner's check. The
  bundles do build in the sandbox.
- On 2026-11-27 the shared `src-tauri/target` held 8.9 GB of Linux artifacts
  from builds that ran before the setup change. That folder was deleted. Only
  the Mac writes to it now.
