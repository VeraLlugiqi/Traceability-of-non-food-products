import express, { NextFunction, Request, Response } from "express";
import { ApiError } from "./errors";
import type { ReportService, StoredReport } from "./reports";
import type { TraceabilityService } from "./service";

export function createApp(service: TraceabilityService, reports?: ReportService) {
  const app = express();

  if (reports) {
    registerReportRoutes(app, reports);
  }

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
    if ((error as { type?: unknown } | null)?.type === "entity.too.large") {
      res.status(413).json({ error: "Report file is too large" });
      return;
    }
    res.status(500).json({ error: "Unexpected server error" });
  });

  return app;
}

function registerReportRoutes(app: express.Express, reports: ReportService) {
  app.post(
    "/api/reports",
    express.raw({ type: "application/pdf", limit: reports.maxBytes }),
    asyncHandler(async (req, res) => {
      if (!req.is("application/pdf")) {
        throw new ApiError(415, "Content-Type must be application/pdf");
      }
      const body: unknown = req.body;
      const content = Buffer.isBuffer(body) ? body : Buffer.alloc(0);
      res.status(201).json(await reports.upload(content, fileName(req.query.name)));
    }),
  );

  app.get(
    "/api/reports/:cid",
    asyncHandler(async (req, res) => {
      sendReport(res, await reports.getByCid(pathParam(req.params.cid)), "immutable");
    }),
  );

  app.get(
    "/api/batches/:batchId/report",
    asyncHandler(async (req, res) => {
      sendReport(res, await reports.getForBatch(pathParam(req.params.batchId)), "latest");
    }),
  );
}

function sendReport(res: Response, report: StoredReport, cache: "immutable" | "latest") {
  res
    .status(200)
    .set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="report-${report.cid}.pdf"`,
      "X-Content-SHA256": report.sha256,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": cache === "immutable" ? "public, max-age=31536000, immutable" : "no-store",
    })
    .send(report.data);
}

function fileName(value: unknown): string {
  const raw = typeof value === "string" ? value : "";
  const cleaned = raw.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 100);
  return cleaned || "report.pdf";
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
