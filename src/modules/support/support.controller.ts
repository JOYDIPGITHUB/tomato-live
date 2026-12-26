
import type { Response } from "express";
import { prisma } from "../../config/database.js";
import type { AuthRequest } from "../../middleware/auth.middleware.js";
import { supportAskSchema } from "./support.schemas.js";
import { analyzeOrderDelay } from "./support.service.js";
import { generateSupportAnswer } from "./gemini.service.js";

export const askSupport = async (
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

    const parsed = supportAskSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid support request",
        errors: parsed.error.flatten(),
      });
    }

    const { orderId, question } = parsed.data;

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        restaurant: {
          select: {
            ownerId: true,
            name: true,
          },
        },
        assignedRider: {
          select: {
            userId: true,
            locations: {
              orderBy: {
                recordedAt: "desc",
              },
              take: 1,
              select: {
                latitude: true,
                longitude: true,
                recordedAt: true,
              },
            },
          },
        },
        history: {
          orderBy: {
            createdAt: "asc",
          },
          select: {
            status: true,
            createdAt: true,
            note: true,
          },
        },
        payment: {
          select: {
            status: true,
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
        message: "You are not authorized to access this order",
      });
    }

    const delayAnalysis = analyzeOrderDelay({
      status: order.status,
      createdAt: order.createdAt,
      history: order.history,
    });

    const latestLocation =
      order.assignedRider?.locations[0] ?? null;

    const aiResult = await generateSupportAnswer(question, {
      order: {
        id: order.id,
        status: order.status,
        total: order.total.toString(),
        paymentStatus: order.payment?.status ?? "NOT_FOUND",
        restaurantName: order.restaurant.name,
        createdAt: order.createdAt,
        history: order.history,
        rider: latestLocation
          ? {
              latitude: latestLocation.latitude,
              longitude: latestLocation.longitude,
              lastSeenAt: latestLocation.recordedAt,
            }
          : null,
      },
    });

    return res.status(200).json({
      success: true,
      message: "AI support response generated successfully",
      data: {
        orderId: order.id,
        orderStatus: order.status,
        paymentStatus: order.payment?.status ?? "NOT_FOUND",
        question,
        answer: aiResult.answer,
        aiPowered: true,
        toolsUsed: aiResult.toolsUsed,
        delay: delayAnalysis,
        restaurant: order.restaurant.name,
        lastStatusUpdate:
          order.history.length > 0
            ? order.history[order.history.length - 1].createdAt
            : order.createdAt,
        statusHistory: order.history,
        riderLocation: latestLocation
          ? {
              latitude: latestLocation.latitude,
              longitude: latestLocation.longitude,
              recordedAt: latestLocation.recordedAt,
            }
          : null,
      },
    });
  } catch (error) {
    console.error("AI support request error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to generate AI support response",
    });
  }
};
