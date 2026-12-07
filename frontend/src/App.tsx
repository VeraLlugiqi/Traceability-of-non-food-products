import {
  useEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import type { ContractTransactionResponse } from "ethers";
import { loadBatch, uploadReport } from "./api";
import {
  address,
  batchPermissions,
  createBatchInput,
  dateTime,
  errorMessage,
  readConfig,
  roles,
  shortAddress,
  type BatchDetails,
  type BatchHistory,
  type Config,
  type OrganizationView,
  type TransferEvent,
} from "./domain";
import {
  assertSession,
  sendTransaction,
  useWallet,
  type Session,
  type TransactionState,
} from "./wallet";
import { QrCode } from "./QrCode";
import { publicBaseUrl, verifyUrl } from "./verification";

let config: Config | null = null;
let configurationError = "";
try {
  config = readConfig(import.meta.env);
} catch (error) {
  configurationError = errorMessage(error);
}

export function App() {
  const wallet = useWallet(config);
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a href="/" className="brand">
          <span className="brand-symbol">t</span>trace
          <span className="brand-period">.</span>
        </a>
        <div className="sidebar-label">LAPTOP TRACEABILITY</div>
        <div className="sidebar-intro">
          Every handoff.
          <br />
          One shared record.
        </div>
        <div className="sidebar-bottom">
          <span className="chain-icon">◇</span>
          <div>
            {config?.chainName || "Network setup"}
            <small>
              {config ? "Chain " + config.chainId : "Configuration required"}
            </small>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <span>
            Supply chain / <strong>Organization workspace</strong>
          </span>
          <button
            className="wallet-button"
            disabled={!config || wallet.connecting}
            onClick={() => void wallet.connect()}
          >
            <span className="wallet-icon">◈</span>
            {wallet.connecting
              ? "Connecting…"
              : wallet.session
                ? shortAddress(wallet.session.address) + " · Refresh"
                : "Connect MetaMask"}
          </button>
        </header>
        <main>
          <div className="page-heading">
            <div className="eyebrow">ORGANIZATION PORTAL</div>
            <h1>
              A clear view of
              <br className="mobile-break" /> your supply chain.
            </h1>
            <p>
              Register products, record inspections, and confirm each handoff.
            </p>
          </div>
          {configurationError && (
            <div className="notice error" role="alert">
              <strong>Set up the deployment</strong>
              <p>
                {configurationError} Copy <code>frontend/.env.example</code> to{" "}
                <code>frontend/.env</code>, enter the deployed addresses, and
                restart Vite.
              </p>
            </div>
          )}
          {wallet.error && (
            <div className="notice error" role="alert">
              {wallet.error}
            </div>
          )}
          {wallet.session ? (
            <Workspace
              key={wallet.session.address + ":" + wallet.session.chainId}
              session={wallet.session}
            />
          ) : (
            <section className="connect-panel">
              <div className="connect-illustration" aria-hidden="true">
                <span>◇</span>
                <i />
                <span>□</span>
                <i />
                <span>◎</span>
              </div>
              <div className="eyebrow">CONNECTED BY TRUST</div>
              <h2>Your organization starts here.</h2>
              <p>
                Connect your registered wallet to open the tools for your role.
                <br />
                Your wallet signs every change to the shared record.
              </p>
              <button
                className="primary"
                disabled={!config || wallet.connecting}
                onClick={() => void wallet.connect()}
              >
                {wallet.connecting ? "Connecting…" : "Connect MetaMask"}
              </button>
              <a className="verify-link" href="/verify">
                Verify a product — no wallet needed
              </a>
              <div className="role-strip">
                Manufacturer<span>·</span>Quality inspector<span>·</span>
                Distributor<span>·</span>Retailer
              </div>
            </section>
          )}
          <footer>
            TRACE / LAPTOP SUPPLY CHAIN
            <span>Recorded on-chain. Reports stored on IPFS.</span>
          </footer>
        </main>
      </div>
    </div>
  );
}

