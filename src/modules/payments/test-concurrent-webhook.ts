
import "dotenv/config";
import crypto from "node:crypto";
import { prisma } from "../../config/database.js";

const PAYMENT_SECRET = process.env.PAYMENT_WEBHOOK_SECRET;

const ORDER_ID = "dfea3912-b983-4dee-a869-a418593b6424";

async function testConcurrentWebhook() {
  try {
    if (!PAYMENT_SECRET) {
      throw new Error("PAYMENT_WEBHOOK_SECRET is missing");
    }

    const order = await prisma.order.findUnique({
      where: { id: ORDER_ID },
      include: { payment: true },
    });

    if (!order || !order.payment) {
      throw new Error("Test order or payment not found");
    }

    if (order.payment.status !== "PENDING") {
      throw new Error(
        `Expected PENDING payment, found ${order.payment.status}. Use a new unpaid order.`
      );
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const eventId = `evt-concurrent-${Date.now()}`;

    const payload = {
      id: eventId,
      type: "payment.succeeded",
      data: {
        order_id: order.id,
        amount: Number(order.total),
      },
    };

    const rawBody = JSON.stringify(payload);

    const signature = crypto
      .createHmac("sha256", PAYMENT_SECRET)
      .update(`${timestamp}.${rawBody}`)
      .digest("hex");

    const headers = {
      "Content-Type": "application/json",
      "X-Signature": `t=${timestamp},v1=${signature}`,
    };

    console.log("Sending two simultaneous webhook requests...");

    const responses = await Promise.all([
      fetch("http://localhost:3000/api/payments/webhook", {
        method: "POST",
        headers,
        body: rawBody,
      }),
      fetch("http://localhost:3000/api/payments/webhook", {
        method: "POST",
        headers,
        body: rawBody,
      }),
    ]);

    for (let i = 0; i < responses.length; i++) {
      console.log(`Request ${i + 1}:`, responses[i].status);
      console.log(await responses[i].json());
    }

    const updatedPayment = await prisma.payment.findUnique({
      where: { orderId: order.id },
    });

    const eventCount = await prisma.paymentWebhookEvent.count({
      where: { id: eventId },
    });

    console.log("\nFinal verification:");
    console.log("Payment status:", updatedPayment?.status);
    console.log("Webhook event records:", eventCount);

  } catch (error) {
    console.error("Test failed:", error);
  } finally {
    await prisma.$disconnect();
  }
}

testConcurrentWebhook();
