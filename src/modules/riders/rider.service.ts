
import { prisma } from "../../config/database.js";

const RIDER_OFFLINE_THRESHOLD_MS = 60 * 1000;

export async function isRiderOnline(riderId: string): Promise<boolean> {
  const rider = await prisma.riderProfile.findUnique({
    where: { id: riderId },
    select: {
      lastSeenAt: true,
      isAvailable: true,
    },
  });

  if (!rider || !rider.isAvailable || !rider.lastSeenAt) {
    return false;
  }

  const elapsed = Date.now() - rider.lastSeenAt.getTime();

  return elapsed <= RIDER_OFFLINE_THRESHOLD_MS;
}
