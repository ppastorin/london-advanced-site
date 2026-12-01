const CDN = "https://unpkg.com/leaflet@1.9.4/dist";
let leaflet;

function loadLeaflet() {
  leaflet ??= new Promise((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = `${CDN}/leaflet.css`;
    css.integrity = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=";
    css.crossOrigin = "anonymous";
    const script = document.createElement("script");
    script.src = `${CDN}/leaflet.js`;
    script.integrity = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";
    script.crossOrigin = "anonymous";
    const failed = () => {
      script.remove();
      css.remove();
      leaflet = undefined;
      reject(new Error("Leaflet failed to load"));
    };
    script.addEventListener("error", failed, {once: true});
    css.addEventListener("error", failed, {once: true});
    let loaded = 0;
    const complete = () => {
      if (++loaded === 2) resolve(window.L);
    };
    script.addEventListener("load", complete, {once: true});
    css.addEventListener("load", complete, {once: true});
    document.head.append(css, script);
  });
  return leaflet;
}

export function journeyPins(trip, stops) {
  const legs = [...trip.plan.outward, ...trip.plan.local, ...trip.plan.return];
  const travel = [...new Set(legs.flatMap(([from, to, , , , , , boarding]) => boarding ?? [from, to]))]
    .map(id => ({...stops[id], kind: "stop"}));
  const places = new Map([...trip.visits, ...trip.pois].map(place => [place.point.join(","), place]));
  return [...travel, ...[...places.values()].map(place => ({...place, kind: "place"}))];
}

export function osmLink({point: [lon, lat]}) {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=14/${lat}/${lon}`;
}

export async function drawJourney(container, pins, fallback) {
  const L = await loadLeaflet();
  if (!container.isConnected) return undefined;
  const map = L.map(container, {scrollWheelZoom: false, attributionControl: false});
  L.control.attribution({prefix: false}).addTo(map);
  const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);
  tiles.once("tileerror", fallback);
  const points = pins.map(({name, point: [lon, lat], kind, website}) => {
    const label = document.createElement(website ? "a" : "span");
    label.textContent = name;
    if (website) {
      label.href = website;
      label.target = "_blank";
      label.rel = "noopener noreferrer";
    }
    const marker = L.marker([lat, lon], {
      title: name,
      alt: name,
      icon: L.divIcon({className: `dt-pin dt-pin--${kind}`, iconSize: [20, 20]})
    }).addTo(map);
    marker.bindPopup(label);
    marker.getElement()?.setAttribute("aria-label", name);
    return [lat, lon];
  });
  map.fitBounds(points, {padding: [30, 30], maxZoom: 13});
  return map;
}
