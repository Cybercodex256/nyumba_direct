import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  updateDoc,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { db } from "../config/firebase";
import {
  isWithinUgandaBounds,
  type PropertyListing,
  type PropertyStatus,
  type PropertyWizardInput,
} from "../types/property";

export async function fetchLandlordProperties(
  landlordId: string
): Promise<PropertyListing[]> {
  const q = query(
    collection(db, "properties"),
    where("landlordId", "==", landlordId),
    limit(50)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PropertyListing, "id">),
    }))
    .filter((item) => !item.isDeleted)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export interface ActivePropertiesPage {
  items: PropertyListing[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
  usedFallbackIndex: boolean;
}

export async function fetchActivePropertiesPage(options?: {
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
}): Promise<ActivePropertiesPage> {
  const pageSize = Math.max(1, options?.pageSize ?? 4);
  const cursor = options?.cursor ?? null;

  const runPagedQuery = async (withUpdatedAtOrder: boolean) => {
    const constraints = withUpdatedAtOrder
      ? [
          where("status", "==", "active"),
          where("isDeleted", "==", false),
          orderBy("updatedAt", "desc"),
          ...(cursor ? [startAfter(cursor)] : []),
          limit(pageSize + 1),
        ]
      : [
          where("status", "==", "active"),
          where("isDeleted", "==", false),
          ...(cursor ? [startAfter(cursor)] : []),
          limit(pageSize + 1),
        ];

    const snap = await getDocs(
      query(collection(db, "properties"), ...constraints)
    );
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    const items = pageDocs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PropertyListing, "id">),
      }))
      .filter((item) => item.status === "active" && item.isDeleted === false);

    return {
      items,
      lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore,
      usedFallbackIndex: !withUpdatedAtOrder,
    };
  };

  try {
    return await runPagedQuery(true);
  } catch (error) {
    const code =
      typeof error === "object" && error && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    const msg = error instanceof Error ? error.message : String(error);
    if (
      code.includes("failed-precondition") ||
      msg.toLowerCase().includes("index")
    ) {
      return runPagedQuery(false);
    }
    throw error;
  }
}

export async function createPropertyListing(
  landlordId: string,
  isLandlordVerified: boolean,
  input: PropertyWizardInput
): Promise<PropertyListing> {
  if (!isLandlordVerified) {
    throw new Error("Only verified landlords can publish property listings.");
  }
  if (input.media.length < 3) {
    throw new Error("At least 3 compressed photos are required before publishing.");
  }
  if (input.priceUgx <= 0) {
    throw new Error("Enter a valid positive UGX rent amount.");
  }
  if (!isWithinUgandaBounds(input.location.latitude, input.location.longitude)) {
    throw new Error("Selected map pin must be located within Uganda.");
  }

  const now = new Date().toISOString();
  const payload: Omit<PropertyListing, "id"> = {
    landlordId,
    title: input.title.trim(),
    description: input.description.trim(),
    category: input.category,
    priceUgx: Math.round(input.priceUgx),
    billingCycle: input.billingCycle,
    utilities: input.utilities,
    securityFeatures: input.securityFeatures,
    location: input.location,
    media: input.media,
    status: "active",
    isDeleted: false,
    reportCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  const docRef = await addDoc(collection(db, "properties"), payload);
  return { id: docRef.id, ...payload };
}

async function assertPropertyOwnership(
  propertyId: string,
  currentUserId: string,
  isAdmin = false
): Promise<void> {
  const ref = doc(db, "properties", propertyId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    throw new Error("Property listing not found.");
  }
  const data = snap.data() as PropertyListing;
  if (data.landlordId !== currentUserId && !isAdmin) {
    throw new Error("Permission denied: you do not own this property listing.");
  }
}

export async function updatePropertyListing(
  propertyId: string,
  currentUserId: string,
  input: PropertyWizardInput,
  isAdmin = false
): Promise<void> {
  await assertPropertyOwnership(propertyId, currentUserId, isAdmin);
  if (input.media.length < 3) {
    throw new Error("At least 3 compressed photos are required.");
  }

  await updateDoc(doc(db, "properties", propertyId), {
    title: input.title.trim(),
    description: input.description.trim(),
    category: input.category,
    priceUgx: Math.round(input.priceUgx),
    billingCycle: input.billingCycle,
    utilities: input.utilities,
    securityFeatures: input.securityFeatures,
    location: input.location,
    media: input.media,
    updatedAt: new Date().toISOString(),
  });
}

export async function togglePropertyLifecycleStatus(
  propertyId: string,
  currentUserId: string,
  nextStatus: Extract<PropertyStatus, "active" | "rented">,
  isAdmin = false
): Promise<void> {
  await assertPropertyOwnership(propertyId, currentUserId, isAdmin);
  await updateDoc(doc(db, "properties", propertyId), {
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  });
}

export async function softDeletePropertyListing(
  propertyId: string,
  currentUserId: string,
  isAdmin = false
): Promise<void> {
  await assertPropertyOwnership(propertyId, currentUserId, isAdmin);
  await updateDoc(doc(db, "properties", propertyId), {
    isDeleted: true,
    updatedAt: new Date().toISOString(),
  });
}
