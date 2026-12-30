# 035 · Nearby search (geohash): Solution and analysis

## Why interviewers ask this

- **"Design Uber / Swiggy / Tinder nearby" is a top-five system design question**, and the core of it is geospatial indexing. A plain database index on `lat` and `lon` can't answer "within 3 km" efficiently, because a B-tree sorts by one dimension at a time.
- **Geohash is the simplest answer that works**, and it's what Redis `GEOADD` / `GEOSEARCH` and Elasticsearch `geohash_grid` use under the hood (Redis uses a 52-bit integer geohash). Uber built H3 (hexagons) and Google uses S2 (cells on a cube) for the same purpose.
- **The edge cases test real understanding:** points near a cell border, the ±180 meridian, the poles, and the fact that a degree of longitude gets shorter as you move away from the equator.

**At SDE-2 level, they expect you to:** explain how geohash interleaves bits, why prefixes mean "nearby", why you must search the neighbouring cells too, compute haversine distance, and design location updates for drivers who move every few seconds.

## The key idea

Split the world in half again and again. Alternate between longitude and latitude, and write down 1 for "upper half" and 0 for "lower half". Every 5 bits become one base-32 character.

```
lon -180..180: 10.4 ≥ 0      → 1, now 0..180
lat  -90..90 : 57.6 ≥ 0      → 1, now 0..90
lon    0..180: 10.4 < 90     → 0, now 0..90
lat    0..90 : 57.6 ≥ 45     → 1, now 45..90
lon    0..90 : 10.4 < 45     → 0, now 0..45
bits 11010 = 26 → 'u'
```

Two points that share a long prefix are in the same small cell, so they're close. The reverse isn't always true: two points 10 metres apart on either side of a cell border can share no prefix at all. That's why a radius search must look at the **cell plus its 8 neighbours**.

```
 nw │ n │ ne
────┼───┼────
  w │ ● │ e      query is somewhere in the centre cell;
────┼───┼────    if every cell is ≥ radius wide and tall,
 sw │ s │ se     the 3×3 block covers the whole circle
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `encode`, `decode`, `bounds` | Bisect ranges bit by bit, alternating lon/lat, lon first. |
| L2 | `neighbors`, `haversineKm`, `GeoIndex.nearby` | Neighbour = encode(centre ± one cell size). Pick the finest precision whose cells are at least `radiusKm` big, gather candidates from 9 cells, then filter by exact distance. |
| L3 | `update`, `remove`, `kNearest` | Index each point under every prefix length. On update, only touch prefixes after the common part. `kNearest` doubles the radius until it has k points. |

### Neighbours by re-encoding

There's a classic lookup-table method for neighbours that works on characters. Re-encoding the centre point moved by one cell width is shorter to write, easier to explain, and handles longitude wrap with one `wrapLon` call. Mention the table method as the faster option.

### Picking the precision

Cell height in km is the same everywhere: `2 × latErr × 111.19`. Cell width shrinks with `cos(latitude)`. The solution uses the **worst** (highest) latitude the search circle can reach, so the cells are wide enough even at the top of the circle. Near the poles cells become slivers, so the solution just scans everything there. Real systems use S2 or H3 partly to avoid this.

### Index every prefix length

Each point is stored in up to 7 sets: `t`, `td`, `tdr`, ... That costs 7× memory, but lets a search at any precision find its cell with one map lookup. Redis stores one sorted set keyed by the 52-bit hash instead, and turns a cell into a **score range**, which is the same idea with less memory.

### Why `kNearest` can stop

If the circle of radius r contains at least k points, then every point outside the circle is farther away than every point inside it. So the k closest inside the circle are the k closest overall.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// encode: bisect, alternating lon / lat, 5 bits per character
if (evenBit) {
  const mid = (lonLo + lonHi) / 2;
  if (lon >= mid) { ch = (ch << 1) | 1; lonLo = mid; } else { ch <<= 1; lonHi = mid; }
} else { /* same for lat */ }

// update: only the prefixes after the common part change
let common = 0;
while (common < hash.length && hash[common] === pt.hash[common]) common++;
for (let p = common + 1; p <= pt.hash.length; p++) this.removeFromCell(pt.hash.slice(0, p), id);
for (let p = common + 1; p <= hash.length; p++) this.cellSet(hash.slice(0, p)).add(id);

// candidates: finest precision with cells at least radiusKm in both directions
for (let p = this.maxPrecision; p >= 1; p--) {
  const cell = decode(encode(lat, lon, p));
  const heightKm = 2 * cell.latErr * KM_PER_DEG_LAT;
  const widthKm = EARTH_RADIUS_KM * Math.asin(cosWorst * Math.sin(Math.min(Math.PI / 2, toRad(2 * cell.lonErr))));
  if (heightKm >= radiusKm && widthKm >= radiusKm) { /* centre cell + 8 neighbours */ }
}
```

