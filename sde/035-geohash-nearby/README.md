# 035 · Nearby search (geohash)

**Topic:** geospatial indexing, hashing, bit manipulation · **Asked at:** Uber, Ola, Swiggy, Zomato, Rapido, Grab, Google Maps

Build the core of a "find drivers near me" service: geohash encoding, neighbour cells, distance on a sphere, radius search, and fast location updates for moving drivers. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 035                  # your code
npm run test:solution -- 035     # the reference solution
```

---

## L1 · Encode and decode geohashes

A geohash turns a latitude/longitude into a short string. Each character adds 5 bits; bits alternate longitude, latitude, longitude, ... (longitude first). Each bit halves the current range: 1 means "upper half", 0 means "lower half". The base-32 alphabet is `0123456789bcdefghjkmnpqrstuvwxyz` (no `a`, `i`, `l`, `o`).

```ts
encode(57.64911, 10.40744, 11);  // 'u4pruydqqvj'
decode('u4pruydqqvj');           // { lat: 57.649110…, lon: 10.407439…, latErr: 6.7e-7, lonErr: 6.7e-7 }
bounds('u');                     // { minLat: 45, maxLat: 90, minLon: 0, maxLon: 45 }
```

- `encode(lat, lon, precision = 9)`: `lat` in [-90, 90], `lon` in [-180, 180], `precision` an integer from 1 to 12. Otherwise throw a `RangeError`. A value exactly on a midpoint goes to the upper half.
- `bounds(hash)` returns the cell rectangle. `decode(hash)` returns its centre, plus `latErr` and `lonErr` (half the cell height and width, in degrees).
- An empty hash, or a character outside the alphabet, throws an `Error` whose message contains `invalid`. Uppercase input is accepted.

## L2 · Neighbours, haversine, radius search

- `neighbors(hash)` returns `{ n, ne, e, se, s, sw, w, nw }`: the 8 cells around `hash`, at the same precision. Longitude **wraps** at ±180. A neighbour that would be past the north or south pole is **left out** of the object.
- `haversineKm(a, b)` returns the great-circle distance between two `{ lat, lon }` points, using an Earth radius of **6371 km**.
- `GeoIndex`:
  - `new GeoIndex({ maxPrecision? })`: the precision used to store points (default 7, about 150 m cells).
  - `add(id, lat, lon)`. Adding an existing id throws an `Error` whose message contains `duplicate`.
  - `nearby(lat, lon, radiusKm)` returns `{ id, distanceKm }[]` for every point with distance ≤ `radiusKm`, sorted by distance, then id. It must give **exactly** the same answer as checking every point, including across the ±180 meridian. Don't check every point when the radius is small: look only at the cell that contains the query and its 8 neighbours, at a precision where cells are at least `radiusKm` tall and wide.
  - `size` is the number of points.

## L3 · Moving drivers and k nearest

- `update(id, lat, lon)` moves a point. Throw an `Error` containing `unknown` for an id that doesn't exist. Do the minimum work: if only the last character of the hash changes, don't rebuild everything.
- `remove(id)` returns `true` if the point existed.
- `kNearest(lat, lon, k)` returns the `k` closest points (fewer if there aren't enough), same sort as `nearby`. Start with a small radius and grow it until you have at least `k` points. `k` must be a non-negative integer, or throw a `RangeError`.
- 50k updates across 5k drivers must take well under 1.5 s.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
