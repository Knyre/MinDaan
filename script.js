/* MinDaan: weather-guided travel map for Mindanao
   Event-driven design: every step is an event with a handler.

   pageload            -> map starts, user location found
   weather:update      -> weather loaded or refreshed for every destination
   weather:change      -> a destination's weather condition changed
   recommendation:ready-> destinations rated, map and list redraw
   destination:select  -> user picks a destination
   route:calculated    -> route drawn, minutes to arrive known
   nearby:found        -> closest attractions to the destination listed
   mapstyle:change     -> user switches the map style (saved for next visit)
*/

// ---------- Configuration ----------
const OPENWEATHER_API_KEY = "c41a3cb8150f3779940e1a321fc98022".trim(); // https://openweathermap.org/api
const DEFAULT_START = {
  lat: 8.3694,
  lng: 124.865,
  name: "Manolo Fortich (default start)",
};
const REFRESH_MINUTES = 10;
const FALLBACK_SPEED_KMH = 40; // used only if the routing service is unreachable

// Coordinates are approximate. Verify them before final submission.
// type: beach | waterfall | nature | adventure | culture | mountain | camping
// tag (optional): small badge on the card, e.g. "Hidden gem"
const DESTINATIONS = [
  {
    id: "dahilayan",
    name: "Dahilayan Adventure Park",
    place: "Manolo Fortich, Bukidnon",
    type: "adventure",
    lat: 8.2208,
    lng: 124.8636,
  },
  {
    id: "malasag",
    name: "Gardens of Malasag",
    place: "Cagayan de Oro",
    type: "nature",
    lat: 8.5015,
    lng: 124.6785,
  },
  {
    id: "macahambus",
    name: "Macahambus Adventure Park",
    place: "Cagayan de Oro",
    type: "adventure",
    lat: 8.4155,
    lng: 124.629,
  },
  {
    id: "monastery",
    name: "Monastery of the Transfiguration",
    place: "Malaybalay, Bukidnon",
    type: "culture",
    lat: 8.1245,
    lng: 125.1268,
  },
  {
    id: "mariacristina",
    name: "Maria Cristina Falls",
    place: "Iligan City",
    type: "waterfall",
    lat: 8.1856,
    lng: 124.1859,
  },
  {
    id: "tinago",
    name: "Tinago Falls",
    place: "Iligan City",
    type: "waterfall",
    lat: 8.1757,
    lng: 124.212,
  },
  {
    id: "fortpilar",
    name: "Fort Pilar Shrine",
    place: "Zamboanga City",
    type: "culture",
    lat: 6.9042,
    lng: 122.0606,
  },
  {
    id: "lakesebu",
    name: "Lake Sebu",
    place: "South Cotabato",
    type: "nature",
    lat: 6.215,
    lng: 124.7,
  },
  {
    id: "eagle",
    name: "Philippine Eagle Center",
    place: "Davao City",
    type: "nature",
    lat: 7.193,
    lng: 125.417,
  },
  {
    id: "peoples",
    name: "People's Park",
    place: "Davao City",
    type: "culture",
    lat: 7.0711,
    lng: 125.6121,
  },
  {
    id: "dahican",
    name: "Dahican Beach",
    place: "Mati, Davao Oriental",
    type: "beach",
    lat: 6.88,
    lng: 126.31,
  },
  {
    id: "tinuyan",
    name: "Tinuy-an Falls",
    place: "Bislig, Surigao del Sur",
    type: "waterfall",
    lat: 8.162,
    lng: 126.199,
  },
  {
    id: "enchanted",
    name: "Enchanted River",
    place: "Hinatuan, Surigao del Sur",
    type: "nature",
    lat: 8.37,
    lng: 126.33,
  },

  // ----- Added: mountains -----
  {
    id: "apo",
    name: "Mount Apo",
    place: "Davao del Sur / Cotabato",
    type: "mountain",
    lat: 6.9875,
    lng: 125.27,
  },
  {
    id: "kitanglad",
    name: "Mount Kitanglad",
    place: "Bukidnon",
    type: "mountain",
    lat: 8.133,
    lng: 124.917,
  },
  {
    id: "kalatungan",
    name: "Mount Kalatungan",
    place: "Bukidnon",
    type: "mountain",
    lat: 7.95,
    lng: 124.78,
  },
  {
    id: "matutum",
    name: "Mount Matutum",
    place: "Polomolok, South Cotabato",
    type: "mountain",
    lat: 6.367,
    lng: 125.075,
  },
  {
    id: "hamiguitan",
    name: "Mount Hamiguitan",
    place: "San Isidro, Davao Oriental",
    type: "mountain",
    lat: 6.717,
    lng: 126.167,
  },
  {
    id: "malindang",
    name: "Mount Malindang",
    place: "Misamis Occidental",
    type: "mountain",
    lat: 8.22,
    lng: 123.63,
  },
  {
    id: "hibokhibok",
    name: "Mount Hibok-Hibok",
    place: "Mambajao, Camiguin",
    type: "mountain",
    lat: 9.2,
    lng: 124.667,
  },

  // ----- Added: camping and lakes -----
  {
    id: "holon",
    name: "Lake Holon",
    place: "T'boli, South Cotabato",
    type: "camping",
    lat: 6.083,
    lng: 124.5,
  },
  {
    id: "mainit",
    name: "Lake Mainit",
    place: "Surigao del Norte / Agusan del Norte",
    type: "camping",
    tag: "Local favorite",
    lat: 9.45,
    lng: 125.52,
  },

  // ----- Added: lesser-known spots locals enjoy -----
  {
    id: "musuan",
    name: "Mount Musuan (Calayo)",
    place: "Maramag, Bukidnon",
    type: "mountain",
    tag: "Hidden gem",
    lat: 7.867,
    lng: 125.067,
  },
  {
    id: "agusanmarsh",
    name: "Agusan Marsh",
    place: "Agusan del Sur",
    type: "nature",
    tag: "Hidden gem",
    lat: 8.5,
    lng: 125.8,
  },
  {
    id: "cloud9",
    name: "Cloud 9 Boardwalk",
    place: "General Luna, Siargao",
    type: "beach",
    lat: 9.8125,
    lng: 126.159,
  },
];

