import type { BatchDetails, BatchHistory } from "./domain";

async function responseOrThrow(response: Response): Promise<Response> {
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new Error(
      body.error || "The API request failed (" + response.status + ").",
    );
  }
  return response;
}
export async function loadBatch(
  batchId: string,
): Promise<{ batch: BatchDetails; history: BatchHistory }> {
  const root = "/api/batches/" + encodeURIComponent(batchId);
  const [batch, history] = await Promise.all(
    [root, root + "/history"].map(async (url) => {
      const response = await responseOrThrow(await fetch(url));
      return response.json();
    }),
  );
  return { batch, history };
}
export async function uploadReport(file: File): Promise<string> {
  if (!file.size) throw new Error("Choose a non-empty PDF report.");
  const response = await responseOrThrow(
    await fetch("/api/reports?name=" + encodeURIComponent(file.name), {
      method: "POST",
      headers: { "Content-Type": "application/pdf" },
      body: file,
    }),
  );
  const body = (await response.json()) as { reportRef?: string };
  if (!body.reportRef?.startsWith("ipfs://"))
    throw new Error("The API returned an invalid report reference.");
  return body.reportRef;
}
