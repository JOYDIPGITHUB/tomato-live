
import type { Response } from "express";
import { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../config/database.js";
import type { AuthRequest } from "../../middleware/auth.middleware.js";
import {
  createOrderSchema,
  updateOrderStatusSchema,
} from "./order.schemas.js";
import { enqueueOrderDispatch } from "../dispatch/dispatch.queue.js";
import { calculateETA } from "./order-tracking.service.js";

export const createOrder = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    if (!req.user || req.user.role !== "CUSTOMER") {
      return res.status(403).json({
        success: false,
        message: "Only customers can create orders",
      });
    }

    const idempotencyKey = req.header("Idempotency-Key");

    if (!idempotencyKey || idempotencyKey.length > 255) {
      return res.status(400).json({
        success: false,
        message: "A valid Idempotency-Key header is required",
      });
    }

    const parsed = createOrderSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid order data",
        errors: parsed.error.flatten(),
      });
    }

    const {
      restaurantId,
      deliveryAddress,
      deliveryLat,
      deliveryLng,
      items,
    } = parsed.data;

    const total = items.reduce(
      (sum, item) => sum + item.quantity * item.unitPrice,
      0
    );

    if (!Number.isFinite(total) || total <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid order total",
      });
    }

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
    });

    if (!restaurant || !restaurant.isActive) {
      return res.status(404).json({
        success: false,
        message: "Restaurant not found or inactive",
      });
    }

    const existingOrder = await prisma.order.findUnique({
      where: {
        customerId_idempotencyKey: {
          customerId: req.user.id,
          idempotencyKey,
        },
      },
      include: {
        items: true,
        payment: true,
      },
    });

    if (existingOrder) {
      return res.status(200).json({
        success: true,
        message: "Order already exists",
        order: existingOrder,
      });
    }

    const order = await prisma.$transaction(async (tx) => {
      const createdOrder = await tx.order.create({
        data: {
          customerId: req.user!.id,
          restaurantId,
          idempotencyKey,
          deliveryAddress,
          deliveryLat,
          deliveryLng,
          total: new Prisma.Decimal(total.toFixed(2)),
          status: "PLACED",
          items: {
            create: items.map((item) => ({
              name: item.name,
              quantity: item.quantity,
              unitPrice: new Prisma.Decimal(item.unitPrice.toFixed(2)),
            })),
          },
        },
        include: {
          items: true,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: createdOrder.id,
          actorId: req.user!.id,
          status: "PLACED",
          note: "Order created",
        },
      });

      // Create a pending payment for this order.
      await tx.payment.create({
        data: {
          orderId: createdOrder.id,
          amount: new Prisma.Decimal(total.toFixed(2)),
          status: "PENDING",
        },
      });

      return createdOrder;
    });

    return res.status(201).json({
      success: true,
      message: "Order created successfully",
      order,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const idempotencyKey = req.header("Idempotency-Key");

      const existingOrder = await prisma.order.findUnique({
        where: {
          customerId_idempotencyKey: {
            customerId: req.user!.id,
            idempotencyKey: idempotencyKey!,
          },
        },
        include: { items: true },
      });

      if (existingOrder) {
        return res.status(200).json({
          success: true,
          message: "Order already exists",
          order: existingOrder,
        });
      }
    }

    console.error("Create order error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create order",
    });
  }
};

export const getOrder = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const orderId = req.params.id;

    if (typeof orderId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID",
      });
    }

    const order = await prisma.order.findUnique({
      where: {
        id: orderId,
      },
      include: {
        items: true,
        history: {
          orderBy: {
            createdAt: "asc",
          },
        },
        restaurant: true,
        assignedRider: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                phone: true,
              },
            },
          },
        },
      },
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    const isCustomer = order.customerId === req.user.id;

    const isRestaurantOwner =
      order.restaurant.ownerId === req.user.id;

    const isAssignedRider =
      order.assignedRider?.userId === req.user.id;

    const isAdmin = req.user.role === "ADMIN";

    if (
      !isCustomer &&
      !isRestaurantOwner &&
      !isAssignedRider &&
      !isAdmin
    ) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view this order",
      });
    }

    return res.status(200).json({
      success: true,
      order,
    });
  } catch (error) {
    console.error("Get order error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve order",
    });
  }
};

