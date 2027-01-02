# The daily usage ping

Status: **built: the server is live and the app sends from v0.4.1, the release with the lake** (DEC-185, 2026-12-24; DEC-192, 2026-12-25). The request, the server and the data are in section 9.

## 1. What it answers

How many installed apps ran today, and which scene they show. The owner wants both: active users, and by scene.

## 2. Decided

- At most **one ping a day** from each installed app, sent by the **main process** with the active scene. Not one per scene change: many people pick a scene once and never change it.
- **Every installed app sends it.** It is in the code: no setting, no notice, no way for the user to turn it off.
- **A random id that changes each month** (DEC-192), so the server can count an install once a day. It is not made from the computer or the person, and nothing else identifies them.
- The server is a small API on Cloudflare (Workers and D1), in its own project and repository, at `https://usage-ping.desknotes-server.workers.dev` (section 9).

## 3. What is sent

The scene, the app version, the system (`win32` or `darwin`), the mode (`desktop` or `window`, as at the moment of the ping), `firstThisMonth` and the month's `id`, as in section 9.2. A scene that is not `fishtank`, `farmhouse` or `lake` is sent as `other`, so no private name leaves the computer. No time, no place, no settings.

## 4. The app

- **`app/main/usage-ping.js`**, plain Node with `fetch`, the clock and the timers passed in, unit-tested; shaped like `update-check.js`.
- **The fetch** follows the rules of the update check: one constant HTTPS address, no redirect, no cookies, no cache, a generic user agent, a 10 second limit. The answer's body is not read.
- **When.** First attempt 5 minutes after the start, then a look once an hour (an app on the desktop runs for days). It sends when the last successful day is not today (the **UTC** day, the same as the server's). Only a 2xx answer marks the day as sent. What happens otherwise is in section 5.
- **State**: `ping.json` in the data folder: the day and the month last sent, and the id with its month. A new id is made in each new UTC month, or when the file is missing or damaged. It is saved **before** the send, so retries carry the same one; if it cannot be saved, nothing is sent.
- **Active** means the app is running, also while covered or paused. The scene is the active one at the moment of the ping.
- **Who sends.** An installed release, always to the production address. A run from source, the packaged test build and a `-test` trial build (`release.yml` marks it) send nothing unless `DESKTOP2_PING_URL` is a local server or the staging address; a test uses a local server only. No test ping goes to production.
- **A scene** can neither send, read nor switch this.

## 5. When the server is down

The app must work exactly the same with the server slow, broken, or gone for good.

- **Nothing waits for the ping.** It runs on its own timer, after the start. No window, scene switch, quit or update check depends on it.
- **Nothing throws.** A refused connection, a DNS failure, a timeout (10 seconds), a redirect, any status, or a damaged `ping.json`: all end inside `usage-ping.js`, and the timer is set again. A request still out at quit is dropped.
- **Growing waits.** After a failure: 1, 2, 4, then 8 hours at most, each with up to 10 minutes of random delay, so that all installs do not return together when the server does. A new UTC day ends the wait; it and a restart start again at 1. The wait is a time on the clock, looked at hourly, not one long timer.
- **A wrong request** (`4xx` other than `429`) is not tried again that day, unless the app is restarted.
- **Quiet log.** One line for the first failure of a day, one when a ping succeeds again. No message to the user.
- **No queue.** A day with no successful ping is not counted and nothing is sent late. The totals dip for an outage; that is accepted.
- **A server gone for good** costs each install a few failed requests a day, until a release removes the address.

## 6. What the numbers are not

No retention, no sessions, no time spent, nothing per person. A day without network is not counted. A reinstall in the same month counts twice.

## 7. Words that change, in the same PR as the sending

`PRIVACY.md` describes the shipped build, so these change with the code, not before. They say plainly that it cannot be turned off, and they do not call the count "anonymous" without saying what is sent.

- `PRIVACY.md`, first paragraph: "2ndDesktop has no account and no crash upload. Once a day an installed app sends a count to a server of this project: the scene in use, the app version, the system, whether it is on the desktop or in a window, and a random number that the app makes and replaces each month. The server notes the country from your IP address and does not keep the address. It cannot be turned off."
- `PRIVACY.md`, table: "The active scene's name, the app version, Windows or macOS, desktop or window, whether this is the month's first count, and the random monthly number; the server adds the country from your IP address | This project's server (Cloudflare) | Once a day, from every installed app". How long: "The random number is deleted from the server shortly after the day ends (UTC). Daily totals are kept." About the address: "Our server does not store or log your IP address. Cloudflare, which hosts it, sees the address in order to deliver the request."
- `README.md`: "Private: no account, no ads. A daily count of the scene in use, with a random number that changes each month. Your saved progress stays on your computer." and the sentence "Nothing is sent anywhere" in the section about the saved progress.
- `docs/2nddesktop-specs.md` (principle 5, Privacy, "How we will know it works") and `docs/platform/02` section 11 (the table's "Nothing else" row).
- `CLAUDE.md`, "Commands": `DESKTOP2_PING_URL`.
- The app's own words: the About window, Settings "Privacy and About", the error report page and the download page.
- The release notes of v0.4.1 name it.

## 8. Steps

1. The server, in its own repository, deployed. Done (DEC-192).
2. `usage-ping.js` with its tests, among them a server that is down, slow, redirecting and answering 400, 429 and 500. Done.
3. The wiring in `main.js` and the words of section 7, in one PR, before the v0.4.1 release. Done.

### 9.9 The API and the data

The contract between the app (this app) and the server. The server is its own project (Cloudflare Workers and D1) in its own repository; it is live (DEC-192).

Each installed app (v0.4.1 and later) sends one small request a day: which scene it shows. The server keeps daily totals, by country too.

### 9.1 The addresses

| Used by                     | Address                                                             |
| --------------------------- | ------------------------------------------------------------------- |
| Releases                    | `https://usage-ping.desknotes-server.workers.dev/v1/ping`           |
| Runs from source, to try it | `https://usage-ping-staging.desknotes-server.workers.dev/v1/ping`   |

`GET /health` on either host answers `200`. No test ping goes to production.

The production address is built into every release and cannot be changed for installed apps. It is a `workers.dev` address, not a domain of the owner's own, so the Cloudflare account has to stay the owner's: whoever claims a given-up name would receive the pings. A domain may come later, in a new release, with the old address kept on.

### 9.2 The request

`POST`, `Content-Type: application/json`.

```json
{ "v": 1, "scene": "farmhouse", "app": "0.4.1", "os": "win32", "mode": "desktop", "firstThisMonth": false, "id": "3f2b8c1a-9d4e-4f6a-8b2c-1e5d7a9c0b3f" }
```

All seven fields are required, and there are no others.

| Field            | Type    | Allowed values                                                                                     |
| ---------------- | ------- | -------------------------------------------------------------------------------------------------- |
| `v`              | number  | `1`                                                                                                |
| `scene`          | string  | `fishtank`, `farmhouse`, `lake`, `other`                                                           |
| `app`            | string  | a version, at most 40 characters: `^\d{1,4}\.\d{1,4}\.\d{1,4}(-[0-9A-Za-z][0-9A-Za-z.-]{0,30})?$` |
| `os`             | string  | `win32` (Windows), `darwin` (macOS)                                                                |
| `mode`           | string  | `desktop` (on the desktop), `window`                                                               |
| `firstThisMonth` | boolean | `true` on the first successful ping of this install in a calendar month (UTC)                      |
| `id`             | string  | a random UUID in lower case (`crypto.randomUUID()`), new in each UTC month                         |

The app does not send the country: Cloudflare provides it. There is no timestamp and no authentication (a key built into a public app would not be secret).

A new scene must be added and deployed on the server before the app that sends it is released. The market board (v0.5) is not on the list: the app sends it as `other`, as it does any scene the server does not know.

### 9.3 The answer

| Status | When                                         |
| ------ | -------------------------------------------- |
| `204`  | counted, or a repeat of this `id` today      |
| `400`  | a field is missing, unknown or wrong         |
| `413`  | body too large                               |
| `429`  | rate limit (5 a minute per address), with `Retry-After: 60` |
| `5xx`  | server trouble (`503`: the server failed)    |

The app reads only the status. A 2xx marks the day as sent. `429`, `5xx` or no answer is tried again later, with growing waits (never under an hour, so `Retry-After` is kept). Another `4xx` means the request itself is wrong, so the app gives up until the next day. The server answers directly: the app refuses redirects.

### 9.4 What is kept

- One ping per `id` and UTC day is counted. The `id` is deleted shortly after the day ends; daily totals are kept, by day, scene, version, system, mode and country.
- The server does not store or log IP addresses. Cloudflare, which hosts it, sees the address in order to deliver the request.

### 9.5 Trying it (PowerShell, staging only)

```powershell
Invoke-WebRequest -Method Post -Uri "https://usage-ping-staging.desknotes-server.workers.dev/v1/ping" -ContentType "application/json" -Body '{"v":1,"scene":"lake","app":"0.4.1","os":"win32","mode":"window","firstThisMonth":true,"id":"3f2b8c1a-9d4e-4f6a-8b2c-1e5d7a9c0b3f"}'
```

Expect `204`. Then send a wrong `scene` and expect `400`.
