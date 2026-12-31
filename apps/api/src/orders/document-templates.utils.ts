import { z } from "zod";

export const DOCUMENT_TEMPLATE_IDS = [
  "classic",
  "editorial_bar",
  "modern_executive",
] as const;

export type DocumentTemplateId = (typeof DOCUMENT_TEMPLATE_IDS)[number];

export const DOCUMENT_TEMPLATE_LABELS: Record<DocumentTemplateId, string> = {
  classic: "Classic",
  editorial_bar: "Editorial Bar",
  modern_executive: "Modern Executive",
};

/**
 * Restricts inline HTML previews so external scripts, frames, and arbitrary
 * resources cannot execute while allowing safe RustFS / HTTPS image assets.
 */
export const DOCUMENT_HTML_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' https: http:";

const MAX_DOCUMENT_ASSET_URL_LENGTH = 1024;
const RUSTFS_ASSET_PATH_REGEX = /^\/api\/v1\/storage\/assets\/[A-Za-z0-9_-]{6,128}$/;

export function sanitizeDocumentAssetUrl(
  raw: string | null | undefined,
): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_DOCUMENT_ASSET_URL_LENGTH) return null;
  if (trimmed.toLowerCase().startsWith("data:")) return null;
  if (RUSTFS_ASSET_PATH_REGEX.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") {
      return parsed.toString();
    }
    if (
      parsed.protocol === "http:" &&
      RUSTFS_ASSET_PATH_REGEX.test(parsed.pathname)
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function isValidDocumentTemplateId(
  value: unknown,
): value is DocumentTemplateId {
  return (
    value === "classic" ||
    value === "editorial_bar" ||
    value === "modern_executive"
  );
}

const optionalTrimmedString = (max: number) =>
  z.string().trim().max(max).nullable().optional();

const safeObjectIdSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{6,128}$/)
  .nullable()
  .optional();

const safeAssetUrlSchema = z
  .string()
  .trim()
  .max(MAX_DOCUMENT_ASSET_URL_LENGTH)
  .nullable()
  .optional()
  .refine(
    (val) => {
      if (val === undefined || val === null || val === "") return true;
      return sanitizeDocumentAssetUrl(val) !== null;
    },
    {
      message:
        "Asset must be uploaded via RustFS storage (base64 data URIs are not permitted).",
    },
  );

export const documentTemplateIdSchema = z.enum(DOCUMENT_TEMPLATE_IDS);

export const documentTemplateQuerySchema = z.object({
  template: documentTemplateIdSchema.optional(),
});

export const organizationDocumentSettingsSchema = z.object({
  defaultInvoiceTemplate: documentTemplateIdSchema.optional(),
  defaultReceiptTemplate: documentTemplateIdSchema.optional(),
  brand: z
    .object({
      logoUrl: safeAssetUrlSchema,
      logoObjectId: safeObjectIdSchema,
      slogan: optionalTrimmedString(200),
      website: optionalTrimmedString(200),
      phone: optionalTrimmedString(64),
      email: optionalTrimmedString(200),
      taxId: optionalTrimmedString(80),
      addressLines: z.array(z.string().trim().max(200)).max(6).optional(),
    })
    .optional(),
  bankDetails: z
    .object({
      bankName: optionalTrimmedString(120),
      accountName: optionalTrimmedString(160),
      accountNumber: optionalTrimmedString(80),
      sortCode: optionalTrimmedString(60),
      branchOrSwift: optionalTrimmedString(120),
      mpesaInstructions: optionalTrimmedString(240),
    })
    .optional(),
  termsAndConditions: optionalTrimmedString(2000),
  signature: z
    .object({
      name: optionalTrimmedString(120),
      title: optionalTrimmedString(120),
      imageUrl: safeAssetUrlSchema,
      imageObjectId: safeObjectIdSchema,
    })
    .optional(),
});

export type OrganizationDocumentSettingsInput = z.infer<
  typeof organizationDocumentSettingsSchema
>;

