export interface LatLon {
  lat: number;
  lon: number;
}

export interface Decoded extends LatLon {
  latErr: number; // half the cell height, in degrees
  lonErr: number; // half the cell width, in degrees
}

export interface Bounds {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

export type Direction = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

export interface Hit {
  id: string;
  distanceKm: number;
}

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';
const EARTH_RADIUS_KM = 6371;
const KM_PER_DEG_LAT = (Math.PI * EARTH_RADIUS_KM) / 180; // about 111.19

function checkLatLon(lat: number, lon: number): void {
  if (!(lat >= -90 && lat <= 90)) throw new RangeError(`latitude out of range: ${lat}`);
  if (!(lon >= -180 && lon <= 180)) throw new RangeError(`longitude out of range: ${lon}`);
}

export function encode(lat: number, lon: number, precision = 9): string {
  checkLatLon(lat, lon);
  if (!Number.isInteger(precision) || precision < 1 || precision > 12) {
    throw new RangeError('precision must be an integer from 1 to 12');
  }
  let latLo = -90, latHi = 90, lonLo = -180, lonHi = 180;
  let out = '';
  let bits = 0, ch = 0;
  let evenBit = true; // bits alternate: lon, lat, lon, lat, ...
  while (out.length < precision) {
    if (evenBit) {
      const mid = (lonLo + lonHi) / 2;
      if (lon >= mid) { ch = (ch << 1) | 1; lonLo = mid; } else { ch <<= 1; lonHi = mid; }
    } else {
      const mid = (latLo + latHi) / 2;
      if (lat >= mid) { ch = (ch << 1) | 1; latLo = mid; } else { ch <<= 1; latHi = mid; }
    }
    evenBit = !evenBit;
    if (++bits === 5) {
      out += BASE32[ch];
      bits = 0;
      ch = 0;
    }
  }
  return out;
}

export function bounds(hash: string): Bounds {
  if (hash.length === 0) throw new Error('invalid geohash: empty');
  let latLo = -90, latHi = 90, lonLo = -180, lonHi = 180;
  let evenBit = true;
  for (const c of hash.toLowerCase()) {
    const v = BASE32.indexOf(c);
    if (v < 0) throw new Error(`invalid geohash character: ${c}`);
    for (let b = 4; b >= 0; b--) {
      const bit = (v >> b) & 1;
      if (evenBit) {
        const mid = (lonLo + lonHi) / 2;
        if (bit) lonLo = mid; else lonHi = mid;
      } else {
        const mid = (latLo + latHi) / 2;
        if (bit) latLo = mid; else latHi = mid;
      }
      evenBit = !evenBit;
    }
  }
  return { minLat: latLo, maxLat: latHi, minLon: lonLo, maxLon: lonHi };
}

export function decode(hash: string): Decoded {
  const b = bounds(hash);
  return {
    lat: (b.minLat + b.maxLat) / 2,
    lon: (b.minLon + b.maxLon) / 2,
    latErr: (b.maxLat - b.minLat) / 2,
    lonErr: (b.maxLon - b.minLon) / 2,
  };
}

const wrapLon = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;

const OFFSETS: Record<Direction, [number, number]> = {
  n: [1, 0], ne: [1, 1], e: [0, 1], se: [-1, 1], s: [-1, 0], sw: [-1, -1], w: [0, -1], nw: [1, -1],
};

/** Neighbours past a pole are left out. Longitude wraps around at ±180. */
export function neighbors(hash: string): Partial<Record<Direction, string>> {
  const d = decode(hash);
  const out: Partial<Record<Direction, string>> = {};
  for (const [dir, [dy, dx]] of Object.entries(OFFSETS) as [Direction, [number, number]][]) {
    const lat = d.lat + dy * 2 * d.latErr;
    if (lat > 90 || lat < -90) continue;
    out[dir] = encode(lat, wrapLon(d.lon + dx * 2 * d.lonErr), hash.length);
  }
  return out;
}

const toRad = (deg: number) => (deg * Math.PI) / 180;

export function haversineKm(a: LatLon, b: LatLon): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

const byDistance = (a: Hit, b: Hit) => a.distanceKm - b.distanceKm || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

interface Point extends LatLon {
  hash: string; // at maxPrecision
}

export class GeoIndex {
  private readonly maxPrecision: number;
  private readonly points = new Map<string, Point>();
  // prefix -> ids whose hash starts with that prefix (one entry per prefix length)
  private readonly cells = new Map<string, Set<string>>();