// ---------- Event bus ----------
const bus = new EventTarget();
const emit = (name, detail = {}) =>
  bus.dispatchEvent(new CustomEvent(name, { detail }));
const on = (name, handler) =>
  bus.addEventListener(name, (e) => handler(e.detail));

// ---------- State ----------
const state = {
  user: { ...DEFAULT_START },
  weather: {}, // id -> { temp, main, desc, wind, rain }
  ratings: {}, // id -> { level, reason }
  selectedId: null,
  filter: "recommended",
  searchQuery: "",
  demoMode: OPENWEATHER_API_KEY === "YOUR_OPENWEATHER_API_KEY",
};

let map, userMarker, routeControl;
const markers = {};

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const el = {
  status: $("status"),
  browse: $("browse"),
  list: $("destinationList"),
  trip: $("trip"),
  tripName: $("tripName"),
  tripWeather: $("tripWeather"),
  eta: $("etaMinutes"),
  etaDistance: $("etaDistance"),
  directions: $("directions"),
  nearby: $("nearbyList"),
  search: $("destinationSearch"),
  btnRecommended: $("showRecommended"),
  btnAll: $("showAll"),
  btnClose: $("closeTrip"),
};

// ---------- Helpers ----------
const byId = (id) => DESTINATIONS.find((d) => d.id === id);
const levelText = {
  good: "Good for today",
  fair: "Okay, with care",
  avoid: "Not advised now",
};

function setStatus(text, warn = false) {
  el.status.textContent = text;
  el.status.classList.toggle("warn", warn);
}