export interface NormalizedOrganizationDocumentSettings {
  defaultInvoiceTemplate: DocumentTemplateId;
  defaultReceiptTemplate: DocumentTemplateId;
  brand: {
    logoUrl: string | null;
    logoObjectId: string | null;
    slogan: string | null;
    website: string | null;
    phone: string | null;
    email: string | null;
    taxId: string | null;
    addressLines: string[];
  };
  bankDetails: {
    bankName: string | null;
    accountName: string | null;
    accountNumber: string | null;
    sortCode: string | null;
    branchOrSwift: string | null;
    mpesaInstructions: string | null;
  };
  termsAndConditions: string | null;
  signature: {
    name: string | null;
    title: string | null;
    imageUrl: string | null;
    imageObjectId: string | null;
  };
}

export const DEFAULT_ORGANIZATION_DOCUMENT_SETTINGS: NormalizedOrganizationDocumentSettings =
  {
    defaultInvoiceTemplate: "classic",
    defaultReceiptTemplate: "classic",
    brand: {
      logoUrl: null,
      logoObjectId: null,
      slogan: null,
      website: null,
      phone: null,
      email: null,
      taxId: null,
      addressLines: [],
    },
    bankDetails: {
      bankName: null,
      accountName: null,
      accountNumber: null,
      sortCode: null,
      branchOrSwift: null,
      mpesaInstructions: null,
    },
    termsAndConditions: null,
    signature: {
      name: null,
      title: null,
      imageUrl: null,
      imageObjectId: null,
    },
  };