type Perform = (
  submit: () => Promise<ContractTransactionResponse>,
  reloadId?: string,
) => Promise<void>;
interface Organization extends OrganizationView {
  roleNumber: number;
}

export function Workspace({ session }: { session: Session }) {
  const [tab, setTab] = useState<"batches" | "organizations">(
    session.isAdmin && session.role === 0 ? "organizations" : "batches",
  );
  const [batchId, setBatchId] = useState("");
  const [loaded, setLoaded] = useState<{
    batch: BatchDetails;
    history: BatchHistory;
  } | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [transaction, setTransaction] = useState<TransactionState>({
    phase: "idle",
    message: "",
  });
  const lock = useRef(false);
  const lookup = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      ++lookup.current;
    };
  }, []);

  async function refreshOrganizations() {
    const count = Number(await session.registry.getOrganizationCount());
    const rows: Organization[] = [];
    // Read in bounded pages to avoid flooding the wallet RPC for larger registries.
    for (let offset = 0; offset < count; offset += 20) {
      rows.push(
        ...(await Promise.all(
          Array.from({ length: Math.min(20, count - offset) }, async (_, i) => {
            const wallet = await session.registry.getOrganizationAt(offset + i);
            const org = await session.registry.getOrganization(wallet);
            return {
              address: wallet,
              name: org.name,
              active: org.active,
              role: roles[Number(org.role)] || "Unknown",
              roleNumber: Number(org.role),
            };
          }),
        )),
      );
    }
    if (mounted.current) setOrganizations(rows);
  }
  useEffect(() => {
    if (session.isAdmin)
      void refreshOrganizations().catch((error) => {
        if (mounted.current) setNotice(errorMessage(error));
      });
  }, [session]); // Refresh the administrator's registry when the wallet is refreshed.

  async function refreshBatch(id: string) {
    const current = ++lookup.current;
    setLoading(true);
    setLoaded(null);
    setNotice("");
    try {
      const result = await loadBatch(id);
      // Ensure the API and wallet are reading the same deployed batch.
      const onChain = await session.traceability.getBatch(id);
      if (
        onChain.batchId !== result.batch.batchId ||
        onChain.custodian.toLowerCase() !==
          result.batch.custodian.address.toLowerCase() ||
        Number(onChain.createdAt) !== result.batch.createdAt
      ) {
        throw new Error(
          "The API and wallet returned different batch data. Check both deployment configurations and refresh.",
        );
      }
      if (current === lookup.current && mounted.current) setLoaded(result);
    } finally {
      if (current === lookup.current && mounted.current) setLoading(false);
    }
  }

  async function perform(
    submit: () => Promise<ContractTransactionResponse>,
    reloadId = loaded?.batch.batchId,
  ) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    setTransaction({
      phase: "signing",
      message: "Preparing your transaction…",
    });
    try {
      await sendTransaction(session, submit, (state) => {
        if (mounted.current) setTransaction(state);
      });
      if (!mounted.current) return;
      try {
        if (session.isAdmin) await refreshOrganizations();
        if (reloadId) {
          setBatchId(reloadId);
          await refreshBatch(reloadId);
        }
      } catch (error) {
        if (mounted.current)
          setNotice(
            "Transaction confirmed, but the view could not refresh: " +
              errorMessage(error),
          );
      }
    } catch (error) {
      if (mounted.current)
        setTransaction({ phase: "error", message: errorMessage(error) });
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <>
      <section className="identity-card">
        <div>
          <div className="eyebrow">CONNECTED ORGANIZATION</div>
          <h2>
            {session.name ||
              (session.isAdmin
                ? "Registry administrator"
                : "Unregistered wallet")}
          </h2>
          <code>{session.address}</code>
        </div>
        <div className="identity-tags">
          {session.isAdmin && <span className="badge">Administrator</span>}
          <span className="badge">{roles[session.role] || "Unknown role"}</span>
          {session.role > 0 && (
            <span
              className={"badge " + (session.active ? "approved" : "rejected")}
            >
              {session.active ? "Active" : "Inactive"}
            </span>
          )}
        </div>
      </section>
      {!session.active && session.role > 0 && (
        <div className="notice">
          Your organization is inactive. You can review records; an
          administrator must reactivate your organization before you submit
          role-restricted actions.
        </div>
      )}
      {!session.isAdmin && session.role === 0 && (
        <div className="notice">
          This wallet is not registered. Ask the registry administrator to
          register your organization and assign a role.
        </div>
      )}
      <nav className="tabs" aria-label="Workspace">
        <button
          className={tab === "batches" ? "selected" : ""}
          onClick={() => setTab("batches")}
        >
          Batch workspace
        </button>
        {session.isAdmin && (
          <button
            className={tab === "organizations" ? "selected" : ""}
            onClick={() => setTab("organizations")}
          >
            Organizations <span>{organizations.length}</span>
          </button>
        )}
      </nav>
      {transaction.phase !== "idle" && (
        <div
          className={
            "notice " +
            (transaction.phase === "error"
              ? "error"
              : transaction.phase === "confirmed"
                ? "success"
                : "")
          }
          role={transaction.phase === "error" ? "alert" : "status"}
        >
          <strong>{transaction.message}</strong>
          {transaction.hash && (
            <code className="transaction-hash">{transaction.hash}</code>
          )}
        </div>
      )}
      {notice && (
        <div className="notice error" role="alert">
          {notice}
        </div>
      )}
      {tab === "organizations" && session.isAdmin ? (
        <div className="workspace-grid">
          <Card
            title="Register an organization"
            description="Assign a wallet its supply chain role."
          >
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                void perform(async () =>
                  session.registry.registerOrganization(
                    address(String(data.get("wallet"))),
                    String(data.get("name")).trim(),
                    Number(data.get("role")),
                  ),
                );
              }}
            >
              <fieldset disabled={busy}>
                <Field
                  label="Organization name"
                  name="name"
                  required
                  maxLength={160}
                  placeholder="e.g. Northline Manufacturing"
                />
                <Field
                  label="Wallet address"
                  name="wallet"
                  required
                  placeholder="0x…"
                />
                <label>
                  Organization role
                  <select name="role" defaultValue="1">
                    {roles.slice(1).map((role, i) => (
                      <option key={role} value={i + 1}>
                        {role}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="primary">Register organization</button>
              </fieldset>
            </form>
          </Card>
          <Card
            title="Organization registry"
            description="Manage who can participate in the supply chain."
          >
            <div className="organization-list">
              {organizations.length === 0 && (
                <p className="empty-text">
                  No organizations have been registered yet.
                </p>
              )}
              {organizations.map((org) => (
                <article className="organization-row" key={org.address}>
                  <div>
                    <strong>{org.name}</strong>
                    <small>{org.role}</small>
                    <code title={org.address}>{shortAddress(org.address)}</code>
                  </div>
                  <div>
                    <span className={"badge " + (org.active ? "approved" : "")}>
                      {org.active ? "Active" : "Inactive"}
                    </span>
                    <button
                      className="text-button"
                      disabled={busy}
                      onClick={() =>
                        void perform(() =>
                          session.registry.setOrganizationStatus(
                            org.address,
                            !org.active,
                          ),
                        )
                      }
                    >
                      {org.active ? "Deactivate" : "Activate"}{" "}
                      <span className="sr-only">{org.name}</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </Card>
        </div>
      ) : (
        <>
          <section className="lookup-card">
            <div>
              <h2>Find a batch</h2>
              <p>Open its record to review history and available actions.</p>
            </div>
            <form
              className="lookup-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (batchId.trim())
                  void refreshBatch(batchId.trim()).catch((error) =>
                    setNotice(errorMessage(error)),
                  );
              }}
            >
              <label className="sr-only" htmlFor="batch-search">
                Batch ID
              </label>
              <input
                id="batch-search"
                placeholder="Enter batch ID, e.g. LAP-2026-001"
                value={batchId}
                onChange={(event) => setBatchId(event.target.value)}
                required
                disabled={busy || loading}
              />
              <button className="primary" disabled={busy || loading}>
                {loading ? "Loading…" : "Open batch"}
              </button>
            </form>
          </section>
          {session.role === 1 && session.active && (
            <CreateBatch
              session={session}
              perform={perform}
              busy={busy || loading}
            />
          )}
          {loaded ? (
            <BatchPanel
              key={loaded.batch.batchId}
              {...loaded}
              session={session}
              perform={perform}
              busy={busy || loading}
            />
          ) : (
            !loading && (
              <div className="empty-state">
                <span aria-hidden="true">▤</span>
                <h3>Your next handoff starts with a record.</h3>
                <p>
                  Find a batch above to view its inspection and custody history.
                </p>
              </div>
            )
          )}
        </>
      )}
    </>
  );
}

function Card({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="card">
      <div className="card-heading">
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {children}
    </section>
  );
}
function Field({
  label,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label>
      {label}
      <input {...props} />
    </label>
  );
}

function CreateBatch({
  session,
  perform,
  busy,
}: {
  session: Session;
  perform: Perform;
  busy: boolean;
}) {
  return (
    <details className="card create-card">
      <summary>
        <span>
          Create a laptop batch
          <small>Register a new batch and its individual serial numbers.</small>
        </span>
        <span aria-hidden="true">＋</span>
      </summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const id = String(data.get("batchId") || "").trim();
          void perform(async () => {
            const input = createBatchInput(data);
            return session.traceability.createBatch(
              input.batchId,
              input.model,
              input.quantity,
              input.manufacturedAt,
              input.serials,
            );
          }, id);
        }}
      >
        <fieldset disabled={busy}>
          <div className="form-grid">
            <Field
              label="New batch ID"
              name="batchId"
              required
              placeholder="LAP-2026-001"
            />
            <Field
              label="Laptop model"
              name="model"
              required
              placeholder="Model name"
            />
            <Field
              label="Quantity"
              name="quantity"
              type="number"
              min="1"
              step="1"
              required
            />
            <Field
              label="Manufacturing date (UTC)"
              name="manufacturedAt"
              type="date"
              max={new Date().toISOString().slice(0, 10)}
              required
            />
          </div>
          <label>
            Serial numbers
            <textarea
              name="serials"
              rows={4}
              required
              placeholder="One serial per line, or separated by commas"
            />
          </label>
          <p className="form-hint">
            Each serial must be unique. The serial count must equal the batch
            quantity.
          </p>
          <button className="primary">Create batch</button>
        </fieldset>
      </form>
    </details>
  );
}

