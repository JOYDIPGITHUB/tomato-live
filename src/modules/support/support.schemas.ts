
import { z } from "zod";

export const supportAskSchema = z.object({
  orderId: z.string().uuid("A valid order ID is required"),
  question: z
    .string()
    .trim()
    .min(3, "Question must contain at least 3 characters")
    .max(500, "Question cannot exceed 500 characters"),
});
