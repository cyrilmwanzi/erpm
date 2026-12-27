import type {
  BakerySettingsState,
  ConnectionConfig,
  FactorySettingsState,
  SessionUser,
} from "@/src/types/scace";
import { getDefaultWebApiBaseUrl } from "@/src/lib/tauriBridge";

export const DEFAULT_API_BASE_URL = getDefaultWebApiBaseUrl();

export const DEFAULT_CONNECTION: ConnectionConfig = {
  baseUrl: DEFAULT_API_BASE_URL,
  facilityMode: "factory",
  orgId: "",
  orgSlug: "",
  orgName: "",
  branchId: "",
  branchName: "",
  tlsPinning: true,
  mockMode: false,
  schemaVersion: "v1",
  lastCheckedAt: "",
};

export const EMPTY_USER: SessionUser = {
  id: "",
  name: "Signed Out",
  role: "Unauthenticated",
  roleKey: "READ_ONLY",
  badgeId: "",
  terminalId: "DESKTOP",
  email: "",
  facility: "factory",
};

export const DEFAULT_FACTORY_SETTINGS: FactorySettingsState = {
  batchPrefix: "BCH",
  separator: "-",
  plantSegment: "NYC01",
  dateToken: "YYMM",
  seqPadding: 4,
  nextSeq: 1,
  lotPrefix: "LOT",
  qaPrefix: "QA",
  ebrPrefix: "EBR",
  resetPolicy: "MONTHLY",
  enforceDualSignOff: true,
  requirePhotoProof: false,
  autoHoldOnFail: true,
  shiftStart: "06:00",
  shiftLengthHours: 8,
};

export const DEFAULT_BAKERY_SETTINGS: BakerySettingsState = {
  batchPrefix: "BK",
  dateFormat: "YYMMDD",
  separator: "-",
  includeProductCode: true,
  includeShiftCode: false,
  seqPadding: 3,
  dailyReset: true,
  nextSeq: 1,
  requirePostBakeQa: true,
  allergenLineClearance: true,
  ovenLineProfile: "Deck + Rack Standard",
  prooferTempC: 27,
  prooferHumidityPct: 78,
};