function distanceKm(a, b) {
  const R = 6371;
  const rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function describeWeather(w) {
  return `${Math.round(w.temp)}°C, ${w.desc}`;
}

// ---------- Weather ----------
async function fetchWeatherFor(dest) {
  if (state.demoMode) return demoWeather(dest);
  const url = `https://api.openweathermap.org/data/2.5/weather?lat=${dest.lat}&lon=${dest.lng}&units=metric&appid=${OPENWEATHER_API_KEY}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`OpenWeather error ${res.status}`);
  const data = await res.json();
  return {
    temp: data.main.temp,
    main: data.weather[0].main,
    desc: data.weather[0].description,
    wind: data.wind ? data.wind.speed : 0,
    rain: data.rain ? data.rain["1h"] || 0 : 0,
  };
}

// Sample weather so the site still works before an API key is added
function demoWeather(dest) {
  const options = [
    { main: "Clear", desc: "clear sky", rain: 0 },
    { main: "Clouds", desc: "scattered clouds", rain: 0 },
    { main: "Rain", desc: "light rain", rain: 2 },
    { main: "Thunderstorm", desc: "thunderstorm", rain: 8 },
  ];
  const pick = options[Math.floor(Math.random() * options.length)];
  return { ...pick, temp: 24 + Math.random() * 9, wind: Math.random() * 8 };
}

async function loadWeather() {
  setStatus("Checking the weather across Mindanao…");
  const previous = { ...state.weather };
  const results = await Promise.allSettled(DESTINATIONS.map(fetchWeatherFor));

  let failed = 0;
  let firstError = "";
  results.forEach((r, i) => {
    if (r.status === "fulfilled") state.weather[DESTINATIONS[i].id] = r.value;
    else {
      failed++;
      if (!firstError)
        firstError =
          r.reason && r.reason.message ? r.reason.message : String(r.reason);
    }
  });

  if (failed === DESTINATIONS.length) {
    console.error("Weather failed:", firstError);
    let hint = "Check your internet connection.";
    if (firstError.includes("401"))
      hint =
        "The API key is invalid or not active yet (new keys can take up to a couple of hours).";
    else if (firstError.includes("429"))
      hint = "Too many requests. Wait a minute and refresh.";
    else if (firstError.includes("Failed to fetch"))
      hint =
        "The request was blocked. Check your internet connection or ad blocker.";
    setStatus(`Could not load weather (${firstError}). ${hint}`, true);
    return;
  }

  const changed = DESTINATIONS.filter(
    (d) =>
      previous[d.id] &&
      state.weather[d.id] &&
      previous[d.id].main !== state.weather[d.id].main,
  );

  emit("weather:update", { failed });
  if (changed.length) emit("weather:change", { changed });
}

// ---------- Rating: does the weather suit the destination? ----------
function rate(dest, w) {
  const stormy = w.main === "Thunderstorm" || w.wind >= 10;
  const rainy = ["Rain", "Drizzle", "Snow"].includes(w.main);
  const heavy = w.rain >= 7;

  switch (dest.type) {
    case "culture":
      return stormy
        ? {
            level: "fair",
            reason: "Storm risk on the way, but the sights are indoors",
          }
        : {
            level: "good",
            reason: rainy
              ? "Rain-friendly, mostly indoors"
              : "Comfortable for sightseeing",
          };
    case "beach":
      if (stormy || rainy)
        return { level: "avoid", reason: "Rain or rough weather at the beach" };
      if (w.temp >= 34)
        return { level: "fair", reason: "Very hot, bring water and shade" };
      return { level: "good", reason: "Dry and bright for the beach" };
    case "waterfall":
      if (stormy || heavy)
        return { level: "avoid", reason: "Heavy rain can flood the falls" };
      if (rainy)
        return { level: "fair", reason: "Slippery trails, go carefully" };
      return { level: "good", reason: "Good conditions for the falls" };
    case "adventure":
      if (stormy || rainy)
        return { level: "avoid", reason: "Rides and trails are risky in rain" };
      return { level: "good", reason: "Dry conditions for outdoor activities" };
    case "mountain":
      if (stormy || heavy)
        return {
          level: "avoid",
          reason: "Lightning, wind or heavy rain on the trail",
        };
      if (rainy)
        return {
          level: "fair",
          reason: "Muddy, slippery trail, hire a guide and start early",
        };
      return { level: "good", reason: "Clear enough for a hike" };
    case "camping":
      if (stormy || heavy)
        return { level: "avoid", reason: "Unsafe to camp in this weather" };
      if (rainy)
        return {
          level: "fair",
          reason: "Wet ground, bring a rain fly and dry clothes",
        };
      return { level: "good", reason: "Good night for camping" };
    default: // nature
      if (stormy)
        return { level: "avoid", reason: "Storm conditions outdoors" };
      if (rainy)
        return { level: "fair", reason: "Rain showers, bring a raincoat" };
      return { level: "good", reason: "Pleasant for a nature visit" };
  }
}

// ---------- Rendering ----------
function pinIcon(level) {
  return L.divIcon({
    className: "",
    html: `<div class="pin ${level}"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

function visibleDestinations() {
  const query = state.searchQuery.trim().toLowerCase();
  return DESTINATIONS.filter((d) => {
    const matchesFilter =
      state.ratings[d.id] &&
      (state.filter === "all" || state.ratings[d.id].level !== "avoid");
    const searchable = `${d.name} ${d.place} ${d.type}`.toLowerCase();
    return matchesFilter && (!query || searchable.includes(query));
  });
}

function renderMarkers() {
  Object.values(markers).forEach((m) => map.removeLayer(m));
  visibleDestinations().forEach((d) => {
    const w = state.weather[d.id];
    const r = state.ratings[d.id];
    const m = L.marker([d.lat, d.lng], {
      icon: pinIcon(r.level),
      title: d.name,
    }).addTo(map);
    m.bindPopup(
      `<strong>${d.name}</strong><br>${describeWeather(w)}<br>${levelText[r.level]}`,
    );
    m.on("click", () => emit("destination:select", { id: d.id }));
    markers[d.id] = m;
  });
}

function cardHTML(d, extra = "") {
  const w = state.weather[d.id];
  const r = state.ratings[d.id];
  return `<button class="card ${r.level}" data-id="${d.id}" type="button">
      <span class="card-name">${d.name}${d.tag ? ` <span class="tag">${d.tag}</span>` : ""}</span>
      <span class="card-temp">${Math.round(w.temp)}°</span>
      <span class="card-meta">${d.place}${extra}</span>
      <span class="card-meta"><span class="fit ${r.level}">${levelText[r.level]}</span>: ${r.reason}</span>
    </button>`;
}

function renderList() {
  const items = visibleDestinations();
  if (!items.length) {
    el.list.innerHTML = state.searchQuery
      ? `<li class="empty">No destinations match your search.</li>`
      : `<li class="empty">No destination suits today's weather. Switch to All to see everything.</li>`;
    return;
  }
  const order = { good: 0, fair: 1, avoid: 2 };
  items.sort(
    (a, b) =>
      order[state.ratings[a.id].level] - order[state.ratings[b.id].level],
  );
  el.list.innerHTML = items.map((d) => `<li>${cardHTML(d)}</li>`).join("");
}

function renderTrip(dest, route) {
  const w = state.weather[dest.id];
  el.tripName.textContent = dest.name;
  el.tripWeather.textContent = `${dest.place}. Now ${describeWeather(w)}. ${state.ratings[dest.id].reason}.`;
  el.eta.textContent = Math.max(1, Math.round(route.minutes));
  el.etaDistance.textContent = `${route.km.toFixed(1)} km from ${state.user.name}`;

  el.directions.innerHTML = "";
  route.steps.forEach((s) => {
    const li = document.createElement("li");
    li.textContent = s;
    el.directions.appendChild(li);
  });

  el.browse.hidden = true;
  el.trip.hidden = false;
  el.trip.scrollIntoView({ block: "start" });
}

// ---------- Routing ----------
function calculateRoute(dest) {
  if (routeControl) map.removeControl(routeControl);

  routeControl = L.Routing.control({
    waypoints: [
      L.latLng(state.user.lat, state.user.lng),
      L.latLng(dest.lat, dest.lng),
    ],
    router: L.Routing.osrmv1({
      serviceUrl: "https://router.project-osrm.org/route/v1",
    }),
    createMarker: () => null,
    addWaypoints: false,
    routeWhileDragging: false,
    show: false,
    fitSelectedRoutes: true,
    lineOptions: { styles: [{ color: "#0e5a68", weight: 6, opacity: 0.85 }] },
  }).addTo(map);

  routeControl.on("routesfound", (e) => {
    const r = e.routes[0];
    emit("route:calculated", {
      id: dest.id,
      minutes: r.summary.totalTime / 60,
      km: r.summary.totalDistance / 1000,
      steps: r.instructions.map((i) => i.text),
    });
  });

  // If the routing service fails, fall back to a straight-line estimate
  routeControl.on("routingerror", () => {
    const km = distanceKm(state.user, dest) * 1.3; // roads are longer than straight lines
    setStatus(
      "Route service unavailable. Showing a rough estimate instead.",
      true,
    );
    emit("route:calculated", {
      id: dest.id,
      minutes: (km / FALLBACK_SPEED_KMH) * 60,
      km,
      steps: [
        "Live directions are unavailable. Head toward the destination marker on the map.",
      ],
    });
  });
}

// ---------- Nearby ----------
function findNearby(dest, count = 3) {
  return DESTINATIONS.filter((d) => d.id !== dest.id && state.weather[d.id])
    .map((d) => ({ d, km: distanceKm(dest, d) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, count);
}

// ---------- Event handlers ----------
on("pageload", () => {
  initMap();
  locateUser();
  loadWeather();
  setInterval(loadWeather, REFRESH_MINUTES * 60 * 1000);
});

on("weather:update", ({ failed }) => {
  DESTINATIONS.forEach((d) => {
    if (state.weather[d.id]) state.ratings[d.id] = rate(d, state.weather[d.id]);
  });
  const time = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (state.demoMode) {
    setStatus(
      "Demo mode: showing sample weather. Add your OpenWeather API key in script.js for live data.",
      true,
    );
  } else if (failed) {
    setStatus(
      `Updated ${time}. Weather is missing for ${failed} place(s).`,
      true,
    );
  } else {
    setStatus(`Live weather updated at ${time}.`);
  }
  emit("recommendation:ready");
});

on("weather:change", ({ changed }) => {
  setStatus(
    `Weather changed at ${changed.map((d) => d.name).join(", ")}. Recommendations updated.`,
  );
});

on("recommendation:ready", () => {
  renderMarkers();
  renderList();
});

on("destination:select", ({ id }) => {
  const dest = byId(id);
  state.selectedId = id;
  setStatus(`Finding the way to ${dest.name}…`);
  calculateRoute(dest);
});

on("route:calculated", (route) => {
  const dest = byId(route.id);
  renderTrip(dest, route);
  if (!el.status.classList.contains("warn"))
    setStatus(`Route to ${dest.name} ready.`);
  emit("nearby:found", { id: dest.id, places: findNearby(dest) });
});

on("nearby:found", ({ places }) => {
  el.nearby.innerHTML = places
    .map(
      ({ d, km }) => `<li>${cardHTML(d, ` · ${km.toFixed(0)} km away`)}</li>`,
    )
    .join("");
});

on("mapstyle:change", ({ name }) => {
  try {
    localStorage.setItem("mindaan-map-style", name);
  } catch (e) {
    /* storage blocked */
  }
  setStatus(`Map style: ${name}.`);
});

// ---------- Map + user location ----------
function initMap() {
  map = L.map("map").setView([7.9, 125.1], 7);

  // Base map styles the user can switch between
  const osm = "&copy; OpenStreetMap contributors";
  const baseLayers = {
    Standard: L.tileLayer(
      "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      { maxZoom: 18, attribution: osm },
    ),
    Terrain: L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {
      maxZoom: 17,
      attribution: `${osm}, SRTM | &copy; OpenTopoMap (CC-BY-SA)`,
    }),
    Satellite: L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 18, attribution: "Tiles &copy; Esri" },
    ),
  };

  // Restore the style the user picked last time
  let saved = null;
  try {
    saved = localStorage.getItem("mindaan-map-style");
  } catch (e) {
    /* storage blocked */
  }
  (baseLayers[saved] || baseLayers["Standard"]).addTo(map);

  L.control.layers(baseLayers, null, { position: "topright" }).addTo(map);

  // Event: the user switched map style
  map.on("baselayerchange", (e) => emit("mapstyle:change", { name: e.name }));

  placeUserMarker();
}

function placeUserMarker() {
  if (userMarker) map.removeLayer(userMarker);
  userMarker = L.marker([state.user.lat, state.user.lng], {
    icon: pinIcon("you"),
    title: "Your start",
  })
    .addTo(map)
    .bindPopup(`Start: ${state.user.name}`);
}

function locateUser() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      state.user = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        name: "your location",
      };
      placeUserMarker();
    },
    () => {
      /* keep the default start if permission is denied */
    },
    { timeout: 8000 },
  );
}

// ---------- User events ----------
el.list.addEventListener("click", (e) => {
  const card = e.target.closest(".card");
  if (card) emit("destination:select", { id: card.dataset.id });
});

el.nearby.addEventListener("click", (e) => {
  const card = e.target.closest(".card");
  if (card) emit("destination:select", { id: card.dataset.id });
});

el.btnClose.addEventListener("click", () => {
  if (routeControl) {
    map.removeControl(routeControl);
    routeControl = null;
  }
  state.selectedId = null;
  el.trip.hidden = true;
  el.browse.hidden = false;
  map.setView([7.9, 125.1], 7);
});

function setFilter(filter) {
  state.filter = filter;
  el.btnRecommended.classList.toggle("active", filter === "recommended");
  el.btnAll.classList.toggle("active", filter === "all");
  emit("recommendation:ready");
}
el.btnRecommended.addEventListener("click", () => setFilter("recommended"));
el.btnAll.addEventListener("click", () => setFilter("all"));
el.search.addEventListener("input", () => {
  state.searchQuery = el.search.value;
  emit("recommendation:ready");
});

// ---------- Start ----------
document.addEventListener("DOMContentLoaded", () => emit("pageload"));