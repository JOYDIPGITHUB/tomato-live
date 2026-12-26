
import type { Request, Response } from "express";
import crypto from "node:crypto";
import {
  PaymentStatus,
  Prisma,
} from "../../../generated/prisma/client.js";
import { prisma } from "../../config/database.js";

const PAYMENT_SECRET = process.env.PAYMENT_WEBHOOK_SECRET;

type RawBodyRequest = Request & {
  rawBody?: Buffer;
};

export const paymentWebhook = async (
  req: RawBodyRequest,
  res: Response
) => {
  try {
    if (!PAYMENT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "Payment webhook secret is not configured",
      });
    }

    const signatureHeader = req.header("X-Signature");

    if (!signatureHeader || !req.rawBody) {
      return res.status(400).json({
        success: false,
        message: "Missing signature or raw request body",
      });
    }

    const timestampMatch = signatureHeader.match(/(?:^|,)t=(\d+)/);
    const signatureMatch = signatureHeader.match(
      /(?:^|,)v1=([a-f0-9]{64})(?:,|$)/i
    );

    if (!timestampMatch || !signatureMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid signature format",
      });
    }

    const timestamp = Number(timestampMatch[1]);
    const now = Math.floor(Date.now() / 1000);

    if (
      !Number.isSafeInteger(timestamp) ||
      Math.abs(now - timestamp) > 300
    ) {
      return res.status(401).json({
        success: false,
        message: "Webhook timestamp is expired or invalid",
      });
    }

    const expectedSignature = crypto
      .createHmac("sha256", PAYMENT_SECRET)
      .update(`${timestamp}.${req.rawBody.toString("utf8")}`)
      .digest("hex");

    const received = Buffer.from(signatureMatch[1], "hex");
    const expected = Buffer.from(expectedSignature, "hex");

    if (
      received.length !== expected.length ||
      !crypto.timingSafeEqual(received, expected)
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid webhook signature",
      });
    }

    const body = req.body;

    if (
      !body ||
      typeof body.id !== "string" ||
      body.type !== "payment.succeeded" ||
      typeof body.data?.order_id !== "string" ||
      typeof body.data?.amount !== "number" ||
      !Number.isFinite(body.data.amount)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment webhook payload",
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const existingEvent = await tx.paymentWebhookEvent.findUnique({
        where: { id: body.id },
      });

      if (existingEvent) {
        return { duplicate: true };
      }

      const order = await tx.order.findUnique({
        where: { id: body.data.order_id },
        include: { payment: true },
      });

      if (!order || !order.payment) {
        throw new Error("PAYMENT_NOT_FOUND");
      }

      if (Number(order.total) !== body.data.amount) {
        throw new Error("PAYMENT_AMOUNT_MISMATCH");
      }

      await tx.payment.update({
        where: { orderId: order.id },
        data: { status: PaymentStatus.SUCCEEDED },
      });

      await tx.paymentWebhookEvent.create({
        data: {
          id: body.id,
          type: body.type,
          orderId: order.id,
          payload: body,
        },
      });

      return { duplicate: false };
    });

    return res.status(200).json({
      success: true,
      message: result.duplicate
        ? "Webhook already processed"
        : "Payment processed successfully",
    });
  } catch (error) {
    // Concurrent duplicate webhook requests may hit the unique constraint.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return res.status(200).json({
        success: true,
        message: "Webhook already processed",
      });
    }

    if (
      error instanceof Error &&
      error.message === "PAYMENT_NOT_FOUND"
    ) {
      return res.status(404).json({
        success: false,
        message: "Order or payment not found",
      });
    }

    if (
      error instanceof Error &&
      error.message === "PAYMENT_AMOUNT_MISMATCH"
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment amount does not match order total",
      });
    }

    console.error("Payment webhook error:", error);

    return res.status(500).json({
      success: false,
      message: "Payment webhook processing failed",
    });
  }
};
