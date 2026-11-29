# Changelog

What changed in each version, for the people who download it. The text under a version is the first thing its Release page shows (`scripts/release-files.mjs notes`), so write it for a player, not for a developer. Versions before 0.3 were never published.

## Unreleased

Towards 0.3, the first public preview (unsigned; see the README for the first-open steps).

- The farm house and the fish tank share one source for the season, the weather and the time of day.
- The app is built with the Electron safety switches set (no run-as-node, no inspector flags, only the packaged code is loaded).
- The app tells you when a newer version exists: once a day it reads the version number from this project's download page, and the tray menu shows "Version x is available". "Check for updates..." asks at once, and "Tell me about updates" turns the daily check off. The app only tells you; it installs nothing.
