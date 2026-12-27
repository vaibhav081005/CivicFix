import { useEffect } from 'react'
import { MapContainer, CircleMarker, Popup, TileLayer, useMap } from 'react-leaflet'
import { Link } from 'react-router-dom'
import type { Incident, Severity } from '../types'
import { CATEGORY_LABEL, DEFAULT_MAP_CENTER, SEVERITY_COLOR, STATUS_LABEL } from '../utils/constants'
import { SeverityBadge } from './Badges'

function FitBounds({ incidents }: { incidents: Incident[] }) {
  const map = useMap()
  useEffect(() => {
    const pts = incidents
      .filter((i) => i.latitude !== null && i.longitude !== null)
      .map((i) => [i.latitude!, i.longitude!] as [number, number])
    if (pts.length === 1) {
      map.setView(pts[0], 14)
    } else if (pts.length > 1) {
      map.fitBounds(pts, { padding: [36, 36], maxZoom: 15 })
    }
  }, [incidents, map])
  return null
}

export function IncidentMap({
  incidents,
  height = 'h-[460px]',
  linkPrefix = '/admin/incidents',
}: {
  incidents: Incident[]
  height?: string
  linkPrefix?: string
}) {
  const withCoords = incidents.filter((i) => i.latitude !== null && i.longitude !== null)

  if (withCoords.length === 0) {
    return (
      <div className={`${height} card flex flex-col items-center justify-center p-6 text-center`}>
        <p className="text-sm font-medium text-[#101828]">No mapped incidents</p>
        <p className="text-xs text-[#64748B] mt-1 max-w-sm">
          None of the matching complaints include latitude/longitude coordinates. Complaints without
          coordinates are listed separately rather than placed at an invented location.
        </p>
      </div>
    )
  }

  return (
    <div className={`${height} w-full rounded-xl overflow-hidden border border-[#E2E8F0] relative`}>
      <MapContainer center={DEFAULT_MAP_CENTER} zoom={12} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds incidents={withCoords} />
        {withCoords.map((inc) => {
          const color = inc.severity ? SEVERITY_COLOR[inc.severity as Severity] : '#172554'
          return (
            <CircleMarker
              key={inc.id}
              center={[inc.latitude!, inc.longitude!]}
              radius={inc.severity === 'critical' ? 10 : inc.severity === 'high' ? 8.5 : 7}
              pathOptions={{
                color: '#FFFFFF',
                weight: 2,
                fillColor: color,
                fillOpacity: 0.9,
              }}
            >
              <Popup>
                <div className="min-w-[200px] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#64748B]">
                      {CATEGORY_LABEL[inc.category] || inc.category}
                    </span>
                    <SeverityBadge severity={inc.severity} />
                  </div>
                  <p className="text-sm font-semibold text-[#101828] leading-snug">{inc.title}</p>
                  {inc.address && <p className="text-xs text-[#64748B]">{inc.address}</p>}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-[#64748B]">{STATUS_LABEL[inc.status] || inc.status}</span>
                    <Link
                      to={`${linkPrefix}/${inc.id}`}
                      className="text-xs font-medium text-[#0F766E] hover:underline"
                    >
                      Open details →
                    </Link>
                  </div>
                </div>
              </Popup>
            </CircleMarker>
          )
        })}
      </MapContainer>
    </div>
  )
}
