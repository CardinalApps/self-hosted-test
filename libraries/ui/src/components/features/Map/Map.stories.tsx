import { useMemo, useState } from 'react'
import type { Meta } from '@storybook/react'

import Card from '../../layout/Card'
import Map from './Map'

import type { MapBounds, MapMarker, MapPosition, MapViewport } from './types'

const meta = {
  title: 'Feature/Map',
  component: Map,
  argTypes: {},
} satisfies Meta<typeof Map>

const Fullscreen = ({ children }: { children: React.ReactNode }) => (
  <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }}>
    {children}
  </div>
)

type PhotoLike = {
  title: string,
  place: string,
}

const CITIES: { name: string, position: MapPosition }[] = [
  { name: 'New York', position: [40.7128, -74.006] },
  { name: 'London', position: [51.5072, -0.1276] },
  { name: 'Tokyo', position: [35.6762, 139.6503] },
  { name: 'Sydney', position: [-33.8688, 151.2093] },
  { name: 'Cape Town', position: [-33.9249, 18.4241] },
  { name: 'Reykjavik', position: [64.1466, -21.9426] },
]

/** Deterministic PRNG so the generated fixture is identical on every reload. */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6D2B79F5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t

  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** Scatters `count` photos around the cities above, the way a real library looks. */
function generatePhotoMarkers(count: number): MapMarker<PhotoLike>[] {
  const random = seeded(1979)

  return Array.from({ length: count }, (_, i) => {
    const city = CITIES[i % CITIES.length]
    // A tight spread for most photos and a wide one for the occasional trip,
    // so the map has both dense clusters and scattered singles.
    const spread = random() > 0.85 ? 6 : 0.35

    return {
      id: i,
      position: [
        city.position[0] + (random() - 0.5) * spread,
        city.position[1] + (random() - 0.5) * spread,
      ] as MapPosition,
      data: { title: `Photo ${i + 1}`, place: city.name },
    }
  })
}

const NYC_MARKERS: MapMarker<PhotoLike>[] = [
  { id: 'met', position: [40.7794, -73.9632], data: { title: 'The Met', place: 'New York' } },
  { id: 'moma', position: [40.7614, -73.9776], data: { title: 'MoMA', place: 'New York' } },
  { id: 'bridge', position: [40.7061, -73.9969], data: { title: 'Brooklyn Bridge', place: 'New York' } },
  { id: 'highline', position: [40.748, -74.0048], data: { title: 'High Line', place: 'New York' } },
]

/**
 * Pins with the default fit-to-markers viewport. The map opens framed around
 * the four pins rather than at a hardcoded centre, and clicking one logs the
 * selection. Escape or a click on empty map clears it.
 */
export const Default = () => {
  const [selected, setSelected] = useState<MapMarker<PhotoLike> | null>(null)

  return (
    <Fullscreen>
      <Map<PhotoLike>
        markers={NYC_MARKERS}
        onMarkerSelect={setSelected}
        searchResults={selected
          ? <Card padding="s" shadow={3}>Selected: {selected.data?.title}</Card>
          : null
        }
      />
    </Fullscreen>
  )
}

/**
 * 5,000 generated pins across six cities. Demonstrates clustering: count
 * bubbles at low zoom that split apart as you zoom, and clicking a bubble
 * flies to the zoom at which it breaks up.
 */
export const Clustered = () => {
  const markers = useMemo(() => generatePhotoMarkers(5000), [])
  const [clusterInfo, setClusterInfo] = useState<string>()

  return (
    <Fullscreen>
      <Map<PhotoLike>
        markers={markers}
        onClusterClick={(cluster) => setClusterInfo(`${cluster.count} photos`)}
        onMarkerSelect={(marker) => setClusterInfo(marker?.data?.title)}
        searchResults={clusterInfo
          ? <Card padding="s" shadow={3}>{clusterInfo}</Card>
          : null
        }
      />
    </Fullscreen>
  )
}

/**
 * The shape CP-16's docked sidebar will use: selection is controlled from
 * outside via `selectedMarkerId`, so the panel and the highlighted pin stay in
 * sync whether the change came from the map or from the panel's own next/prev.
 */
