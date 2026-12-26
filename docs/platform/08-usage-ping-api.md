# Usage ping: the API and the data

The contract between the app (`07-usage-ping.md`) and the server. The server is its own project (Cloudflare Workers and D1) in its own repository; it is live (DEC-192).

Each installed app (v0.4.1 and later) sends one small request a day: which scene it shows. The server keeps daily totals, by country too.

## 1. The addresses

| Used by                     | Address                                                             |
| --------------------------- | ------------------------------------------------------------------- |
| Releases                    | `https://usage-ping.desknotes-server.workers.dev/v1/ping`           |
| Runs from source, to try it | `https://usage-ping-staging.desknotes-server.workers.dev/v1/ping`   |

`GET /health` on either host answers `200`. No test ping goes to production.

The production address is built into every release and cannot be changed for installed apps. It is a `workers.dev` address, not a domain of the owner's own, so the Cloudflare account has to stay the owner's: whoever claims a given-up name would receive the pings. A domain may come later, in a new release, with the old address kept on.

## 2. The request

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

A new scene must be added and deployed on the server before the app that sends it is released.

## 3. The answer

| Status | When                                         |
| ------ | -------------------------------------------- |
| `204`  | counted, or a repeat of this `id` today      |
| `400`  | a field is missing, unknown or wrong         |
| `413`  | body too large                               |
| `429`  | rate limit (5 a minute per address), with `Retry-After: 60` |
| `5xx`  | server trouble (`503`: the server failed)    |

The app reads only the status. A 2xx marks the day as sent. `429`, `5xx` or no answer is tried again later, with growing waits (never under an hour, so `Retry-After` is kept). Another `4xx` means the request itself is wrong, so the app gives up until the next day. The server answers directly: the app refuses redirects.

## 4. What is kept

- One ping per `id` and UTC day is counted. The `id` is deleted shortly after the day ends; daily totals are kept, by day, scene, version, system, mode and country.
- The server does not store or log IP addresses. Cloudflare, which hosts it, sees the address in order to deliver the request.

## 5. Trying it (PowerShell, staging only)

```powershell
Invoke-WebRequest -Method Post -Uri "https://usage-ping-staging.desknotes-server.workers.dev/v1/ping" -ContentType "application/json" -Body '{"v":1,"scene":"lake","app":"0.4.1","os":"win32","mode":"window","firstThisMonth":true,"id":"3f2b8c1a-9d4e-4f6a-8b2c-1e5d7a9c0b3f"}'
```

Expect `204`. Then send a wrong `scene` and expect `400`.
