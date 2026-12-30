import { describe, it, expect } from 'vitest';
import { encode, decode, bounds, neighbors, haversineKm, GeoIndex } from '../src/index';

const BANGALORE = { lat: 12.9716, lon: 77.5946 };

/** Simple seeded RNG so random tests are repeatable. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe('L1 · encode and decode', () => {
  it('encodes a known point', () => {
    expect(encode(57.64911, 10.40744, 11)).toBe('u4pruydqqvj');
    expect(encode(57.64911, 10.40744, 5)).toBe('u4pru');
    expect(encode(57.64911, 10.40744)).toHaveLength(9);
  });

  it('decodes to the cell centre with an error margin that contains the point', () => {
    const d = decode('u4pruydqqvj');
    expect(d.lat).toBeCloseTo(57.64911, 5);
    expect(d.lon).toBeCloseTo(10.40744, 5);
    expect(Math.abs(d.lat - 57.64911)).toBeLessThanOrEqual(d.latErr);
    expect(Math.abs(d.lon - 10.40744)).toBeLessThanOrEqual(d.lonErr);
  });

  it('bounds of a 1-character hash cover 45 x 45 degrees', () => {
    expect(bounds('u')).toEqual({ minLat: 45, maxLat: 90, minLon: 0, maxLon: 45 });
    expect(bounds('0')).toEqual({ minLat: -90, maxLat: -45, minLon: -180, maxLon: -135 });
  });

  it('round-trips random points within the cell error', () => {
    const r = rng(7);
    for (let i = 0; i < 200; i++) {
      const lat = r() * 180 - 90;
      const lon = r() * 360 - 180;
      const d = decode(encode(lat, lon, 8));
      expect(Math.abs(d.lat - lat)).toBeLessThanOrEqual(d.latErr);
      expect(Math.abs(d.lon - lon)).toBeLessThanOrEqual(d.lonErr);
    }
  });

  it('a longer hash is a prefix-extension of a shorter one', () => {
    const long = encode(BANGALORE.lat, BANGALORE.lon, 9);
    expect(long.startsWith(encode(BANGALORE.lat, BANGALORE.lon, 4))).toBe(true);
  });

  it('rejects bad input', () => {
    expect(() => encode(91, 0)).toThrow(RangeError);
    expect(() => encode(0, -181)).toThrow(RangeError);
    expect(() => encode(0, 0, 0)).toThrow(RangeError);
    expect(() => decode('u4a')).toThrow(/invalid/);
    expect(() => decode('')).toThrow(/invalid/);
  });
});

describe('L2 · neighbours, haversine, radius search', () => {
  it('finds the 8 neighbours of a cell', () => {
    expect(neighbors('dqcjq')).toEqual({
      n: 'dqcjw', ne: 'dqcjx', e: 'dqcjr', se: 'dqcjp',
      s: 'dqcjn', sw: 'dqcjj', w: 'dqcjm', nw: 'dqcjt',
    });
    // crossing a parent-cell boundary
    expect(neighbors('ezs42').w).toBe('ezefr');
  });

  it('wraps around the 180 degree meridian and skips cells past a pole', () => {
    const east = encode(0, 179.99, 4);
    expect(neighbors(east).e).toBe(encode(0, -179.99, 4));
    const polar = neighbors(encode(89.99, 0, 3));
    expect(polar.n).toBeUndefined();
    expect(polar.s).toBeDefined();
  });

  it('haversine distance matches known city pairs', () => {
    const london = { lat: 51.5074, lon: -0.1278 };
    const paris = { lat: 48.8566, lon: 2.3522 };
    expect(haversineKm(london, paris)).toBeCloseTo(343.56, 1);
    expect(haversineKm(london, london)).toBe(0);
    expect(haversineKm({ lat: 0, lon: 179.5 }, { lat: 0, lon: -179.5 })).toBeCloseTo(111.19, 1);
  });

  it('nearby returns points within the radius, closest first', () => {
    const idx = new GeoIndex();
    idx.add('mg-road', 12.9756, 77.6066);
    idx.add('koramangala', 12.9352, 77.6245);
    idx.add('whitefield', 12.9698, 77.75);
    idx.add('mysore', 12.2958, 76.6394);
    const hits = idx.nearby(BANGALORE.lat, BANGALORE.lon, 6);
    expect(hits.map((h) => h.id)).toEqual(['mg-road', 'koramangala']);
    expect(hits[0]!.distanceKm).toBeCloseTo(haversineKm(BANGALORE, { lat: 12.9756, lon: 77.6066 }), 9);
    expect(idx.nearby(BANGALORE.lat, BANGALORE.lon, 200).map((h) => h.id)).toEqual([
      'mg-road', 'koramangala', 'whitefield', 'mysore',
    ]);
    expect(idx.size).toBe(4);
  });

  it('matches a brute-force scan for random points and radii', () => {
    const r = rng(99);
    const idx = new GeoIndex();
    const pts: { id: string; lat: number; lon: number }[] = [];
    for (let i = 0; i < 2000; i++) {
      const p = { id: `p${i}`, lat: 12 + r() * 2, lon: 77 + r() * 2 };
      pts.push(p);
      idx.add(p.id, p.lat, p.lon);
    }
    for (const radius of [0.5, 3, 12, 40, 150]) {
      const q = { lat: 12.5 + r(), lon: 77.5 + r() };
      const expected = pts
        .map((p) => ({ id: p.id, distanceKm: haversineKm(q, p) }))
        .filter((h) => h.distanceKm <= radius)
        .sort((a, b) => a.distanceKm - b.distanceKm || (a.id < b.id ? -1 : 1))
        .map((h) => h.id);
      expect(idx.nearby(q.lat, q.lon, radius).map((h) => h.id)).toEqual(expected);
    }
  });

  it('finds points across the antimeridian, and rejects duplicate ids', () => {
    const idx = new GeoIndex();
    idx.add('fiji-east', -17, 179.99);
    idx.add('fiji-west', -17, -179.99);
    expect(idx.nearby(-17, 179.995, 5).map((h) => h.id).sort()).toEqual(['fiji-east', 'fiji-west']);
    expect(() => idx.add('fiji-east', 0, 0)).toThrow(/duplicate/);
  });
});

describe('L3 · moving drivers and k nearest', () => {
  it('update moves a driver so searches see the new position', () => {
    const idx = new GeoIndex();
    idx.add('d1', 12.97, 77.59);
    idx.update('d1', 13.2, 77.7); // ~28 km away
    expect(idx.nearby(12.97, 77.59, 5)).toEqual([]);
    expect(idx.nearby(13.2, 77.7, 1).map((h) => h.id)).toEqual(['d1']);
    expect(() => idx.update('ghost', 0, 0)).toThrow(/unknown/);
  });

  it('small moves inside the same cell keep working', () => {
    const idx = new GeoIndex();
    idx.add('d1', 12.97, 77.59);
    idx.update('d1', 12.97001, 77.59001);
    const hits = idx.nearby(12.97001, 77.59001, 0.01);
    expect(hits.map((h) => h.id)).toEqual(['d1']);
    expect(hits[0]!.distanceKm).toBeCloseTo(0, 6);
  });

  it('remove takes a driver out of every cell', () => {
    const idx = new GeoIndex();
    idx.add('d1', 12.97, 77.59);
    expect(idx.remove('d1')).toBe(true);
    expect(idx.remove('d1')).toBe(false);
    expect(idx.nearby(12.97, 77.59, 50)).toEqual([]);
    expect(idx.size).toBe(0);
  });

  it('kNearest returns the k closest drivers, expanding the search as needed', () => {
    const idx = new GeoIndex();
    idx.add('near', 12.972, 77.595);
    idx.add('mid', 13.0, 77.6);
    idx.add('far', 13.5, 78.2);
    idx.add('very-far', 28.61, 77.21); // Delhi
    expect(idx.kNearest(BANGALORE.lat, BANGALORE.lon, 2).map((h) => h.id)).toEqual(['near', 'mid']);
    expect(idx.kNearest(BANGALORE.lat, BANGALORE.lon, 10).map((h) => h.id)).toEqual(['near', 'mid', 'far', 'very-far']);
    expect(idx.kNearest(BANGALORE.lat, BANGALORE.lon, 0)).toEqual([]);
    expect(() => idx.kNearest(0, 0, -1)).toThrow(RangeError);
  });

  it('handles 50k location updates for 5k drivers quickly and stays correct', () => {
    const r = rng(3);
    const idx = new GeoIndex();
    const pos = new Map<string, { lat: number; lon: number }>();
    for (let i = 0; i < 5000; i++) {
      const p = { lat: 12.8 + r() * 0.4, lon: 77.4 + r() * 0.4 };
      pos.set(`d${i}`, p);
      idx.add(`d${i}`, p.lat, p.lon);
    }
    const start = performance.now();
    for (let i = 0; i < 50_000; i++) {
      const id = `d${i % 5000}`;
      const p = pos.get(id)!;
      p.lat = Math.min(13.2, Math.max(12.8, p.lat + (r() - 0.5) * 0.002));
      p.lon = Math.min(77.8, Math.max(77.4, p.lon + (r() - 0.5) * 0.002));
      idx.update(id, p.lat, p.lon);
    }
    expect(performance.now() - start).toBeLessThan(1500);
    const q = { lat: 13.0, lon: 77.6 };
    const expected = [...pos]
      .map(([id, p]) => ({ id, distanceKm: haversineKm(q, p) }))
      .sort((a, b) => a.distanceKm - b.distanceKm || (a.id < b.id ? -1 : 1))
      .slice(0, 5)
      .map((h) => h.id);
    expect(idx.kNearest(q.lat, q.lon, 5).map((h) => h.id)).toEqual(expected);
  });
});
