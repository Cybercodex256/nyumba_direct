import type { Sprint1ScreenId } from "./sprint1";

export type PropertyCategory =
  | "apartment"
  | "standalone_house"
  | "muzigo_single_room"
  | "hostel";

export type BillingCycle = "monthly" | "semester";

export type PropertyUtility =
  | "independent_yaka"
  | "shared_yaka"
  | "nwsc_water"
  | "water_tank";

export type PropertySecurityFeature =
  | "gate"
  | "askari"
  | "perimeter_wall";

export type PropertyDistrict =
  | "Kampala"
  | "Wakiso"
  | "Mukono"
  | "Entebbe";

export type PropertyStatus =
  | "active"
  | "rented"
  | "pending_review"
  | "rejected";

export interface PropertyLocation {
  latitude: number;
  longitude: number;
  parishZone: string;
  district: PropertyDistrict;
}

export interface PropertyMediaItem {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
}

export interface PropertyPhotoDraft {
  id: string;
  uri: string;
  fileName: string;
  mimeType: string;
  width?: number;
  height?: number;
  originalBytes?: number;
  compressedBytes?: number;
  rawFile?: File;
  uploadStatus: "ready" | "uploading" | "uploaded" | "error";
  cloudinaryUrl?: string;
  cloudinaryPublicId?: string;
  errorMessage?: string;
}

export interface PropertyListing {
  id: string;
  landlordId: string;
  title: string;
  description: string;
  category: PropertyCategory;
  priceUgx: number;
  billingCycle: BillingCycle;
  utilities: PropertyUtility[];
  securityFeatures: PropertySecurityFeature[];
  location: PropertyLocation;
  media: PropertyMediaItem[];
  status: PropertyStatus;
  isDeleted: boolean;
  reportCount: number;
  bedrooms?: number;
  createdAt: string;
  updatedAt: string;
}

export interface PropertyWizardInput {
  title: string;
  description: string;
  category: PropertyCategory;
  priceUgx: number;
  billingCycle: BillingCycle;
  utilities: PropertyUtility[];
  securityFeatures: PropertySecurityFeature[];
  location: PropertyLocation;
  media: PropertyMediaItem[];
}

export type AppScreenId =
  | Sprint1ScreenId
  | "tenant_browse"
  | "saved_wishlist"
  | "my_listings"
  | "listing_wizard";

export const UGANDA_DISTRICT_COORDS: Record<
  PropertyDistrict,
  { latitude: number; longitude: number }
> = {
  Kampala: { latitude: 0.3476, longitude: 32.5825 },
  Wakiso: { latitude: 0.4044, longitude: 32.4594 },
  Mukono: { latitude: 0.3533, longitude: 32.7553 },
  Entebbe: { latitude: 0.0512, longitude: 32.4637 },
};

export function isWithinUgandaBounds(lat: number, lng: number): boolean {
  return lat >= -1.5 && lat <= 4.3 && lng >= 29.5 && lng <= 35.1;
}
