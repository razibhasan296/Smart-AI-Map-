/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, useCallback } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents, Polyline, Polygon, Tooltip } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocationData } from '../services/types';

// Fix for default marker icons in Leaflet with Webpack/Vite
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
    iconUrl: icon,
    shadowUrl: iconShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

interface MapProps {
  locations: LocationData[];
  center?: [number, number];
  zoom?: number;
  onMarkerClick?: (location: LocationData) => void;
  isMeasuring?: boolean;
}

// Component to handle map view updates
function ChangeView({ center, zoom }: { center: [number, number], zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom);
  }, [center, zoom, map]);
  return null;
}

// Measurement Tool Component
function MeasurementTool({ active }: { active: boolean }) {
  const [points, setPoints] = useState<L.LatLng[]>([]);
  const [tempPoint, setTempPoint] = useState<L.LatLng | null>(null);

  const map = useMapEvents({
    click(e) {
      if (!active) return;
      setPoints(prev => [...prev, e.latlng]);
    },
    mousemove(e) {
      if (!active || points.length === 0) return;
      setTempPoint(e.latlng);
    },
    contextmenu() {
      if (!active) return;
      setPoints([]);
      setTempPoint(null);
    }
  });

  useEffect(() => {
    if (!active) {
      setPoints([]);
      setTempPoint(null);
    }
  }, [active]);

  if (!active || points.length === 0) return null;

  const calculateDistance = (pts: L.LatLng[]) => {
    let distance = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      distance += pts[i].distanceTo(pts[i + 1]);
    }
    return distance;
  };

  const calculateArea = (pts: L.LatLng[]) => {
    if (pts.length < 3) return 0;
    // Simple planar area calculation (approximate for small areas)
    // For more accuracy, a spherical area formula would be needed
    let area = 0;
    const factor = Math.PI / 180;
    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % pts.length];
      area += (p2.lng - p1.lng) * factor * (2 + Math.sin(p1.lat * factor) + Math.sin(p2.lat * factor));
    }
    area = Math.abs(area * 6378137 * 6378137 / 2);
    return area;
  };

  const totalDistance = calculateDistance(points);
  const area = calculateArea(points);

  const linePoints = tempPoint ? [...points, tempPoint] : points;

  return (
    <>
      <Polyline positions={linePoints} color="#3b82f6" weight={3} dashArray="5, 10" />
      {points.length >= 3 && (
        <Polygon positions={points} color="#3b82f6" fillColor="#3b82f6" fillOpacity={0.2} />
      )}
      {points.map((p, i) => (
        <Marker key={i} position={p} icon={L.divIcon({
          className: 'bg-blue-500 w-3 h-3 rounded-full border-2 border-white shadow-lg',
          iconSize: [12, 12]
        })} />
      ))}
      {tempPoint && (
        <Tooltip position={tempPoint} permanent direction="top" offset={[0, -10]} className="bg-black/80 text-white border-none rounded-lg px-2 py-1 text-[10px] font-bold">
          <div>
            <div>Dist: {(totalDistance + points[points.length - 1].distanceTo(tempPoint)).toFixed(2)}m</div>
            {points.length >= 2 && <div>Area: {calculateArea([...points, tempPoint]).toFixed(2)}m²</div>}
          </div>
        </Tooltip>
      )}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[1000] bg-black/80 backdrop-blur-md border border-white/10 rounded-xl p-3 text-xs shadow-2xl pointer-events-none">
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-4">
            <span className="text-white/50 uppercase tracking-widest font-bold text-[9px]">Total Distance</span>
            <span className="font-mono text-blue-400">{(totalDistance / 1000).toFixed(3)} km</span>
          </div>
          {points.length >= 3 && (
            <div className="flex items-center justify-between gap-4">
              <span className="text-white/50 uppercase tracking-widest font-bold text-[9px]">Total Area</span>
              <span className="font-mono text-purple-400">{(area / 1000000).toFixed(4)} km²</span>
            </div>
          )}
          <div className="text-[9px] text-white/30 mt-1 italic">Left-click to add point • Right-click to reset</div>
        </div>
      </div>
    </>
  );
}

export const Map: React.FC<MapProps> = ({ 
  locations, 
  center = [20, 0], 
  zoom = 2,
  onMarkerClick,
  isMeasuring = false
}) => {
  return (
    <div className="w-full h-full rounded-2xl overflow-hidden border border-white/10 shadow-2xl relative z-0">
      <MapContainer 
        center={center} 
        zoom={zoom} 
        scrollWheelZoom={true}
        className="w-full h-full"
      >
        <ChangeView center={center} zoom={zoom} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MeasurementTool active={isMeasuring} />
        {locations.map((location) => (
          <Marker 
            key={location.id} 
            position={[location.lat, location.lng]}
            eventHandlers={{
              click: () => onMarkerClick?.(location),
            }}
          >
            <Popup className="custom-popup">
              <div className="p-1">
                <h3 className="font-bold text-sm text-gray-900">{location.name}</h3>
                <p className="text-xs text-gray-600 mt-1">{location.address}</p>
                {location.description && (
                  <p className="text-xs text-gray-500 mt-2 italic">{location.description}</p>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
};