function BatchPanel({
  batch,
  history,
  session,
  perform,
  busy,
}: {
  batch: BatchDetails;
  history: BatchHistory;
  session: Session;
  perform: Perform;
  busy: boolean;
}) {
  const pending = history.events.find(
    (event): event is TransferEvent =>
      event.type === "transfer" && event.status === "Pending",
  );
  const permissions = batchPermissions(session, batch, pending);
  return (
    <>
      <section className="card batch-overview">
        <div className="batch-title">
          <div>
            <div className="eyebrow">BATCH RECORD</div>
            <h2>{batch.batchId}</h2>
            <p>{batch.model}</p>
          </div>
          <span className={"badge " + batch.status.toLowerCase()}>
            {batch.status}
          </span>
        </div>
        <div className="batch-facts">
          <div>
            <small>QUANTITY</small>
            <strong>{batch.quantity} laptops</strong>
          </div>
          <div>
            <small>CUSTODY STAGE</small>
            <strong>{batch.stage}</strong>
          </div>
          <div>
            <small>CURRENT CUSTODIAN</small>
            <strong>
              {batch.custodian.name || shortAddress(batch.custodian.address)}
            </strong>
            <code title={batch.custodian.address}>
              {shortAddress(batch.custodian.address)}
            </code>
          </div>
          <div>
            <small>MANUFACTURED</small>
            <strong>
              {new Date(batch.manufacturedAt * 1000).toLocaleDateString()}
            </strong>
          </div>
        </div>
        <details className="serial-details">
          <summary>View {batch.serials.length} serial numbers</summary>
          <div>
            {batch.serials.map((serial) => (
              <code key={serial}>{serial}</code>
            ))}
          </div>
        </details>
      </section>
      <BatchQrCodes batch={batch} />
      {pending && (
        <div className="notice">
          <strong>Custody transfer awaiting acceptance</strong>
          <p>
            From {pending.from.name || pending.from.address} to{" "}
            {pending.to.name || pending.to.address}. The sender remains
            custodian until the recipient confirms receipt.
          </p>
          {permissions.accept && (
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                void perform(() =>
                  session.traceability.acceptTransfer(pending.id),
                )
              }
            >
              Accept custody transfer
            </button>
          )}
        </div>
      )}
      <div className="workspace-grid">
        <Card
          title="Traceability history"
          description="Confirmed activities and the current transfer request."
        >
          <ol className="timeline">
            {history.events.map((event, i) => (
              <li key={i}>
                <span className="timeline-marker" />
                <div>
                  <strong>
                    {event.type === "batchCreated"
                      ? "Batch registered"
                      : event.type === "inspection"
                        ? event.passed
                          ? "Quality inspection passed"
                          : "Quality inspection failed"
                        : event.status === "Pending"
                          ? "Transfer requested"
                          : "Custody transfer accepted"}
                  </strong>
                  <time>{dateTime(event.timestamp)}</time>
                  <p>
                    {event.type === "batchCreated"
                      ? event.actor.name || event.actor.address
                      : event.type === "inspection"
                        ? event.inspector.name || event.inspector.address
                        : (event.from.name ||
                            shortAddress(event.from.address)) +
                          " → " +
                          (event.to.name || shortAddress(event.to.address))}
                  </p>
                  {event.type === "inspection" &&
                    event.reportRef.startsWith("ipfs://") && (
                      <a
                        href={
                          "/api/reports/" +
                          encodeURIComponent(event.reportRef.slice(7))
                        }
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open inspection PDF
                      </a>
                    )}
                </div>
              </li>
            ))}
          </ol>
        </Card>
        {permissions.inspect ? (
          <InspectionForm
            key={batch.batchId}
            batchId={batch.batchId}
            session={session}
            perform={perform}
            busy={busy}
          />
        ) : permissions.initiate ? (
          <Card
            title="Initiate a custody transfer"
            description={
              "Transfer the complete batch to an active " +
              (batch.stage === "Manufacturer" ? "distributor." : "retailer.")
            }
          >
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                void perform(async () =>
                  session.traceability.initiateTransfer(
                    batch.batchId,
                    address(String(data.get("recipient"))),
                  ),
                );
              }}
            >
              <fieldset disabled={busy}>
                <Field
                  label="Recipient wallet address"
                  name="recipient"
                  required
                  placeholder="0x…"
                />
                <p className="form-hint">
                  The recipient must confirm receipt in their own wallet.
                </p>
                <button className="primary">Initiate transfer</button>
              </fieldset>
            </form>
          </Card>
        ) : (
          <Card
            title="Current stage"
            description="Available actions depend on your organization and this batch."
          >
            <div className="stage-summary">
              <span aria-hidden="true">◇</span>
              <h3>
                {batch.status === "Rejected"
                  ? "Batch permanently rejected"
                  : batch.stage === "Retailer"
                    ? "At the final supply chain stage"
                    : pending
                      ? "Awaiting the recipient"
                      : "Record ready for review"}
              </h3>
              <p>
                {batch.status === "Rejected"
                  ? "A failed inspection prevents this batch from being transferred."
                  : batch.stage === "Retailer"
                    ? "The retailer holds this batch. No further custody transfers are supported."
                    : pending
                      ? "The designated recipient can accept this transfer after connecting their active wallet."
                      : "Connect an active wallet with the appropriate role to continue."}
              </p>
            </div>
          </Card>
        )}
      </div>
    </>
  );
}

