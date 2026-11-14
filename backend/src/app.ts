import express, { NextFunction, Request, Response } from "express";
import { ApiError } from "./errors";
import type { TraceabilityService } from "./service";

export function createApp(service: TraceabilityService) {
  const app = express();

  app.get(
    "/api/serials/:serialNumber",
    asyncHandler(async (req, res) => {
      res.json(await service.getPublicProduct(pathParam(req.params.serialNumber)));
    }),
  );

  app.get(
    "/api/batches/:batchId/history",
    asyncHandler(async (req, res) => {
      res.json(await service.getHistory(pathParam(req.params.batchId)));
    }),
  );

  app.get(
    "/api/batches/:batchId",
    asyncHandler(async (req, res) => {
      res.json(await service.getBatch(pathParam(req.params.batchId)));
    }),
  );

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof ApiError) {
      res.status(error.status).json({ error: error.message, ...error.details });
      return;
    }
    res.status(500).json({ error: "Unexpected server error" });
  });

  return app;
}

function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res, next).catch(next);
  };
}

function pathParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}
