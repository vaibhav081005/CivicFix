import { useState } from 'react'
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { Crosshair, MapPin } from 'lucide-react'
import { DEFAULT_MAP_CENTER } from '../utils/constants'

const pinIcon = L.divIcon({
  className: 'custom-pin',
  html: `<div style="width:24px;height:24px;border-radius:9999px;background:#0F766E;border:3px solid #fff;box-shadow:0 2px 6px rgba(16,24,40,.35);"></div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
})

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)))
    },
  })
  return null
}

function Recenter({ center }: { center: [number, number] | null }) {
  const map = useMap()
  if (center) {
    map.setView(center, Math.max(map.getZoom(), 14))
  }
  return null
}

export function LocationPicker({
  latitude,
  longitude,
  onChange,
}: {
  latitude: number | null
  longitude: number | null
  onChange: (lat: number | null, lng: number | null) => void
}) {
  const [geoMsg, setGeoMsg] = useState<string | null>(null)
  const [flyTo, setFlyTo] = useState<[number, number] | null>(null)

  const handleUseMyLocation = () => {
    setGeoMsg(null)
    if (!navigator.geolocation) {
      setGeoMsg('Geolocation is not supported by this browser. Click on the map instead.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6))
        const lng = Number(pos.coords.longitude.toFixed(6))
        onChange(lat, lng)
        setFlyTo([lat, lng])
      },
      () => {
        setGeoMsg('Location permission denied. You can click on the map to pick a location manually.')
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
          <MapPin className="w-3.5 h-3.5 text-[#0F766E]" />
          {latitude !== null && longitude !== null ? (
            <span className="font-mono text-[#101828]">
              {latitude.toFixed(5)}, {longitude.toFixed(5)}
            </span>
          ) : (
            <span>Click the map or use your location (optional)</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={handleUseMyLocation} className="btn-secondary text-xs py-1.5 px-2.5">
            <Crosshair className="w-3.5 h-3.5" />
            Use My Location
          </button>
          {latitude !== null && (
            <button
              type="button"
              onClick={() => onChange(null, null)}
              className="text-xs text-[#64748B] hover:text-[#DC2626]"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {geoMsg && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">{geoMsg}</p>}

      <div className="h-64 w-full rounded-lg overflow-hidden border border-[#E2E8F0]">
        <MapContainer
          center={latitude !== null && longitude !== null ? [latitude, longitude] : DEFAULT_MAP_CENTER}
          zoom={12}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickHandler onPick={(lat, lng) => onChange(lat, lng)} />
          <Recenter center={flyTo} />
          {latitude !== null && longitude !== null && (
            <Marker position={[latitude, longitude]} icon={pinIcon} />
          )}
        </MapContainer>
      </div>
    </div>
  )
}