export const DockedSelection = () => {
  const markers = useMemo(() => generatePhotoMarkers(400), [])
  const [selectedId, setSelectedId] = useState<MapMarker['id'] | null>(null)
  const selected = markers.find((marker) => marker.id === selectedId)
  const selectedIndex = markers.findIndex((marker) => marker.id === selectedId)

  return (
    <Fullscreen>
      <div style={{ display: 'flex', width: '100%', height: '100%' }}>
        <div style={{ flex: 1, position: 'relative' }}>
          <Map<PhotoLike>
            markers={markers}
            selectedMarkerId={selectedId}
            onMarkerSelect={(marker) => setSelectedId(marker ? marker.id : null)}
          />
        </div>
        {selected &&
          <div style={{ width: 320, padding: 20, background: 'var(--bg-1)', overflowY: 'auto' }}>
            <h3>{selected.data?.title}</h3>
            <p>{selected.data?.place}</p>
            <p>{selected.position.map((n) => n.toFixed(4)).join(', ')}</p>
            <button
              type="button"
              onClick={() => setSelectedId(markers[Math.max(selectedIndex - 1, 0)].id)}
            >
              Prev
            </button>
            <button
              type="button"
              onClick={() => setSelectedId(markers[Math.min(selectedIndex + 1, markers.length - 1)].id)}
            >
              Next
            </button>
            <button type="button" onClick={() => setSelectedId(null)}>Close</button>
          </div>
        }
      </div>
    </Fullscreen>
  )
}

/**
 * The shape CP-17's place search will use: typing is reported through
 * `onSearchChange`/`onSearchSubmit`, the matching results render in the
 * `searchResults` slot, and picking one moves the map by assigning a new
 * `bounds`. Nothing here queries a real geocoder.
 */
export const ProgrammaticViewport = () => {
  const markers = useMemo(() => generatePhotoMarkers(2000), [])
  const [query, setQuery] = useState('')
  const [bounds, setBounds] = useState<MapBounds>()
  const [viewport, setViewport] = useState<MapViewport | null>(null)

  const matches = query
    ? CITIES.filter((city) => city.name.toLowerCase().includes(query.toLowerCase()))
    : []

  const goTo = (position: MapPosition) => {
    setBounds([
      [position[0] - 0.5, position[1] - 0.5],
      [position[0] + 0.5, position[1] + 0.5],
    ])
    setQuery('')
  }

  return (
    <Fullscreen>
      <Map<PhotoLike>
        markers={markers}
        bounds={bounds}
        searchValue={query}
        onSearchChange={setQuery}
        onSearchSubmit={(value) => {
          const match = CITIES.find((c) => c.name.toLowerCase().includes(value.toLowerCase()))

          if (match) goTo(match.position)
        }}
        onViewportChange={setViewport}
        searchResults={
          <>
            {matches.length > 0 &&
              <Card padding="s" shadow={3}>
                {matches.map((city) => (
                  <div key={city.name}>
                    <button type="button" onClick={() => goTo(city.position)}>{city.name}</button>
                  </div>
                ))}
              </Card>
            }
            {viewport &&
              <Card padding="s" shadow={3}>
                zoom {viewport.zoom} @ {viewport.center.map((n) => n.toFixed(2)).join(', ')}
              </Card>
            }
          </>
        }
      />
    </Fullscreen>
  )
}

/**
 * The mini-map embedded in PhotoViewerSidebar: no search bar, no zoom buttons,
 * a fixed centre and zoom, and just the "open in an external map" button.
 */
export const Compact = () => (
  <div style={{ width: 320, height: 220, position: 'relative' }}>
    <Map
      markers={[{ id: 'photo', position: [40.7794, -73.9632] }]}
      defaultCenter={[40.7794, -73.9632]}
      defaultZoom={16}
      fitToMarkers={false}
      cluster={false}
      compactUI={true}
      onOpenExternalMap={() => window.open('https://www.openstreetmap.org/#map=16/40.7794/-73.9632')}
    />
  </div>
)

/** No pins at all — the map must still render at its default viewport. */
export const NoMarkers = () => (
  <Fullscreen>
    <Map markers={[]} />
  </Fullscreen>
)

export default meta
