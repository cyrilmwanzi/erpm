# Scace Product Variants, Customizable Addons & Production Integration

> **Comprehensive Architecture, API, and Engineering Guide** for modeling configurable products, attribute-driven product variants, reusable modifier & addon groups (such as toppings, fillings, finishes, and custom packaging), dynamic pricing with per-variant overrides and free allowances, inventory-linked addon deduction, and seamless variant Make-to-Stock (MTS) and Make-to-Order (MTO) production with Bill of Materials (BOM) and Routing parent-template fallback.

---

## Table of Contents

1. [Architecture & Conceptual Model](#1-architecture--conceptual-model)
   - [1.1 Product Templates vs Concrete Variants](#11-product-templates-vs-concrete-variants)
   - [1.2 Variant Options & Attribute Matrices](#12-variant-options--attribute-matrices)
   - [1.3 Customizable Addons & Modifier Groups](#13-customizable-addons--modifier-groups)
   - [1.4 Inventory Linkage & Stock Deduction](#14-inventory-linkage--stock-deduction)
   - [1.5 Variant Engineering: BOM & Routing Fallback](#15-variant-engineering-bom--routing-fallback)
2. [Data Model & Database Schema](#2-data-model--database-schema)
   - [2.1 Prisma Schema Highlights](#21-prisma-schema-highlights)
   - [2.2 Enums & Relational Integrity](#22-enums--relational-integrity)
3. [Pricing Engine & Quotations](#3-pricing-engine--quotations)
   - [3.1 Price Calculation Formula](#31-price-calculation-formula)
   - [3.2 Quotation Endpoint](#32-quotation-endpoint)
4. [Production & Manufacturing Execution](#4-production--manufacturing-execution)
   - [4.1 Producing a Concrete Variant (MTS)](#41-producing-a-concrete-variant-mts)
   - [4.2 Producing a Customer Order with Addons (MTO)](#42-producing-a-customer-order-with-addons-mto)
   - [4.3 Template Protection Gate](#43-template-protection-gate)
5. [Complete API Endpoints Reference](#5-complete-api-endpoints-reference)
   - [5.1 Variant Options & Templates (`/api/v1/variants/*`)](#51-variant-options--templates-apiv1variants)
   - [5.2 Addon Groups & Modifiers (`/api/v1/addons/*`)](#52-addon-groups--modifiers-apiv1addons)
   - [5.3 Effective Engineering (`GET /api/v1/production/items/:itemId/effective-engineering`)](#53-effective-engineering)
   - [5.4 Dynamic Pricing Quote (`POST /api/v1/pricing/quote`)](#54-dynamic-pricing-quote-post-apiv1pricingquote)
   - [5.5 Customer Portal Self-Service Catalog & Orders](#55-customer-portal-self-service-catalog--orders)
6. [Frontend & SDK Integration Patterns (`@scace/sdk`)](#6-frontend--sdk-integration-patterns-scacesdk)
   - [6.1 POS Product Customizer UI](#61-pos-product-customizer-ui)
   - [6.2 Production Shop-Floor Kiosk](#62-production-shop-floor-kiosk)
   - [6.3 Customer Portal Pre-Order Flow](#63-customer-portal-pre-order-flow)
7. [Security, RBAC & Multi-Tenant Isolation](#7-security-rbac--multi-tenant-isolation)

---

## 1. Architecture & Conceptual Model

Modern commerce, bakeries, cafes, food service, apparel, and custom manufacturing require flexible product configuration:
- A base product (e.g., *Artisan Cake* or *Specialty Coffee*) can have multiple dimensions (e.g., Size: `6-inch`, `8-inch`, `10-inch`; Flavor: `Vanilla`, `Chocolate`, `Red Velvet`).
- Each combination is a sellable, trackable SKU known as a **Concrete Variant**.
- Furthermore, customers and cashiers can attach optional or mandatory **Addons / Modifiers** (e.g., *Toppings*: Sprinkles, Fresh Berries, Gold Leaf; *Milk Alternatives*: Oat, Almond; *Custom Greeting Plaque*).
- Some addons are free up to an allowance (e.g., first 2 toppings free), some carry extra charges, and some have variant-specific surcharges.
- When producing a variant, manufacturing needs an accurate Bill of Materials (BOM) and Routing. If the specific variant doesn't have a customized BOM, it seamlessly inherits from its **Parent Template**.
- Physical addons linked to raw material inventory items (e.g., berries, syrup) are automatically tracked and deducted upon order fulfillment or POS checkout.

```
+-----------------------------------------------------------------------------------+
|                           Product Template (e.g., Artisan Cake)                   |
|  - ItemType: TEMPLATE (Non-sellable direct; defines options, base BOM & routing)  |
+-----------------------------------------+-----------------------------------------+
                                          |
            +-----------------------------+-----------------------------+
            |                                                           |
+-----------v-----------------------+                       +-----------v-----------------------+
|  Concrete Variant A               |                       |  Concrete Variant B               |
|  - SKU: CAKE-6IN-VAN              |                       |  - SKU: CAKE-8IN-CHOC             |
|  - Attributes: { Size: 6in,       |                       |  - Attributes: { Size: 8in,       |
|                 Flavor: Vanilla } |                       |                 Flavor: Chocolate}|
|  - Price: $28.00                  |                       |  - Price: $38.00                  |
|  - BOM: Inherited from Template   |                       |  - BOM: Custom Variant Override   |
+-------------------+---------------+                       +-------------------+---------------+
                    |                                                           |
                    +-----------------------------+-----------------------------+
                                                  |
                                                  v
                               +-------------------------------------+
                               | Reusable Addon Group (Toppings)     |
                               | - Min: 0, Max: 5, FreeAllowance: 1  |
                               | - Options: Sprinkles (+$1.50)       |
                               |            Berries   (+$3.00)       |
                               |            Gold Leaf (+$5.00)       |
                               +------------------+------------------+
                                                  |
                         +------------------------+------------------------+
                         |                                                 |
                         v                                                 v
              [POS & Customer Checkout]                       [MTO Production Batch]
              - Price = Base + Addons - Free Allowance        - BOM / Routing with Fallback
              - Linked Inventory Stock Deducted               - Custom Addon Notes Injected
```

### 1.1 Product Templates vs Concrete Variants

- **Product Template (`ItemType = "TEMPLATE"`)**:
  - Acts as the parent container and engineering blueprint.
  - Carries common metadata: description, category, tags, default unit of measure, base BOM, and base Routing.
  - Holds variant option definitions (e.g., `Size`, `Flavor`, `Color`).
  - **Cannot be sold or produced directly**: Attempting to ring up a `TEMPLATE` in POS, include it in a sales order, or create a production batch against it returns `400 BAD_REQUEST`.
- **Concrete Variant (`ItemType = "SELLABLE"` or `"MERCH"` with `isVariant: true`, `parentTemplateId`)**:
  - Represents a real sellable SKU with its own barcode, weight, retail price, cost, and optional variant-specific BOM/routing.
  - Stores its distinct coordinates in `variantAttributes` (e.g., `{"size": "8-inch", "flavor": "Chocolate"}`).

### 1.2 Variant Options & Attribute Matrices

Templates link to `ItemOptionGroup` and `ItemOptionValue` records:
- **Option Group**: The dimension name (e.g., `Size`, `Flavor`).
- **Option Value**: The allowed values (e.g., `Small`, `Medium`, `Large`).
- **Matrix Generator (`POST /api/v1/variants/:templateItemId/generate-matrix`)**:
  - Automatically computes the Cartesian product of all option values.
  - Generates concrete variant records with derived SKUs (e.g., `<PARENT-SKU>-<OPT1>-<OPT2>`), barcodes, and inherited attributes.
- **Attribute Matcher (`POST /api/v1/variants/:templateItemId/resolve-variant`)**:
  - Looks up the exact concrete variant ID matching a supplied key-value map of attributes.

### 1.3 Customizable Addons & Modifier Groups

Organizations configure reusable **Addon Groups** (`AddonGroup`) that can be attached to one or more products:
- **Group Settings**:
  - `minSelections`: Minimum selections required (`0` for optional toppings, `1` for mandatory base choice).
  - `maxSelections`: Maximum selections allowed (`null` for unlimited).
  - `isMultiSelect`: Whether multiple options can be chosen simultaneously.
- **Product Bindings (`ItemAddonGroupBinding`)**:
  - Links an addon group to a specific product template or standalone product.
  - Configures **Free Allowance**: Number of complimentary selections before charges apply (e.g., `freeAllowance: 2` means the first 2 selected toppings incur $0.00).
- **Options (`AddonOption`)**:
  - Represents individual choices within the group (e.g., *Sprinkles*, *Caramel Drizzle*).
  - Default price delta (`priceDelta`).
  - Optional **Per-Variant Override (`ItemAddonOptionOverride`)**: Customizes price delta for a specific variant (e.g., Extra Berries costs +$2.00 on a 6-inch cake, but +$4.00 on a 10-inch cake).

### 1.4 Inventory Linkage & Stock Deduction

Addons can optionally link to physical raw material or merchandise items:
- `linkedItemId`: The catalog item ID of the raw material (e.g., 500g Whipped Cream or 50g Sprinkles).
- `linkedItemQty`: Quantity deducted per selection unit.
- When an order item containing addons is fulfilled (`POST /api/v1/orders/pos/checkout` or B2B shipment), the platform automatically:
  1. Deducts the base product/variant stock (if inventory tracked).
  2. Deducts the linked raw material stock for each selected addon from the designated warehouse/store location.
  3. Records corresponding `STOCK_CONSUMPTION` inventory movements.

### 1.5 Variant Engineering: BOM & Routing Fallback

Manufacturing operations need clear recipes and workstation sequences:
- **Effective Engineering Resolution (`GET /api/v1/production/items/:itemId/effective-engineering`)**:
  - Checks if the variant has an active BOM. If yes, uses it (`inheritedFromTemplate: false`).
  - If no variant BOM exists, looks up the active BOM on `parentTemplateId` (`inheritedFromTemplate: true`).
  - Performs the identical resolution for active Routings.
- **Operation Notes Injection**:
  - When a Make-to-Order batch is created from a sales order with addons, the system formats all chosen addons into the production notes and shop-floor traveler documents so bakers/operators see exact specifications on their workstations.

---

## 2. Data Model & Database Schema

The database schema is defined in `@scace/db` via Prisma.

### 2.1 Prisma Schema Highlights

```prisma
model Item {
  id               String       @id @default(cuid())
  organizationId   String
  sku              String
  name             String
  itemType         ItemType     // SELLABLE, RAW_MATERIAL, TEMPLATE, etc.
  isVariant        Boolean      @default(false)
  parentTemplateId String?
  variantAttributes Json?      // e.g. {"size": "Large", "flavor": "Chocolate"}
  
  parentTemplate   Item?        @relation("ItemVariants", fields: [parentTemplateId], references: [id])
  variants         Item[]       @relation("ItemVariants")
  
  templateOptions  ItemTemplateOption[]
  addonBindings    ItemAddonGroupBinding[]
  addonOverrides   ItemAddonOptionOverride[]
  
  // Relations to BOM, Routing, Batches, Inventory, etc.
}

model AddonGroup {
  id             String       @id @default(cuid())
  organizationId String
  code           String
  name           String
  description    String?
  minSelections  Int          @default(0)
  maxSelections  Int?
  isMultiSelect  Boolean      @default(true)
  options        AddonOption[]
  itemBindings   ItemAddonGroupBinding[]
}

model AddonOption {
  id             String       @id @default(cuid())
  organizationId String
  groupId        String
  code           String
  name           String
  priceDelta     Decimal      @default(0) @db.Decimal(12, 4)
  linkedItemId   String?
  linkedItemQty  Decimal?     @db.Decimal(12, 4)
  
  group          AddonGroup   @relation(fields: [groupId], references: [id], onDelete: Cascade)
  linkedItem     Item?        @relation(fields: [linkedItemId], references: [id])
  overrides      ItemAddonOptionOverride[]
}

model ItemAddonGroupBinding {
  id             String       @id @default(cuid())
  organizationId String
  itemId         String
  groupId        String
  freeAllowance  Int          @default(0)
  sortOrder      Int          @default(0)
  
  item           Item         @relation(fields: [itemId], references: [id], onDelete: Cascade)
  group          AddonGroup   @relation(fields: [groupId], references: [id], onDelete: Cascade)
}

model ItemAddonOptionOverride {
  id             String       @id @default(cuid())
  organizationId String
  itemId         String
  addonOptionId  String
  priceDelta     Decimal      @db.Decimal(12, 4)
  isEnabled      Boolean      @default(true)
  
  item           Item         @relation(fields: [itemId], references: [id], onDelete: Cascade)
  addonOption    AddonOption  @relation(fields: [addonOptionId], references: [id], onDelete: Cascade)
}
```

---

## 3. Pricing Engine & Quotations

### 3.1 Price Calculation Formula

For any variant and list of selected addons:

$$\text{Final Price} = \text{Base Variant Retail Price} + \sum_{g \in \text{Addon Groups}} \text{GroupAddonCharge}(g)$$

Where for each addon group $g$:
1. Let $K$ be the number of free allowances for group $g$ (`binding.freeAllowance`).
2. Order selected options in group $g$ by effective price delta ascending.
3. The first $K$ selected options are charged at $\$0.00$.
4. Remaining selected options are charged at their effective price delta:
   $$\text{Option Charge} = \begin{cases} \text{OverridePriceDelta}(v, o) & \text{if override exists for variant } v \\ o.\text{priceDelta} & \text{otherwise} \end{cases}$$

### 3.2 Quotation Endpoint

Clients can request an instant price quote before ringing up a sale:

**`POST /api/v1/pricing/quote`**
```json
{
  "items": [
    {
      "itemId": "itm_variant_large_chocolate",
      "quantity": 2,
      "addonSelections": [
        { "addonOptionId": "opt_sprinkles", "quantity": 1 },
        { "addonOptionId": "opt_gold_leaf", "quantity": 1 }
      ]
    }
  ]
}
```

Response:
```json
{
  "currency": "USD",
  "subtotal": 86.00,
  "lines": [
    {
      "itemId": "itm_variant_large_chocolate",
      "sku": "CAKE-LG-CHOC",
      "quantity": 2,
      "unitBasePrice": 38.00,
      "unitAddonsPrice": 5.00,
      "unitFinalPrice": 43.00,
      "lineTotal": 86.00,
      "addonDetails": [
        { "addonOptionId": "opt_sprinkles", "name": "Sprinkles", "priceDelta": 0.00, "isFreeAllowance": true },
        { "addonOptionId": "opt_gold_leaf", "name": "24k Gold Leaf", "priceDelta": 5.00, "isFreeAllowance": false }
      ]
    }
  ]
}
```

---

## 4. Production & Manufacturing Execution

### 4.1 Producing a Concrete Variant (MTS)

To build inventory for a concrete variant, plant managers submit a production batch specifying the concrete variant ID:

**`POST /api/v1/production/batches`**
```json
{
  "itemId": "itm_variant_large_chocolate",
  "plannedQuantity": 50,
  "targetLocationId": "loc_finished_goods_wh"
}
```
The system automatically:
- Resolves the variant's effective BOM and Routing (falling back to parent template if no variant BOM is defined).
- Generates required component material allocations and shop-floor operations.

Alternatively, operators can submit using template ID + attribute map:
```json
{
  "templateItemId": "itm_cake_template",
  "variantAttributes": { "size": "Large", "flavor": "Chocolate" },
  "plannedQuantity": 50
}
```

### 4.2 Producing a Customer Order with Addons (MTO)

When a custom cake or configured product is scheduled from an order (`POST /api/v1/order-planning/orders/:orderId/plan`):
1. The system creates a Make-to-Order `ProductionBatch` tied to the `salesOrderItemId`.
2. Addon selections are formatted and stored in `batch.customizationNotes`:
   `"Custom Addons: Sprinkles (Qty: 1), 24k Gold Leaf (Qty: 1)"`.
3. If addons have `linkedItemId`, those materials are added to the batch component reservations.
4. When the batch is completed and passes QC release, the order item is automatically marked `READY` and tracking notifications are dispatched.

### 4.3 Template Protection Gate

Direct production of template items is strictly blocked:
```json
POST /api/v1/production/batches
{
  "itemId": "itm_cake_template",
  "plannedQuantity": 10
}
```
**Response (400 Bad Request):**
```json
{
  "statusCode": 400,
  "message": "Item \"CAKE-CUSTOM\" is a product template and cannot be produced directly; provide a concrete variant SKU or templateItemId + variantAttributes.",
  "error": "Bad Request"
}
```

---

## 5. Complete API Endpoints Reference

### 5.1 Variant Options & Templates (`/api/v1/variants/*`)

| Method | Path | Description | Required Permission |
| --- | --- | --- | --- |
| `POST` | `/api/v1/variants/options` | Create an Option Group (e.g. Size, Flavor) | `item:create` |
| `GET` | `/api/v1/variants/options` | List all Option Groups and Values | `item:read` |
| `POST` | `/api/v1/variants/options/:groupId/values` | Add an Option Value to a group | `item:update` |
| `POST` | `/api/v1/variants/:templateItemId/generate-matrix` | Auto-generate all concrete variants from matrix | `item:create` |
| `POST` | `/api/v1/variants/:templateItemId/resolve-variant` | Find concrete variant matching attribute map | `item:read` |
| `GET` | `/api/v1/variants/:templateItemId/variants` | List all concrete variants of a template | `item:read` |
| `GET` | `/api/v1/variants/:variantId` | Get detailed variant metadata and parent info | `item:read` |

### 5.2 Addon Groups & Modifiers (`/api/v1/addons/*`)

| Method | Path | Description | Required Permission |
| --- | --- | --- | --- |
| `POST` | `/api/v1/addons/groups` | Create an Addon Group with options & linked inventory | `item:create` |
| `GET` | `/api/v1/addons/groups` | List all Addon Groups | `item:read` |
| `GET` | `/api/v1/addons/groups/:groupId` | Get Addon Group with options | `item:read` |
| `PATCH` | `/api/v1/addons/groups/:groupId` | Update Addon Group metadata & selection limits | `item:update` |
| `DELETE` | `/api/v1/addons/groups/:groupId` | Delete an unbound Addon Group | `item:update` |
| `POST` | `/api/v1/addons/bindings` | Bind Addon Group to Item/Template with free allowance | `item:update` |
| `POST` | `/api/v1/addons/overrides` | Set variant-specific price override for an option | `item:update` |

### 5.3 Effective Engineering

**`GET /api/v1/production/items/:itemId/effective-engineering`**
- Returns the active BOM and Routing for a concrete variant, indicating whether each was defined directly on the variant or inherited from the parent template.

### 5.4 Dynamic Pricing Quote (`POST /api/v1/pricing/quote`)

- Evaluates line items, quantities, base variant prices, and addon selections.
- Applies per-template free allowances and per-variant price overrides.
- Returns comprehensive subtotal and line-by-line breakdown.

### 5.5 Customer Portal Self-Service Catalog & Orders

- **`GET /api/v1/customer-portal/catalog`**: Returns public items with variant options and available addon groups. Internal supplier costs and raw material links are redacted.
- **`POST /api/v1/customer-portal/orders`**: Submits customer orders with chosen variant attributes and addon selections.

---

## 6. Frontend & SDK Integration Patterns (`@scace/sdk`)

### 6.1 POS Product Customizer UI

```ts
import { createScaceClient } from "@scace/sdk";

const sdk = createScaceClient({ baseUrl: "https://api.scace.io" });
sdk.setBearerToken(userToken);
sdk.setOrganizationId(activeOrgId);

// 1. Fetch available addons for the selected item
const { addonGroups } = await sdk.customerPortal.getCatalogItem("itm_cake_template");

// 2. Resolve concrete variant from user size & flavor choice
const { variant } = await sdk.variants.resolveVariant("itm_cake_template", {
  attributes: { size: "8-inch", flavor: "Chocolate" },
});

// 3. Request a live price quote as user toggles toppings
const quote = await sdk.pricing.getQuote({
  items: [
    {
      itemId: variant.id,
      quantity: 1,
      addonSelections: [
        { addonOptionId: "opt_sprinkles", quantity: 1 },
        { addonOptionId: "opt_extra_berries", quantity: 1 },
      ],
    },
  ],
});
console.log("Current price:", quote.lines[0].unitFinalPrice);

// 4. Complete checkout
const order = await sdk.orders.posCheckout({
  locationId: "loc_store_front",
  items: [
    {
      itemId: variant.id,
      quantity: 1,
      addonSelections: [
        { addonOptionId: "opt_sprinkles", quantity: 1 },
        { addonOptionId: "opt_extra_berries", quantity: 1 },
      ],
    },
  ],
  paymentMethod: "CASH",
});
```

### 6.2 Production Shop-Floor Kiosk

```ts
// Check effective engineering for the variant
const eng = await sdk.engineering.getEffectiveEngineering(variantId);
console.log("BOM ID:", eng.bom.id, "Inherited:", eng.bom.inheritedFromTemplate);
console.log("Routing ID:", eng.routing.id, "Inherited:", eng.routing.inheritedFromTemplate);

// Start manufacturing batch
const batch = await sdk.production.createBatch({
  itemId: variantId,
  plannedQuantity: 20,
  targetLocationId: "loc_bakery_floor",
});
```

---

## 7. Security, RBAC & Multi-Tenant Isolation

1. **Multi-Tenant Isolation**:
   - All `Item`, `AddonGroup`, `AddonOption`, `ItemAddonGroupBinding`, and `ItemAddonOptionOverride` records are strictly scoped by `organizationId`.
   - Foreign key cross-tenant access is rejected with `404 Not Found` or `403 Forbidden`.
2. **Role-Based Access Control**:
   - `item:create` / `item:update`: Required to define option groups, configure addon groups, set price overrides, and generate variant matrices.
   - `production:plan` / `production:execute`: Required to trigger variant batches or execute shop-floor operations.
3. **Template Protection**:
   - Template items cannot be fulfilled or consumed directly. Server-side validation guarantees that stock balances and manufacturing records are always attached to concrete, physically identifiable variants.
