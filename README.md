# Blockchain-based laptop traceability system

This application tracks laptop computers throughout the supply chain, from manufacturing and quality inspection to distribution, retail, and public product verification. It combines two connected Ethereum smart contracts, a React and MetaMask organization workspace, an Express API, and IPFS inspection reports.

The system creates a shared and verifiable record of the important activities that take place as products move between different organizations. Authorized organizations register and access relevant information through a common platform.

The project combines blockchain technology, smart contracts, and a web application to demonstrate how product traceability can be implemented in a practical supply chain scenario.

The implementation tracks laptop batches and maintains individual serial numbers to identify the devices belonging to each batch.

## 1. Project overview

Product traceability is an important part of supply chain management, particularly for electronic devices that pass through several organizations before reaching customers. A laptop may be manufactured by one company, inspected by another, transported through a distributor, and eventually delivered to a retailer. During this process, information about its origin, quality, and movement is recorded at different stages.

The system brings these records together by using blockchain as a shared source of traceability information. Each participating organization has a defined role and performs operations relevant to its responsibilities. Manufacturers register new product batches, independent quality inspectors record inspection results, and distributors and retailers confirm the receipt of products.

The system provides a public verification feature. By scanning a QR code, a consumer can access information about a laptop's origin, quality inspection, and recorded supply chain history.

The purpose of the project is not to replace an entire supply chain management platform. Instead, it focuses on the activities where having a shared, verifiable record can improve transparency and make product information easier to verify.

## 2. Analysis and requirements

The system design defines the traceability problem, participating organizations, product scope, use cases, and business process. These requirements guide the smart contracts, application interfaces, and validation scenarios.

### 2.1 Problem definition

The supply chain of electronic products involves several independent participants, each responsible for a different part of the process. Manufacturers, quality inspection organizations, distributors, and retailers may use different systems to manage their information. As a result, product records can become fragmented, making it difficult to obtain a complete overview of a product's history.

For example, a manufacturer may maintain information about the production date and batch details, while a quality inspection organization stores its inspection results separately. A distributor may record shipment and delivery information in another system, and the retailer may only have access to the information received from the distributor.

Although each organization may maintain accurate internal records, verifying the complete history of a product often requires collecting information from multiple sources. This can make the process time-consuming and create inconsistencies when records are incomplete or do not match.

Another challenge is determining who was responsible for a product at a particular stage. Without a shared record of custody transfers, it may be difficult to confirm when a batch was transferred, which organization received it, and whether the transfer was properly acknowledged.

Traditional centralized databases can address many of these problems, particularly when all participants agree to use and trust the same system. However, in supply chains involving independent organizations, the question of who controls the records and who can modify them becomes important.

This project uses blockchain to maintain a shared and verifiable history of product-related events. Blockchain does not guarantee the accuracy of information entered by participants. The application makes recorded actions traceable, restricts changes through defined permissions, and preserves transaction history.

### 2.2 Project objectives

The main objective of this project is to design and develop a blockchain-based application that supports the traceability of laptop computers throughout the supply chain.

Participating organizations register product information, record quality inspections, manage custody transfers, and retrieve batch history. Consumers access product records through a public verification interface.

The application supports the following objectives:

1. **Organization management:** Establish a registry of participating organizations and assign appropriate permissions based on their responsibilities.

2. **Product registration:** Allow authorized manufacturers to register laptop batches using unique identifiers and relevant product information.

3. **Quality inspection:** Enable independent quality inspectors to record inspection results and associate supporting documentation with registered batches.

4. **Custody management:** Provide a controlled process for transferring product custody between manufacturers, distributors, and retailers.

5. **Traceability:** Maintain an accessible history of significant events associated with each product batch, including its creation, inspection, and confirmed transfers.

6. **Product verification:** Allow consumers to retrieve product information through a QR code without requiring access to administrative functions.

7. **Security and authorization:** Prevent unauthorized organizations from creating batches, recording inspections, or transferring products.

8. **System integration:** Combine blockchain functionality with a web interface and supporting off-chain services for accessing historical data and inspection documents.

These objectives are implemented across the smart contracts, backend API, and frontend.

### 2.3 Project scope

The project focuses on the traceability of laptop computers as an example of non-food products. Laptops were selected because they are commonly identified by individual serial numbers and can pass through several organizations before reaching the final customer.

The system uses a batch-based tracking approach. A batch represents a group of laptops produced and managed together, identified by a unique batch ID. Each laptop within the batch has an individual serial number.

For example, a manufacturer may create a batch identified as `LAP-2026-001`, containing two laptops of the same model. The system associates the individual serial numbers with this batch, allowing a specific laptop to be linked to the corresponding production and supply chain records.

Rather than creating separate blockchain custody transactions for every laptop, the system records custody transfers at batch level. This approach reduces the number of transactions while still allowing consumers to identify the batch associated with a particular device.

Batches are transferred as complete units. Partial transfers, where a batch is divided between multiple distributors or retailers, are outside the application scope. This limitation keeps the custody management process clear and allows the project to focus on the main blockchain functionality.

The scope includes organization registration, batch creation, quality inspection, custody transfers, traceability history, and public product verification.

Features such as online payments, warranty claims, inventory forecasting, and detailed shipment tracking are outside the scope of the initial implementation.

Development and demonstrations use fictional organizations, sample product information, and test-network funds.

### 2.4 Stakeholders and roles

The system defines four organizational roles that represent the main participants in the supply chain. Each role is responsible for specific activities and has different permissions within the application.

In addition to these organizations, the system includes an administrator responsible for managing participation and consumers who access publicly available information.

#### Manufacturer

The manufacturer is responsible for registering laptop batches and providing the initial product information.

When creating a batch, the manufacturer enters details such as the batch identifier, laptop model, quantity, manufacturing date, and associated serial numbers. Once the batch has been registered, the manufacturer becomes its initial custodian.

After the batch passes quality inspection, the manufacturer can initiate a transfer to an authorized distributor. The manufacturer cannot directly complete the transfer on behalf of the receiving organization, since the distributor must confirm receipt.

#### Quality inspector

The quality inspector is an independent organization responsible for evaluating product batches before they enter the distribution process.

Its main responsibility is to record whether a batch has passed or failed the required quality inspection. The inspection result can be associated with a supporting report, stored in IPFS and referenced by the system.

Separating quality inspection from manufacturing introduces an additional level of responsibility and makes the inspection process more transparent. A batch that fails inspection cannot proceed to distribution.

#### Distributor

The distributor is responsible for receiving approved laptop batches from manufacturers and transferring them to retailers.

When a manufacturer initiates a custody transfer, the distributor must confirm receipt before becoming the current custodian. Once the transfer has been accepted, the distributor can initiate another transfer to an authorized retailer.

The distributor cannot transfer a batch that it has not yet received or does not currently hold.

#### Retailer

The retailer represents the final organizational participant in the supply chain.

Its main responsibility is to receive laptop batches from distributors and confirm their arrival. After accepting the transfer, the retailer becomes the current custodian of the batch.

At this stage, the product information can be made available to consumers through the public verification interface.

