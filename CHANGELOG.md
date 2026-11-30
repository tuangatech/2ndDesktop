# Changelog

What changed in each version, for the people who download it. The text under a version is the first thing its Release page shows (`scripts/release-files.mjs notes`), so write it for a player, not for a developer. Versions before 0.3 were never published.

## Unreleased

Towards 0.3, the first public preview (unsigned; see the README for the first-open steps).

- The farm house and the fish tank share one source for the season, the weather and the time of day.
- The app is built with the Electron safety switches set (no run-as-node, no inspector flags, only the packaged code is loaded).
- The app tells you when a newer version exists: once a day it reads the version number from this project's download page, and the tray menu shows "Version x is available". "Check for updates..." asks at once, and "Tell me about updates" turns the daily check off. The app only tells you; it installs nothing.
- "Send error report..." in the tray menu opens a window that shows exactly what would be shared (a short summary of your computer and the app, the last log lines, and what you write); there is no home folder or user name in it. "Open GitHub issue" opens your browser with a short form and puts the whole report on your clipboard to paste, "Copy report" only copies it. The app sends nothing by itself.
- A Settings window ("Settings..." in the tray menu, Cmd+, on a Mac): Always on top, Launch at login, Sound, "When the desktop is covered", the update setting with "Check now", what can leave your computer, the credits, "Copy diagnostics" and "Send error report...". A change applies at once.
