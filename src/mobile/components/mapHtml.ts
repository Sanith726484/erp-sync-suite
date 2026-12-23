import { GpsLog, Visit, NearbyDealersResult } from '../../api';

// Leaflet page shared by MobileMap (WebView on iOS/Android) and MobileMap.web (iframe).
// It exposes window.drawRoute(routePayload) and window.updateProximity(proximityPayload).
export const MAP_HTML = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
      <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
      <style>
        * { box-sizing: border-box; }
        html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #05080e; }
        .leaflet-control-attribution { font-size: 8px; }
      </style>
    </head>
    <body>
      <div id="map"></div>
      <script>
        var map = null;
        var pathLayer = null;
        var markersLayer = null;
        var proximityLayer = null;
        var proximityFitted = false;

        function initMap() {
          map = L.map('map', { zoomControl: false }).setView([17.3850, 78.4867], 12);
          L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19
          }).addTo(map);
          pathLayer = L.featureGroup().addTo(map);
          markersLayer = L.featureGroup().addTo(map);
          proximityLayer = L.featureGroup().addTo(map);
        }

        function escapeHtml(s) {
          return String(s == null ? '' : s).replace(/[&<>"']/g, function(ch) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
          });
        }

        // Redrawn on every GPS update; kept apart from drawRoute so moving doesn't re-zoom the route.
        window.updateProximity = function(data) {
          if (!map) initMap();
          proximityLayer.clearLayers();

          (data.zones || []).forEach(function(z) {
            L.circle([z.latitude, z.longitude], {
              radius: z.radiusKm * 1000,
              color: '#a855f7',
              weight: 2,
              dashArray: '6 6',
              fillOpacity: 0.04
            }).bindTooltip('Zone: ' + escapeHtml(z.territoryName)).addTo(proximityLayer);
          });

          if (!data.position) return;
          var me = [data.position.latitude, data.position.longitude];

          var searchCircle = L.circle(me, {
            radius: data.radiusKm * 1000,
            color: '#10b981',
            weight: 1.5,
            fillColor: '#10b981',
            fillOpacity: 0.08
          }).addTo(proximityLayer);

          (data.dealers || []).forEach(function(d, index) {
            var icon = L.divIcon({
              html: '<div style="background: #3b82f6; width: 24px; height: 24px; border-radius: 50%; border: 2px solid #ffffff; display: flex; align-items: center; justify-content: center; color: #ffffff; font-weight: 800; font-size: 11px; box-shadow: 0 2px 5px rgba(0,0,0,0.3)">' + (index + 1) + '</div>',
              className: '',
              iconSize: [24, 24],
              iconAnchor: [12, 12]
            });
            L.marker([d.latitude, d.longitude], { icon: icon })
              .bindPopup('<b>' + escapeHtml(d.name) + '</b><br/>Dealer · ' + d.distanceKm.toFixed(1) + ' km away<br/>' + escapeHtml(d.territory))
              .addTo(proximityLayer);
          });

          L.circleMarker(me, {
            radius: 7,
            color: '#ffffff',
            weight: 2,
            fillColor: '#10b981',
            fillOpacity: 1
          }).bindTooltip('You').addTo(proximityLayer);

          // Follow the salesperson: re-fit whenever their radius circle is no longer fully on screen.
          if (!proximityFitted || !map.getBounds().contains(searchCircle.getBounds())) {
            proximityFitted = true;
            map.fitBounds(searchCircle.getBounds(), { padding: [20, 20] });
          }
        };

        window.drawRoute = function(data) {
          if (!map) initMap();
          pathLayer.clearLayers();
          markersLayer.clearLayers();

          var points = [];
          
          // Draw Polyline path
          if (data.coords && data.coords.length > 0) {
            var latlngs = data.coords.map(function(c) {
              points.push([c.latitude, c.longitude]);
              return [c.latitude, c.longitude];
            });

            if (latlngs.length > 1) {
              L.polyline(latlngs, {
                color: '#10b981',
                weight: 5,
                opacity: 0.85
              }).addTo(pathLayer);
            }
          }

          // Add Visit Markers
          if (data.visits && data.visits.length > 0) {
            data.visits.forEach(function(v, index) {
              if (v.latitude && v.longitude) {
                points.push([v.latitude, v.longitude]);
                
                var customIcon = L.divIcon({
                  html: '<div style="background: ' + (v.status === 'Checked Out' ? '#6366f1' : '#facc15') + '; width: 24px; height: 24px; border-radius: 50%; border: 2px solid #ffffff; display: flex; align-items: center; justify-content: center; color: #ffffff; font-weight: 800; font-size: 11px; box-shadow: 0 2px 5px rgba(0,0,0,0.3)">' + (index + 1) + '</div>',
                  className: '',
                  iconSize: [24, 24],
                  iconAnchor: [12, 12]
                });

                L.marker([v.latitude, v.longitude], { icon: customIcon })
                  .bindPopup('<b>' + v.customer + '</b><br/>' + v.time + ' (' + v.status + ')')
                  .addTo(markersLayer);
              }
            });
          }

          // Fit bounds
          if (points.length > 0) {
            map.fitBounds(points, { padding: [30, 30] });
          } else {
            map.setView([17.3850, 78.4867], 12);
          }
        };

        initMap();
      </script>
    </body>
    </html>
  `;

export const routePayload = (logs: GpsLog[], visits: Visit[]) => ({
  coords: logs.map(l => ({ latitude: l.latitude, longitude: l.longitude })),
  visits: visits.map(v => ({ customer: v.customer, status: v.status, time: v.time, latitude: v.latitude, longitude: v.longitude })),
});

export const proximityPayload = (
  position: { latitude: number; longitude: number } | null,
  proximity: NearbyDealersResult | null
) => ({
  position,
  radiusKm: proximity?.radiusKm ?? 5,
  zones: proximity?.zones ?? [],
  dealers: (proximity?.dealers ?? []).map(d => ({
    name: d.name,
    territory: d.territory,
    latitude: d.latitude,
    longitude: d.longitude,
    distanceKm: d.distanceKm,
  })),
});
