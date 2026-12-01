/* MinDaan: search any place or barangay, like Google Maps.

   Works on its own. script.js is not changed. Load it AFTER script.js.

   What the user sees:
   1. They type a place, barangay or landmark in the search bar.
   2. A suggestion list drops down under the search bar.
   3. They tap a suggestion (or press Enter for the top one). The map flies to
      the place and drops a red pin with a popup: name, area, live weather,
      and how suitable the weather is.
   4. "Get directions" in the popup adds the place to MinDaan and draws the
      route with minutes to arrive, like every other destination.

   Search data: Photon (OpenStreetMap), with Nominatim as a backup.
   Both are free and need no API key.
*/
(function () {
  // ---------- Configuration ----------
  const PHOTON_URL = "https://photon.komoot.io/api/";
  const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
  // Mindanao and its islands
  const BBOX = { minLon: 119.0, minLat: 4.5, maxLon: 127.0, maxLat: 10.8 };
  const MIN_CHARS = 3;
  const TYPE_DELAY_MS = 450; // wait for the user to pause typing

  let searchMarker = null;
  let suggestBox = null;
  let suggestions = [];
  let timer = null;
  let requestId = 0;

  // ---------- Helpers ----------
  function make(tag, text, styles) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (styles) Object.assign(node.style, styles);
    return node;
  }

  // Pick the closest of MinDaan's weather-rating types for a found place
  function guessType(key, value) {
    const k = `${key || ""}:${value || ""}`;
    if (/beach/.test(k)) return "beach";
    if (/waterfall/.test(k)) return "waterfall";
    if (/peak|volcano|mountain/.test(k)) return "mountain";
    if (/camp_site|caravan_site/.test(k)) return "camping";
    if (/resort|swimming|water_park|hotel|guest_house/.test(k)) return "resort";
    if (
      /place_of_worship|museum|monument|memorial|historic|castle|ruins|attraction/.test(
        k,
      )
    )
      return "culture";
    if (/theme_park|zoo|climbing|adventure/.test(k)) return "adventure";
    return "nature"; // towns, barangays and everything else
  }

  const searchIcon = () =>
    L.divIcon({
      className: "",
      html: '<div style="width:22px;height:22px;background:#d9363e;border:3px solid #fff;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 1px 5px rgba(0,0,0,.55)"></div>',
      iconSize: [22, 22],
      iconAnchor: [11, 22],
      popupAnchor: [0, -22],
    });

  // ---------- Finding places ----------
  async function searchPhoton(q) {
    const url =
      `${PHOTON_URL}?q=${encodeURIComponent(q)}&limit=7&lang=en` +
      `&lat=7.9&lon=125.1` +
      `&bbox=${BBOX.minLon},${BBOX.minLat},${BBOX.maxLon},${BBOX.maxLat}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Photon error ${res.status}`);
    const data = await res.json();
    const seen = new Set();
    return (data.features || [])
      .filter((f) => f.properties && f.geometry)
      .filter(
        (f) => !f.properties.countrycode || f.properties.countrycode === "PH",
      )
      .map((f) => {
        const p = f.properties;
        const [lng, lat] = f.geometry.coordinates;
        const name = p.name || p.street || q;
        const place =
          [p.district || p.locality, p.city, p.county, p.state]
            .filter((x, i, a) => x && x !== name && a.indexOf(x) === i)
            .join(", ") || "Mindanao";
        const value = p.osm_value || p.type || "place";
        return {
          id: `osm-${p.osm_type || ""}${p.osm_id || `${lat},${lng}`}`,
          name,
          place,
          kind: String(value).replace(/_/g, " "),
          type: guessType(p.osm_key, value),
          lat,
          lng,
          // Photon extent: [west, north, east, south]
          bounds: p.extent
            ? [
                [p.extent[3], p.extent[0]],
                [p.extent[1], p.extent[2]],
              ]
            : null,
        };
      })
      .filter((r) => {
        const key = `${r.name}|${r.place}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }

  // Backup if Photon is down
  async function searchNominatim(q) {
    const url =
      `${NOMINATIM_URL}?format=jsonv2&limit=7&countrycodes=ph&bounded=1` +
      `&viewbox=${BBOX.minLon},${BBOX.maxLat},${BBOX.maxLon},${BBOX.minLat}` +
      `&accept-language=en&q=${encodeURIComponent(q)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Nominatim error ${res.status}`);
    const data = await res.json();
    return data.map((r) => {
      const parts = String(r.display_name)
        .split(",")
        .map((s) => s.trim());
      const bb = (r.boundingbox || []).map(parseFloat); // south, north, west, east
      return {
        id: `osm-${r.osm_type}${r.osm_id}`,
        name: r.name || parts[0],
        place: parts.slice(1, 4).join(", ") || "Mindanao",
        kind: String(r.type || "place").replace(/_/g, " "),
        type: guessType(r.category || r.class, r.type),
        lat: parseFloat(r.lat),
        lng: parseFloat(r.lon),
        bounds:
          bb.length === 4 && !bb.some(Number.isNaN)
            ? [
                [bb[0], bb[2]],
                [bb[1], bb[3]],
              ]
            : null,
      };
    });
  }

  async function runSearch(q) {
    const id = ++requestId;
    showMessage("Searching the map…");
    let results;
    try {
      results = await searchPhoton(q);
    } catch (err) {
      console.warn("Photon search failed, trying Nominatim:", err);
      try {
        results = await searchNominatim(q);
      } catch (err2) {
        console.error("Map search failed:", err2);
        if (id === requestId)
          showMessage(
            "Map search is not available right now. Check your internet connection.",
          );
        return [];
      }
    }
    if (id !== requestId) return []; // a newer search replaced this one
    suggestions = results;
    renderSuggestions(q);
    return results;
  }

  // ---------- Suggestion dropdown ----------
  function ensureBox() {
    if (suggestBox) return suggestBox;
    suggestBox = make("div", "", {
      position: "fixed",
      zIndex: "10000",
      background: "#fff",
      color: "#1d2b2e",
      border: "1px solid #c9d3d6",
      borderRadius: "10px",
      boxShadow: "0 8px 24px rgba(0,0,0,.25)",
      maxHeight: "50vh",
      overflowY: "auto",
      display: "none",
      fontSize: "14px",
    });
    suggestBox.setAttribute("role", "listbox");
    document.body.appendChild(suggestBox);
    return suggestBox;
  }

  function placeBox() {
    const box = ensureBox();
    const rect = el.search.getBoundingClientRect();
    box.style.left = `${rect.left}px`;
    box.style.top = `${rect.bottom + 4}px`;
    box.style.width = `${rect.width}px`;
    box.style.display = "block";
  }

  function hideSuggest() {
    if (suggestBox) suggestBox.style.display = "none";
  }

  function showMessage(text) {
    const box = ensureBox();
    box.replaceChildren(
      make("div", text, { padding: "10px 12px", opacity: ".75" }),
    );
    placeBox();
  }

  function renderSuggestions(q) {
    const box = ensureBox();
    if (!suggestions.length) {
      showMessage(
        `No places found for “${q}”. Try the town or province name too.`,
      );
      return;
    }
    box.replaceChildren(
      ...suggestions.map((r) => {
        const row = make("button", "", {
          display: "block",
          width: "100%",
          textAlign: "left",
          padding: "9px 12px",
          border: "0",
          borderBottom: "1px solid #eef2f3",
          background: "transparent",
          color: "inherit",
          cursor: "pointer",
          font: "inherit",
        });
        row.type = "button";
        row.setAttribute("role", "option");
        row.append(
          make("strong", r.name),
          make("span", `  ${r.kind}`, { opacity: ".6", fontSize: "12px" }),
          make("div", r.place, { opacity: ".75", fontSize: "12px" }),
        );
        row.addEventListener(
          "mouseenter",
          () => (row.style.background = "#eef6f7"),
        );
        row.addEventListener(
          "mouseleave",
          () => (row.style.background = "transparent"),
        );
        row.addEventListener("click", () => choose(r));
        return row;
      }),
    );
    placeBox();
  }

  // ---------- Marking the place on the map ----------
  function choose(r) {
    hideSuggest();
    if (typeof map === "undefined" || !map) {
      console.error("MinDaan search: the map is not ready yet.");
      return;
    }
    if (searchMarker) map.removeLayer(searchMarker);

    const popup = make("div");
    const weatherLine = make("div", "Checking the weather…", {
      marginTop: "4px",
    });
    popup.append(make("strong", r.name), make("div", r.place), weatherLine);

    searchMarker = L.marker([r.lat, r.lng], {
      icon: searchIcon(),
      title: r.name,
    })
      .addTo(map)
      .bindPopup(popup, { minWidth: 180 });

    if (r.bounds) map.fitBounds(r.bounds, { maxZoom: 15, padding: [40, 40] });
    else map.setView([r.lat, r.lng], 15);
    searchMarker.openPopup();
    setStatus(`Showing ${r.name} on the map.`);

    // Weather is filled in after the pin is already on the map
    fetchWeatherFor({ lat: r.lat, lng: r.lng })
      .then((w) => {
        const rating = rate({ type: r.type }, w);
        weatherLine.textContent = `${describeWeather(w)}. ${levelText[rating.level]}: ${rating.reason}.`;
        const btn = make("button", "Get directions", {
          marginTop: "8px",
          padding: "7px 12px",
          border: "0",
          borderRadius: "6px",
          background: "#0e5a68",
          color: "#fff",
          cursor: "pointer",
          font: "inherit",
        });
        btn.type = "button";
        btn.addEventListener("click", () => addAndRoute(r, w));
        popup.append(btn);
        if (searchMarker) searchMarker.getPopup().update();
      })
      .catch((err) => {
        console.error("Weather failed for searched place:", err);
        weatherLine.textContent =
          "Weather is not available for this place right now.";
        if (searchMarker) searchMarker.getPopup().update();
      });
  }

  // Add the searched place to MinDaan, then use the normal route flow
  function addAndRoute(r, w) {
    let dest = DESTINATIONS.find(
      (d) => d.id === r.id || distanceKm(d, r) < 0.3,
    );
    if (!dest) {
      dest = {
        id: r.id,
        name: r.name,
        place: r.place,
        type: r.type,
        tag: "From map search",
        lat: r.lat,
        lng: r.lng,
      };
      DESTINATIONS.push(dest); // joins the 10-minute weather refresh too
    }
    state.weather[dest.id] = w;
    state.ratings[dest.id] = rate(dest, w);
    if (searchMarker) {
      map.removeLayer(searchMarker);
      searchMarker = null;
    }
    emit("recommendation:ready"); // the rated pin appears
    emit("destination:select", { id: dest.id });
  }

  // ---------- Search bar events ----------
  function init() {
    if (typeof el === "undefined" || !el.search) {
      console.error("MinDaan search: load search.js AFTER script.js.");
      return;
    }

    el.search.addEventListener("input", () => {
      clearTimeout(timer);
      const q = el.search.value.trim();
      if (q.length < MIN_CHARS) {
        requestId++;
        hideSuggest();
        return;
      }
      timer = setTimeout(() => runSearch(q), TYPE_DELAY_MS);
    });

    // Enter picks the top suggestion, like Google Maps
    el.search.addEventListener("keydown", async (e) => {
      if (e.key === "Escape") return hideSuggest();
      if (e.key !== "Enter") return;
      e.preventDefault();
      clearTimeout(timer);
      const q = el.search.value.trim();
      if (q.length < MIN_CHARS) return;
      const results = await runSearch(q);
      if (results.length) choose(results[0]);
    });

    el.search.addEventListener("focus", () => {
      if (suggestions.length && el.search.value.trim().length >= MIN_CHARS)
        renderSuggestions(el.search.value.trim());
    });

    document.addEventListener("click", (e) => {
      if (
        suggestBox &&
        !suggestBox.contains(e.target) &&
        e.target !== el.search
      )
        hideSuggest();
    });
    window.addEventListener("resize", hideSuggest);
    console.log("MinDaan search ready.");
  }

  // Run once the page and script.js are ready
  if (document.readsyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();
})();
