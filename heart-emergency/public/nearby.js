/* Nearby hospitals: uses the device location (or a typed area) and OpenStreetMap data. Needs internet. */
(function () {
  const $ = (s) => document.querySelector(s);
  const RADIUS_M = 8000;

  function setStatus(msg) {
    $("#nearStatus").textContent = msg;
  }

  function distKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  function render(items, label) {
    const list = $("#hospList");
    list.innerHTML = "";
    if (!items.length) {
      const li = document.createElement("li");
      li.className = "muted";
      li.textContent = "No hospitals found within 8 km of " + label + ". Try Google Maps below.";
      list.appendChild(li);
      return;
    }
    items.forEach((h) => {
      const li = document.createElement("li");
      li.className = "med-item";
      const info = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = h.name + (h.emergency ? " · 24h emergency" : "");
      const small = document.createElement("div");
      small.className = "small";
      small.textContent = h.dist.toFixed(1) + " km away" + (h.phone ? " · " + h.phone : "");
      info.append(name, small);

      const actions = document.createElement("div");
      actions.className = "row";
      const dir = document.createElement("a");
      dir.className = "btn small-btn";
      dir.target = "_blank";
      dir.rel = "noopener";
      dir.href = "https://www.google.com/maps/dir/?api=1&destination=" + h.lat + "," + h.lon;
      dir.textContent = "Directions";
      actions.appendChild(dir);
      if (h.phone) {
        const call = document.createElement("a");
        call.className = "btn small-btn primary";
        call.href = "tel:" + h.phone.replace(/\s+/g, "");
        call.textContent = "Call";
        actions.appendChild(call);
      }
      li.append(info, actions);
      list.appendChild(li);
    });
  }

  async function findAt(lat, lon, label) {
    setStatus("Searching hospitals near " + label + "...");
    const q =
      `[out:json][timeout:25];(` +
      `node["amenity"="hospital"](around:${RADIUS_M},${lat},${lon});` +
      `way["amenity"="hospital"](around:${RADIUS_M},${lat},${lon});` +
      `);out center 25;`;
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "data=" + encodeURIComponent(q),
    });
    if (!res.ok) throw new Error("the map service is busy (" + res.status + ")");
    const data = await res.json();
    const items = (data.elements || [])
      .map((el) => {
        const plat = el.lat != null ? el.lat : el.center && el.center.lat;
        const plon = el.lon != null ? el.lon : el.center && el.center.lon;
        const t = el.tags || {};
        return {
          name: t.name || t["name:en"] || "Hospital (name not listed)",
          lat: plat,
          lon: plon,
          phone: t.phone || t["contact:phone"] || "",
          emergency: t.emergency === "yes",
          dist: distKm(lat, lon, plat, plon),
        };
      })
      .filter((h) => typeof h.lat === "number" && typeof h.lon === "number")
      .sort((a, b) => a.dist - b.dist);
    render(items, label);
    setStatus(items.length ? "Found " + items.length + " hospital(s) near " + label + ". Closest first." : "");
  }

  function fail(err) {
    setStatus("Could not search hospitals: " + err.message + ". Check your internet and try again, or use Google Maps.");
  }

  $("#useLoc").addEventListener("click", () => {
    if (!navigator.geolocation) {
      setStatus("Location is not available on this device. Type your area below.");
      return;
    }
    setStatus("Getting your location. Allow the permission prompt if it appears...");
    navigator.geolocation.getCurrentPosition(
      (p) => findAt(p.coords.latitude, p.coords.longitude, "your location").catch(fail),
      (err) =>
        setStatus(
          err.code === 1
            ? "Location permission was denied. Type your area below instead."
            : "Could not get your location. Type your area below instead."
        ),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  });

  $("#areaForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = $("#areaInput").value.trim();
    if (!q) return;
    setStatus("Finding " + q + "...");
    try {
      const res = await fetch(
        "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + encodeURIComponent(q),
        { headers: { "Accept-Language": "en" } }
      );
      if (!res.ok) throw new Error("place search failed (" + res.status + ")");
      const hits = await res.json();
      if (!hits.length) {
        setStatus("Could not find that place. Try a nearby town or city.");
        return;
      }
      await findAt(parseFloat(hits[0].lat), parseFloat(hits[0].lon), q);
    } catch (err) {
      fail(err);
    }
  });
})();
