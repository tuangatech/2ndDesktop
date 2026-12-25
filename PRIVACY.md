# Privacy

2ndDesktop has no account, no telemetry, no analytics and no crash upload. The project runs no server that receives anything from the app. This page says what stays on your computer, what can leave it, who sees it, and how to delete it. It describes **version 0.3**; if a line here is not true of the build you run, that is a bug, and [`SECURITY.md`](SECURITY.md) says how to tell us.

## What stays on your computer

Your saved progress (the farm house; the fish tank saves nothing, and a tank file left by an older version stays there, unread), your settings and the app's log are files in one folder:

- Windows: `%APPDATA%\2ndDesktop`
- macOS: `~/Library/Application Support/2ndDesktop`

Nothing in it is sent anywhere by the app. To delete everything, quit the app, uninstall it (Windows: Apps in Settings; macOS: drag it to the Trash (Bin)) and delete that folder. Uninstalling alone leaves the folder, on purpose, so that a reinstall finds your settings and your farm house.

On Windows, while a scene is drawn on the desktop, the app reads the pointer's position, the main mouse button, and what is under the pointer, so that a double click on the bare desktop can reach the scene. None of it is saved or sent anywhere.

## What can leave it

| What                                                         | To whom                                                                                              | When                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The rounded position of your place (0.1 degree, about 11 km) | [Open-Meteo](https://open-meteo.com), the weather service                                            | Once an hour, only while the computer is awake and a weather scene is the active scene (also when it is covered or paused), and only if you turned live weather on (in Settings, "Time and weather") and have not chosen a simulated time and weather. Without it the weather is simulated on your computer                                                             |
| The letters you type in the city box                         | Open-Meteo's search                                                                                  | While you type in the city box of "Time and weather" (after a short pause), also before you turn live weather on. Not while you have chosen a simulated time and weather                                                                                                                                                                                                |
| A request to guess your city from your IP address            | [FreeIPAPI](https://freeipapi.com), and [GeoJS](https://www.geojs.io) when the first does not answer | Once, when you open "Time and weather" in Settings with real time chosen, no city chosen and a scene that shows the weather selected. Only the IP address is seen (every request shows it); nothing of yours is sent. The answer is a suggestion in the city box: it is kept only when you turn live weather on. Not while you have chosen a simulated time and weather |
| A request for the newest version number                      | This project's download page (GitHub Pages)                                                          | Once a day and on "Check for updates"; the setting "Tell me about updates" turns it off. Only the version number is read                                                                                                                                                                                                                                                |
| An error report                                              | GitHub (a pre-filled public issue) or the project's mailbox                                          | Only when you press a button in "Send error report..." and then send it yourself. The window shows exactly what would be sent first                                                                                                                                                                                                                                     |
| Nothing else                                                 |                                                                                                      |                                                                                                                                                                                                                                                                                                                                                                         |

**Every server you reach sees your IP address**, like any web server does, and (for the weather) the rounded position in the request. The app never uses the operating system's location service and never sends a precise position, your name, your files, or a list of installed programs. While live weather is off, the app sends no weather request. It sends the letters of a city only while you type them in a city box, and the one guess of your city (above) before you have chosen one. The check for a new version has its own setting, "Tell me about updates".

Downloading the app is a download from GitHub, under [GitHub's privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement); this project sees only the counts GitHub shows every repository owner.

## How long, and how to delete

The project keeps nothing about you, so there is nothing to delete on its side. A report you post as a public issue stays on GitHub until you delete it there. The weather service's retention is its own: its server logs may hold the position sent and your IP address, and it says they are deleted after 90 days (see its [terms](https://open-meteo.com/en/terms)). The two services that guess your city see only your IP address: FreeIPAPI does not say how long it keeps a request, and GeoJS says it stores no access logs (see their sites).

## Credits

Weather data by [Open-Meteo.com](https://open-meteo.com) (CC BY 4.0), and the city search, which uses data from [GeoNames](https://www.geonames.org) (CC BY 4.0). Both are named in the app's About window.
