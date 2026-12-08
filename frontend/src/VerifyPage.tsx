import { useEffect, useRef, useState } from "react";
import { dateTime } from "./domain";
import {
  checkDocument,
  describeEvent,
  organizationName,
  qualityStatus,
  parseVerifyPath,
  reportUrl,
  verifyUrl,
  verifyProduct,
  type DocumentCheck,
  type VerifiedProduct,
  type VerificationKind,
  type VerificationRoute,
} from "./verification";

const QUALITY_TEXT = {
  passed: {
    badge: "approved",
    label: "Passed inspection",
    note: "An independent inspector approved this batch for distribution.",
  },
  failed: {
    badge: "rejected",
    label: "Failed inspection",
    note: "This batch did not pass inspection and was not approved for distribution.",
  },
  pending: {
    badge: "registered",
    label: "Not inspected yet",
    note: "No quality inspection has been recorded for this batch yet.",
  },
} as const;

/** Wallet-free public verification page. It must never import wallet code. */
export function VerifyPage({
  initial,
  initialKind = "auto",
}: {
  initial: string | null;
  initialKind?: VerificationKind;
}) {
  const [query, setQuery] = useState(initial ?? "");
  const [kind, setKind] = useState<VerificationKind>(initialKind);
  const [result, setResult] = useState<VerifiedProduct | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const latest = useRef(0);

  async function search(identifier: string, searchKind: VerificationKind) {
    const ticket = ++latest.current;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const found = await verifyProduct(identifier, fetch, searchKind);
      if (ticket === latest.current) setResult(found);
    } catch (problem) {
      if (ticket === latest.current)
        setError(
          problem instanceof Error
            ? problem.message
            : "Verification failed. Please try again.",
        );
    } finally {
      if (ticket === latest.current) setLoading(false);
    }
  }

  useEffect(() => {
    function openRoute(route: VerificationRoute) {
      setQuery(route.identifier ?? "");
      setKind(route.kind);
      if (route.identifier) void search(route.identifier, route.kind);
      else {
        ++latest.current;
        setResult(null);
        setError("");
        setLoading(false);
      }
    }
    function navigate() {
      openRoute(
        parseVerifyPath(window.location.pathname) ?? {
          identifier: null,
          kind: "auto",
        },
      );
    }
    window.addEventListener("popstate", navigate);
    openRoute({ identifier: initial, kind: initialKind });
    return () => {
      ++latest.current;
      window.removeEventListener("popstate", navigate);
    };
  }, [initial, initialKind]);

  return (
    <div className="verify-shell">
      <header className="verify-header">
        <a href="/" className="brand">
          <span className="brand-symbol">t</span>trace
          <span className="brand-period">.</span>
        </a>
        <a href="/" className="verify-staff-link">
          Organization sign-in
        </a>
      </header>
      <main className="verify-main">
        <div className="eyebrow">PRODUCT VERIFICATION</div>
        <h1>Check where your laptop came from.</h1>
        <p className="verify-lead">
          Enter a serial number or batch ID, or scan the QR code on the product.
          No wallet or account is needed.
        </p>
        <form
          className="lookup-form verify-form"
          onSubmit={(event) => {
            event.preventDefault();
            const value = query.trim();
            if (!value) return;
            const url = verifyUrl(value, window.location.origin, kind);
            if (window.location.pathname !== new URL(url).pathname) {
              window.history.pushState(null, "", url);
            }
            void search(value, kind);
          }}
        >
          <label className="sr-only" htmlFor="verify-input">
            Serial number or batch ID
          </label>
          <label className="sr-only" htmlFor="verify-kind">
            Search by
          </label>
          <select
            id="verify-kind"
            value={kind}
            onChange={(event) =>
              setKind(event.target.value as VerificationKind)
            }
            disabled={loading}
          >
            <option value="auto">Serial or batch ID</option>
            <option value="serial">Serial number</option>
            <option value="batch">Batch ID</option>
          </select>
          <input
            id="verify-input"
            placeholder="Serial number or batch ID, e.g. SN-001"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            disabled={loading}
          />
          <button className="primary" disabled={loading || !query.trim()}>
            {loading ? "Checking…" : "Verify"}
          </button>
        </form>
        {error && (
          <div className="notice error" role="alert">
            {error}
          </div>
        )}
        {loading && (
          <p className="verify-loading" role="status">
            Looking up the shared record…
          </p>
        )}
        {result && <Result product={result} />}
      </main>
      <footer className="verify-footer">
        Records are kept on a blockchain. Inspection reports are stored on IPFS.
      </footer>
    </div>
  );
}