function cleanStr(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeOrganizationDocumentSettings(
  raw: unknown,
  fallbackLogoUrl?: string | null,
): NormalizedOrganizationDocumentSettings {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const b =
    obj.brand && typeof obj.brand === "object" && !Array.isArray(obj.brand)
      ? (obj.brand as Record<string, unknown>)
      : {};
  const bank =
    obj.bankDetails &&
    typeof obj.bankDetails === "object" &&
    !Array.isArray(obj.bankDetails)
      ? (obj.bankDetails as Record<string, unknown>)
      : {};
  const sig =
    obj.signature &&
    typeof obj.signature === "object" &&
    !Array.isArray(obj.signature)
      ? (obj.signature as Record<string, unknown>)
      : {};

  const logoObjectId = cleanStr(b.logoObjectId);
  const safeLogo =
    sanitizeDocumentAssetUrl(cleanStr(b.logoUrl)) ??
    (logoObjectId ? `/api/v1/storage/assets/${logoObjectId}` : null) ??
    sanitizeDocumentAssetUrl(fallbackLogoUrl ?? null);
  const signatureObjectId = cleanStr(sig.imageObjectId);
  const safeSignatureUrl =
    sanitizeDocumentAssetUrl(cleanStr(sig.imageUrl)) ??
    (signatureObjectId ? `/api/v1/storage/assets/${signatureObjectId}` : null);

  return {
    defaultInvoiceTemplate: isValidDocumentTemplateId(
      obj.defaultInvoiceTemplate,
    )
      ? obj.defaultInvoiceTemplate
      : "classic",
    defaultReceiptTemplate: isValidDocumentTemplateId(
      obj.defaultReceiptTemplate,
    )
      ? obj.defaultReceiptTemplate
      : "classic",
    brand: {
      logoUrl: safeLogo,
      logoObjectId,
      slogan: cleanStr(b.slogan),
      website: cleanStr(b.website),
      phone: cleanStr(b.phone),
      email: cleanStr(b.email),
      taxId: cleanStr(b.taxId),
      addressLines: Array.isArray(b.addressLines)
        ? b.addressLines
            .filter((x): x is string => typeof x === "string")
            .map((x) => x.trim())
            .filter(Boolean)
            .slice(0, 6)
        : [],
    },
    bankDetails: {
      bankName: cleanStr(bank.bankName),
      accountName: cleanStr(bank.accountName),
      accountNumber: cleanStr(bank.accountNumber),
      sortCode: cleanStr(bank.sortCode),
      branchOrSwift: cleanStr(bank.branchOrSwift),
      mpesaInstructions: cleanStr(bank.mpesaInstructions),
    },
    termsAndConditions: cleanStr(obj.termsAndConditions),
    signature: {
      name: cleanStr(sig.name),
      title: cleanStr(sig.title),
      imageUrl: safeSignatureUrl,
      imageObjectId: signatureObjectId,
    },
  };
}

export function mergeOrganizationDocumentSettings(
  existing: unknown,
  patch: OrganizationDocumentSettingsInput,
): NormalizedOrganizationDocumentSettings {
  const base = normalizeOrganizationDocumentSettings(existing);
  return {
    defaultInvoiceTemplate:
      patch.defaultInvoiceTemplate ?? base.defaultInvoiceTemplate,
    defaultReceiptTemplate:
      patch.defaultReceiptTemplate ?? base.defaultReceiptTemplate,
    brand: {
      logoUrl:
        patch.brand?.logoUrl !== undefined
          ? sanitizeDocumentAssetUrl(cleanStr(patch.brand.logoUrl))
          : base.brand.logoUrl,
      logoObjectId:
        patch.brand?.logoObjectId !== undefined
          ? cleanStr(patch.brand.logoObjectId)
          : base.brand.logoObjectId,
      slogan:
        patch.brand?.slogan !== undefined
          ? cleanStr(patch.brand.slogan)
          : base.brand.slogan,
      website:
        patch.brand?.website !== undefined
          ? cleanStr(patch.brand.website)
          : base.brand.website,
      phone:
        patch.brand?.phone !== undefined
          ? cleanStr(patch.brand.phone)
          : base.brand.phone,
      email:
        patch.brand?.email !== undefined
          ? cleanStr(patch.brand.email)
          : base.brand.email,
      taxId:
        patch.brand?.taxId !== undefined
          ? cleanStr(patch.brand.taxId)
          : base.brand.taxId,
      addressLines:
        patch.brand?.addressLines !== undefined
          ? patch.brand.addressLines
              .map((l) => l.trim())
              .filter(Boolean)
              .slice(0, 6)
          : base.brand.addressLines,
    },
    bankDetails: {
      bankName:
        patch.bankDetails?.bankName !== undefined
          ? cleanStr(patch.bankDetails.bankName)
          : base.bankDetails.bankName,
      accountName:
        patch.bankDetails?.accountName !== undefined
          ? cleanStr(patch.bankDetails.accountName)
          : base.bankDetails.accountName,
      accountNumber:
        patch.bankDetails?.accountNumber !== undefined
          ? cleanStr(patch.bankDetails.accountNumber)
          : base.bankDetails.accountNumber,
      sortCode:
        patch.bankDetails?.sortCode !== undefined
          ? cleanStr(patch.bankDetails.sortCode)
          : base.bankDetails.sortCode,
      branchOrSwift:
        patch.bankDetails?.branchOrSwift !== undefined
          ? cleanStr(patch.bankDetails.branchOrSwift)
          : base.bankDetails.branchOrSwift,
      mpesaInstructions:
        patch.bankDetails?.mpesaInstructions !== undefined
          ? cleanStr(patch.bankDetails.mpesaInstructions)
          : base.bankDetails.mpesaInstructions,
    },
    termsAndConditions:
      patch.termsAndConditions !== undefined
        ? cleanStr(patch.termsAndConditions)
        : base.termsAndConditions,
    signature: {
      name:
        patch.signature?.name !== undefined
          ? cleanStr(patch.signature.name)
          : base.signature.name,
      title:
        patch.signature?.title !== undefined
          ? cleanStr(patch.signature.title)
          : base.signature.title,
      imageUrl:
        patch.signature?.imageUrl !== undefined
          ? sanitizeDocumentAssetUrl(cleanStr(patch.signature.imageUrl))
          : base.signature.imageUrl,
      imageObjectId:
        patch.signature?.imageObjectId !== undefined
          ? cleanStr(patch.signature.imageObjectId)
          : base.signature.imageObjectId,
    },
  };
}

export function resolveDocumentTemplate(
  kind: "invoice" | "receipt",
  branding: NormalizedOrganizationDocumentSettings | null | undefined,
  override?: DocumentTemplateId | null,
): DocumentTemplateId {
  if (override && isValidDocumentTemplateId(override)) {
    return override;
  }
  if (!branding) return "classic";
  return kind === "invoice"
    ? branding.defaultInvoiceTemplate
    : branding.defaultReceiptTemplate;
}
