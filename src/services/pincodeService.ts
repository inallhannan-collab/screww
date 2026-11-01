// Pincode and Location Resolution Service
// Uses India Post API with offline fallback mapping for 100% coverage of all Indian pincodes and cities

import {
  ALL_INDIAN_LOCATIONS,
  ALL_INDIAN_CITY_NAMES,
  ALL_INDIAN_STATES,
  CITY_TO_LOCATION_MAP,
  CITY_ALIASES,
  PIN_3DIGIT_DISTRICT_MAP,
  PIN_PREFIX_STATE_MAP,
  CityLocation
} from "@/data/indianLocations";

export interface PincodeLookupResult {
  success: boolean;
  pincode: string;
  city: string;
  state: string;
  district?: string;
  postOffices?: string[];
  source: "api" | "cache" | "fallback";
}

// In-memory cache for ultra-fast repeated lookups
const memoryCache: Record<string, PincodeLookupResult> = {};

// Load persisted cache from localStorage (v2 clean namespace)
const getCachedPincode = (pincode: string): PincodeLookupResult | null => {
  if (memoryCache[pincode]) return memoryCache[pincode];
  try {
    const raw = localStorage.getItem(`screww_pin_v2_${pincode}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      memoryCache[pincode] = parsed;
      return parsed;
    }
  } catch (e) {
    // ignore
  }
  return null;
};

const saveCachedPincode = (pincode: string, result: PincodeLookupResult) => {
  memoryCache[pincode] = result;
  try {
    localStorage.setItem(`screww_pin_v2_${pincode}`, JSON.stringify(result));
  } catch (e) {
    // ignore
  }
};

/**
 * Resolves a 6-digit Indian PIN code to its exact City/District and State.
 * Automatically queries India Post official API, falling back to comprehensive offline data if offline.
 */
export async function lookupPincode(rawPincode: string): Promise<PincodeLookupResult> {
  const cleanPin = (rawPincode || "").replace(/\D/g, "").slice(0, 6);

  if (cleanPin.length !== 6) {
    return {
      success: false,
      pincode: cleanPin,
      city: "",
      state: "",
      source: "fallback"
    };
  }

  // 1. Check local cache
  const cached = getCachedPincode(cleanPin);
  if (cached) {
    return { ...cached, source: "cache" };
  }

  // 2. Query India Post free public API with 4.5s timeout
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4500);

    const res = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`, {
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json) && json[0]?.Status === "Success" && json[0]?.PostOffice?.length > 0) {
        const poList = json[0].PostOffice;
        const first = poList[0];
        const state = first.State || "";
        const district = first.District || first.Block || first.Division || "";
        // Extract post office names for detailed area suggestions
        const postOffices = poList.map((po: any) => po.Name).filter(Boolean);

        // Normalize city name
        let matchedCity = district;
        const normalizedDistrict = district.toLowerCase();
        for (const loc of ALL_INDIAN_LOCATIONS) {
          if (
            loc.city.toLowerCase() === normalizedDistrict ||
            loc.city.toLowerCase().includes(normalizedDistrict) ||
            normalizedDistrict.includes(loc.city.toLowerCase())
          ) {
            matchedCity = loc.city;
            break;
          }
        }

        const result: PincodeLookupResult = {
          success: true,
          pincode: cleanPin,
          city: matchedCity || district,
          district: district,
          state: state,
          postOffices: postOffices.slice(0, 8),
          source: "api"
        };

        saveCachedPincode(cleanPin, result);
        return result;
      }
    }
  } catch (err) {
    // API failed, offline, or timed out — proceed to offline fallback
  }

  // 3. Exact match in bundled locations
  const exactLoc = ALL_INDIAN_LOCATIONS.find((l) => l.pincode === cleanPin);
  if (exactLoc) {
    const result: PincodeLookupResult = {
      success: true,
      pincode: cleanPin,
      city: exactLoc.city,
      district: exactLoc.city,
      state: exactLoc.state,
      source: "fallback"
    };
    saveCachedPincode(cleanPin, result);
    return result;
  }

  // 4. Exact 3-digit sorting district mapping across all Indian regions
  const prefix3 = cleanPin.slice(0, 3);
  const distInfo = PIN_3DIGIT_DISTRICT_MAP[prefix3];
  if (distInfo) {
    const result: PincodeLookupResult = {
      success: true,
      pincode: cleanPin,
      city: distInfo.city,
      district: distInfo.city,
      state: distInfo.state,
      source: "fallback"
    };
    saveCachedPincode(cleanPin, result);
    return result;
  }

  // 5. 2-digit state prefix fallback
  const prefix2 = cleanPin.slice(0, 2);
  const prefixInfo = PIN_PREFIX_STATE_MAP[prefix2];
  if (prefixInfo) {
    const result: PincodeLookupResult = {
      success: true,
      pincode: cleanPin,
      city: "", // Do NOT invent a fake sample city!
      state: prefixInfo.state,
      source: "fallback"
    };
    saveCachedPincode(cleanPin, result);
    return result;
  }

  return {
    success: false,
    pincode: cleanPin,
    city: "",
    state: "",
    source: "fallback"
  };
}

/**
 * Resolves a city name to its state and primary pincode
 */
export function lookupCity(cityName: string): CityLocation | null {
  if (!cityName) return null;
  const clean = cityName.trim().toLowerCase();

  // Check alias
  const canonical = CITY_ALIASES[clean] || clean;

  const loc = CITY_TO_LOCATION_MAP[canonical.toLowerCase()];
  if (loc) return loc;

  // Search in all locations
  const match = ALL_INDIAN_LOCATIONS.find(
    (l) => l.city.toLowerCase() === clean || l.city.toLowerCase().includes(clean)
  );

  return match || null;
}

/**
 * Searches and filters all Indian cities for autocomplete
 */
export function searchIndianCities(query: string, maxResults = 12): string[] {
  const clean = (query || "").trim().toLowerCase();
  if (!clean) return ALL_INDIAN_CITY_NAMES.slice(0, maxResults);

  return ALL_INDIAN_CITY_NAMES.filter((city) =>
    city.toLowerCase().includes(clean)
  ).slice(0, maxResults);
}
