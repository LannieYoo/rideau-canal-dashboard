/*
 * Rideau Canal Skateway - web dashboard server
 *
 * This Express server does two things:
 *   1. Serves the dashboard page (the files in the public/ folder).
 *   2. Gives the page JSON data through three API endpoints.
 *      The data comes from Azure Cosmos DB, where the Stream Analytics job
 *      writes one summary document per location every 5 minutes.
 *
 * Settings are read from environment variables (see .env.example).
 */

require("dotenv").config({ quiet: true }); // reads the .env file when running locally
const express = require("express");
const path = require("path");
const { CosmosClient } = require("@azure/cosmos");

const app = express();
const PORT = process.env.PORT || 3000; // Azure App Service sets PORT for us

// The three skateway locations (same names the sensors send)
const LOCATIONS = ["Dow's Lake", "Fifth Avenue", "NAC"];

// A summary is "fresh" if its window ended less than 10 minutes ago
const FRESH_MINUTES = 10;

// The fields we send to the page (Cosmos DB system fields like _rid are left out)
const FIELDS = `c.id, c.location, c.windowEnd,
  c.avgIceThickness, c.minIceThickness, c.maxIceThickness,
  c.avgSurfaceTemperature, c.minSurfaceTemperature, c.maxSurfaceTemperature,
  c.maxSnowAccumulation, c.avgExternalTemperature, c.readingCount, c.safetyStatus`;

// Connect to the Cosmos DB container
const client = new CosmosClient({
  endpoint: process.env.COSMOS_ENDPOINT,
  key: process.env.COSMOS_KEY,
});
const container = client
  .database(process.env.COSMOS_DATABASE || "RideauCanalDB")
  .container(process.env.COSMOS_CONTAINER || "SensorAggregations");

// Get the newest summary document for one location.
// The location is the partition key, so this query reads only one partition.
async function getLatest(location) {
  const query = {
    query: `SELECT TOP 1 ${FIELDS} FROM c WHERE c.location = @location ORDER BY c.windowEnd DESC`,
    parameters: [{ name: "@location", value: location }],
  };
  const { resources } = await container.items.query(query, { partitionKey: location }).fetchAll();
  return resources[0] || null; // null when there is no data yet
}

// Get the newest summary for all three locations
async function getLatestForAll() {
  const results = await Promise.all(LOCATIONS.map(getLatest));
  return results.filter((doc) => doc !== null);
}

// Serve index.html, styles.css and app.js
app.use(express.static(path.join(__dirname, "public")));

// GET /api/latest - the newest 5-minute summary for each location (used by the three cards)
app.get("/api/latest", async (req, res) => {
  try {
    res.json(await getLatestForAll());
  } catch (error) {
    console.error("GET /api/latest failed:", error.message);
    res.status(500).json({ error: "Could not read the latest data from Cosmos DB" });
  }
});

// GET /api/history - all summaries from the last hour, oldest first (used by the charts)
app.get("/api/history", async (req, res) => {
  try {
    // Time one hour ago, for example "2026-12-05T17:20:00"
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString().slice(0, 19);
    const query = {
      query: `SELECT ${FIELDS} FROM c WHERE c.windowEnd >= @since ORDER BY c.windowEnd ASC`,
      parameters: [{ name: "@since", value: since }],
    };
    const { resources } = await container.items.query(query).fetchAll();
    res.json(resources);
  } catch (error) {
    console.error("GET /api/history failed:", error.message);
    res.status(500).json({ error: "Could not read the history from Cosmos DB" });
  }
});

// GET /api/status - overall system status (used by the banner at the top)
// Overall status = the worst safety status of the three locations.
// dataFresh tells if the pipeline is still sending new summaries.
app.get("/api/status", async (req, res) => {
  try {
    const latest = await getLatestForAll();
    const statuses = latest.map((doc) => doc.safetyStatus);

    let overallStatus = "No data";
    if (statuses.includes("Unsafe")) overallStatus = "Unsafe";
    else if (statuses.includes("Caution")) overallStatus = "Caution";
    else if (statuses.length > 0) overallStatus = "Safe";

    // The newest window end time of all locations
    const lastWindowEnd = latest.map((doc) => doc.windowEnd).sort().pop() || null;
    const ageMinutes = lastWindowEnd ? (Date.now() - new Date(lastWindowEnd).getTime()) / 60000 : null;

    res.json({
      overallStatus,
      dataFresh: ageMinutes !== null && ageMinutes <= FRESH_MINUTES,
      lastWindowEnd,
      locationsReporting: latest.length,
      locations: latest.map((doc) => ({ location: doc.location, safetyStatus: doc.safetyStatus })),
    });
  } catch (error) {
    console.error("GET /api/status failed:", error.message);
    res.status(500).json({ error: "Could not read the status from Cosmos DB" });
  }
});

app.listen(PORT, () => {
  console.log(`Dashboard running at http://localhost:${PORT}`);
});