/** QR codes that open the public verification page (no wallet needed to scan). */
function BatchQrCodes({ batch }: { batch: BatchDetails }) {
  const [serial, setSerial] = useState(batch.serials[0] ?? "");
  const base = publicBaseUrl(import.meta.env, window.location.origin);
  return (
    <details className="card qr-section">
      <summary>Public QR codes</summary>
      <p className="form-hint">
        Anyone can scan these to open the public verification page for this
        batch or a single laptop. They contain only a link.
      </p>
      <div className="qr-grid">
        <QrCode
          url={verifyUrl(batch.batchId, base)}
          label={"Batch " + batch.batchId}
          filename={"qr-batch-" + batch.batchId + ".svg"}
        />
        {serial && (
          <div>
            <label className="file-label" htmlFor="qr-serial">
              Laptop serial number
            </label>
            <select
              id="qr-serial"
              value={serial}
              onChange={(event) => setSerial(event.target.value)}
            >
              {batch.serials.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            <QrCode
              url={verifyUrl(serial, base)}
              label={"Laptop " + serial}
              filename={"qr-laptop-" + serial + ".svg"}
            />
          </div>
        )}
      </div>
    </details>
  );
}

function InspectionForm({
  batchId,
  session,
  perform,
  busy,
}: {
  batchId: string;
  session: Session;
  perform: Perform;
  busy: boolean;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [reportRef, setReportRef] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [passed, setPassed] = useState(true);
  return (
    <Card
      title="Record a quality inspection"
      description="Upload the report, then sign the result with your inspector wallet."
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void perform(async () => {
            if (
              !/^ipfs:\/\/(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{58,})$/.test(
                reportRef.trim(),
              )
            )
              throw new Error(
                "Upload a report or enter a valid ipfs://CID reference.",
              );
            await assertSession(session);
            return session.traceability.recordInspection(
              batchId,
              passed,
              reportRef.trim(),
            );
          });
        }}
      >
        <fieldset disabled={busy || uploading}>
          <label>
            Inspection report (PDF)
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => {
                setFile(event.target.files?.[0] || null);
                setUploadError("");
                setReportRef("");
              }}
            />
          </label>
          <button
            className="secondary"
            type="button"
            disabled={!file}
            onClick={async () => {
              if (!file) return;
              setUploading(true);
              setUploadError("");
              try {
                setReportRef(await uploadReport(file));
              } catch (error) {
                setUploadError(errorMessage(error));
              } finally {
                setUploading(false);
              }
            }}
          >
            Upload PDF to IPFS
          </button>
          <Field
            label="IPFS report reference"
            value={reportRef}
            onChange={(event) => setReportRef(event.target.value)}
            placeholder="ipfs://CID"
            required
          />
          <label>
            Inspection result
            <select
              value={String(passed)}
              onChange={(event) => setPassed(event.target.value === "true")}
            >
              <option value="true">Passed</option>
              <option value="false">Failed</option>
            </select>
          </label>
          {!passed && (
            <label className="checkbox-label">
              <input type="checkbox" required />I understand that a failed
              inspection permanently rejects this batch.
            </label>
          )}
          <button className="primary" disabled={!reportRef}>
            Record inspection
          </button>
        </fieldset>
        {uploading && <p role="status">Uploading report to IPFS…</p>}
        {uploadError && (
          <p className="inline-error" role="alert">
            {uploadError}
          </p>
        )}
        <p className="form-hint">
          Uploading stores the PDF. Only the signed inspection associates its
          reference with this batch.
        </p>
      </form>
    </Card>
  );
}
