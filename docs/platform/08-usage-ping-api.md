# Usage ping: the API and the data

For the backend, which is its own project on Railway. The app side is in `07-usage-ping.md`.

Each installed app (v0.4.1 and later) sends one small request a day: which scene it shows. The server keeps daily totals, by country too.

## 1. The request

```
POST https://<service>.up.railway.app/v1/ping
Content-Type: application/json
```

```json
{ "v": 1, "scene": "farmhouse", "app": "0.4.1", "os": "win32", "mode": "desktop", "firstThisMonth": false }
```

All six fields are required, and there are no others.

| Field            | Type    | Allowed values                                                                                            |
| ---------------- | ------- | --------------------------------------------------------------------------------------------------------- |
| `v`              | number  | `1`                                                                                                       |
| `scene`          | string  | `fishtank`, `farmhouse`, `lake`, `other`                                                                  |
| `app`            | string  | a version, at most 40 characters: `^\d{1,4}\.\d{1,4}\.\d{1,4}(-[0-9A-Za-z][0-9A-Za-z.-]{0,30})?$`        |
| `os`             | string  | `win32` (Windows), `darwin` (macOS)                                                                       |
| `mode` | string | `desktop` (on the desktop), `window` |
| `firstThisMonth` | boolean | `true` on the first successful ping of this install in a calendar month (UTC)                             |

The app does not send the country: the server works it out (section 3). There is no id, no timestamp and no authentication. A key built into a public app would not be secret.

## 2. The answer

| Status | When                                  |
| ------ | ------------------------------------- |
| `204`  | counted                               |
| `400`  | a field is missing, unknown or wrong  |
| `413`  | body over 256 bytes                   |
| `429`  | rate limit                            |
| `5xx`  | server trouble                        |

The app reads only the status. A 2xx marks the day as sent. `429`, `5xx` or no answer is tried again later, with growing waits. Another `4xx` means the request itself is wrong, so the app gives up until the next day.

**The address must answer directly.** The app refuses redirects, so no redirect for HTTPS, a trailing slash or a moved path. No CORS is needed (the request does not come from a web page), and no cookies.

## 3. The data

**Country.** The server looks the request's IP address up as it arrives, keeps the two-letter code and drops the address.

- Use a country database on the server, so no address goes to another service. [DB-IP's IP to Country Lite](https://db-ip.com/db/download/ip-to-country-lite) is free (CC BY 4.0, name it as the source) and is updated monthly. MaxMind's GeoLite2 is another, with an account.
- Behind a proxy the visitor's address is in a header. Check Railway's documentation for which one, and do not trust a value the caller can set.
- With Cloudflare in front of a domain of your own, its `CF-IPCountry` header gives the code and no database is needed.
- An unknown or private address is `XX`. A VPN shows its own country.

```sql
CREATE TABLE ping_counts (
  day         date    NOT NULL,  -- the server's date in UTC
  scene       text    NOT NULL,
  app         text    NOT NULL,
  os          text    NOT NULL,
  mode        text    NOT NULL,
  country     text    NOT NULL,  -- two letters (ISO 3166-1), 'XX' when unknown
  pings       integer NOT NULL DEFAULT 0,
  month_first integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, scene, app, os, mode, country)
);

-- one request; $4 is the mode, $5 the country, $6 is 1 when firstThisMonth is true, else 0
INSERT INTO ping_counts (day, scene, app, os, mode, country, pings, month_first)
VALUES ((now() AT TIME ZONE 'utc')::date, $1, $2, $3, $4, $5, 1, $6)
ON CONFLICT (day, scene, app, os, mode, country) DO UPDATE
SET pings = ping_counts.pings + 1,
    month_first = ping_counts.month_first + excluded.month_first;
```

No row per request, and nothing about who sent it.

## 4. What the server must and must not do

- **Do not store or log IP addresses**, user agents or request bodies. The country code is all that is kept of an address.
- **Rate limit** by IP, in memory only. Allow about 60 requests an hour per address: many users can share one.
- **Validate strictly** and cap the body at 256 bytes. The address is public, so anyone can post to it.
- **A new scene** needs the server's list updated before the app that sends it is released.
- **No public read address.** Read the table in Railway.

## 5. Reading it

```sql
-- daily active installs, by scene
SELECT day, scene, sum(pings) FROM ping_counts GROUP BY day, scene ORDER BY day DESC, scene;

-- monthly active installs (the scene is the one at the first ping of the month)
SELECT date_trunc('month', day) AS month, scene, sum(month_first)
FROM ping_counts GROUP BY 1, 2 ORDER BY 1 DESC, 2;

-- on the desktop or in a window
SELECT day, mode, sum(pings) FROM ping_counts GROUP BY day, mode ORDER BY day DESC, mode;

-- yesterday, by country
SELECT country, sum(pings) FROM ping_counts
WHERE day = (now() AT TIME ZONE 'utc')::date - 1 GROUP BY country ORDER BY 2 DESC;
```

## 6. Keeping it running

- **Health.** `GET /health` answers `200` when the service and the database work, and nothing else is in the answer. Point a free uptime monitor at it: a day of outage is a day of counts lost for good.
- **Backup.** The table is the only history. Turn on the database's backups, or export it (CSV) once a month to somewhere outside Railway.
- **Sudden jumps.** Look now and then for a day, version or country far above its usual level: most likely someone posting by hand. Delete those rows.

## 7. Trying it (PowerShell)

```powershell
Invoke-WebRequest -Method Post -Uri "https://<service>.up.railway.app/v1/ping" -ContentType "application/json" -Body '{"v":1,"scene":"lake","app":"0.4.1","os":"win32","mode":"window","firstThisMonth":true}'
```

Expect `204`. Then send a wrong `scene` and expect `400`.

## 8. What the app needs from you, before v0.4.1 is released

1. The final address. It is built into every release and cannot be changed for installed apps, so choose it once. **Use a domain of your own.** If you give up a Railway address, installed apps keep sending to it, and whoever claims it next receives their pings.
2. The server deployed and answering as above.
3. What Railway's own platform logs keep about a request (IP address, how long), for `PRIVACY.md`.
