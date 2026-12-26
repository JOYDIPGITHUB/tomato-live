import { z } from "zod";

export const createOrderSchema = z.object({
  restaurantId: z.string().uuid(),

  deliveryAddress: z.string().min(5).max(500),

  deliveryLat: z.number().min(-90).max(90),

  deliveryLng: z.number().min(-180).max(180),

  items: z.array(
    z.object({
      name: z.string().min(1).max(150),
      quantity: z.number().int().positive().max(100),
      unitPrice: z.number().positive(),
    })
  ).min(1).max(50),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    "ACCEPTED",
    "READY",
    "PICKED_UP",
    "DELIVERED",
    "CANCELLED",
  ]),
});