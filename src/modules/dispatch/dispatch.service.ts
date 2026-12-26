
import { prisma } from "../../config/database.js";
import { redis } from "../../config/redis.js";
import {
  OrderStatus,
  OfferStatus,
} from "../../../generated/prisma/client.js";

const DISPATCH_RADIUS_KM = 5;
const RIDER_OFFLINE_THRESHOLD_MS = 60 * 1000;
const OFFER_TIMEOUT_MS = 30 * 1000;

export async function dispatchOrder(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { restaurant: true },
  });

  if (!order || order.status !== OrderStatus.READY) {
    return { offered: false, reason: "Order is not ready for dispatch" };
  }

  if (order.assignedRiderId) {
    return { offered: false, reason: "Order already has an assigned rider" };
  }

  const nearbyRiderResults = await redis.geosearch(
  "riders:locations",
  "FROMLONLAT",
  order.restaurant.longitude,
  order.restaurant.latitude,
  "BYRADIUS",
  DISPATCH_RADIUS_KM,
  "km",
  "ASC"
);

const nearbyRiderIds: string[] = nearbyRiderResults.filter(
  (id): id is string => typeof id === "string"
);

  if (nearbyRiderIds.length === 0) {
    return { offered: false, reason: "No nearby riders found" };
  }

  const cutoff = new Date(
    Date.now() - RIDER_OFFLINE_THRESHOLD_MS
  );

  const riders = await prisma.riderProfile.findMany({
    where: {
      id: { in: nearbyRiderIds },
      isAvailable: true,
      lastSeenAt: { gte: cutoff },
      latitude: { not: null },
      longitude: { not: null },
    },
  });

  const riderMap = new Map(
    riders.map((rider) => [rider.id, rider])
  );

  for (const riderId of nearbyRiderIds) {
    const rider = riderMap.get(riderId);

    if (!rider) continue;

    try {
      const offer = await prisma.$transaction(async (tx) => {
        // Lock the order so concurrent dispatch jobs cannot
        // create multiple simultaneous offers for the same order.
        const lockedOrders = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "Order"
          WHERE id = ${orderId}
          FOR UPDATE
        `;

        if (lockedOrders.length === 0) return null;

        const currentOrder = await tx.order.findUnique({
          where: { id: orderId },
        });

        if (
          !currentOrder ||
          currentOrder.status !== OrderStatus.READY ||
          currentOrder.assignedRiderId
        ) {
          return null;
        }

        const now = new Date();

await tx.riderOffer.updateMany({
  where: {
    orderId,
    status: OfferStatus.PENDING,
    expiresAt: { lte: now },
  },
  data: {
    status: OfferStatus.EXPIRED,
  },
});

const existingOffer = await tx.riderOffer.findFirst({
  where: {
    orderId,
    status: OfferStatus.PENDING,
    expiresAt: { gt: now },
  },
});

if (existingOffer) return null;

        // Lock the rider before checking capacity.
        const lockedRiders = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "RiderProfile"
          WHERE id = ${riderId}
          FOR UPDATE
        `;

        if (lockedRiders.length === 0) return null;

        const currentRider = await tx.riderProfile.findUnique({
          where: { id: riderId },
        });

        if (
          !currentRider ||
          !currentRider.isAvailable ||
          !currentRider.lastSeenAt ||
          Date.now() - currentRider.lastSeenAt.getTime() >
            RIDER_OFFLINE_THRESHOLD_MS
        ) {
          return null;
        }

        const activeOrders = await tx.order.count({
          where: {
            assignedRiderId: riderId,
            status: {
              in: [
                OrderStatus.ACCEPTED,
                OrderStatus.READY,
                OrderStatus.PICKED_UP,
              ],
            },
          },
        });

        const pendingOffers = await tx.riderOffer.count({
          where: {
            riderId,
            status: OfferStatus.PENDING,
            expiresAt: { gt: new Date() },
          },
        });

        if (activeOrders + pendingOffers >= currentRider.capacity) {
          return null;
        }

        return tx.riderOffer.create({
          data: {
            orderId,
            riderId,
            status: OfferStatus.PENDING,
            expiresAt: new Date(Date.now() + OFFER_TIMEOUT_MS),
          },
        });
      });

      if (offer) {
        return {
          offered: true,
          offerId: offer.id,
          riderId,
          expiresAt: offer.expiresAt,
        };
      }
    } catch (error) {
      console.error(`Dispatch failed for rider ${riderId}:`, error);
    }
  }

  return {
    offered: false,
    reason: "No eligible rider with available capacity",
  };
}
