# Lore reader

Firefox extension to read [lore.kernel.org](https://lore.kernel.org) threads
comfortably, on Linux and on Android.

- Prose flows to the width of the screen, code keeps its lines.
- Patches are colored and fold by file and by hunk.
- The outline of the thread shows who answers whom. On a wide screen it stays
  beside the messages.
- Links to lore open in the reader.

There is no server. The lore page downloads its own thread, and the extension
keeps the last 50 threads in the browser.

## Install

Download the `.xpi` file of the
[last release](https://github.com/clegoffic/lore-reader/releases/latest). It is
signed by Mozilla and needs Firefox 142 or later.

- On a PC, open "Add-ons and themes", then the gear menu and "Install Add-on
  From File".
- On Android, open "About Firefox" in the settings and tap the logo five times.
  "Install extension from file" then shows up in the settings.

Firefox looks for new versions by itself.

## How to use

1. Open a thread or a message on [lore.kernel.org](https://lore.kernel.org).
2. Press "Read this thread" at the top right. The thread opens in the reader.
3. Move with the arrows at the bottom, or with the keys below.

In the reader:

- The button at the bottom left opens the outline. Choose a message there to
  jump to it. On a wide screen the outline is always visible.
- Press the header of a message, a file or a hunk to fold it.
- Press the `↳` line at the top of a reply to go to the message it answers.
- "Display", at the top of the outline, sets the text size, the theme and the
  wrapping of long code lines.
- "View on lore" goes back to the original page.

| Key | Action |
|---|---|
| `j`, `k` | next, previous message |
| `p` | parent message |
| `o` | fold or unfold the message |

## Run from the source

Node.js fetches the libraries, then web-ext loads the extension for one session:

    npm ci
    npx web-ext run -s extension -u https://lore.kernel.org/linux-iio/

On Android, enable USB debugging on the phone and "Remote debugging via USB" in
the settings of Firefox, then:

    adb devices
    npx web-ext run -s extension -t firefox-android \
        --adb-device <device> --firefox-apk org.mozilla.firefox

## Test

    npm test

## Release

1. Raise the version in `extension/manifest.json`.
2. Sign it with `npx web-ext sign -s extension --channel unlisted`.
3. Create the GitHub release with the signed file.
4. Add the version and the address of the file to `updates.json`. Firefox
   updates from this moment.

## License

MIT. The libraries keep their own licenses: MIT-0 for postal-mime and BSD
3-Clause for highlight.js.
