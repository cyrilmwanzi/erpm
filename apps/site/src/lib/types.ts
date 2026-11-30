import type {LocalMediaKey} from './assets';

export interface SanityImageAsset {
  _type?: 'image';
  asset?: {
    _ref?: string;
    _type?: 'reference';
    url?: string;
  };
  alt?: string;
  hotspot?: {
    x: number;
    y: number;
    height: number;
    width: number;
  };
}

export interface MediaSource {
  sanityImage?: SanityImageAsset | null;
  fallbackKey?: LocalMediaKey;
  fallbackInitials?: string;
  alt: string;
}

export interface SiteSettingsData {
  brandName: string;
  contactEmail: string;
  contactPhone: string;
  regionsLabel: string;
  copyrightText: string;
  defaultSeoTitle: string;
  defaultSeoDescription: string;
}

export interface FloatingAvatarItem {
  id: string;
  name: string;
  role: string;
  initials: string;
  positionClass: string;
  arrowDirection: 'left' | 'right';
  isMonogramOnly?: boolean;
  media: MediaSource;
}

export interface RevenueMonthPoint {
  month: string;
  amountKsh: number;
  label: string;
  branchesActive: number;
  highlighted?: boolean;
}

export interface AlertChannelItem {
  id: string;
  label: string;
  description: string;
  enabled: boolean;
}

export interface FloorActivityItem {
  id: string;
  authorName: string;
  role: string;
  timestamp: string;
  message: string;
  media: MediaSource;
}

export interface HomePageData {
  heroEyebrow: string;
  heroHeadlinePrefix: string;
  heroHeadlineAccent: string;
  heroHeadlineSuffix: string;
  heroDescription: string;
  primaryCtaLabel: string;
  primaryCtaTo: string;
  secondaryCtaLabel: string;
  secondaryCtaTo: string;
  partnerCaption: string;
  partners: string[];
  avatars: FloatingAvatarItem[];
  suiteEyebrow: string;
  suiteHeadline: string;
  suiteDescription: string;
  erpCardTitle: string;
  erpCardDescription: string;
  erpBranchLabel: string;
  erpGrowthBadge: string;
  erpMonthlyRevenue: RevenueMonthPoint[];
  posCardTitle: string;
  posCardDescription: string;
  posChannels: AlertChannelItem[];
  workforceCardTitle: string;
  workforceCardDescription: string;
  floorFeed: FloorActivityItem[];
  integrationsEyebrow: string;
  integrationsHeadline: string;
  integrationsDescription: string;
  testimonialQuote: string;
  testimonialAuthor: string;
  testimonialRole: string;
  testimonialMedia: MediaSource;
  stats: Array<{value: string; label: string}>;
  preFooterHeadlinePrefix: string;
  preFooterHeadlineAccent: string;
  preFooterHeadlineSuffix: string;
  showcaseMedia: MediaSource;
}

export interface SolutionModuleItem {
  id: string;
  slug: string;
  code: string;
  title: string;
  description: string;
  tags: string[];
  metricLabel: string;
  metricBadge: string;
  metricValue: string;
  metricSubtext: string;
  ctaLabel: string;
  ctaTo: string;
  darkAccent?: boolean;
  compactGroup?: boolean;
}

export interface IntegrationItem {
  id: string;
  name: string;
  category: 'Native' | 'Messaging' | 'Accounting' | 'Commerce' | 'Payments' | 'Developer';
  badgeLabel: string;
  isNativeBadge?: boolean;
  description: string;
  syncCadence: string;
  iconKey:
    | 'payments'
    | 'receipt'
    | 'chat'
    | 'bank'
    | 'calculator'
    | 'shopping'
    | 'smartphone'
    | 'forum'
    | 'webhook'
    | 'creditCard'
    | 'store'
    | 'mail'
    | 'code';
}

export interface PricingTierItem {
  id: string;
  name: string;
  monthlyPriceKsh: number;
  description: string;
  features: string[];
  ctaLabel: string;
  ctaTo: string;
  featured?: boolean;
  badgeText?: string;
}

export interface ComparisonRowItem {
  id: string;
  capability: string;
  starter: string;
  growth: string;
  enterprise: string;
}

export interface ErpBranchItem {
  id: string;
  name: string;
  city: string;
  valuationKsh: number;
  activeSkus: number;
  openPOs: number;
  status: 'Nominal' | 'Restock Due';
}

export interface StockTransferItem {
  id: string;
  reference: string;
  fromBranch: string;
  toBranch: string;
  skuSummary: string;
  quantity: number;
  valueKsh: number;
  status: 'Pending Receipt' | 'Approved' | 'Discrepancy';
}

export interface PosCatalogItem {
  id: string;
  sku: string;
  name: string;
  category: 'Bakery' | 'Beverages' | 'Groceries' | 'Packaging';
  priceKsh: number;
  stockQty: number;
}

export interface ProductionBatchItem {
  id: string;
  batchCode: string;
  recipeName: string;
  lineName: string;
  targetUnits: number;
  yieldPercent: number;
  status: 'In Progress' | 'QC Pending' | 'Passed';
  ingredients: Array<{name: string; qtyRequired: string; deducted: boolean}>;
}

export interface WorkforceShiftItem {
  id: string;
  staffName: string;
  role: string;
  branch: string;
  shiftWindow: string;
  clockedIn: boolean;
  tasksCompleted: number;
  totalTasks: number;
  swapRequested?: boolean;
}

export interface DemoLeadInput {
  fullName: string;
  workEmail: string;
  companyName: string;
  branchCount: string;
  selectedModules: string[];
}

export interface SuiteOperationalData {
  branches: ErpBranchItem[];
  transfers: StockTransferItem[];
  posCatalog: PosCatalogItem[];
  productionBatches: ProductionBatchItem[];
  shifts: WorkforceShiftItem[];
}

export type BlogCategory = 'Inventory & ERP' | 'POS & M-Pesa' | 'Production' | 'Workforce';

export interface BlogSectionItem {
  heading: string;
  paragraphs: string[];
}

export interface BlogPostItem {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: BlogCategory;
  publishedAt: string;
  readTime: string;
  featured?: boolean;
  authorName: string;
  authorRole: string;
  authorMedia: MediaSource;
  coverMedia: MediaSource;
  keyTakeaways: string[];
  sections: BlogSectionItem[];
  seoTitle?: string;
  seoDescription?: string;
}