  constructor(opts: { maxPrecision?: number } = {}) {
    this.maxPrecision = opts.maxPrecision ?? 7;
  }

  get size(): number {
    return this.points.size;
  }

  add(id: string, lat: number, lon: number): void {
    if (this.points.has(id)) throw new Error(`duplicate id: ${id}`);
    const hash = encode(lat, lon, this.maxPrecision);
    this.points.set(id, { lat, lon, hash });
    for (let p = 1; p <= hash.length; p++) this.cellSet(hash.slice(0, p)).add(id);
  }

  /** Moves a point. Only the cells whose prefix changed are touched. */
  update(id: string, lat: number, lon: number): void {
    const pt = this.points.get(id);
    if (!pt) throw new Error(`unknown id: ${id}`);
    const hash = encode(lat, lon, this.maxPrecision);
    let common = 0;
    while (common < hash.length && hash[common] === pt.hash[common]) common++;
    for (let p = common + 1; p <= pt.hash.length; p++) this.removeFromCell(pt.hash.slice(0, p), id);
    for (let p = common + 1; p <= hash.length; p++) this.cellSet(hash.slice(0, p)).add(id);
    pt.lat = lat;
    pt.lon = lon;
    pt.hash = hash;
  }

  remove(id: string): boolean {
    const pt = this.points.get(id);
    if (!pt) return false;
    for (let p = 1; p <= pt.hash.length; p++) this.removeFromCell(pt.hash.slice(0, p), id);
    this.points.delete(id);
    return true;
  }

  nearby(lat: number, lon: number, radiusKm: number): Hit[] {
    checkLatLon(lat, lon);
    if (!(radiusKm >= 0)) throw new RangeError('radiusKm must be >= 0');
    const out: Hit[] = [];
    for (const id of this.candidates(lat, lon, radiusKm)) {
      const pt = this.points.get(id)!;
      const distanceKm = haversineKm({ lat, lon }, pt);
      if (distanceKm <= radiusKm) out.push({ id, distanceKm });
    }
    return out.sort(byDistance);
  }

  /** Grow the search radius until it holds k points (or covers the planet). */
  kNearest(lat: number, lon: number, k: number): Hit[] {
    if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
    if (k === 0 || this.points.size === 0) return [];
    for (let r = 1; ; r *= 2) {
      const hits = this.nearby(lat, lon, r);
      // Every point outside r is farther than every point inside, so the first k are final.
      if (hits.length >= k || r >= Math.PI * EARTH_RADIUS_KM) return hits.slice(0, k);
    }
  }

  private cellSet(prefix: string): Set<string> {
    let s = this.cells.get(prefix);
    if (!s) this.cells.set(prefix, (s = new Set()));
    return s;
  }

  private removeFromCell(prefix: string, id: string): void {
    const s = this.cells.get(prefix);
    if (!s) return;
    s.delete(id);
    if (s.size === 0) this.cells.delete(prefix);
  }

  /**
   * Pick the finest precision whose cells are at least radiusKm tall and wide,
   * then the 3x3 block of cells around the query covers the whole circle.
   */
  private candidates(lat: number, lon: number, radiusKm: number): Iterable<string> {
    const bandDeg = radiusKm / KM_PER_DEG_LAT;
    const worstLat = Math.min(90, Math.abs(lat) + bandDeg);
    if (worstLat >= 89) return this.points.keys(); // near a pole: cells get too thin
    const cosWorst = Math.cos(toRad(worstLat));
    for (let p = this.maxPrecision; p >= 1; p--) {
      const cell = decode(encode(lat, lon, p));
      const heightKm = 2 * cell.latErr * KM_PER_DEG_LAT;
      // Great-circle distance from the query to a meridian 2*lonErr away, at the worst latitude.
      const widthKm = EARTH_RADIUS_KM * Math.asin(cosWorst * Math.sin(Math.min(Math.PI / 2, toRad(2 * cell.lonErr))));
      if (heightKm >= radiusKm && widthKm >= radiusKm) {
        const center = encode(lat, lon, p);
        const ids = new Set<string>(this.cells.get(center) ?? []);
        for (const n of Object.values(neighbors(center))) for (const id of this.cells.get(n) ?? []) ids.add(id);
        return ids;
      }
    }
    return this.points.keys(); // radius bigger than any cell: scan everything
  }
}
