import dotenv from "dotenv";
import { createApp } from "./app";
import { loadConfig } from "./config";
import { EthersChainGateway } from "./gateway";
import { TraceabilityService } from "./service";

dotenv.config();

try {
  const config = loadConfig();
  const app = createApp(new TraceabilityService(new EthersChainGateway(config)));
  app.listen(config.port, () => {
    console.log(`Traceability API listening on port ${config.port}`);
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
