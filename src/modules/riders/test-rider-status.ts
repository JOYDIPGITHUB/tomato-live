import "dotenv/config";
import { isRiderOnline } from "./rider.service.js";

const riderId = "dcb42d45-34ed-4aaa-bb1b-2121f58c7ef0";

const online = await isRiderOnline(riderId);

console.log("Rider online:", online);

process.exit(0);