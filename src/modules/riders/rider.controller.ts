
import type { Response } from "express";
import { prisma } from "../../config/database.js";
import { redis } from "../../config/redis.js";
import { OfferStatus, OrderStatus } from "../../../generated/prisma/client.js";
import { updateRiderLocationSchema } from "./rider.schemas.js";
import type { AuthRequest } from "../../middleware/auth.middleware.js";

export const updateRiderLocation = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const riderId = req.params.id;

    if (typeof riderId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid rider ID",
      });
    }

    const rider = await prisma.riderProfile.findUnique({
      where: { id: riderId },
    });

    if (!rider) {
      return res.status(404).json({
        success: false,
        message: "Rider profile not found",
      });
    }

    if (rider.userId !== req.user?.id) {
      return res.status(403).json({
        success: false,
        message: "You can only update your own location",
      });
    }

    const validation = updateRiderLocationSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid location data",
        errors: validation.error.flatten(),
      });
    }

    const { latitude, longitude } = validation.data;

    const updatedRider = await prisma.riderProfile.update({
      where: { id: rider.id },
      data: {
        latitude,
        longitude,
        lastSeenAt: new Date(),
      },
    });

    await prisma.riderLocation.create({
      data: {
        riderId: rider.id,
        latitude,
        longitude,
      },
    });

    await redis.geoadd(
      "riders:locations",
      longitude,
      latitude,
      rider.id
    );

    return res.status(200).json({
      success: true,
      message: "Rider location updated successfully",
      location: {
        latitude: updatedRider.latitude,
        longitude: updatedRider.longitude,
        lastSeenAt: updatedRider.lastSeenAt,
      },
    });
  } catch (error) {
    console.error("Update rider location error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update rider location",
    });
  }
};

// Get pending offers for a rider
export const getRiderOffers = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const riderId = req.params.id;

    if (typeof riderId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid rider ID",
      });
    }

    const rider = await prisma.riderProfile.findUnique({
      where: { id: riderId },
    });

    if (!rider) {
      return res.status(404).json({
        success: false,
        message: "Rider profile not found",
      });
    }

    if (rider.userId !== req.user?.id) {
      return res.status(403).json({
        success: false,
        message: "You can only view your own offers",
      });
    }

    const offers = await prisma.riderOffer.findMany({
      where: {
        riderId,
        status: OfferStatus.PENDING,
        expiresAt: {
          gt: new Date(),
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        orderId: true,
      },
    });

    return res.status(200).json({
      offers: offers.map((offer) => ({
        offer_id: offer.id,
        order_id: offer.orderId,
      })),
    });
  } catch (error) {
    console.error("Get rider offers error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch rider offers",
    });
  }
};


