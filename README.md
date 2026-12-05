# Rideau Canal Dashboard

Hye Ran Yoo

This repository is one part of the CST8916 final project, a real-time monitoring system for the Rideau Canal Skateway.

- Main documentation: https://github.com/LannieYoo/rideau-canal-monitoring
- Sensor simulation: https://github.com/LannieYoo/rideau-canal-sensor-simulation

## Overview

### Dashboard features

- Three location cards (Dow's Lake, Fifth Avenue, NAC) with the latest 5-minute summary
- A safety status badge on each card: Safe, Caution or Unsafe
- An overall system status at the top of the page
- Two trend charts for the last hour: average ice thickness and average surface temperature
- Auto-refresh every 30 seconds, with the last update time and a countdown

### Technologies used

- Node.js 22 and Express for the server
- `@azure/cosmos` to read the data from Azure Cosmos DB
- HTML, CSS and JavaScript for the page
- Chart.js for the charts
- Azure App Service for hosting

## Prerequisites

- Node.js 22 or newer (`@azure/cosmos` version 4 needs Node.js 22)
- An Azure Cosmos DB for NoSQL account with the database `RideauCanalDB` and the container `SensorAggregations` (partition key `/location`)
- Summary documents in the container. The Stream Analytics job in the main project writes them.
- The Cosmos DB endpoint and a read-only key

## Installation

```bash
git clone https://github.com/LannieYoo/rideau-canal-dashboard.git
cd rideau-canal-dashboard
npm install
```

## Configuration

1. Copy `.env.example` to a new file named `.env`.
2. Fill in the values.

| Variable | Meaning | Example |
| --- | --- | --- |
| `COSMOS_ENDPOINT` | URI of the Cosmos DB account | `https://<your-cosmos-account>.documents.azure.com:443/` |
| `COSMOS_KEY` | Read-only key of the account | (secret) |
| `COSMOS_DATABASE` | Database name | `RideauCanalDB` |
| `COSMOS_CONTAINER` | Container name | `SensorAggregations` |
| `PORT` | Port for the local server | `3000` |

The dashboard only reads data, so a read-only key is enough. The `.env` file is listed in `.gitignore`, so the key is not committed.

Start the server:

```bash
npm start
```

Then open `http://localhost:3000` in a browser.

## API Endpoints

All endpoints use `GET` and return JSON. The full description of each field is in [docs/api-documentation.md](docs/api-documentation.md).

| Endpoint | What it returns | Used by |
| --- | --- | --- |
| `GET /api/latest` | The newest 5-minute summary for each location | The three location cards |
| `GET /api/history` | All summaries from the last hour, oldest first | The two trend charts |
| `GET /api/status` | The overall system status | The banner at the top |

### GET /api/latest

Request:

```bash
curl http://localhost:3000/api/latest
```

Response (one of the three items is shown):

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

### GET /api/history

Request:

```bash
curl http://localhost:3000/api/history
```

The response is an array of the same summary objects as `/api/latest`. It has one item for each location and each 5-minute window in the last hour.

### GET /api/status

Request:

```bash
curl http://localhost:3000/api/status
```

Response:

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

## Deployment to Azure App Service

These steps use the Azure portal. The code must be in a GitHub repository first.

1. In the Azure portal, create a Web App.

   | Setting | Value |
   | --- | --- |
   | Publish | Code |
   | Runtime stack | Node 22 LTS |
   | Operating System | Linux |
   | Pricing plan | Free F1 |

2. Open the web app and go to Settings > Environment variables. Add the app settings from the table below and select Apply. They do the same job as the `.env` file. The endpoint and the read-only key are in the Cosmos DB account under Settings > Keys.

3. Open Deployment Center. Choose GitHub as the source, then this repository and the `main` branch, and select Save. App Service adds a workflow file to the repository.

4. Open the Actions tab of the repository and wait until the workflow run is finished. GitHub Actions sends the code to the web app, and App Service runs `npm install` during the deployment.

5. Open `https://<web-app-name>.azurewebsites.net`.

After this, every push to the `main` branch deploys the app again.

Configuration settings on App Service:

| Setting | Value | Why |
| --- | --- | --- |
| Runtime stack | Node 22 LTS | `@azure/cosmos` version 4 needs Node.js 22 |
| `COSMOS_ENDPOINT` | URI of the Cosmos DB account | The server reads it with `process.env` |
| `COSMOS_KEY` | Read-only key of the account | The dashboard only reads data |
| `COSMOS_DATABASE` | `RideauCanalDB` | Database name |
| `COSMOS_CONTAINER` | `SensorAggregations` | Container name |
| `SCM_DO_BUILD_DURING_DEPLOYMENT` | `true` | App Service runs `npm install` during the deployment |
| `PORT` | Not set | App Service sets it, and `server.js` listens on `process.env.PORT` |

## Dashboard Features

### Real-time updates

- The page calls the three API endpoints every 30 seconds and redraws the banner, the cards and the charts.
- "Last updated" shows the time of the last successful refresh.
- A countdown shows the seconds until the next refresh.
- The Stream Analytics job writes new summaries every 5 minutes, so the values change every 5 minutes.

### Charts and visualizations

- Average ice thickness (cm) for the last hour, one line for each location
- Average surface temperature (°C) for the last hour, one line for each location
- Each location keeps the same colour and point shape in both charts.
- Moving the mouse over a chart shows the values of the three locations at that time.

### Safety status indicators

- Each card has a badge with an icon and a word: Safe, Caution or Unsafe. The status is not shown by colour only.
- The Stream Analytics job decides the status from the 5-minute averages:
  - Safe: ice 30 cm or more and surface temperature -2 °C or colder
  - Caution: ice 25 cm or more and surface temperature 0 °C or colder
  - Unsafe: all other conditions
- The overall system status is the worst status of the three locations.
- The banner also shows how many locations are reporting, and a note if there is no new data in the last 10 minutes.

## Troubleshooting

| Issue | Fix |
| --- | --- |
| The cards show "No data yet" | Check that the sensor simulator and the Stream Analytics job are running. The first summary appears after the first 5-minute window ends. |
| The page shows "Could not load new data" | The server could not read Cosmos DB. Check `COSMOS_ENDPOINT` and `COSMOS_KEY` in `.env` or in the App Service app settings. |
| The charts have only a few points | The charts show the last hour. Run the simulator for one hour to fill them. |
| The banner says there is no new data in the last 10 minutes | The Stream Analytics job is stopped, or the simulator is not sending. |
| `Cannot find module 'express'` on App Service | The packages were not installed. Add the app setting `SCM_DO_BUILD_DURING_DEPLOYMENT` with the value `true` and run the workflow again. |
| The app does not start on App Service | Check that the runtime stack is Node 22 LTS and that the app settings in the table are there. |
| The first page load on App Service is slow | The free plan stops the app when it is not used. Wait about 30 seconds and reload. |