#### System administrator

The system administrator manages the registration and authorization of participating organizations.

The administrator can register new organizations, assign organizational roles, and activate or deactivate their authorization status.

These permissions are intended to control access to system functions. The administrator is not automatically responsible for manufacturing, inspecting, or transferring products.

#### Consumer

The consumer interacts with the system through a public verification page.

By scanning a QR code or entering a product identifier, the consumer can access information about the corresponding laptop batch, including its origin, quality inspection status, and recorded supply chain history.

Consumers can read public product records without a wallet. They cannot perform the state-changing operations reserved for participating organizations.

### 2.5 Use case analysis

The use case analysis describes the main interactions between the actors and the application.

Ten use cases have been identified and organized into three diagrams. This division makes it easier to understand the responsibilities of different participants without placing all interactions in a single, overly complex diagram.

The use cases cover organization management, product registration, quality inspection, custody transfers, and the retrieval and verification of product information.

#### 2.5.1 Organization and product management

The first diagram focuses on the initial activities required to operate the system.

The system administrator is responsible for registering participating organizations and managing their authorization status. These operations determine which organizations are permitted to interact with the application and what responsibilities they have.

The manufacturer is responsible for creating new laptop batches. Batch registration establishes the initial product record and provides the information needed for subsequent inspections and custody transfers.

The diagram includes three use cases:

- **UC-01 – Register organization:** Register a new participating organization and assign its role.
- **UC-02 – Manage organization status:** Activate or deactivate an organization's authorization.
- **UC-03 – Create product batch:** Register a new batch of laptops with its associated product information.

![Organization and product management use case diagram](diagrams/Organization%20&%20Product%20Management.png)

*Figure 1. Use case diagram for organization and product management.*

#### 2.5.2 Quality and custody management

The second diagram represents the operations involved in quality inspection and product custody transfers.

An independent quality inspector evaluates registered batches and records the inspection results. Only batches that pass the required inspection are eligible for distribution.

Custody transfers follow a two-step process. The current custodian initiates a transfer, and the designated recipient confirms acceptance. This ensures that custody is not changed solely by the sender.

The manufacturer initiates the first transfer to the distributor. After accepting the batch, the distributor becomes its current custodian and may initiate the next transfer to the retailer. The retailer must then confirm receipt.

The diagram includes three use cases:

- **UC-04 – Record quality inspection:** Record the result of an inspection performed on a registered batch.
- **UC-05 – Initiate custody transfer:** Allow the current custodian to request a transfer to the next authorized organization.
- **UC-06 – Accept custody transfer:** Allow the designated recipient to confirm receipt and complete the transfer.

![Quality and custody management use case diagram](diagrams/Quality%20&%20Custody%20Management.png)

*Figure 2. Use case diagram for quality inspection and custody management.*

#### 2.5.3 Traceability and verification

The third diagram focuses on retrieving product information and verifying the history of a laptop batch.

Authorized organizations can access batch details and recorded supply chain events. This allows participants to review the current status of a batch and confirm previous activities.

Consumers can use the public verification functionality to retrieve selected product information. A QR code provides a convenient way to open the verification page without manually entering a batch identifier.

The system also provides access to quality inspection reports associated with a batch.

The diagram includes four use cases:

- **UC-07 – View batch details:** Retrieve information about a registered laptop batch.
- **UC-08 – View traceability history:** Display the chronological history of recorded batch events.
- **UC-09 – Verify product via QR code:** Access the public verification page using a QR code.
- **UC-10 – View quality certificate:** Retrieve the inspection report or its associated document reference.

![Traceability and verification use case diagram](diagrams/Traceability%20&%20Verification.png)

*Figure 3. Use case diagram for product traceability and verification.*

### 2.6 Business process analysis

The business process describes how a laptop batch moves through the supply chain, starting with its registration by the manufacturer and ending with product verification by the consumer.

The process consists of five main stages. Each stage involves specific activities and responsibilities, while certain actions depend on the successful completion of previous steps.

#### Stage 1 – Manufacturing

The process begins when an authorized manufacturer registers a new batch of laptops.

The manufacturer provides the batch identifier, product model, quantity, manufacturing date, and individual serial numbers. The system creates the batch record and assigns the manufacturer as the initial custodian.

At this stage, the batch has not yet been approved for distribution. It must first undergo quality inspection.

#### Stage 2 – Quality inspection

An independent quality inspector evaluates the registered batch and records the inspection result.

If the batch passes inspection, it becomes eligible for distribution. If the inspection fails, the batch is marked as rejected and cannot proceed through the normal transfer process.

This decision ensures that the system distinguishes between registered products and products that have been approved to continue through the supply chain.

#### Stage 3 – Distribution

After a batch has passed quality inspection, the manufacturer can initiate a custody transfer to a registered distributor.

The transfer request identifies the receiving organization but does not immediately change the current custodian.

The distributor must review the pending transfer and confirm receipt. Until this confirmation takes place, the transfer remains pending and the manufacturer remains the current custodian.

Once the distributor accepts the transfer, the system updates the custody information and records the completed transfer as part of the batch history.

#### Stage 4 – Retail

The distributor can initiate a new custody transfer to an authorized retailer.

As in the previous stage, the transfer must be accepted by the designated recipient. The retailer reviews the pending transfer and confirms receipt.

After acceptance, the retailer becomes the current custodian. The system records this event, preserving the sequence of custody changes from the manufacturer to the distributor and finally to the retailer.

#### Stage 5 – Consumer verification

The final stage focuses on making product information accessible to consumers.

A consumer can scan a QR code associated with a laptop or its batch. The code opens a public verification page that retrieves the corresponding product information.

The page displays relevant details such as the product model, manufacturing information, quality inspection status, and recorded custody history.

The consumer can also access the associated quality inspection certificate when the document is available.

This functionality provides a way to verify the recorded origin and movement of a laptop without requiring the consumer to interact directly with blockchain transactions.

#### Business process diagram

The following activity diagram illustrates the overall process and the decisions that determine how a batch moves between the different stages.

It includes the quality inspection decision, the confirmation of custody transfers, and the final verification process.

When a quality inspection fails, the normal distribution process stops. When a custody transfer has not yet been accepted, the transfer remains pending until the designated recipient confirms receipt.

![Business process activity diagram](diagrams/Business%20Process%20Diagram.png)

*Figure 4. Activity diagram showing the main stages of laptop batch traceability.*

## 3. Development setup

The repository is organized by component: `smart-contracts/` contains the Solidity contracts, `backend/` provides blockchain reads and IPFS report storage, and `frontend/` contains the React organization dApp.

**Prerequisites:** Node.js 22.12+ and npm. The organization dApp also requires the MetaMask browser extension. IPFS uploads require either a running Kubo node or configured Pinata credentials on the backend.

```bash
cd smart-contracts
npm install
cp .env.example .env   # first-time Sepolia setup; keep test-wallet credentials local
npx hardhat compile
npx hardhat test
npx hardhat coverage
```

Run a local chain and deploy the contracts:

