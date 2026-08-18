# Pomodoro

A personal Pomodoro timer for the macOS menu bar.

There is no Dock icon. The timer lives in the menu bar:

```text
🍅 25:00
```

Click it to open a small popup. The timer keeps running in the Electron main process even when the popup is closed.

## Features

- Live countdown in the menu bar
- Custom duration in minutes (default: 25)
- Start / Pause / Reset
- Notification and a short completion sound when the timer ends
- Frameless popup, no Dock presence

## Requirements

- macOS (Apple Silicon or Intel)
- Node.js 20+ for development

## Development

```bash
npm install
npm run dev
```

You should see `🍅 25:00` in the menu bar.

To quit, right-click the tray item and choose **Çıkış**, or press Cmd+Q while the popup is focused.

## Packaging for macOS

```bash
npm run dist
```

Output goes to `release/`. Example:

- `Pomodoro-0.0.0-arm64.dmg`

### Install

1. Double-click the `.dmg`
2. Drag `Pomodoro.app` into **Applications**
3. On first launch macOS may say the developer cannot be verified: right-click the app → **Open**

This is a personal unsigned build. It is not signed with an Apple Developer certificate.

## Project structure

```text
electron/
  main.cjs       # Tray, popup window, notification, sound
  preload.cjs    # React ↔ Electron bridge
  timer.cjs      # Timer state (source of truth)
  assets/        # Local completion sound
src/             # React popup UI
```

Timer state is not stored in React. Closing the popup does not stop the countdown.
