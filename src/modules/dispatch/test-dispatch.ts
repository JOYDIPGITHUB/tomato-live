
import "dotenv/config";
import { redis } from "../../config/redis.js";

const main = async () => {
  const riders = await redis.geosearch(
    "riders:locations",
    "FROMLONLAT",
    88.3639,
    22.5726,
    "BYRADIUS",
    5,
    "km",
    "ASC"
  );

  console.log("Nearby riders:", riders);

  await redis.quit();
};

main().catch(console.error);
