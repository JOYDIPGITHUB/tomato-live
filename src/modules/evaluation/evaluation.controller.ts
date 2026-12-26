
import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { redis } from "../../config/redis.js";

const JWT_SECRET = process.env.JWT_SECRET;

const evalActorsSchema = z.object({
  riders: z.number().int().min(0).max(100),
  restaurants: z.number().int().min(0).max(100),
  customers: z.number().int().min(0).max(100),
  near: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  rider_capacity: z.number().int().min(1).max(100),
});

function generateToken(userId: string, role: string) {
  if (!JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured");
  }

  return jwt.sign(
    { id: userId, role },
    JWT_SECRET,
    { expiresIn: "24h" }
  );
}

export const createEvalActors = async (
  req: Request,
  res: Response
) => {
  try {
    if (!JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "JWT_SECRET is not configured",
      });
    }

    const parsed = evalActorsSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid evaluation actor data",
        errors: parsed.error.flatten(),
      });
    }

    const {
      riders: riderCount,
      restaurants: restaurantCount,
      customers: customerCount,
      near,
      rider_capacity,
    } = parsed.data;

    const passwordHash = await bcrypt.hash(
      crypto.randomBytes(32).toString("hex"),
      12
    );

    const now = new Date();

    const actors = await prisma.$transaction(async (tx) => {
      const riders: {
        id: string;
        token: string;
        capacity: number;
      }[] = [];

      const restaurants: {
        id: string;
        token: string;
      }[] = [];

      const customers: {
        id: string;
        token: string;
      }[] = [];

      // Create riders
      for (let i = 0; i < riderCount; i++) {
        const user = await tx.user.create({
          data: {
            name: `Eval Rider ${i + 1}`,
            email: `eval-rider-${crypto.randomUUID()}@tomato-live.test`,
            passwordHash,
            role: "RIDER",
            rider: {
              create: {
                capacity: rider_capacity,
                isAvailable: true,
                latitude: near.lat,
                longitude: near.lng,
                lastSeenAt: now,
                locations: {
                  create: {
                    latitude: near.lat,
                    longitude: near.lng,
                    recordedAt: now,
                  },
                },
              },
            },
          },
          include: {
            rider: true,
          },
        });

        if (!user.rider) {
          throw new Error("Failed to create rider profile");
        }

        riders.push({
          id: user.rider.id,
          token: generateToken(user.id, "RIDER"),
          capacity: user.rider.capacity,
        });
      }

      // Create restaurants
      for (let i = 0; i < restaurantCount; i++) {
        const user = await tx.user.create({
          data: {
            name: `Eval Restaurant Owner ${i + 1}`,
            email: `eval-restaurant-${crypto.randomUUID()}@tomato-live.test`,
            passwordHash,
            role: "RESTAURANT",
            restaurant: {
              create: {
                name: `Eval Restaurant ${i + 1}`,
                latitude: near.lat,
                longitude: near.lng,
                isActive: true,
              },
            },
          },
          include: {
            restaurant: true,
          },
        });

        if (!user.restaurant) {
          throw new Error("Failed to create restaurant");
        }

        restaurants.push({
          id: user.restaurant.id,
          token: generateToken(user.id, "RESTAURANT"),
        });
      }

      // Create customers
      for (let i = 0; i < customerCount; i++) {
        const user = await tx.user.create({
          data: {
            name: `Eval Customer ${i + 1}`,
            email: `eval-customer-${crypto.randomUUID()}@tomato-live.test`,
            passwordHash,
            role: "CUSTOMER",
          },
        });

        customers.push({
          id: user.id,
          token: generateToken(user.id, "CUSTOMER"),
        });
      }

      return {
        riders,
        restaurants,
        customers,
      };
    });

    // Add riders to Redis GEO index
    if (actors.riders.length > 0) {
      await Promise.all(
        actors.riders.map((rider) =>
          redis.geoadd(
            "riders:locations",
            near.lng,
            near.lat,
            rider.id
          )
        )
      );
    }

    return res.status(201).json(actors);
  } catch (error) {
    console.error("Evaluation actor creation error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create evaluation actors",
    });
  }
};