export const acceptRiderOffer = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const riderId = req.params.id;
    const offerId = req.params.offerId;

    if (
      typeof riderId !== "string" ||
      typeof offerId !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid rider ID or offer ID",
      });
    }

    const rider = await prisma.riderProfile.findUnique({
      where: { id: riderId },
      select: { id: true, userId: true },
    });

    if (!rider) {
      return res.status(404).json({
        success: false,
        message: "Rider profile not found",
      });
    }

    if (rider.userId !== req.user?.id) {
      return res.status(403).json({
        success: false,
        message: "You can only accept your own offers",
      });
    }

    const initialOffer = await prisma.riderOffer.findUnique({
      where: { id: offerId },
      select: { orderId: true, riderId: true },
    });

    if (!initialOffer || initialOffer.riderId !== riderId) {
      return res.status(404).json({
        success: false,
        message: "Offer not found",
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      // Lock the order first to prevent simultaneous assignments.
      const lockedOrders = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "Order"
        WHERE id = ${initialOffer.orderId}
        FOR UPDATE
      `;

      if (lockedOrders.length === 0) {
        return { success: false as const, reason: "ORDER_NOT_FOUND" };
      }

      // Lock the rider to protect capacity during concurrent acceptance.
      const lockedRiders = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "RiderProfile"
        WHERE id = ${riderId}
        FOR UPDATE
      `;

      if (lockedRiders.length === 0) {
        return { success: false as const, reason: "RIDER_NOT_FOUND" };
      }

      const offer = await tx.riderOffer.findUnique({
        where: { id: offerId },
      });

      if (
        !offer ||
        offer.riderId !== riderId ||
        offer.orderId !== initialOffer.orderId
      ) {
        return { success: false as const, reason: "OFFER_NOT_FOUND" };
      }

      if (offer.status !== OfferStatus.PENDING) {
        return { success: false as const, reason: "OFFER_NOT_PENDING" };
      }

      if (offer.expiresAt <= new Date()) {
        await tx.riderOffer.update({
          where: { id: offerId },
          data: { status: OfferStatus.EXPIRED },
        });

        return { success: false as const, reason: "OFFER_EXPIRED" };
      }

      const currentOrder = await tx.order.findUnique({
        where: { id: offer.orderId },
      });

      if (!currentOrder) {
        return { success: false as const, reason: "ORDER_NOT_FOUND" };
      }

      if (
        currentOrder.status !== OrderStatus.READY ||
        currentOrder.assignedRiderId
      ) {
        return { success: false as const, reason: "ORDER_UNAVAILABLE" };
      }

      const currentRider = await tx.riderProfile.findUnique({
        where: { id: riderId },
      });

      if (
        !currentRider ||
        !currentRider.isAvailable ||
        !currentRider.lastSeenAt ||
        Date.now() - currentRider.lastSeenAt.getTime() > 60 * 1000
      ) {
        return { success: false as const, reason: "RIDER_UNAVAILABLE" };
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

      const otherPendingOffers = await tx.riderOffer.count({
        where: {
          riderId,
          id: { not: offerId },
          status: OfferStatus.PENDING,
          expiresAt: { gt: new Date() },
        },
      });

      if (activeOrders + otherPendingOffers >= currentRider.capacity) {
        return { success: false as const, reason: "RIDER_CAPACITY_FULL" };
      }

      // Assign the order atomically.
      const assigned = await tx.order.updateMany({
        where: {
          id: offer.orderId,
          status: OrderStatus.READY,
          assignedRiderId: null,
        },
        data: {
          assignedRiderId: riderId,
        },
      });

      if (assigned.count !== 1) {
        throw new Error("OFFER_ACCEPTANCE_RACE");
      }

      const accepted = await tx.riderOffer.updateMany({
        where: {
          id: offerId,
          status: OfferStatus.PENDING,
          expiresAt: { gt: new Date() },
        },
        data: {
          status: OfferStatus.ACCEPTED,
          respondedAt: new Date(),
        },
      });

      if (accepted.count !== 1) {
        throw new Error("OFFER_ACCEPTANCE_RACE");
      }

      // Reject other pending offers for this order.
      await tx.riderOffer.updateMany({
        where: {
          orderId: offer.orderId,
          id: { not: offerId },
          status: OfferStatus.PENDING,
        },
        data: {
          status: OfferStatus.REJECTED,
          respondedAt: new Date(),
        },
      });

      return {
        success: true as const,
        orderId: offer.orderId,
        riderId,
        offerId,
      };
    });

    if (!result.success) {
      const errors: Record<string, { status: number; message: string }> = {
        ORDER_NOT_FOUND: { status: 404, message: "Order not found" },
        RIDER_NOT_FOUND: { status: 404, message: "Rider not found" },
        OFFER_NOT_FOUND: { status: 404, message: "Offer not found" },
        OFFER_NOT_PENDING: { status: 409, message: "Offer is no longer pending" },
        OFFER_EXPIRED: { status: 410, message: "Offer has expired" },
        ORDER_UNAVAILABLE: { status: 409, message: "Order is no longer available" },
        RIDER_UNAVAILABLE: { status: 409, message: "Rider is offline or unavailable" },
        RIDER_CAPACITY_FULL: { status: 409, message: "Rider capacity is full" },
      };

      const error = errors[result.reason];

      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Offer accepted successfully",
      data: result,
    });
  } catch (error) {
    console.error("Accept rider offer error:", error);

    if (
      error instanceof Error &&
      error.message === "OFFER_ACCEPTANCE_RACE"
    ) {
      return res.status(409).json({
        success: false,
        message: "Offer was accepted or assigned by another request",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to accept rider offer",
    });
  }
};

