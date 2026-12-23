import { ForbiddenException } from "@nestjs/common";
import { StaffStatus, type PrismaClient } from "@scace/db";
import { verifyPinSecret } from "../auth/crypto.utils.js";

export interface ManualDiscountInput {
  type: "PERCENT" | "FIXED";
  value: number;
  reason?: string | null;
}

export interface AppliedManualDiscount {
  scope: "LINE" | "CART";
  lineIndex?: number;
  sku?: string;
  name?: string;
  type: "PERCENT" | "FIXED";
  value: number;
  amountCents: number;
  reason?: string | null;
}

export type PosPaymentChannel =
  | "CASH"
  | "MPESA_STK"
  | "MPESA_MANUAL"
  | "AIRTEL_MONEY"
  | "CARD";

export interface PosTenderInput {
  channel: PosPaymentChannel;
  amountCents: number;
  cashTenderedCents?: number;
  reference?: string | null;
  phoneNumber?: string | null;
}

export interface PosTenderSnapshot {
  channel: PosPaymentChannel;
  label: string;
  amountCents: number;
  cashTenderedCents: number;
  changeGivenCents: number;
  reference?: string | null;
  phoneNumber?: string | null;
  paymentId?: string | null;
  paymentNumber?: string | null;
  status: "COMPLETED" | "PENDING";
}

export interface ReceiptRefundLineInput {
  orderLineId?: string;
  sku?: string;
  quantity: number;
  disposition: "RESTOCK" | "DAMAGED";
}

export interface ReceiptRefundEntry {
  id: string;
  refundedAt: string;
  amountCents: number;
  refundMethod: string;
  reason: string;
  approvedByUserId: string;
  managerPinVerified: boolean;
  isPartial: boolean;
  lines: Array<{
    orderLineId: string;
    sku: string;
    name: string;
    quantity: number;
    amountCents: number;
    disposition: "RESTOCK" | "DAMAGED";
  }>;
}

export function formatPosChannelLabel(channel: PosPaymentChannel): string {
  switch (channel) {
    case "CASH":
      return "Cash";
    case "MPESA_STK":
      return "M-Pesa STK";
    case "MPESA_MANUAL":
      return "M-Pesa Manual";
    case "AIRTEL_MONEY":
      return "Airtel Money";
    case "CARD":
      return "Card";
  }
}

export function computeSingleManualDiscountCents(
  discount: ManualDiscountInput,
  maxAmountCents: number,
): number {
  if (maxAmountCents <= 0 || discount.value <= 0) {
    return 0;
  }
  const raw =
    discount.type === "PERCENT"
      ? Math.round((maxAmountCents * Math.min(100, discount.value)) / 100)
      : Math.round(discount.value);
  return Math.max(0, Math.min(maxAmountCents, raw));
}

export async function verifyManagerPinOrThrow(
  prisma: Pick<PrismaClient, "staffDeviceCredential">,
  organizationId: string,
  managerPin: string | undefined | null,
  actionDescription: string,
): Promise<{ approverUserId: string; staffId: string | null }> {
  const trimmedPin = managerPin?.trim();
  if (!trimmedPin) {
    throw new ForbiddenException(
      `Manager PIN is required to authorize ${actionDescription}.`,
    );
  }

  const credentials = await prisma.staffDeviceCredential.findMany({
    where: {
      organizationId,
      isActive: true,
      pinHash: { not: null },
    },
    include: {
      staff: {
        include: {
          member: {
            select: {
              userId: true,
              role: true,
            },
          },
        },
      },
    },
  });

  const matched = credentials.find((cred) => {
    if (
      !cred.staff ||
      cred.staff.status !== StaffStatus.ACTIVE ||
      !cred.staff.member
    ) {
      return false;
    }
    const roles = cred.staff.member.role.split(",").map((r) => r.trim());
    const isManager =
      roles.includes("owner") ||
      roles.includes("admin") ||
      roles.includes("manager");
    return isManager && verifyPinSecret(trimmedPin, cred.pinHash);
  });

  if (!matched || !matched.staff?.member) {
    throw new ForbiddenException(
      `Invalid manager PIN for ${actionDescription} authorization.`,
    );
  }

  return {
    approverUserId: matched.staff.member.userId,
    staffId: matched.staffId ?? matched.staff.id ?? null,
  };
}
