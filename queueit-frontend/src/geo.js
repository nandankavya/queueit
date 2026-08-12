import { useEffect, useState } from 'react';

// Haversine formula — straight-line distance between two lat/lng points in km
export function distanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Rough "how long to get there" — no live traffic/routing API wired up, so this is
// a straight-line estimate at an average city travel speed, clearly labeled as such.
const AVG_CITY_SPEED_KMH = 22;
export function approxTravelMinutes(km) {
  return Math.max(1, Math.round((km / AVG_CITY_SPEED_KMH) * 60));
}

export function useBrowserLocation() {
  const [state, setState] = useState({ coords: null, status: 'idle', error: null });

  useEffect(() => {
    if (!navigator.geolocation) {
      setState({ coords: null, status: 'unsupported', error: 'Geolocation not supported' });
      return;
    }
    setState((s) => ({ ...s, status: 'requesting' }));
    navigator.geolocation.getCurrentPosition(
      (pos) => setState({ coords: { lat: pos.coords.latitude, lng: pos.coords.longitude }, status: 'granted', error: null }),
      (err) => setState({ coords: null, status: 'denied', error: err.message }),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60 * 1000 }
    );
  }, []);

  return state;
}
