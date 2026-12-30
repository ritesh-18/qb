// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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

// L1
export function encode(lat: number, lon: number, precision?: number): string {
  throw new Error('TODO');
}

export function bounds(hash: string): Bounds {
  throw new Error('TODO');
}

export function decode(hash: string): Decoded {
  throw new Error('TODO');
}

// L2
export function neighbors(hash: string): Partial<Record<Direction, string>> {
  throw new Error('TODO');
}

export function haversineKm(a: LatLon, b: LatLon): number {
  throw new Error('TODO');
}

export class GeoIndex {
  constructor(opts?: { maxPrecision?: number }) {
    throw new Error('TODO: implement GeoIndex');
  }

  get size(): number {
    throw new Error('TODO');
  }

  add(id: string, lat: number, lon: number): void {
    throw new Error('TODO');
  }

  nearby(lat: number, lon: number, radiusKm: number): Hit[] {
    throw new Error('TODO');
  }

  // L3
  update(id: string, lat: number, lon: number): void {
    throw new Error('TODO');
  }

  remove(id: string): boolean {
    throw new Error('TODO');
  }

  kNearest(lat: number, lon: number, k: number): Hit[] {
    throw new Error('TODO');
  }
}
