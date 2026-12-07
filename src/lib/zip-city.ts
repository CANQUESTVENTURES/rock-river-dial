import type { CityId } from "./cities";

/** A visitor is "in the region" when the nearest of the six cities is within this many miles. */
const REGION_MILES = 70;

const CENTERS: Record<CityId, { lat: number; lon: number }> = {
  "rock-river": { lat: 42.2711, lon: -89.094 },
  "quad-cities": { lat: 41.5236, lon: -90.5776 },
  "des-moines": { lat: 41.5868, lon: -93.625 },
  madison: { lat: 43.0731, lon: -89.4012 },
  "twin-cities": { lat: 44.96, lon: -93.2 },
  chicago: { lat: 41.8781, lon: -87.6298 },
};

/**
 * Towns the dial names inside Rock River, even when their ZIP prefix also covers
 * Madison's south side.
 */
const NAMED: Record<string, CityId> = {
  "53511": "rock-river",
  "53512": "rock-river",
  "53545": "rock-river",
  "53546": "rock-river",
  "53547": "rock-river",
  "53548": "rock-river",
};

/** Approximate centers of ZIP3 prefixes around the six cities. [prefix, lat, lon] */
const ZIP3: ReadonlyArray<readonly [string, number, number]> = [
  ["463", 41.55, -87.45],
  ["464", 41.6, -87.34],
  ["500", 42.0, -93.6],
  ["501", 41.7, -93.2],
  ["502", 41.6, -93.8],
  ["503", 41.59, -93.63],
  ["509", 41.59, -93.63],
  ["520", 42.5, -90.66],
  ["522", 41.66, -91.53],
  ["523", 41.85, -91.7],
  ["527", 41.7, -90.55],
  ["528", 41.54, -90.58],
  ["530", 43.42, -88.18],
  ["531", 42.58, -88.05],
  ["532", 43.04, -87.91],
  ["534", 42.73, -87.78],
  ["535", 42.9, -89.4],
  ["537", 43.07, -89.4],
  ["538", 42.7, -90.48],
  ["539", 43.55, -89.5],
  ["540", 44.97, -92.75],
  ["541", 44.5, -88.0],
  ["543", 44.51, -88.02],
  ["544", 44.96, -89.63],
  ["546", 43.81, -91.25],
  ["547", 44.81, -91.5],
  ["549", 44.26, -88.4],
  ["550", 44.74, -92.85],
  ["551", 44.95, -93.09],
  ["553", 44.95, -93.5],
  ["554", 44.98, -93.27],
  ["555", 44.98, -93.27],
  ["559", 44.02, -92.47],
  ["560", 44.16, -93.99],
  ["563", 45.56, -94.16],
  ["600", 42.35, -87.95],
  ["601", 41.95, -88.3],
  ["602", 42.05, -87.7],
  ["603", 41.89, -87.79],
  ["604", 41.55, -87.85],
  ["605", 41.77, -88.15],
  ["606", 41.88, -87.63],
  ["607", 41.97, -87.81],
  ["608", 41.51, -87.64],
  ["609", 41.12, -87.86],
  ["610", 42.2, -89.35],
  ["611", 42.27, -89.09],
  ["612", 41.5, -90.45],
  ["613", 41.35, -89.15],
  ["614", 40.95, -90.37],
  ["615", 40.7, -89.59],
  ["616", 40.69, -89.59],
  ["617", 40.48, -88.99],
  ["618", 40.12, -88.24],
  ["622", 38.52, -89.98],
  ["625", 39.78, -89.65],
  ["627", 39.78, -89.65],
];

const ZIP3_POINT = new Map(ZIP3.map(([code, lat, lon]) => [code, { lat, lon }]));

export type GeoHint = {
  country?: string | null;
  postalCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

function miles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 3958.8;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(a)));
}

export type GeoState = "granted" | "denied" | "prompt" | "unknown";

export type LocateReason = "denied" | "unavailable" | "timeout" | "needs-gesture";

export type LocateResult = {
  city: CityId | null;
  reason: LocateReason | null;
};

