# API Documentation

The dashboard server (`server.js`) has three API endpoints. All of them use the `GET` method, need no parameters, and return JSON. The data comes from the Cosmos DB container `SensorAggregations` in the database `RideauCanalDB`.

Base URL:

- Local: `http://localhost:3000`
- Azure App Service: `https://rideau-canal-dashboard-hry.azurewebsites.net`

| Endpoint | What it returns | Used by |
|---|---|---|
| `GET /api/latest` | The newest 5-minute summary for each location | The three location cards |
| `GET /api/history` | All summaries from the last hour | The two trend charts |
| `GET /api/status` | The overall system status | The banner at the top |

## Summary fields

`/api/latest` and `/api/history` return summary documents. Each document is one 5-minute window for one location. The Stream Analytics job creates these documents.

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Document ID, `{location}-{window end time}` |
| `location` | string | `Dow's Lake`, `Fifth Avenue` or `NAC` |
| `windowEnd` | string | End time of the 5-minute window (UTC) |
| `avgIceThickness` | number | Average ice thickness (cm) |
| `minIceThickness` | number | Minimum ice thickness (cm) |
| `maxIceThickness` | number | Maximum ice thickness (cm) |
| `avgSurfaceTemperature` | number | Average surface temperature (°C) |
| `minSurfaceTemperature` | number | Minimum surface temperature (°C) |
| `maxSurfaceTemperature` | number | Maximum surface temperature (°C) |
| `maxSnowAccumulation` | number | Maximum snow accumulation (cm) |
| `avgExternalTemperature` | number | Average external temperature (°C) |
| `readingCount` | number | Number of sensor readings in the window |
| `safetyStatus` | string | `Safe`, `Caution` or `Unsafe` |

## GET /api/latest

Returns an array with the newest summary for each location. The array has up to three items. A location is left out if it has no data yet.

Example request:

```bash
curl http://localhost:3000/api/latest
```

Example response (one of the three items is shown):

```json
[
  {
    "id": "Dow's Lake-2026-12-05T18:30:00.0000000Z",
    "location": "Dow's Lake",
    "windowEnd": "2026-12-05T18:30:00.0000000Z",
    "avgIceThickness": 34.30689655172414,
    "minIceThickness": 33.7,
    "maxIceThickness": 35,
    "avgSurfaceTemperature": -7.5,
    "minSurfaceTemperature": -8,
    "maxSurfaceTemperature": -6.7,
    "maxSnowAccumulation": 5.3,
    "avgExternalTemperature": -10.306896551724138,
    "readingCount": 29,
    "safetyStatus": "Safe"
  }
]
```

## GET /api/history

Returns an array with all summaries from the last hour, oldest first. With three locations and 5-minute windows, a full hour has about 36 items.

Example request:

```bash
curl http://localhost:3000/api/history
```

Example response (the first item is shown):

```json
[
  {
    "id": "Dow's Lake-2026-12-05T18:20:00.0000000Z",
    "location": "Dow's Lake",
    "windowEnd": "2026-12-05T18:20:00.0000000Z",
    "avgIceThickness": 33.179310344827584,
    "minIceThickness": 31.8,
    "maxIceThickness": 34.3,
    "avgSurfaceTemperature": -6.506896551724139,
    "minSurfaceTemperature": -6.8,
    "maxSurfaceTemperature": -6,
    "maxSnowAccumulation": 4.6,
    "avgExternalTemperature": -11.365517241379314,
    "readingCount": 29,
    "safetyStatus": "Safe"
  }
]
```

## GET /api/status

Returns the overall system status.

| Field | Type | Meaning |
|---|---|---|
| `overallStatus` | string | The worst safety status of the three locations: `Unsafe` if any location is Unsafe, `Caution` if any location is Caution, `Safe` if all are Safe, `No data` if there is no data yet |
| `dataFresh` | boolean | `true` if the newest window ended in the last 10 minutes |
| `lastWindowEnd` | string | End time of the newest window (UTC), or `null` |
| `locationsReporting` | number | How many locations have data (0 to 3) |
| `locations` | array | The current safety status of each location |

Example request:

```bash
curl http://localhost:3000/api/status
```

Example response:

```json
{
  "overallStatus": "Unsafe",
  "dataFresh": true,
  "lastWindowEnd": "2026-12-05T18:30:00.0000000Z",
  "locationsReporting": 3,
  "locations": [
    { "location": "Dow's Lake", "safetyStatus": "Safe" },
    { "location": "Fifth Avenue", "safetyStatus": "Caution" },
    { "location": "NAC", "safetyStatus": "Unsafe" }
  ]
}
```

## Errors

If the server cannot read from Cosmos DB, the endpoint returns status `500` with a short message:

```json
{ "error": "Could not read the latest data from Cosmos DB" }
```