Haversine:

```ts
const h = sin(dLat/2)² + cos(lat1) × cos(lat2) × sin(dLon/2)²
distance = 2 × R × asin(√h)
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `encode`, `decode` | O(precision) | |
| `neighbors` | O(precision) | 8 encodes. |
| `add`, `remove` | O(maxPrecision) | One set per prefix. |
| `update` | O(changed prefixes) | Usually 1 or 2 for a driver moving a few metres. |
| `nearby` | O(precision + candidates) | Candidates = points in 9 cells; sorting the hits adds O(h log h). |
| `kNearest` | O(log(maxRadius) × nearby) | Each doubling is one search. |
| Space | O(points × maxPrecision) | |

## Common mistakes

1. **Searching only the query's own cell.** Points just across the border are missed.
2. **Treating degrees as distances**: "within 0.05 degrees" is a square, and its east-west size depends on latitude. Filter with haversine.
3. **Mixing up the bit order** (latitude first) or the alphabet (including `a`, `i`, `l`, `o`). Hashes won't match any other library.
4. **Forgetting longitude wrap.** Fiji, Kamchatka and the Bering Strait cross ±180.
5. **Choosing a precision whose cells are smaller than the radius**, so the 3×3 block doesn't cover the circle.
6. **Deleting and re-inserting every prefix on each update**, which multiplies write load for drivers who report every 4 seconds.
7. **Stopping `kNearest` as soon as the 9 cells give k candidates** without checking that they are inside a circle; a point in a corner cell can be farther than one just outside the block.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| known point `u4pruydqqvj` | The bit order and alphabet match the standard (mistake 3). |
| decode error contains the point | The centre and error are computed correctly. |
| bounds of 1-char hashes | Exact first-level cells. |
| random round-trip | Holds everywhere on the globe. |
| prefix property | The reason geohash works for proximity. |
| bad input | Range checks and invalid characters. |
| known neighbours `dqcjq`, `ezs42` | Matches standard libraries, including across a parent-cell border. |
| antimeridian and pole | Mistake 4 and the pole rule. |
| haversine city pairs | Distance formula and wrap. |
| nearby in Bangalore | Basic radius search and sorting. |
| matches brute force | The 9-cell search never misses a point (mistakes 1 and 5). |
| across the antimeridian | Index search wraps too. |
| update, small update, remove | Index stays consistent (mistake 6). |
| kNearest | Expanding radius and ordering. |
| 50k updates | Updates are cheap and the index stays correct. |

## How to test

```bash
cd practice/sde
npm test -- 035
npx vitest 035                  # watch mode
npx vitest run 035 -t "L2"      # one level
npm run test:solution -- 035
```

## Follow-up questions to expect

- **"A million drivers, each sending a location every 4 seconds."** That's 250k writes a second. Keep driver locations in memory (Redis `GEOADD`, or an in-memory service sharded by city or geohash prefix), not in the main database. Write the trail to a log (Kafka) for analytics separately.
- **"How do you shard it?"** By geohash prefix or by city. Hot areas (an airport, a stadium) need finer shards. A query near a shard border must ask the neighbouring shards too, the same way the 9-cell search works.
- **"Why do Uber and Google not use geohash?"** Geohash cells are rectangles whose size and shape vary with latitude, and neighbours can have very different prefixes. H3 uses hexagons, which all have the same distance to their neighbours, which helps with surge pricing and supply/demand grids. S2 maps the sphere onto a cube and uses a Hilbert curve, which keeps nearby cells closer in the 1-D order.
- **"Distance by road, not straight line."** Use geohash to get candidates, then call a routing engine (OSRM, Google Distance Matrix) for the top few, and rank by ETA. Never call routing for every driver in the city.
- **"Drivers who stop sending updates."** Store a last-seen timestamp and filter, or give each location a TTL so stale drivers disappear on their own.
