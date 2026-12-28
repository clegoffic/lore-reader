# Lore reader

Firefox extension to read [lore.kernel.org](https://lore.kernel.org) threads
comfortably, on Linux and on Android.

- Prose flows to the width of the screen, code keeps its lines.
- Patches are colored and fold by file and by hunk.
- The plan of the thread shows who answers whom. On a wide screen it stays
  beside the messages.
- Links to lore open in the reader.

There is no server. The lore page downloads its own thread, and the extension
keeps the last 50 threads in the browser.

## Run

The extension is not signed yet, so Firefox only loads it for one session. It
needs Firefox 142 or later, and Node.js to fetch the libraries:

    npm ci
    npx web-ext run -s extension -u https://lore.kernel.org/linux-iio/

Open a thread and press "Read this thread".

On Android, enable USB debugging on the phone and "Remote debugging via USB" in
the settings of Firefox, then:

    adb devices
    npx web-ext run -s extension -t firefox-android \
        --adb-device <device> --firefox-apk org.mozilla.firefox

## Keys

| Key | Action |
|---|---|
| `j`, `k` | next, previous message |
| `p` | parent message |
| `o` | fold or unfold the message |

## Test

    npm test

## License

MIT. The libraries keep their own licenses: MIT-0 for postal-mime and BSD
3-Clause for highlight.js.
