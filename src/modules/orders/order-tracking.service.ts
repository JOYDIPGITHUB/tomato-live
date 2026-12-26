const AVERAGE_RIDER_SPEED_KMH = 20;

export function calculateETA(
  riderLat: number,
  riderLng: number,
  deliveryLat: number,
  deliveryLng: number
) {
  const toRadians = (degrees: number) =>
    (degrees * Math.PI) / 180;

  const earthRadiusKm = 6371;

  const latDifference = toRadians(deliveryLat - riderLat);
  const lngDifference = toRadians(deliveryLng - riderLng);

  const a =
    Math.sin(latDifference / 2) ** 2 +
    Math.cos(toRadians(riderLat)) *
      Math.cos(toRadians(deliveryLat)) *
      Math.sin(lngDifference / 2) ** 2;

  const distanceKm =
    2 * earthRadiusKm *
    Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  const estimatedMinutes = Math.ceil(
    (distanceKm / AVERAGE_RIDER_SPEED_KMH) * 60
  );

  return {
    distanceKm: Number(distanceKm.toFixed(2)),
    estimatedMinutes,
  };
}