/** What the browser will do with a location request, without raising the prompt. */
export function geoPermission(): Promise<GeoState> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (state: GeoState) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(state);
    };
    const timer = window.setTimeout(() => finish("unknown"), 500);
    try {
      if (typeof navigator === "undefined" || !navigator.permissions?.query) {
        finish("unknown");
        return;
      }
      navigator.permissions
        .query({ name: "geolocation" as PermissionName })
        .then((status) => {
          const state = status.state;
          if (state === "granted" || state === "denied" || state === "prompt") finish(state);
          else finish("unknown");
        })
        .catch(() => finish("unknown"));
    } catch {
      finish("unknown");
    }
  });
}

/**
 * Phone location, mapped to the nearest of the six cities.
 * A successful fix always picks a city. Denied, unavailable, and timeout
 * do not. A fast refusal while permission is still undecided means the
 * browser wants a tap before it will show the prompt.
 */
export function locateCity(timeoutMs = 8000): Promise<LocateResult> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve({ city: null, reason: "unavailable" });
      return;
    }
    let settled = false;
    const started = performance.now();
    const finish = (result: LocateResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    };
    const timer = window.setTimeout(() => finish({ city: null, reason: "timeout" }), timeoutMs + 1500);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const city = nearestCity(pos.coords.latitude, pos.coords.longitude);
        finish(city ? { city, reason: null } : { city: null, reason: "unavailable" });
      },
      (err) => {
        const fast = performance.now() - started < 500;
        if (err.code === 1 && fast) {
          void geoPermission().then((state) => {
            finish({ city: null, reason: state === "denied" ? "denied" : "needs-gesture" });
          });
          return;
        }
        if (err.code === 1) finish({ city: null, reason: "denied" });
        else if (err.code === 3) finish({ city: null, reason: "timeout" });
        else finish({ city: null, reason: "unavailable" });
      },
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 60_000 },
    );
  });
}

/** Nearest of the six cities. A real GPS fix always lands on one of them. */
export function nearestCity(lat: number, lon: number): CityId | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  let best: CityId = "rock-river";
  let bestMiles = Number.POSITIVE_INFINITY;
  (Object.keys(CENTERS) as CityId[]).forEach((id) => {
    const center = CENTERS[id];
    const distance = miles(lat, lon, center.lat, center.lon);
    if (distance < bestMiles) {
      bestMiles = distance;
      best = id;
    }
  });
  return best;
}

/** Nearest of the six cities, or null when the point is outside the region. */
export function cityFromPoint(lat: number, lon: number): CityId | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  let best: CityId | null = null;
  let bestMiles = REGION_MILES;
  (Object.keys(CENTERS) as CityId[]).forEach((id) => {
    const center = CENTERS[id];
    const distance = miles(lat, lon, center.lat, center.lon);
    if (distance <= bestMiles) {
      bestMiles = distance;
      best = id;
    }
  });
  return best;
}

function digits(value: string): string {
  return value.replace(/\D/g, "").slice(0, 5);
}

/** Map a US ZIP to a home city. Unknown and out-of-region ZIPs return null. */
export function cityFromZip(value: string): CityId | null {
  const zip = digits(value);
  if (zip.length < 5) return null;
  const named = NAMED[zip];
  if (named) return named;
  const point = ZIP3_POINT.get(zip.slice(0, 3));
  if (!point) return null;
  return cityFromPoint(point.lat, point.lon);
}

/**
 * Cloudflare's request.cf hint. Coordinates win when they are present.
 * A missing hint, a non-US country, or a point outside the six cities returns null.
 */
export function cityFromGeo(hint: GeoHint): CityId | null {
  const country = (hint.country ?? "").trim().toUpperCase();
  if (country && country !== "US") return null;
  const lat = hint.latitude;
  const lon = hint.longitude;
  if (typeof lat === "number" && typeof lon === "number" && (lat !== 0 || lon !== 0)) {
    return cityFromPoint(lat, lon);
  }
  if (hint.postalCode) return cityFromZip(hint.postalCode);
  return null;
}
