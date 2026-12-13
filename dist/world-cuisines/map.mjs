const london = [51.513, -0.126];

export function createRestaurantMap(element, status, fitButton, selectRestaurant, copy) {
  const leaflet = window.L;
  const map = leaflet.map(element, { scrollWheelZoom: false, minZoom: 9, maxZoom: 19 })
    .setView(london, 10);
  map.attributionControl.setPrefix(false);
  const tiles = leaflet.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    referrerPolicy: "strict-origin-when-cross-origin",
  });
  const markerIcon = leaflet.divIcon({ className: "wc-pin", iconSize: [34, 34], html: '<span aria-hidden="true"></span>' });
  const pins = leaflet.markerClusterGroup({
    showCoverageOnHover: false, animate: false, maxClusterRadius: 40,
    iconCreateFunction(cluster) {
      const count = cluster.getChildCount();
      return leaflet.divIcon({
        className: "wc-cluster", iconSize: [38, 38],
        html: `<span aria-label="${copy.results(count)}">${count}</span>`,
      });
    },
  });
  let lastMatch;
  let tilesAvailable = true;

  function showStatus() {
    status.textContent = pins.getLayers().length === 0
      ? copy.noResults : tilesAvailable ? "" : copy.tilesUnavailable;
    status.hidden = !status.textContent;
  }
  tiles.on("tileerror", () => {
    tilesAvailable = false;
    showStatus();
  });
  tiles.on("tileload", () => {
    if (!tilesAvailable) {
      tilesAvailable = true;
      showStatus();
    }
  });
  tiles.addTo(map);
  pins.addTo(map);

  function fitPins() {
    const bounds = pins.getBounds();
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15, animate: false });
  }
  fitButton.addEventListener("click", fitPins);

  return {
    setRestaurants(restaurants) {
      const matches = restaurants.map(restaurant => restaurant.id).sort().join(",");
      if (matches === lastMatch) return;
      lastMatch = matches;
      pins.clearLayers();
      const markers = restaurants.map(restaurant => {
        const label = copy.mapLabel(restaurant.name);
        const marker = leaflet.marker(restaurant.coordinates, { icon: markerIcon, title: label });
        marker.on("click", () => selectRestaurant(restaurant));
        marker.on("add", () => {
          const pin = marker.getElement();
          pin.setAttribute("aria-label", label);
          pin.onkeydown = event => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              event.stopPropagation();
              selectRestaurant(restaurant);
            }
          };
        });
        return marker;
      });
      pins.addLayers(markers);
      fitButton.disabled = markers.length === 0;
      showStatus();
      fitPins();
    },
  };
}
