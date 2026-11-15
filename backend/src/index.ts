import dotenv from "dotenv";
import { createApp } from "./app";
import { loadConfig } from "./config";
import { EthersChainGateway } from "./gateway";
import { createIpfsGateway } from "./ipfs";
import { ReportService } from "./reports";
import { TraceabilityService } from "./service";

dotenv.config();

try {
  const config = loadConfig();
  const traceability = new TraceabilityService(new EthersChainGateway(config));
  const reports = new ReportService(createIpfsGateway(config.ipfs), traceability, config.ipfs.maxReportBytes);
  const app = createApp(traceability, reports);
  app.listen(config.port, () => {
    console.log(`Traceability API listening on port ${config.port} (IPFS: ${config.ipfs.provider})`);
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
