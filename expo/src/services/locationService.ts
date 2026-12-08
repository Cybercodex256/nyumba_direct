import {
  UGANDA_DISTRICT_COORDS,
  isWithinUgandaBounds,
  type PropertyDistrict,
} from "../types/property";

export interface GeocodedPlace {
  id: string;
  name: string;
  displayName: string;
  parishZone: string;
  districtLabel: string;
  matchedDistrict?: PropertyDistrict;
  latitude: number;
  longitude: number;
  category?: string;
  source: "nominatim" | "coordinates";
}

interface NominatimAddress {
  road?: string;
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  village?: string;
  town?: string;
  city_district?: string;
  city?: string;
  county?: string;
  state_district?: string;
  state?: string;
}

interface NominatimItem {
  place_id?: number | string;
  lat: string;
  lon: string;
  name?: string;
  display_name?: string;
  type?: string;
  category?: string;
  addresstype?: string;
  address?: NominatimAddress;
}

const NOMINATIM_SEARCH_ENDPOINT = "https://nominatim.openstreetmap.org/search";
const NOMINATIM_REVERSE_ENDPOINT = "https://nominatim.openstreetmap.org/reverse";

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((earthRadiusKm * c).toFixed(1));
}

export function inferMatchedDistrict(
  text: string,
  lat?: number,
  lng?: number
): PropertyDistrict | undefined {
  const lower = text.toLowerCase();
  if (lower.includes("entebbe")) return "Entebbe";
  if (
    lower.includes("wakiso") ||
    lower.includes("kira") ||
    lower.includes("nsangi") ||
    lower.includes("nansana")
  ) {
    return "Wakiso";
  }
  if (lower.includes("mukono") || lower.includes("seeta")) return "Mukono";
  if (
    lower.includes("kampala") ||
    lower.includes("nakawa") ||
    lower.includes("makindye") ||
    lower.includes("kawempe") ||
    lower.includes("rubaga")
  ) {
    return "Kampala";
  }

  if (typeof lat === "number" && typeof lng === "number") {
    let closest: PropertyDistrict = "Kampala";
    let bestDist = Infinity;
    (Object.keys(UGANDA_DISTRICT_COORDS) as PropertyDistrict[]).forEach(
      (district) => {
        const c = UGANDA_DISTRICT_COORDS[district];
        const d = calculateDistanceKm(lat, lng, c.latitude, c.longitude);
        if (d < bestDist) {
          bestDist = d;
          closest = district;
        }
      }
    );
    return closest;
  }

  return undefined;
}

function mapNominatimItem(item: NominatimItem, idx: number): GeocodedPlace | null {
  const lat = Number.parseFloat(item.lat);
  const lng = Number.parseFloat(item.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const addr = item.address ?? {};
  const parishZone =
    addr.neighbourhood ||
    addr.suburb ||
    addr.quarter ||
    addr.village ||
    addr.town ||
    addr.city_district ||
    item.name ||
    (item.display_name?.split(",")[0] ?? "Uganda");

  const districtLabel =
    addr.city ||
    addr.state_district ||
    addr.county ||
    addr.state ||
    inferMatchedDistrict(item.display_name ?? "", lat, lng) ||
    "Uganda";

  const primaryName =
    item.name ||
    addr.road ||
    parishZone ||
    item.display_name?.split(",")[0] ||
    `${lat.toFixed(4)}, ${lng.toFixed(4)}`;

  const displayName =
    item.display_name || `${primaryName}, ${districtLabel}, Uganda`;

  return {
    id: String(item.place_id ?? `loc_${idx}_${lat}_${lng}`),
    name: primaryName,
    displayName,
    parishZone,
    districtLabel,
    matchedDistrict: inferMatchedDistrict(
      `${parishZone} ${districtLabel} ${displayName}`,
      lat,
      lng
    ),
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
    category: item.addresstype || item.type || item.category,
    source: "nominatim",
  };
}

export async function searchUgandaLocations(
  query: string
): Promise<GeocodedPlace[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const params = new URLSearchParams({
    q: trimmed,
    format: "jsonv2",
    addressdetails: "1",
    countrycodes: "ug",
    limit: "6",
    "accept-language": "en",
  });

  const response = await fetch(`${NOMINATIM_SEARCH_ENDPOINT}?${params.toString()}`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "User-Agent": "NyumbaDirectUganda/1.0",
    },
  });

  if (!response.ok) {
    throw new Error(`Location lookup returned HTTP ${response.status}`);
  }

  const raw = (await response.json()) as NominatimItem[];
  if (!Array.isArray(raw)) return [];

  return raw
    .map((item, idx) => mapNominatimItem(item, idx))
    .filter((item): item is GeocodedPlace => Boolean(item));
}

export async function reverseGeocodeLocation(
  latitude: number,
  longitude: number
): Promise<GeocodedPlace> {
  const safeLat = Number(latitude.toFixed(6));
  const safeLng = Number(longitude.toFixed(6));

  const fallbackDistrict =
    inferMatchedDistrict("", safeLat, safeLng) ?? "Kampala";

  const fallbackPlace: GeocodedPlace = {
    id: `coord_${safeLat}_${safeLng}`,
    name: isWithinUgandaBounds(safeLat, safeLng)
      ? `${fallbackDistrict} Area`
      : "Pinned Coordinates",
    displayName: `${fallbackDistrict}, Uganda (${safeLat.toFixed(4)}, ${safeLng.toFixed(4)})`,
    parishZone: fallbackDistrict,
    districtLabel: fallbackDistrict,
    matchedDistrict: fallbackDistrict,
    latitude: safeLat,
    longitude: safeLng,
    source: "coordinates",
  };

  try {
    const params = new URLSearchParams({
      lat: String(safeLat),
      lon: String(safeLng),
      format: "jsonv2",
      addressdetails: "1",
      zoom: "17",
      "accept-language": "en",
    });

    const response = await fetch(
      `${NOMINATIM_REVERSE_ENDPOINT}?${params.toString()}`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": "NyumbaDirectUganda/1.0",
        },
      }
    );

    if (!response.ok) {
      return fallbackPlace;
    }

    const data = (await response.json()) as NominatimItem;
    const mapped = mapNominatimItem(data, 0);
    return mapped ?? fallbackPlace;
  } catch {
    return fallbackPlace;
  }
}
