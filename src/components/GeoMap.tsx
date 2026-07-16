import { useEffect, useState } from 'react'
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  Tooltip,
  useMap,
} from 'react-leaflet'
import type { Lead, Retailer } from '../types'
import { money } from '../lib'
import 'leaflet/dist/leaflet.css'

type Props = {
  retailers: Retailer[]
  leads?: Lead[]
  height?: number
  focus?: { lat: number; lon: number } | null
  showLeads?: boolean
  selectedLeadZip?: string | null
  onSelectLead?: (lead: Lead) => void
  onSelectClient?: (retailer: Retailer) => void
}

function FocusController({ focus }: { focus: { lat: number; lon: number } | null }) {
  const map = useMap()
  useEffect(() => {
    if (!focus) return
    map.flyTo([focus.lat, focus.lon], Math.max(map.getZoom(), 8), { duration: 0.6 })
  }, [focus, map])
  return null
}

export function GeoMap({
  retailers,
  leads = [],
  height = 420,
  focus = null,
  showLeads = true,
  selectedLeadZip = null,
  onSelectLead,
  onSelectClient,
}: Props) {
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])

  const clients = retailers.filter((r) => r.lat != null && r.lon != null)
  const center = focus ??
    (clients[0]
      ? { lat: clients[0].lat!, lon: clients[0].lon! }
      : { lat: 39.8, lon: -98.5 })

  if (!ready) return <div className="map-skel" style={{ height }} />

  return (
    <div className="map-wrap" style={{ height }}>
      <MapContainer
        center={[center.lat, center.lon]}
        zoom={focus ? 8 : 4}
        scrollWheelZoom={false}
        style={{ height: '100%', width: '100%', borderRadius: 16 }}
      >
        <FocusController focus={focus} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>'
          url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
        />
        {clients.map((r) => (
          <CircleMarker
            key={r.id}
            center={[r.lat!, r.lon!]}
            radius={Math.min(14, 5 + Math.sqrt(r.wholesale) / 18)}
            pathOptions={{
              color: '#1f6f5b',
              fillColor: '#2a9d8f',
              fillOpacity: 0.72,
              weight: 1,
            }}
            eventHandlers={{
              click: () => onSelectClient?.(r),
            }}
          >
            <Tooltip direction="top" opacity={0.95}>
              <strong>{r.name}</strong>
              <br />
              {r.city}, {r.state} · {money(r.wholesale)}
            </Tooltip>
            <Popup>
              <strong>{r.name}</strong>
              <div>
                {[r.address, `${r.city}, ${r.state} ${r.zip}`].filter(Boolean).join(' · ')}
              </div>
              <div>
                {r.storeType} · {r.orders} orders · {money(r.wholesale)}
              </div>
              <div className="popup-products">
                {(r.topProducts ?? []).slice(0, 3).map((p) => p.name).join(' · ')}
              </div>
              <div className="popup-hint">See the lists below for nearby clients & prospects.</div>
            </Popup>
          </CircleMarker>
        ))}
        {showLeads &&
          leads.slice(0, 120).map((lead) => {
            const selected = selectedLeadZip === lead.zip
            return (
              <CircleMarker
                key={`lead-${lead.zip}`}
                center={[lead.lat, lead.lon]}
                radius={selected ? 9 : 6}
                pathOptions={{
                  color: selected ? '#92400e' : '#b45309',
                  fillColor: selected ? '#fbbf24' : '#f59e0b',
                  fillOpacity: 0.9,
                  weight: selected ? 2 : 1,
                }}
                eventHandlers={{
                  click: () => onSelectLead?.(lead),
                }}
              >
                <Tooltip direction="top" opacity={0.95}>
                  <strong>
                    Prospect · {lead.city}, {lead.state} {lead.zip}
                  </strong>
                  <br />
                  {lead.nearbyRetailers} nearby clients · click for names & addresses
                </Tooltip>
                <Popup>
                  <strong>
                    Prospect ZIP {lead.zip}
                  </strong>
                  <div>
                    {lead.city}, {lead.state}
                  </div>
                  <div>
                    {lead.nearbyRetailers} nearby clients · {money(lead.nearbyWholesale)} nearby demand
                  </div>
                  <div className="popup-hint">
                    Click this pin to load the full client list and prospect details below.
                  </div>
                </Popup>
              </CircleMarker>
            )
          })}
      </MapContainer>
      <div className="map-legend">
        <span>
          <i className="dot client" /> Existing clients
        </span>
        {showLeads && (
          <span>
            <i className="dot lead" /> Prospect ZIPs (click for lists)
          </span>
        )}
      </div>
    </div>
  )
}