export const updateOrderStatus = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const orderId = req.params.id;

    if (typeof orderId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID",
      });
    }

    const parsed = updateOrderStatusSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid status",
        errors: parsed.error.flatten(),
      });
    }

    const newStatus = parsed.data.status;

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        restaurant: true,
        payment: true,
      },
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    // Payment must succeed before restaurant acceptance.
    if (
      newStatus === "ACCEPTED" &&
      order.payment?.status !== "SUCCEEDED"
    ) {
      return res.status(402).json({
        success: false,
        message: "Payment is required before accepting this order",
        paymentStatus: order.payment?.status ?? "NOT_FOUND",
      });
    }

    const allowedTransitions: Record<string, string[]> = {
      PLACED: ["ACCEPTED", "CANCELLED"],
      ACCEPTED: ["READY"],
      READY: ["PICKED_UP"],
      PICKED_UP: ["DELIVERED"],
      DELIVERED: [],
      CANCELLED: [],
    };

    if (!allowedTransitions[order.status]?.includes(newStatus)) {
      return res.status(400).json({
        success: false,
        message: `Invalid transition from ${order.status} to ${newStatus}`,
      });
    }

    const isRestaurantOwner =
      order.restaurant.ownerId === req.user.id;

    const isAssignedRider =
      order.assignedRiderId !== null &&
      (await prisma.riderProfile.findFirst({
        where: {
          id: order.assignedRiderId,
          userId: req.user.id,
        },
      })) !== null;

    const isCustomer = order.customerId === req.user.id;
    const isAdmin = req.user.role === "ADMIN";

    const authorized =
      isAdmin ||
      (isRestaurantOwner &&
        ["ACCEPTED", "READY"].includes(newStatus)) ||
      (isAssignedRider &&
        ["PICKED_UP", "DELIVERED"].includes(newStatus)) ||
      (isCustomer &&
        newStatus === "CANCELLED" &&
        order.status === "PLACED");

    if (!authorized) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to update this order",
      });
    }

    // Atomic conditional update prevents concurrent transitions.
    const updatedOrder = await prisma.$transaction(async (tx) => {
      const result = await tx.order.updateMany({
        where: {
          id: orderId,
          status: order.status,
        },
        data: {
          status: newStatus,
        },
      });

      if (result.count !== 1) {
        throw new Error("ORDER_STATUS_CONFLICT");
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          actorId: req.user!.id,
          status: newStatus,
          note: `Status changed to ${newStatus}`,
        },
      });

      return tx.order.findUnique({
        where: { id: orderId },
      });
    });

    // Automatically enqueue dispatch when an order becomes READY.
    if (newStatus === "READY") {
      try {
        await enqueueOrderDispatch(orderId);
      } catch (dispatchError) {
        console.error(
          "Failed to enqueue order dispatch:",
          dispatchError
        );
      }
    }

    return res.status(200).json({
      success: true,
      message: "Order status updated successfully",
      order: updatedOrder,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "ORDER_STATUS_CONFLICT"
    ) {
      return res.status(409).json({
        success: false,
        message: "Order status was already changed by another request",
      });
    }

    console.error("Update order status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update order status",
    });
  }
};


export const trackOrder = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const orderId = req.params.id;

    if (typeof orderId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID",
      });
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        restaurant: true,
        assignedRider: {
          include: {
            user: {
              select: { id: true },
            },
            locations: {
              orderBy: { recordedAt: "desc" },
              take: 1,
            },
          },
        },
      },
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    const authorized =
      order.customerId === req.user.id ||
      order.restaurant.ownerId === req.user.id ||
      order.assignedRider?.userId === req.user.id ||
      req.user.role === "ADMIN";

    if (!authorized) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to track this order",
      });
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    res.write("retry: 3000\n\n");

    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const cleanup = () => {
      stopped = true;

      if (timer) {
        clearTimeout(timer);
      }
    };

    req.on("close", cleanup);

    const sendUpdate = async () => {
      if (stopped) return;

      try {
        const currentOrder = await prisma.order.findUnique({
          where: { id: orderId },
          include: {
            assignedRider: {
              include: {
                locations: {
                  orderBy: { recordedAt: "desc" },
                  take: 1,
                },
              },
            },
          },
        });

        if (!currentOrder) {
          res.write(
            `event: error\ndata: ${JSON.stringify({
              message: "Order not found",
            })}\n\n`
          );
          cleanup();
          res.end();
          return;
        }

        const latestLocation =
          currentOrder.assignedRider?.locations[0];

          const hasRiderLocation =
  latestLocation !== undefined;

const eta = hasRiderLocation
  ? calculateETA(
      latestLocation.latitude,
      latestLocation.longitude,
      currentOrder.deliveryLat,
      currentOrder.deliveryLng
    )
  : null;

        const payload = {
  orderId: currentOrder.id,
  status: currentOrder.status,
  updatedAt: currentOrder.updatedAt,

  rider: currentOrder.assignedRider
    ? {
        latitude: latestLocation?.latitude ?? null,
        longitude: latestLocation?.longitude ?? null,
        lastSeenAt: latestLocation?.recordedAt ?? null,
      }
    : null,

  eta: eta
    ? {
        distanceKm: eta.distanceKm,
        estimatedMinutes: eta.estimatedMinutes,
        method: "STRAIGHT_LINE_ESTIMATE",
      }
    : null,
};

        res.write(
          `event: tracking\ndata: ${JSON.stringify(payload)}\n\n`
        );

        if (
          currentOrder.status === "DELIVERED" ||
          currentOrder.status === "CANCELLED"
        ) {
          cleanup();
          res.end();
          return;
        }
      } catch (error) {
        console.error("Order tracking error:", error);
        cleanup();
        res.end();
        return;
      }

      if (!stopped) {
        timer = setTimeout(sendUpdate, 2000);
      }
    };

    await sendUpdate();
  } catch (error) {
    console.error("Track order error:", error);

    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        message: "Unable to track order",
      });
    }

    res.end();
  }
};

