/*
 * Rideau Canal Skateway dashboard - browser code
 *
 * Every 30 seconds this script asks the server for new data
 * (/api/status, /api/latest, /api/history) and updates the page:
 * the overall status banner, the three location cards and the two charts.
 */

const REFRESH_SECONDS = 30;

// Fixed order, colour and point shape for each location, so a location
// always looks the same in both charts
const LOCATIONS = [
  { name: "Dow's Lake", color: "#257de0", pointStyle: "circle" },
  { name: "Fifth Avenue", color: "#f47230", pointStyle: "triangle" },
  { name: "NAC", color: "#00b894", pointStyle: "rectRot" },
];

// Icon shown with each safety status (so the status is not shown by colour only)
const STATUS_ICONS = { Safe: "✔", Caution: "!", Unsafe: "✖" };

let iceChart;
let surfaceChart;
let secondsLeft = REFRESH_SECONDS;

// Show a UTC time string as local time, for example "1:20 PM"
function formatTime(isoString) {
  return new Date(isoString).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

// Ask the server for JSON data
async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.json();
}

// ---------- Overall status banner ----------
function showOverallStatus(status) {
  const section = document.getElementById("overall");
  const icon = STATUS_ICONS[status.overallStatus] || "";
  section.className = "overall status-" + status.overallStatus.toLowerCase().replace(" ", "-");
  document.getElementById("overall-text").textContent = `${icon} ${status.overallStatus}`.trim();

  let detail = "Waiting for the first data from the sensors.";
  if (status.lastWindowEnd) {
    detail = `${status.locationsReporting} of 3 locations reporting. Latest data window ended at ${formatTime(status.lastWindowEnd)}.`;
    if (!status.dataFresh) detail += " No new data in the last 10 minutes.";
  }
  document.getElementById("overall-detail").textContent = detail;
}

// ---------- Location cards ----------
function showCards(latest) {
  const cards = document.getElementById("cards");
  cards.innerHTML = "";

  for (const location of LOCATIONS) {
    const data = latest.find((doc) => doc.location === location.name);
    const card = document.createElement("article");

    if (!data) {
      card.className = "card status-none";
      card.innerHTML = `<h3>${location.name}</h3><p>No data yet</p>`;
      cards.appendChild(card);
      continue;
    }

    card.className = "card status-" + data.safetyStatus.toLowerCase();
    card.innerHTML = `
      <div class="card-header">
        <h3>${data.location}</h3>
        <span class="badge">${STATUS_ICONS[data.safetyStatus]} ${data.safetyStatus}</span>
      </div>
      <dl>
        <dt>Ice thickness</dt>
        <dd>${data.avgIceThickness.toFixed(1)} cm <small>(min ${data.minIceThickness.toFixed(1)}, max ${data.maxIceThickness.toFixed(1)})</small></dd>
        <dt>Surface temperature</dt>
        <dd>${data.avgSurfaceTemperature.toFixed(1)} &deg;C <small>(min ${data.minSurfaceTemperature.toFixed(1)}, max ${data.maxSurfaceTemperature.toFixed(1)})</small></dd>
        <dt>Snow accumulation (max)</dt>
        <dd>${data.maxSnowAccumulation.toFixed(1)} cm</dd>
        <dt>External temperature</dt>
        <dd>${data.avgExternalTemperature.toFixed(1)} &deg;C</dd>
      </dl>
      <p class="card-footer">Window ended ${formatTime(data.windowEnd)} &middot; ${data.readingCount} readings</p>`;
    cards.appendChild(card);
  }
}

// ---------- Charts ----------
// Create one empty line chart with a line for each location
function createChart(canvasId, unit) {
  return new Chart(document.getElementById(canvasId), {
    type: "line",
    data: {
      labels: [],
      datasets: LOCATIONS.map((location) => ({
        label: location.name,
        data: [],
        borderColor: location.color,
        backgroundColor: location.color,
        pointStyle: location.pointStyle,
        pointRadius: 4,
        borderWidth: 2,
        tension: 0.2,
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false }, // tooltip shows all three locations
      plugins: {
        legend: { position: "bottom", labels: { usePointStyle: true } },
        tooltip: {
          callbacks: { label: (item) => `${item.dataset.label}: ${item.parsed.y.toFixed(1)} ${unit}` },
        },
      },
      scales: {
        x: { title: { display: true, text: "Window end time" }, grid: { display: false } },
        y: { title: { display: true, text: unit } },
      },
    },
  });
}

// Put the last-hour data into one chart
function updateChart(chart, history, field) {
  // All window end times in the last hour, oldest first, without duplicates
  const times = [...new Set(history.map((doc) => doc.windowEnd))].sort();
  chart.data.labels = times.map(formatTime);

  LOCATIONS.forEach((location, index) => {
    chart.data.datasets[index].data = times.map((time) => {
      const doc = history.find((d) => d.location === location.name && d.windowEnd === time);
      return doc ? doc[field] : null; // null leaves a gap when a window is missing
    });
  });
  chart.update();
}

// ---------- Refresh ----------
// Get new data from the three API endpoints and update the whole page
async function refresh() {
  const errorMessage = document.getElementById("error-message");
  try {
    const [status, latest, history] = await Promise.all([
      getJson("/api/status"),
      getJson("/api/latest"),
      getJson("/api/history"),
    ]);
    showOverallStatus(status);
    showCards(latest);
    updateChart(iceChart, history, "avgIceThickness");
    updateChart(surfaceChart, history, "avgSurfaceTemperature");
    document.getElementById("last-updated").textContent = new Date().toLocaleTimeString();
    errorMessage.hidden = true;
  } catch (error) {
    console.error(error);
    errorMessage.textContent = "Could not load new data. The page will try again at the next refresh.";
    errorMessage.hidden = false;
  }
}

// Count down every second; when the count reaches 0, refresh and start again
function tick() {
  secondsLeft -= 1;
  if (secondsLeft <= 0) {
    refresh();
    secondsLeft = REFRESH_SECONDS;
  }
  document.getElementById("countdown").textContent = secondsLeft;
}

// Start: draw empty charts, load the data once, then refresh every 30 seconds
iceChart = createChart("ice-chart", "cm");
surfaceChart = createChart("surface-chart", "°C");
refresh();
setInterval(tick, 1000);
