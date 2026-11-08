
### 2.7 Functional requirements

The functional requirements describe the operations that the proposed system must support and the conditions that must be satisfied when these operations are performed.

These requirements are based on the previously defined use cases and business process. They will also serve as a reference during smart contract development, application implementation, and system testing.

#### Organization management

**FR-01 – Organization registration**

The system shall allow an authorized administrator to register participating organizations using their organization details and blockchain wallet addresses. Each organization must have a unique registered wallet address.

**FR-02 – Role assignment**

The system shall support four organizational roles: Manufacturer, Quality Inspector, Distributor, and Retailer. Each registered organization shall be assigned a role that determines which operations it is permitted to perform.

**FR-03 – Organization authorization**

The administrator shall be able to activate or deactivate registered organizations. Deactivated organizations shall not be permitted to perform new role-restricted operations, while their previously recorded activities shall remain available in the traceability history.

#### Product registration

**FR-04 – Batch creation**

The system shall allow authorized manufacturers to register laptop batches. Each batch shall contain a unique identifier, product model, quantity, manufacturing date, and manufacturer information.

**FR-05 – Individual product identification**

The system shall support the association of individual laptop serial numbers with their corresponding batches. A serial number shall allow the system to identify the batch to which a laptop belongs.

**FR-06 – Duplicate prevention**

The system shall prevent the registration of duplicate batch identifiers and duplicate laptop serial numbers. The number of associated serial numbers shall correspond to the declared batch quantity.

#### Quality inspection

**FR-07 – Quality inspection registration**

The system shall allow authorized independent quality inspectors to record inspection results for existing laptop batches. Each result shall identify the inspected batch, the responsible inspector, and the inspection outcome.

**FR-08 – Inspection documentation**

The system shall support references to quality inspection reports stored outside the blockchain. These references shall allow users to retrieve the corresponding documentation when it is available.

**FR-09 – Quality-based distribution restrictions**

The system shall prevent batches that have failed quality inspection from proceeding through the normal custody transfer process. Only approved batches shall be eligible for distribution.

#### Custody management

**FR-10 – Custody transfer initiation**

The system shall allow the current custodian of an eligible batch to initiate a custody transfer to an authorized receiving organization. A transfer request shall identify the batch, sender, and intended recipient.

**FR-11 – Custody transfer acceptance**

The designated recipient shall be required to confirm a pending transfer before custody is updated. Until acceptance, the sending organization shall remain the current custodian.

**FR-12 – Supply chain sequence validation**

The system shall enforce the permitted transfer sequence from Manufacturer to Distributor and from Distributor to Retailer. Unauthorized transfers and transfers initiated by organizations that do not hold the batch shall be rejected.

#### Traceability and verification

**FR-13 – Batch information retrieval**

The system shall allow users to retrieve registered batch information, including product details, quality status, and current custodian.

**FR-14 – Traceability history**

The system shall provide access to a chronological history of significant batch-related events, including batch registration, quality inspections, and completed custody transfers.

**FR-15 – QR-based product verification**

The system shall support product verification through QR codes. A QR code associated with a laptop shall direct users to a public verification page containing information about its corresponding batch.

**FR-16 – Quality certificate access**

The system shall allow users to access quality inspection certificates or reports associated with registered batches. When document integrity information is available, the system should support verification of the retrieved document.

### 2.8 Non-functional requirements

In addition to the functional requirements, the system must meet several non-functional requirements related to security, reliability, performance, usability, and maintainability.

These requirements define the expected quality of the application and provide criteria for evaluating the final implementation. Since the project combines blockchain technology with conventional web application components, the requirements apply to both on-chain operations and supporting off-chain services.

#### Security

**NFR-01 – Role-based access control**

The system must restrict state-changing operations according to the permissions assigned to registered organizations. Authorization checks must be enforced by the smart contracts rather than relying only on frontend restrictions.

**NFR-02 – Transaction authentication**

Operations that modify blockchain data must be authorized through transactions signed by the appropriate wallet account. The application must not require users to disclose private keys or recovery phrases.

**NFR-03 – Protection of sensitive information**

The system must avoid storing private keys, personal information, or confidential organizational documents directly on the blockchain. Public verification pages must expose only information intended for public access.

#### Data integrity and reliability

**NFR-04 – Traceability record integrity**

Confirmed blockchain events must remain available for verification. The application must not provide functionality that silently modifies or deletes previously confirmed traceability events.

**NFR-05 – Consistent custody information**

The system must maintain a consistent record of the current custodian of each batch. A custody change must only be completed after a valid transfer has been accepted by the designated recipient.

**NFR-06 – Error handling and transaction feedback**

The application must provide understandable feedback when an operation fails, including unauthorized actions, invalid input, rejected wallet transactions, and unsuccessful blockchain transactions.

#### Performance and usability

**NFR-07 – Application responsiveness**

The web interface should remain responsive while blockchain transactions are being processed. Users should be informed when a transaction is pending, confirmed, or unsuccessful.

**NFR-08 – Ease of use**

The application should provide clear navigation and role-specific interfaces so that users can perform their tasks without requiring detailed knowledge of blockchain internals. Public verification should be accessible without a connected wallet.

#### Maintainability and scalability

**NFR-09 – Modular system design**

The system should separate smart contracts, frontend components, and supporting backend services. This structure should make it possible to modify or extend individual components without unnecessarily affecting the entire application.

**NFR-10 – Efficient blockchain storage**

The system should minimize unnecessary on-chain data storage. Large inspection reports and other supporting documents should be stored off-chain, while blockchain records should maintain the identifiers or cryptographic references needed for verification.

