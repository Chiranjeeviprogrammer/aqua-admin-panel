"use client";

import React, { useMemo } from "react";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import "leaflet/dist/leaflet.css";

interface OrderLocationMapProps {
  lat: number;
  lng: number;
  label?: string;
  addressText: string;
}

/**
 * Interactive OpenStreetMap view for an order's delivery coordinates.
 * Uses a custom divIcon so marker rendering never depends on static asset paths.
 */
export function OrderLocationMap({
  lat,
  lng,
  label,
  addressText,
}: OrderLocationMapProps) {
  const pinIcon = useMemo(
    () =>
      L.divIcon({
        className: "aqua-map-pin",
        html: `<div style="width:24px;height:24px;border-radius:9999px;background:#0288D1;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(2,136,209,0.5);"></div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      }),
    []
  );

  return (
    <div className="h-48 w-full overflow-hidden rounded-xl border border-border">
      <MapContainer
        center={[lat, lng]}
        zoom={14}
        scrollWheelZoom={false}
        className="h-full w-full z-0"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Marker position={[lat, lng]} icon={pinIcon}>
          <Popup>
            <div className="text-xs">
              {label && <p className="font-semibold">{label}</p>}
              <p>{addressText}</p>
            </div>
          </Popup>
        </Marker>
      </MapContainer>
    </div>
  );
}