function Result({ product }: { product: VerifiedProduct }) {
  const quality = QUALITY_TEXT[qualityStatus(product)];
  return (
    <section aria-label="Verification result" className="verify-result">
      <div className="card verify-summary">
        <div className="batch-title">
          <div>
            <div className="eyebrow">
              {product.serialNumber ? "LAPTOP" : "BATCH"}
            </div>
            <h2>{product.serialNumber ?? product.batchId}</h2>
            <p>{product.model}</p>
          </div>
          <span className={"badge " + quality.badge}>{quality.label}</span>
        </div>
        <p className="verify-quality-note">{quality.note}</p>
        <div className="batch-facts">
          {product.serialNumber && (
            <div>
              <small>BATCH</small>
              <strong>{product.batchId}</strong>
            </div>
          )}
          <div>
            <small>MANUFACTURER</small>
            <strong>{organizationName(product.manufacturer)}</strong>
          </div>
          <div>
            <small>MANUFACTURED</small>
            <strong>
              {new Date(product.manufacturedAt * 1000).toLocaleDateString()}
            </strong>
          </div>
          <div>
            <small>BATCH SIZE</small>
            <strong>{product.quantity} laptops</strong>
          </div>
          <div>
            <small>CURRENT HOLDER</small>
            <strong>{organizationName(product.custodian)}</strong>
          </div>
          <div>
            <small>SUPPLY CHAIN STAGE</small>
            <strong>{product.stage}</strong>
          </div>
        </div>
      </div>
      <div className="card">
        <div className="card-heading">
          <h2>Supply chain history</h2>
          <p>Recorded activities in the order they happened.</p>
        </div>
        <ol className="timeline">
          {product.history.events.map((event, index) => {
            const { title, detail } = describeEvent(event);
            return (
              <li key={index}>
                <span className="timeline-marker" />
                <div>
                  <strong>{title}</strong>
                  <time>{dateTime(event.timestamp)}</time>
                  <p>{detail}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="card">
        <div className="card-heading">
          <h2>Quality certificate</h2>
          <p>The inspection report behind the result above.</p>
        </div>
        {product.reportAvailable ? (
          <>
            <a
              className="secondary"
              href={reportUrl(product.batchId, product.inspection?.reportRef)}
              target="_blank"
              rel="noreferrer"
            >
              Open inspection report (PDF)
            </a>
            <DocumentCheckForm batchId={product.batchId} />
          </>
        ) : (
          <p className="verify-quality-note">
            {product.inspection
              ? "The inspection was recorded without a report stored on IPFS."
              : "A certificate will appear here once the batch has been inspected."}
          </p>
        )}
      </div>
    </section>
  );
}

function DocumentCheckForm({ batchId }: { batchId: string }) {
  const [state, setState] = useState<
    | { kind: "idle" }
    | { kind: "busy" }
    | { kind: "done"; check: DocumentCheck }
    | { kind: "error"; message: string }
  >({ kind: "idle" });
  return (
    <div className="document-check">
      <h3>Check a copy of the certificate</h3>
      <p className="form-hint">
        Choose the PDF you were given. Your browser compares it with the stored
        certificate; the file is not uploaded.
      </p>
      <label className="file-label" htmlFor="document-check-input">
        Certificate PDF
      </label>
      <input
        id="document-check-input"
        type="file"
        accept="application/pdf"
        disabled={state.kind === "busy"}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          setState({ kind: "busy" });
          checkDocument(file, batchId).then(
            (check) => setState({ kind: "done", check }),
            (problem) =>
              setState({
                kind: "error",
                message:
                  problem instanceof Error
                    ? problem.message
                    : "The file could not be checked.",
              }),
          );
        }}
      />
      <div aria-live="polite">
        {state.kind === "busy" && <p>Comparing…</p>}
        {state.kind === "error" && (
          <div className="notice error">{state.message}</div>
        )}
        {state.kind === "done" && (
          <div
            className={"notice " + (state.check.match ? "success" : "error")}
          >
            <strong>
              {state.check.match
                ? "Match: this file is identical to the stored certificate."
                : "No match: this file differs from the stored certificate."}
            </strong>
            <p>
              Your file SHA-256: <code>{state.check.fileHash}</code>
            </p>
            <p>
              Stored SHA-256: <code>{state.check.storedHash}</code>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