```bash
npx hardhat node                    # terminal 1 — RPC at http://127.0.0.1:8545
npm run deploy:local                # terminal 2, also in smart-contracts/ — prints backend/frontend settings
```

Restarting `hardhat node` clears the local chain. Deploy again, update the addresses in both `backend/.env` and `frontend/.env`, and restart the applications. Sepolia records remain on the test network when local applications restart.

### Sepolia deployment and validation

The application has been tested on Sepolia (chain ID `11155111`). Both contracts were deployed on 2026-12-14, and manufacturer registration was signed through MetaMask from the React organization workspace. RPC reads confirmed registry ownership, the connection between the two contracts, and the recorded organization registration.

| Contract | Public Sepolia address | Deployment transaction | Block |
| --- | --- | --- | --- |
| `ParticipantRegistry` | [`0x06Fa1E9BA44c8D0cF55688577D6309C56D18b456`](https://sepolia.etherscan.io/address/0x06Fa1E9BA44c8D0cF55688577D6309C56D18b456) | [Confirmed deployment](https://sepolia.etherscan.io/tx/0x00953f0ceeebb0250fd592d4daf7237b52f4a5343475139e8b6af3a7281732d0) | `12338180` |
| `ProductTraceability` | [`0x3bEaaC3A2780C7264023d6F395a56e197B2C284d`](https://sepolia.etherscan.io/address/0x3bEaaC3A2780C7264023d6F395a56e197B2C284d) | [Confirmed deployment](https://sepolia.etherscan.io/tx/0x8f30f6d3ab8bb15537bdfa167af69dcca9f108b0bd8ddb1896a9b0a3ebfc719a) | `12338181` |

The administrator registered manufacturer wallet `0xeE2a795a46cE9e1303E32EbeceE65e92C30E43cC` with the Manufacturer role. The [confirmed application transaction](https://sepolia.etherscan.io/tx/0x21db93a8951880d385d11ae20b20b3ba5bea45b3d2a05ab876a0905474ea9642) emitted `OrganizationRegistered` in block `12338276`. These contract addresses and transaction hashes are public verification data.

To run against Sepolia:

1. Keep `SEPOLIA_RPC_URL` and `DEPLOYER_PRIVATE_KEY` in `smart-contracts/.env` for deployment. Use a disposable test wallet funded with Sepolia ETH. The publicly known Hardhat accounts are for the local chain only. An Etherscan API key is optional for deployment.
2. From `smart-contracts/`, run `npm run deploy:sepolia` only when creating a new deployment. To use the deployment above, configure its published addresses directly.
3. In `backend/.env`, set `RPC_URL` to your own Sepolia RPC endpoint and set `PARTICIPANT_REGISTRY_ADDRESS` and `PRODUCT_TRACEABILITY_ADDRESS` to the same deployment.
4. In `frontend/.env`, set `VITE_CHAIN_ID=11155111`, `VITE_CHAIN_NAME=Sepolia`, and the two corresponding `VITE_*_ADDRESS` values. Restart the backend and Vite after changing configuration.
5. Connect the test wallet to the application in MetaMask and select Sepolia for that site's connection. The network filter in MetaMask's token list is separate from the network exposed to the dApp. Each organization uses its own registered wallet and needs test ETH for its own signed actions.

RPC provider credentials, wallet private keys, recovery phrases, and real `.env` files stay outside the repository and screenshots. Frontend `VITE_*` values are public; they must never contain signing keys or provider secrets.

<details>
<summary>Organization workspace connected to Sepolia</summary>

The original manual screenshot shows the React workspace connected as registry administrator, with Sepolia selected for the application's MetaMask connection.

![Registry administrator connected to the organization workspace and MetaMask on Sepolia](docs/screenshots/sepolia/01-administrator-connected.png)

</details>

<details>
<summary>MetaMask signing request for the registry on Sepolia</summary>

The original screenshot captures the signing request on Sepolia for the registry address ending in `C56D18b456`. The transaction link above records the confirmed organization registration.

![MetaMask transaction request on Sepolia from the local application to ParticipantRegistry](docs/screenshots/sepolia/02-registration-metamask.png)

</details>

### Backend API

The API reads contract state and stores inspection reports on IPFS. It does not submit blockchain transactions, serve the React app, or generate QR codes. The inspector signs `recordInspection` in their own wallet.

```bash
cd backend             # from the repository root
npm install
cp .env.example .env   # set RPC_URL and the two contract addresses; never commit .env
npm test
npx tsc --noEmit
npm run dev            # http://localhost:3001
```

`RPC_URL`, `PARTICIPANT_REGISTRY_ADDRESS`, and `PRODUCT_TRACEABILITY_ADDRESS` come from the environment. Against the local node they are `http://127.0.0.1:8545` and the addresses printed by `npm run deploy:local`. The API reads contract state through that RPC connection. History is loaded from the contracts, not from a separate event index. Timestamps in responses are Unix seconds.


To verify the real RPC connection, compile the contracts and keep `npx hardhat node` running in `smart-contracts/`. Then, from `backend/`, run:

```bash
npm run test:integration
```

This separate integration test uses `http://127.0.0.1:8545` (chain ID `31337`), deploys fresh contracts with unlocked Hardhat accounts, and creates its own batch. It checks all three HTTP endpoints, inspection data, pending and accepted custody transfers through the retailer, missing-record `404` responses, and a wrong-contract `502` response. It does not need `backend/.env` or a separate deployment. Run it only against a development node. `npm test` runs the tests with a simulated gateway; `npm run typecheck` checks TypeScript.

| Method | Path | Response |
| --- | --- | --- |
| `GET` | `/api/serials/:serialNumber` | Public product data for that laptop: batch, model, quantity, dates, status, custody stage, manufacturer, custodian, and the latest inspection reference |
| `GET` | `/api/batches/:batchId` | Batch details, serial numbers, status, custodian, and current custody stage |
| `GET` | `/api/batches/:batchId/history` | Batch creation, inspections, and transfers ordered by time. Accepted transfers are placed at their acceptance time; a pending transfer is placed at its initiation time |

#### Inspection reports on IPFS

Reports are PDF files stored off-chain on IPFS (NFR-10). Only the reference (`ipfs://<cid>`) goes on-chain. A CID identifies the stored content, so changing a report produces a different CID.

| Method | Path | Response |
| --- | --- | --- |
| `POST` | `/api/reports` | Body: raw PDF with `Content-Type: application/pdf` (optional `?name=file.pdf`). Returns `201` with `{ cid, reportRef, sha256, size }`. Use `reportRef` when calling `recordInspection` |
| `GET` | `/api/reports/:cid` | The stored PDF, with `X-Content-SHA256` for integrity checks |
| `GET` | `/api/batches/:batchId/report` | The PDF of the batch's latest inspection (UC-10) |

Report URLs containing a CID identify a fixed document and can be cached. The latest-report URL for a batch returns the current inspection document with `Cache-Control: no-store`. The public page links each displayed inspection directly to its report CID.

Errors: `400` for an empty file, a non-PDF, or an invalid CID; `413` above `MAX_REPORT_BYTES` (default 10 MB); `415` for another content type; `404` when there is no report or the stored reference is not an `ipfs://` one; `503`/`504`/`502` when the IPFS service is unreachable, times out, or fails.

Choose the storage provider with `IPFS_PROVIDER` in `backend/.env`:

- `kubo` (default): a local node. Install [Kubo](https://docs.ipfs.tech/install/command-line/), run `ipfs init` once and then `ipfs daemon`. `KUBO_API_URL` defaults to `http://127.0.0.1:5001`.
- `pinata`: hosted pinning. Set `PINATA_JWT` (and optionally `PINATA_GATEWAY_URL`). The JWT is a secret and must stay out of the repository.

```bash
# with the backend and `ipfs daemon` running
curl -X POST -H "Content-Type: application/pdf" --data-binary @report.pdf http://localhost:3001/api/reports
curl -o report.pdf http://localhost:3001/api/reports/<cid>
```

API and adapter tests use deterministic IPFS fixtures and stubbed HTTP responses. The complete upload, on-chain inspection, and report-retrieval flow is also verified with real local Kubo through the dApp and the browser integration test. The Pinata adapter is covered by unit tests.

Missing serial numbers and batch IDs return `404`. A blank identifier returns `400`. If the RPC node cannot be reached, the API returns `503`. A contract call that fails for another reason, such as a wrong address, returns `502`. The response body is `{ "error": "..." }` and includes `serialNumber` or `batchId` when those identify the missing record. Report references in the product and history responses are returned as stored on-chain; use the report endpoints above to fetch the file.

### Organization dApp

The React + TypeScript dApp uses ethers v6 and MetaMask. Organization identity, role, active status, and administrator ownership are read from `ParticipantRegistry`. The UI offers only the actions applicable to the connected wallet and loaded batch. Smart contracts enforce authorization for every transaction.

```bash
# From the repository root, with the local chain and backend already running
cd frontend
npm ci
cp .env.example .env
# Set the two VITE_*_ADDRESS values to the SAME deployment used by backend/.env
npm run dev            # http://127.0.0.1:5173
```

In PowerShell, use `Copy-Item .env.example .env` instead of `cp` if preferred. If PowerShell blocks `npm.ps1`, use `npm.cmd` for the commands above.

| Setting | Purpose |
| --- | --- |
| `VITE_CHAIN_ID` | Required wallet network; defaults to `31337` for Hardhat |
| `VITE_CHAIN_NAME` | Display name, for example `Hardhat Local` |
| `VITE_PARTICIPANT_REGISTRY_ADDRESS` | Deployed registry address |
| `VITE_PRODUCT_TRACEABILITY_ADDRESS` | Deployed traceability address |
| `API_PROXY_TARGET` | Backend target for Vite development and preview; defaults to `http://127.0.0.1:3001` |

`VITE_*` settings are public and included in the browser build. Never put private keys, wallet recovery phrases, or `PINATA_JWT` in the frontend. Keep the Pinata token in `backend/.env`.

For a local demonstration, add the Hardhat network in MetaMask with RPC URL `http://127.0.0.1:8545`, chain ID `31337`, and currency symbol `ETH`. Import only the disposable development accounts printed by Hardhat into a separate testing wallet. The first account used by `deploy:local` is the registry administrator. Connect it and register other Hardhat accounts as Manufacturer, Quality Inspector, Distributor, and Retailer. Select each account in MetaMask to demonstrate its role. No accounts or batch records are automatically seeded by the normal deployment.

In MetaMask versions with the current main menu, open **Networks → Add a custom network** to add Hardhat Local. Import each development account using **Import an account → Private key**, rather than creating a new account or importing a recovery phrase. Connect each selected account to the application site, choose the configured network for that site, and use **Refresh** in the dApp to reload its permissions. The administrator can manage the registry without having an organization role; its **Unregistered** organization badge is expected until that wallet is separately registered as an organization.

For the manual demonstration, the imported accounts were renamed to make role switching easier:

| MetaMask account label | Hardhat account | Wallet address |
| --- | --- | --- |
| Imported Administrator | First (`#0`) | `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266` |
| Imported Manufacturer | Second (`#1`) | `0x70997970C51812dc3A010C7d01b50e0d17dc79C8` |
| Imported Inspector | Third (`#2`) | `0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC` |
| Imported Distributor | Fourth (`#3`) | `0x90F79bf6EB2c4f870365E785982E1f101E93b906` |
| Imported Retailer | Fifth (`#4`) | `0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65` |

These names are local MetaMask labels only. Renaming an account does not register an organization or change its on-chain role. Administrator permissions come from registry ownership; organization roles and active status come from `ParticipantRegistry`. Select the wallet by its address and connect it to the dApp before refreshing.

<details>
<summary>View the five renamed MetaMask accounts used in the demonstration</summary>

![MetaMask account list with separate Administrator, Manufacturer, Inspector, Distributor, and Retailer wallets matching the documented Hardhat addresses](docs/screenshots/organization-workflow/09-metamask-role-accounts.png)

</details>

| Connected role | Available actions |
| --- | --- |
| Registry administrator | Register organizations, assign their initial roles, and activate/deactivate participation |
| Active manufacturer | Create batches with unique serials; initiate an approved batch's transfer to an active distributor while still its custodian |
| Active quality inspector | Upload a PDF through the backend, or enter an existing `ipfs://CID`; sign a passed/failed inspection before the first transfer begins |
| Active distributor | Accept a transfer addressed to its wallet; initiate a transfer of its approved batch to an active retailer |
| Active retailer | Accept a transfer addressed to its wallet; review the final batch record |
| Inactive or unregistered organization | Review batch records; role-restricted write actions are unavailable |

Use **Find a batch** to open a batch's details, serials, inspection reports, and chronological custody history. Only the designated recipient can accept a pending transfer. A rejected batch remains permanently rejected. The dApp shows the wallet confirmation request, pending transaction hash, successful receipt, and understandable rejection/error feedback. Account and network changes clear the previous workspace and reload permissions. After a role or active-status change made elsewhere, use the wallet's **Refresh** button.

PDF upload and inspection signing are separate steps: uploading stores the file, then the inspector signs `recordInspection(batchId, passed, reportRef)`. If signing is rejected, the uploaded CID remains available to retry. Inspection reports open through the backend report endpoints. The wallet-free public page is described in the next section.

#### Public verification and QR codes

Consumers do not need MetaMask. The public page runs in the same frontend (`npm run dev`, then open `http://127.0.0.1:5173/verify`) and never connects to a wallet or sends a transaction.

- `/verify` shows a search box and a **Search by** selector: serial number, batch ID, or automatic identification.
- `/verify/serials/<serial>` opens a specific laptop, for example `/verify/serials/LAP-SN-001`.
- `/verify/batches/<batchId>` opens a specific batch, for example `/verify/batches/LAP-2026-001`.
- `/verify/<identifier>` accepts automatic identification. If the same text is used as a batch ID and a serial belonging to another batch, the visitor chooses **Serial number** or **Batch ID** to identify the intended record.
- The result shows the model, manufacturer, manufacturing date, batch size, current holder and stage, a plain-language quality status (**Passed inspection**, **Failed inspection**, or **Not inspected yet**), and the supply chain history in order. A pending transfer is labelled as awaiting acceptance.
- The **Quality certificate** section opens the displayed inspection's PDF through its CID at `/api/reports/:cid`. A visitor can also choose their own copy of the PDF: the browser hashes both files with SHA-256 and shows whether they match. The chosen file is not uploaded.
- The organization app's landing page links to the public page. Once a batch is open, **Public QR codes** shows a QR code for the batch ID and for any serial number, each with a **Download SVG** button. Batch and laptop QR codes use their respective public routes and contain only a link.
- The search value, selected identifier type, and displayed result follow the URL when the visitor uses the browser's Back and Forward buttons.

The public page uses the read API for product data and history (`/api/serials/:serial`, `/api/batches/:batchId`, `/api/batches/:batchId/history`) and the report endpoints for PDFs. A serial-specific or batch-specific link queries only the requested identifier type. Automatic identification checks both types before selecting a record. Searching, viewing history, and retrieving a report do not require a wallet.

`VITE_PUBLIC_BASE_URL` (optional, in `frontend/.env`) sets the address written into QR codes. It defaults to the address the page was opened from. To scan a QR code with a phone on the same network, set it to your computer's address, for example `http://192.168.1.20:5173`, and start Vite so it is reachable from the network. `npm run dev` binds to `127.0.0.1` only, so run `npx vite --host` for that. The backend must also be reachable through the Vite `/api` proxy.

Certificate hashing uses the browser's Web Crypto API and requires HTTPS or a localhost secure context. A phone opening a plain HTTP LAN address can view the product page and report, but certificate comparison requires the frontend to be served over HTTPS.

To verify a batch from a phone on the local network:

1. Start Hardhat, deploy the contracts, and configure the backend and frontend with the same deployment addresses. Start Kubo and the backend, then register and inspect a batch through the organization workspace.
2. Run `ipconfig` on the computer and find its Wi-Fi or Ethernet IPv4 address. Use that address in `VITE_PUBLIC_BASE_URL`, for example `http://192.168.1.20:5173`. A phone's `localhost` refers to the phone itself.
3. From `frontend/`, run `npm run dev -- --host 0.0.0.0`. Restart Vite after changing `.env`. If Windows asks, allow the development server on the private network. Keep the backend and Kubo bound locally; Vite forwards `/api` requests to the backend.
4. Connect the phone to the same network. First open `http://192.168.1.20:5173/verify` in its browser. If it cannot connect, check the computer's address, network isolation, and the private-network firewall rule for port `5173`.
5. In the computer's organization workspace, open the batch and expand **Public QR codes**. Scan the batch QR with the phone camera, then scan the laptop serial QR. Check the identifiers, quality result, current holder, history, and **Open inspection report (PDF)**. No wallet is needed on the phone.
6. To compare a certificate on the phone, serve the frontend through HTTPS with a certificate trusted by that phone and use its HTTPS address for `VITE_PUBLIC_BASE_URL`. Over plain LAN HTTP, perform the comparison on the computer at `http://localhost:5173` instead.

Production hosting must serve the app for every `/verify/*` path (a rewrite to `index.html`) and route `/api` to the backend. Set `VITE_PUBLIC_BASE_URL` to the frontend's reachable HTTPS address before building. Public batch verification was also tested on a physical phone in Safari by scanning a QR code over the local Wi-Fi network, without connecting a wallet.

#### Frontend verification

```bash
cd frontend             # from the repository root
npm test                # roles, transactions, public routes, history navigation, QR links, PDF comparison
npm run build           # TypeScript check and production build
npm run test:browser     # isolated browser + Hardhat + backend integration
npm run test:public-browser # public page + read/report API integration
npm run test:e2e         # complete organization/public flow with real local Kubo
```

The browser test requires installed dependencies in all three folders, compiled contract artifacts (`npm run compile` in `smart-contracts/`), and a locally installed Chromium browser. It detects Edge/Chrome on Windows and Chromium/Chrome on Linux; set `BROWSER_EXECUTABLE` to an executable path if needed. It starts its own Hardhat node on `18545`, backend on `13001`, and Vite on `15173`, and stops them afterward. Keep those ports free. Screenshots go to ignored `frontend/test-results/`.

The public browser test uses the real React page and Express read/report API with deterministic chain and IPFS fixtures. It checks serial and batch routes, identifier selection, Back/Forward navigation, PDF comparison, report freshness, immutable CID downloads, service errors, and the mobile layout while asserting that no wallet is accessed. It starts an API on `13002` and Vite on `15174`, requires an installed Chromium browser and the frontend/backend dependencies, and stops its services afterward. It does not require a running blockchain or IPFS node. Physical phone QR scanning was verified separately in the local Wi-Fi demonstration.

The organization browser test performs registration/deactivation, batch creation, inspection, and both custody handoffs through the React UI against real local contracts and the real read API. It also checks rejection recovery, wallet account/network changes, inactive/unregistered roles, and mobile overflow. The EIP-1193 wallet bridge and PDF-upload response are simulated: it does not operate the real MetaMask extension or a real IPFS service. The separate manual walkthrough below verifies actual MetaMask signing and local Kubo storage through the dApp.

`npm run test:e2e` uses the same isolated Hardhat/backend/browser setup with a real running Kubo node. Start `ipfs daemon` first; the test defaults to `http://127.0.0.1:5001`. Set `SMOKE_KUBO_API_URL` to use another local Kubo RPC address. The test uploads a test PDF through the backend, records its returned CID on-chain, completes both custody transfers, follows the generated batch and serial QR URLs in a separate browser context that rejects wallet access, downloads the PDF by CID, and checks matching and changed copies. It also checks the public layout at a phone-sized viewport. The wallet bridge remains simulated. Kubo is supplied by the caller and stays running after the test; the test pins a small test report. A physical camera scan and the phone's network access are checked with the steps above.

<details>
<summary>Public verification and certificate comparison on a mobile viewport</summary>

This automated browser capture uses real local Hardhat contracts and offline Kubo storage. The batch has reached the retailer, and the public page displays its inspection and both accepted transfers without accessing a wallet. Selecting a changed copy of the report produces **No match** and shows both SHA-256 hashes. This is a browser viewport check, not a physical phone-camera test.

![Public laptop verification with supply chain history and a changed certificate detected](docs/screenshots/public-verification/mobile-certificate-check.png)

</details>

#### Local organization workflow validation

The full organization workflow was tested in Microsoft Edge with the real MetaMask extension, Hardhat Local (`31337`), the Express backend, and Kubo `0.43.1` running locally in offline mode:

1. Imported the Hardhat administrator account into MetaMask and registered each participating organization before its step in the flow. The completed registry contained four active organizations: Manufacturer, Inspector, Distributor, and Retailer, each with its corresponding role and separate wallet.
2. Connected Manufacturer and created batch `LAP-2026-001`: Lenovo ThinkPad T14, quantity `2`, manufacturing date `2026-12-01`, serials `LAP-SN-001` and `LAP-SN-002`.
3. Connected Inspector, selected a PDF, and clicked **Upload PDF to IPFS**. The resulting `ipfs://CID` filled the report-reference field. Selecting a file alone does not upload it. **Record inspection** becomes available after a reference is present.
4. Signed a **Passed** inspection in MetaMask. The batch changed from `Registered` to `Approved`, the history showed **Quality inspection passed**, and **Open inspection PDF** opened the uploaded report.
5. Connected Manufacturer and initiated transfer to Distributor. Custody remained with the manufacturer while pending. Connected Distributor and signed **Accept custody transfer**; custody and stage changed to the distributor.
6. Connected Distributor and initiated transfer to Retailer. Connected Retailer and accepted it. The final record showed status `Approved`, stage `Retailer`, current custodian `Retailer`, and **At the final supply chain stage**, with no further transfer action.

The API returned batch details and chronological history with HTTP `200`. History contained creation, the passed inspection, and both accepted transfers. The latest-report endpoint returned the uploaded PDF (`200`, `application/pdf`, 20,787 bytes). This validates the complete local lifecycle with real wallet signatures and local IPFS storage/retrieval. Sepolia deployment and organization registration are documented above.

#### Organization workflow screenshots

The original manual screenshots are stored in [`docs/screenshots/organization-workflow/`](docs/screenshots/organization-workflow/). They show sample organizations and local test accounts using the real MetaMask extension. The registry image shows all four registered participants; the remaining images follow the batch lifecycle.

**1. Register the participating organizations**

The administrator connected the first Hardhat account, opened **Organizations**, and entered each organization's name, separate wallet address, and role. Each **Register organization** request was signed and confirmed in MetaMask. The resulting registry shows all four participants as **Active**. Organizations were added as needed before inspection or transfer; no manufacturer, inspector, distributor, or retailer was automatically seeded.

<details>
<summary>View the four registered organizations</summary>

![Administrator registry with Manufacturer, Inspector, Distributor, and Retailer active](docs/screenshots/organization-workflow/01-organization-registry.png)

</details>

**2. Create the laptop batch and confirm the transaction**

After switching to the manufacturer's wallet and refreshing the dApp, **Create a laptop batch** became available. The manufacturer entered `LAP-2026-001`, model `Lenovo ThinkPad T14`, quantity `2`, manufacturing date `2026-12-01`, and serials `LAP-SN-001` and `LAP-SN-002`. Clicking **Create batch** opened the real MetaMask transaction request on **Hardhat Local**. Confirming it registered the batch and assigned initial custody to Manufacturer. The screenshot captures the signing request before confirmation; the later history records the successful creation.

<details>
<summary>View batch creation and the MetaMask confirmation request</summary>

![Manufacturer batch form alongside the real MetaMask transaction confirmation on Hardhat Local](docs/screenshots/organization-workflow/02-batch-creation-metamask.png)

</details>

**3. Upload the inspection report to IPFS**

The active inspector connected its own wallet, refreshed the dApp, and opened `LAP-2026-001`. In **Record a quality inspection**, it selected an inspection-report PDF and clicked **Upload PDF to IPFS**. The backend stored the PDF in local Kubo and returned an `ipfs://CID`, which automatically filled **IPFS report reference** and enabled **Record inspection**. Uploading the PDF alone did not yet record an inspection on-chain.

<details>
<summary>View the uploaded PDF and populated IPFS reference</summary>

![Inspection form after PDF upload with a populated ipfs report reference and the Passed result selected](docs/screenshots/organization-workflow/03-ipfs-report-upload.png)

</details>

**4. Sign the inspection and verify approval**

The inspector selected **Passed**, clicked **Record inspection**, and confirmed the transaction in MetaMask. The batch changed from `Registered` to `Approved`. Its history gained **Quality inspection passed**, identifying Inspector and providing **Open inspection PDF**. Opening that link returned the same uploaded report. The recorded inspection remains in the history after the form is cleared.

<details>
<summary>View the approved batch and inspection history</summary>

![Approved laptop batch with Quality inspection passed and the Open inspection PDF link in its history](docs/screenshots/organization-workflow/04-inspection-approved.png)

</details>

**5. Initiate the manufacturer-to-distributor transfer**

The manufacturer reopened the approved batch, entered the active distributor's wallet in **Recipient wallet address**, clicked **Initiate transfer**, and confirmed in MetaMask. The dApp displayed **Custody transfer awaiting acceptance**, from Manufacturer to Distributor. After the distributor connected, it could see **Accept custody transfer**. At this point the stage and custodian still showed the manufacturer, demonstrating that a request alone does not change custody.

<details>
<summary>View the pending transfer and the distributor's acceptance action</summary>

![Pending transfer from Manufacturer to Distributor while the manufacturer remains custodian and the recipient can accept](docs/screenshots/organization-workflow/05-distributor-transfer-pending.png)

</details>

**6. Accept custody as the distributor**

Distributor clicked **Accept custody transfer** and signed the transaction in its own MetaMask account. The batch's **Custody stage** changed to `Distributor` and **Current custodian** to `Distributor`. The history gained **Custody transfer accepted**, from the manufacturer to the distributor. The distributor could now initiate the next full-batch transfer to an active retailer.

<details>
<summary>View the distributor as the confirmed custodian</summary>

![Batch at Distributor stage with Distributor as current custodian and an accepted manufacturer-to-distributor transfer in history](docs/screenshots/organization-workflow/06-distributor-transfer-accepted.png)

</details>

**7. Initiate the distributor-to-retailer transfer**

After the administrator had registered Retailer, the distributor entered that retailer's wallet in the transfer form and signed **Initiate transfer**. The history added **Transfer requested**, from Distributor to Retailer, and the status panel showed **Awaiting the recipient**. Stage and custody remained with Distributor until the retailer accepted. The screenshot shows the pending view before the retailer's acceptance action.

<details>
<summary>View the retailer transfer awaiting acceptance</summary>

![Pending transfer from Distributor to Retailer with the distributor still holding custody](docs/screenshots/organization-workflow/07-retailer-transfer-pending.png)

</details>

**8. Accept custody as the retailer and verify the final history**

Retailer connected its wallet, refreshed the dApp, reopened the batch, and signed **Accept custody transfer**. The final record shows status `Approved`, stage `Retailer`, and custodian `Retailer`. The history includes batch registration, the passed inspection, and both accepted custody transfers. **At the final supply chain stage** replaces the transfer form because no further organizational handoff is supported in this version.

<details>
<summary>View the final retailer record and complete traceability history</summary>

![Final approved batch held by Retailer with the completed creation, inspection, and two accepted custody transfers in chronological order](docs/screenshots/organization-workflow/08-retailer-final-custody.png)

</details>

`frontend/src/contracts.json` contains the full ABIs generated from compiled Solidity artifacts. After changing contracts, compile them and run `npm run sync:contracts` from `frontend/`. Commit the regenerated ABIs together with the contract changes.

#### Build and hosting

`npm run build` produces `frontend/dist/`; `npm run preview` serves that build locally. Configure `VITE_*` settings before building. A production host must serve the static assets and reverse-proxy `/api` to the backend on the same origin; the Vite proxy is a development/preview convenience and is not part of the static output. The browser and backend must use the same contract deployment and Ethereum network. For Sepolia, deploy the contracts there, configure the backend RPC and addresses, set the frontend chain ID to `11155111`, and select Sepolia in MetaMask. No deployment is performed automatically.

### Feature coverage

| Component | Status |
| --- | --- |
| `ParticipantRegistry` (UC-01, UC-02, FR-01 to FR-03, NFR-01) | Implemented and tested |
| `ProductTraceability` (UC-03 to UC-08, FR-04 to FR-14, NFR-01, NFR-04, NFR-05, NFR-10) | Implemented and tested |
| Read API in `backend/` (serial, batch, and history) | Implemented and tested |
| IPFS report upload and retrieval in `backend/` (UC-10, FR-08, FR-16) | Implemented; automated adapter/API tests and manual dApp verification with real local Kubo |
| Role-based React + MetaMask organization dApp | Implemented; automated tests and the complete manual MetaMask/Kubo flow through the retailer verified |
| Public serial/batch verification page and QR generation (UC-09, UC-10, FR-15, FR-16, NFR-08) | Implemented; automated route, navigation, QR-link, document-comparison, and browser integration checks with real local Hardhat and Kubo |
| Deployment | Hardhat local lifecycle verified; both contracts deployed and MetaMask organization registration confirmed on Sepolia |

The system provides wallet-based organization workflows, IPFS inspection report storage, and wallet-free public verification through serial and batch QR links. Validation covers the full local batch lifecycle, physical-phone QR access, and deployment plus organization registration on Sepolia. Public hosting uses the HTTPS and routing configuration described above.

## 4. Dependencies and acknowledgments

- [Hardhat](https://hardhat.org/) and `@nomicfoundation/hardhat-toolbox` (ethers v6, Chai, TypeChain) for compiling, testing and deploying.
- [OpenZeppelin Contracts](https://github.com/OpenZeppelin/openzeppelin-contracts) v5 (`Ownable`) for administrator access control.
- [Express](https://expressjs.com/) and [ethers v6](https://docs.ethers.org/v6/) in `backend/` for blockchain reads and IPFS report endpoints.
- [React](https://react.dev/), [Vite](https://vite.dev/), TypeScript, and ethers v6 in `frontend/` for the organization workspace and wallet-signed transactions.
- [`qrcode`](https://github.com/soldair/node-qrcode) in `frontend/` to generate the QR codes that open the public verification page.
- Vitest and React Testing Library for frontend tests; Playwright Core for integration with an installed Chromium browser.

**Development assistance:** OpenAI Codex supported implementation, troubleshooting, test development, and documentation. Application behavior was checked with automated tests and manual MetaMask, IPFS, and QR verification.

### Requirements documentation

The functional and non-functional requirements of the system are documented in [System requirements](System%20requirements.md) to keep the main README focused on the project's design, architecture, and implementation.

These requirements provide a reference for the development and testing of the application.

## 5. System architecture

The system follows a hybrid Web2–Web3 architecture that combines a web application, Ethereum smart contracts, a backend API, and off-chain document storage. This approach allows organizations to manage laptop batches and record supply chain activities on the blockchain, while providing consumers with access to product verification information.

The architecture is designed to separate user interaction, business logic, blockchain operations, and document storage. The main components and their connections are illustrated in the following diagram.

![System architecture diagram](diagrams/system-architecture.png)

### 5.1. Main system components

**Web application (React)**

The implemented React organization workspace connects to MetaMask, reads organization permissions from the registry, and provides administration, batch registration, inspection, custody transfer, and traceability views. Transactions are signed in the connected wallet. Batch details/history and PDF report storage/retrieval use the backend API. The wallet-free consumer page at `/verify` provides product verification through serial and batch QR links.

**MetaMask**

MetaMask allows authorized participants to connect their Ethereum wallets and sign blockchain transactions. Actions that modify blockchain data, such as registering a batch or accepting a custody transfer, require transaction confirmation through the connected wallet.

**Ethereum blockchain and smart contracts**

The blockchain maintains the records of registered laptop batches, quality inspection results, custody changes, and related events. The system uses two interconnected smart contracts:

- **ParticipantRegistry:** Manages registered organizations, their assigned roles, and authorization status.
- **ProductTraceability:** Manages laptop batches, serial numbers, quality inspection records, full-batch custody transfers, and the on-chain activity history. It calls ParticipantRegistry whenever an organization registers a batch, records an inspection, or initiates or accepts a transfer, and it allows the action only when that wallet has the required role and is active. A failed inspection rejects the batch permanently. Custody changes only after the designated recipient accepts; until then the transfer stays pending and the sender remains custodian. The permitted sequence is Manufacturer → Distributor → Retailer, always for the whole batch.

Both contracts are deployed on Sepolia. The application also supports an isolated Hardhat network for the complete local lifecycle and automated integration tests. `IParticipantRegistry.sol` defines the interface between the contracts and is not a third deployed contract.

Six application events record organization registration/status changes, batch creation, inspection, transfer initiation, and transfer acceptance. The six primary write operations are `registerOrganization`, `setOrganizationStatus`, `createBatch`, `recordInspection`, `initiateTransfer`, and `acceptTransfer`.

**Ethereum RPC connection**

The RPC connection enables communication between the application components and the Ethereum network. The frontend reads wallet and contract data, MetaMask submits signed transactions, and the backend reads contract state for product details and history.

**Backend API (Node.js / Express)**

The backend provides blockchain read endpoints for public product data, batch details, and chronological history. It calls `ProductTraceability` and `ParticipantRegistry` through the configured Ethereum RPC connection. It also uploads PDF inspection reports to IPFS through Kubo or Pinata, retrieves reports by CID, and resolves the latest report reference for a batch. It returns an `ipfs://CID` for the inspector to include in a wallet-signed inspection transaction. The backend never signs or submits blockchain transactions.

**IPFS (off-chain storage)**

IPFS is used to store supporting documents, such as quality inspection reports, outside the blockchain. References to these documents are associated with the corresponding inspection records, allowing users to retrieve supporting evidence without storing entire files on-chain.

### 5.2. System communication and data flow

The system supports two main types of interaction: blockchain transactions performed by authorized organizations and read-only access to product information.

When an authorized participant performs an operation, the frontend communicates with MetaMask to request transaction signing. The signed transaction is submitted to the Ethereum network through an RPC connection. The relevant smart contract validates the participant's permissions and the operation's conditions before updating the blockchain state.

For operations involving quality inspection documents, the supporting report is stored in IPFS, while its reference is recorded in the traceability system.

When a consumer scans a product's QR code, the web application retrieves the corresponding traceability information through the backend API or blockchain read operations. This allows consumers to review the product's recorded history and quality inspection information without signing a transaction.

By combining blockchain records with off-chain document storage and a conventional backend API, the architecture supports transparent product traceability while keeping the application manageable for development and testing.

## 6. Data model

The data model defines how information about organizations, laptop batches, quality inspections, and custody transfers is structured and connected within the system. It supports batch-level traceability while allowing individual laptops to be identified through their unique serial numbers.

The conceptual model contains five main entities, as illustrated in the following diagram.

![Conceptual data model diagram](diagrams/ER%20Diagram.png)

The diagram describes entity relationships. In Solidity, inspections are arrays keyed by batch ID rather than records with a separate `inspectionId`; the outcome is `bool passed`, and the IPFS URI is stored as `reportRef`. A batch also stores `manufacturedAt` and its custody `stage`. The implementation fields are listed below.

### 6.1. Main data entities

**Organization**

The Organization entity represents participants in the supply chain, including manufacturers, quality inspectors, distributors, and retailers. Each organization is identified by its Ethereum wallet address and has an assigned role and authorization status.

The organization information is managed by the `ParticipantRegistry` smart contract.

**LaptopBatch**

LaptopBatch represents a group of laptops registered by a manufacturer. Each batch has a unique identifier, laptop model, quantity, manufacturing date, manufacturer address, current custodian, status (`Registered`, `Approved`, or `Rejected`), custody stage, and creation timestamp.

The batch is the main unit of traceability. Custody transfers and quality inspections are associated with the batch rather than individual laptops.

**LaptopSerial**

LaptopSerial connects each unique laptop serial number to its corresponding batch. This allows consumers to identify the batch associated with a specific laptop and retrieve its recorded history.

Although laptops are individually identifiable, custody transfers are performed at the batch level.

**QualityInspection**

QualityInspection stores information about the quality assessment of a batch. It includes the inspector's wallet address, inspection result, timestamp, and a reference to the supporting inspection report.

The inspection result is recorded on the blockchain, while the report itself is stored in IPFS.

**CustodyTransfer**

CustodyTransfer represents the movement of a complete laptop batch between organizations. Each transfer records the sender, intended recipient, associated batch, transfer status (`Pending` or `Accepted`), and the initiation and acceptance timestamps. The contract does not store a transferred quantity, because a batch is never split.

A transfer is initiated by the current custodian and must be accepted by the designated recipient before the batch's custodian is updated. This ensures that custody changes are confirmed and traceable.

### 6.2. Entity relationships

The entities are connected through the following relationships:

- One organization can manufacture multiple laptop batches.
- One laptop batch can contain multiple uniquely identified laptops.
- One organization acting as a quality inspector can perform multiple inspections.
- One laptop batch can have multiple inspection records.
- One laptop batch can have multiple custody transfers throughout its lifecycle.
- Organizations can participate in multiple custody transfers as senders or recipients.

These relationships allow the system to maintain a consistent connection between each batch, its manufacturer, inspection records, individual laptop identifiers, and custody history.

### 6.3. On-chain and off-chain data storage

The system uses both blockchain and off-chain storage.

The blockchain stores essential information such as registered organizations, batch details, serial-to-batch associations, inspection results, current custody information, and transaction events. This information is managed through the `ParticipantRegistry` and `ProductTraceability` smart contracts.

IPFS is used to store supporting documents, particularly quality inspection reports. Instead of storing complete documents on the blockchain, the system records their IPFS content identifiers (CIDs), which can be used to retrieve the corresponding files.

This separation reduces unnecessary blockchain storage while preserving references to the supporting documents.

These entities are implemented on-chain. `ParticipantRegistry` stores each organization (wallet, name, role, active flag, registration time). `ProductTraceability` stores the rest:

- **LaptopBatch:** batch ID, model, quantity, manufacturing date, manufacturer, current custodian, status (`Registered`, `Approved`, or `Rejected`), custody stage (`Manufacturer`, `Distributor`, or `Retailer`), and creation timestamp.
- **LaptopSerial:** each serial number maps to exactly one batch ID. Serials and batch IDs are unique, and the serial count must equal the batch quantity.
- **QualityInspection:** inspector, pass/fail result, timestamp, and the off-chain report reference. A failure sets the batch to `Rejected`. That status is permanent, and a rejected batch cannot be transferred.
- **CustodyTransfer:** id, batch, sender, designated recipient, status (`Pending` or `Accepted`), and the initiation and acceptance timestamps. There is no partial-quantity field; every transfer covers the whole batch.
- **Activity history:** an append-only list per batch with batch creation, each inspection, and each accepted transfer, in the order they were confirmed. Pending transfers are stored as transfer records and are omitted from this history until acceptance.

Confirmed activities are not updated or deleted. Inspection report files stay off-chain; the contract keeps only the reference.

### 6.4. Process states

The process state combines batch quality, custody stage, and any pending transfer. The following states are represented by the contracts and the role-specific workspace:

| Process state | Batch status | Custody stage | Transfer state |
| --- | --- | --- | --- |
| Registered, awaiting inspection | Registered | Manufacturer | None |
| Approved, ready for distribution | Approved | Manufacturer | None |
| Rejected after failed inspection | Rejected | Manufacturer | None |
| Awaiting distributor acceptance | Approved | Manufacturer | Pending |
| Held by distributor | Approved | Distributor | None |
| Awaiting retailer acceptance | Approved | Distributor | Pending |
| Held by retailer | Approved | Retailer | None |

Accepted transfers remain in history after the pending transfer is cleared. Rejection is permanent. The internal `Unknown` enum values represent missing records and are not business-process states.

## 7. Validation and security considerations

| Validation layer | Checks passed |
| --- | --- |
| Smart contracts | 36 automated tests, including unauthorized callers, invalid input, duplicate identifiers, inspection restrictions, and custody acceptance |
| Backend | 41 automated API, configuration, error-mapping, and IPFS/report tests |
| Frontend | 28 automated role, wallet, route, navigation, QR, and certificate-comparison tests |
| Build and types | Frontend production build and TypeScript checks for the frontend, backend, and contracts |
| Browser integration | Role workflows with real local Hardhat contracts; public verification/API checks; full local Kubo upload and retrieval integration |
| Manual verification | Real MetaMask signing, local IPFS reports, complete local custody history, physical-phone QR access, and confirmed Sepolia deployments and registration |

State-changing authorization is enforced in Solidity. Registry ownership controls participation, and custody changes require acceptance by the designated active recipient. Successful receipts, wallet rejections, and pending transactions are handled by the application.

Traceability relies on the accuracy of the information submitted by authorized organizations; it does not prove the physical authenticity of a laptop or prevent a printed QR code from being copied. The registry administrator is a trusted actor responsible for assigning roles and maintaining authorization.

IPFS reports and their on-chain references are intended for public inspection. Use fictional product information and reports without personal or confidential data. A CID identifies content; continued report availability depends on keeping it pinned and maintaining the configured IPFS provider. Local offline Kubo validation covers local storage and retrieval.

For an externally hosted installation, protect upload endpoints with appropriate authentication and request limits, use HTTPS, and configure the backend/RPC and IPFS services for the intended access scope. Batch registration and complete history reads process arrays, so large batches or long histories require gas and response-size planning. The current application transfers complete batches and uses test-network funds.
