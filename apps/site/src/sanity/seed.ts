import type {
  BlogPostItem,
  ComparisonRowItem,
  HomePageData,
  IntegrationItem,
  PricingTierItem,
  SiteSettingsData,
  SolutionModuleItem,
  SuiteOperationalData,
} from '@/lib/types';

export const SEED_SITE_SETTINGS: SiteSettingsData = {
  brandName: 'Scace',
  contactEmail: 'hello@scace.io',
  contactPhone: '+254 712 409 419',
  regionsLabel: 'Nairobi · Kampala · Kigali',
  copyrightText: '© 2026 Scace Operations Cloud. All rights reserved.',
  defaultSeoTitle: 'Scace — One Platform to Run Your Business & Team',
  defaultSeoDescription:
    'Unify multi-branch inventory, M-Pesa-native POS registers, recipe-driven manufacturing, and Android shift rosters in one real-time operations platform.',
};

export const SEED_HOME_PAGE: HomePageData = {
  heroEyebrow: 'BUILT FOR FAST OPERATIONS',
  heroHeadlinePrefix: 'One unified platform to',
  heroHeadlineAccent: 'run',
  heroHeadlineSuffix: 'your branches, factory & team',
  heroDescription:
    'Replace disconnected spreadsheets and legacy tills. Scace connects multi-branch inventory, M-Pesa-native POS registers, recipe-driven manufacturing, Android shift rosters, and enterprise authentication in one real-time ledger.',
  primaryCtaLabel: 'Start 14-Day Free Trial',
  primaryCtaTo: '/signup',
  secondaryCtaLabel: 'Schedule Live Demo',
  secondaryCtaTo: '/demo',
  partnerCaption: 'Powering 148+ high-volume\nretail & manufacturing teams',
  partners: ['M-PESA', 'KRA eTIMS', 'Nairobi Bakehouse', 'Savannah Mart', 'Rift Logistics'],
  avatars: [
    {
      id: 'elena',
      name: 'Elena Rostova',
      role: 'Head of Operations',
      initials: 'ER',
      positionClass: 'left-6 top-6',
      arrowDirection: 'left',
      media: {
        fallbackKey: 'elenaAvatar',
        fallbackInitials: 'ER',
        alt: 'Elena Rostova, Head of Operations',
      },
    },
    {
      id: 'marcus',
      name: 'Marcus Vance',
      role: 'Solutions Lead',
      initials: 'MV',
      positionClass: 'right-6 top-8',
      arrowDirection: 'right',
      media: {
        fallbackKey: 'marcusAvatar',
        fallbackInitials: 'MV',
        alt: 'Marcus Vance, Solutions Lead',
      },
    },
    {
      id: 'amina',
      name: 'Amina Wanjiku',
      role: 'Operations Lead',
      initials: 'AW',
      positionClass: 'left-16 bottom-16',
      arrowDirection: 'left',
      media: {
        fallbackKey: 'aminaAvatar',
        fallbackInitials: 'AW',
        alt: 'Amina Wanjiku, Operations Lead',
      },
    },
    {
      id: 'sk',
      name: 'Samuel Kamau',
      role: 'Floor Supervisor',
      initials: 'SK',
      positionClass: 'right-16 bottom-16',
      arrowDirection: 'right',
      isMonogramOnly: true,
      media: {
        fallbackInitials: 'SK',
        alt: 'Samuel Kamau',
      },
    },
  ],
  suiteEyebrow: 'OPERATIONAL SUITE',
  suiteHeadline: 'Purpose-built architecture for every stage of your operation',
  suiteDescription:
    'Every stock movement, counter sale, batch yield, and staff clock-in writes to a single source of truth—with zero manual reconciliation.',
  erpCardTitle: 'Dynamic ERP & Multi-Branch Inventory',
  erpCardDescription:
    'Centralize procurement, inter-branch stock transfers, supplier payables, and Ksh financial ledgers with full audit visibility across every warehouse and retail outlet.',
  erpBranchLabel: 'Central Hub · Nairobi',
  erpGrowthBadge: '+18.4% MoM',
  erpMonthlyRevenue: [
    {month: 'Mar', amountKsh: 2650000, label: 'Ksh 2.65M', branchesActive: 3},
    {month: 'Apr', amountKsh: 3420000, label: 'Ksh 3.42M', branchesActive: 3},
    {month: 'May', amountKsh: 2180000, label: 'Ksh 2.18M', branchesActive: 3},
    {month: 'Jun', amountKsh: 3100000, label: 'Ksh 3.10M', branchesActive: 4},
    {month: 'Jul', amountKsh: 4800000, label: 'Ksh 4.8M', branchesActive: 4, highlighted: true},
    {month: 'Aug', amountKsh: 2740000, label: 'Ksh 2.74M', branchesActive: 4},
    {month: 'Sep', amountKsh: 3560000, label: 'Ksh 3.56M', branchesActive: 4},
    {month: 'Oct', amountKsh: 1980000, label: 'Ksh 1.98M', branchesActive: 4},
    {month: 'Nov', amountKsh: 3250000, label: 'Ksh 3.25M', branchesActive: 4},
  ],
  posCardTitle: 'Scace POS & Automated Alerts',
  posCardDescription:
    'Sub-second counter checkout with native M-Pesa STK Push, KRA eTIMS fiscalization, held orders, and instant low-stock notifications.',
  posChannels: [
    {
      id: 'mpesa-stk',
      label: 'M-Pesa STK Push settlement',
      description: 'Auto-reconcile till payments against counter invoices.',
      enabled: true,
    },
    {
      id: 'low-stock',
      label: 'Low-stock & transfer arrivals',
      description: 'Notify branch leads when SKU stock drops below par.',
      enabled: true,
    },
    {
      id: 'pin-handoff',
      label: 'Cashier PIN shift handoffs',
      description: 'Require 4-digit supervisor PIN at drawer closeout.',
      enabled: false,
    },
  ],
  workforceCardTitle: 'Production & Workforce App',
  workforceCardDescription:
    'Automate BOM raw-material deduction, monitor floor stations, and coordinate staff shifts, tasks, and approvals on Android.',
  floorFeed: [
    {
      id: 'feed-1',
      authorName: 'Elena Rostova · Line B QA',
      role: 'Line B QA',
      timestamp: '11:18',
      message: 'Batch #B-409 moisture & seal QC passed (98.4% yield).',
      media: {
        fallbackKey: 'elenaAvatar',
        fallbackInitials: 'ER',
        alt: 'Elena Rostova',
      },
    },
    {
      id: 'feed-2',
      authorName: 'Marcus Vance · Supervisor',
      role: 'Supervisor',
      timestamp: '10:42',
      message: 'Approved Friday shift coverage via Scace Workforce Android.',
      media: {
        fallbackKey: 'marcusAvatar',
        fallbackInitials: 'MV',
        alt: 'Marcus Vance',
      },
    },
  ],
  integrationsEyebrow: 'INTEGRATIONS',
  integrationsHeadline: "Don't replace. Integrate.",
  integrationsDescription:
    'Connect M-Pesa Daraja, KRA eTIMS, QuickBooks, Shopify, and WhatsApp Business directly into your daily operations.',
  testimonialQuote:
    '“Scace cut our end-of-day stock reconciliation from three hours to ten minutes while linking our bakery floor, POS counters, and Android shift rosters.”',
  testimonialAuthor: 'Elena Rostova',
  testimonialRole: 'Head of Operations, Nairobi Bakehouse',
  testimonialMedia: {
    fallbackKey: 'elenaAvatar',
    fallbackInitials: 'ER',
    alt: 'Elena Rostova, Head of Operations at Nairobi Bakehouse',
  },
  stats: [
    {value: '148+', label: 'Active Organizations'},
    {value: '50K+', label: 'Daily POS & Stock Events'},
    {value: '99.95%', label: 'Platform Uptime SLA'},
  ],
  preFooterHeadlinePrefix: 'Discover the full scale of',
  preFooterHeadlineAccent: 'Scace',
  preFooterHeadlineSuffix: 'capabilities',
  showcaseMedia: {
    fallbackKey: 'scaceShowcase',
    fallbackInitials: 'SC',
    alt: 'Sunlit Nairobi bakery and retail counter running Scace POS and inventory',
  },
};

export const SEED_SOLUTIONS: SolutionModuleItem[] = [
  {
    id: 'erp',
    slug: 'erp',
    code: '01 · VEKTOR ERP',
    title: 'Multi-Branch Inventory, Procurement & Ledger',
    description:
      'Gain complete control over stock across warehouses and retail outlets. Automate purchase orders, track inter-branch transfers with discrepancy logging, manage supplier payables, and provision POS hardware.',
    tags: ['Stock Transfers', 'Purchase Orders', 'Suppliers & HR', 'Device Registry'],
    metricLabel: 'Live Stock Valuation',
    metricBadge: '4 Branches',
    metricValue: 'Ksh 14,820,500',
    metricSubtext: '1,420 Active SKUs · 12 Open POs',
    ctaLabel: 'Open ERP Dashboard',
    ctaTo: '/erp',
  },
  {
    id: 'pos',
    slug: 'pos',
    code: '02 · SCACE POS',
    title: 'High-Speed Counter Checkout & Branch Receiving',
    description:
      'Built for busy retail counters. Trigger instant M-Pesa STK Push prompts, calculate cash change, hold and resume customer carts, and perform branch stock receiving with built-in QC sign-off.',
    tags: ['M-Pesa STK Push', 'Held Orders', 'Branch Stock QC'],
    metricLabel: 'M-Pesa STK Push',
    metricBadge: '99.8% Settled',
    metricValue: 'Ksh 4,250.00',
    metricSubtext: 'Avg checkout 1.4s · eTIMS signed',
    ctaLabel: 'Launch POS Register',
    ctaTo: '/pos',
    darkAccent: true,
  },
  {
    id: 'production',
    slug: 'production',
    code: '03 · VEKTOR PRODUCTION',
    title: 'Recipe-Driven Manufacturing & Quality Yield',
    description:
      'Standardize production with multi-level Bills of Materials (BOMs) that automatically deduct raw ingredients, track work-in-progress across bakery and assembly stations, and enforce batch quality checks.',
    tags: ['Recipes & BOMs', 'Stations & Lines', 'Work Orders & QC'],
    metricLabel: 'Batch #B-409 Yield',
    metricBadge: 'Line B',
    metricValue: '98.4%',
    metricSubtext: '4 Active Lines · 0 Failed QC Batches',
    ctaLabel: 'Open Production Floor',
    ctaTo: '/production',
  },
  {
    id: 'workforce',
    slug: 'workforce',
    code: '04 · WORKFORCE ANDROID',
    title: 'Shifts, Tasks & Branch Sales on Mobile',
    description:
      'Empower floor staff and supervisors with biometric clock-ins, weekly shift schedules, guided task checklists, peer shift swaps, and live branch sales visibility.',
    tags: ['Shift Rosters', 'Task Checklists', 'Biometric Clock-In'],
    metricLabel: 'Active Shift Roster',
    metricBadge: 'Android App',
    metricValue: '24 Staff',
    metricSubtext: 'Live across 4 East African branches',
    ctaLabel: 'Preview Android App',
    ctaTo: '/workforce',
    compactGroup: true,
  },
  {
    id: 'auth',
    slug: 'auth',
    code: '05 · SCACE AUTH',
    title: 'Zero-Trust Identity & Team Invites',
    description:
      'Protect every branch with SAML 2.0 single sign-on, TOTP and SMS two-factor verification, role-scoped team invitations, and 4-digit POS terminal PIN handoffs.',
    tags: ['SAML 2.0 SSO', 'MFA Enforcement', 'POS Terminal PINs'],
    metricLabel: 'Access Control',
    metricBadge: 'Zero-Trust',
    metricValue: '4-Digit PIN',
    metricSubtext: 'Role-scoped across branches',
    ctaLabel: 'Open Scace Auth',
    ctaTo: '/login',
    compactGroup: true,
  },
];

export const SEED_INTEGRATIONS: IntegrationItem[] = [
  {
    id: 'mpesa',
    name: 'M-Pesa Daraja STK',
    category: 'Native',
    badgeLabel: 'Native',
    isNativeBadge: true,
    description:
      'Instant till and paybill STK push prompts from Scace POS with automated receipt matching.',
    syncCadence: 'Sync: Real-time callback',
    iconKey: 'payments',
  },
  {
    id: 'etims',
    name: 'KRA eTIMS',
    category: 'Native',
    badgeLabel: 'Native',
    isNativeBadge: true,
    description:
      'Automated fiscal invoice signing, CU serial tracking, and QR code printing on every POS and ERP order.',
    syncCadence: 'Sync: Per transaction',
    iconKey: 'receipt',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp Business',
    category: 'Messaging',
    badgeLabel: 'Messaging',
    description:
      'Deliver digital customer receipts, supplier purchase orders, and shift swap reminders via WhatsApp.',
    syncCadence: 'Sync: Instant dispatch',
    iconKey: 'chat',
  },
  {
    id: 'quickbooks',
    name: 'QuickBooks Online',
    category: 'Accounting',
    badgeLabel: 'Accounting',
    description:
      'Reconcile daily POS settlement batches, supplier bills, and inventory valuations automatically.',
    syncCadence: 'Sync: Every 15 mins',
    iconKey: 'bank',
  },
  {
    id: 'xero',
    name: 'Xero Accounting',
    category: 'Accounting',
    badgeLabel: 'Accounting',
    description:
      'Export multi-branch COGS, VAT summaries, and payroll-ready shift hours straight to Xero.',
    syncCadence: 'Sync: Scheduled / Live',
    iconKey: 'calculator',
  },
  {
    id: 'shopify',
    name: 'Shopify & WooCommerce',
    category: 'Commerce',
    badgeLabel: 'Commerce',
    description:
      'Two-way stock level and online order sync directly into Vektor ERP fulfillment queues.',
    syncCadence: 'Sync: Two-way · 60s',
    iconKey: 'shopping',
  },
  {
    id: 'airtel',
    name: 'Airtel Money',
    category: 'Payments',
    badgeLabel: 'Payments',
    description:
      'Accept Airtel Money collections alongside M-Pesa and cash on any Scace POS terminal.',
    syncCadence: 'Sync: Real-time callback',
    iconKey: 'smartphone',
  },
  {
    id: 'slack',
    name: 'Slack Operations Alerts',
    category: 'Messaging',
    badgeLabel: 'Messaging',
    description:
      'Route batch yield alerts, low-stock warnings, and daily branch closeouts to team channels.',
    syncCadence: 'Sync: Event-driven',
    iconKey: 'forum',
  },
  {
    id: 'webhooks',
    name: 'REST API & Webhooks',
    category: 'Developer',
    badgeLabel: 'Developer',
    description:
      'Subscribe to stock, batch yield, and order events with HMAC-signed webhook payloads.',
    syncCadence: 'Sync: OpenAPI 3.1',
    iconKey: 'webhook',
  },
];

export const HOME_INTEGRATION_TILES = [
  {name: 'M-Pesa', iconKey: 'payments' as const, greenIcon: true},
  {name: 'eTIMS', iconKey: 'receipt' as const, greenIcon: false},
  {name: 'WhatsApp', iconKey: 'chat' as const, greenIcon: true},
  {name: 'QuickBooks', iconKey: 'bank' as const, greenIcon: false},
  {name: 'Shopify', iconKey: 'shopping' as const, greenIcon: false},
  {name: 'Slack', iconKey: 'forum' as const, greenIcon: false},
  {name: 'Xero', iconKey: 'calculator' as const, greenIcon: false},
  {name: 'Visa / Card', iconKey: 'creditCard' as const, greenIcon: false},
  {name: 'WooCommerce', iconKey: 'store' as const, greenIcon: false},
  {name: 'SendGrid', iconKey: 'mail' as const, greenIcon: false},
  {name: 'Webhooks', iconKey: 'webhook' as const, greenIcon: false},
  {name: 'REST API', iconKey: 'code' as const, greenIcon: false},
];

export const SEED_PRICING_TIERS: PricingTierItem[] = [
  {
    id: 'starter',
    name: 'Starter',
    monthlyPriceKsh: 6500,
    description: 'For single-location retail shops and bakeries launching Scace POS and inventory.',
    features: [
      'Up to 5 team members',
      '1 branch & 2 POS terminals',
      'M-Pesa STK Push & Workforce App',
    ],
    ctaLabel: 'Start Starter Trial',
    ctaTo: '/signup',
  },
  {
    id: 'growth',
    name: 'Growth',
    monthlyPriceKsh: 18500,
    description:
      'For multi-branch operations uniting Vektor ERP, POS, Production BOMs, and Android.',
    features: [
      'Up to 25 team members',
      '5 branches & 10 POS terminals',
      'Vektor Production BOMs & QC',
      'KRA eTIMS & QuickBooks sync',
    ],
    ctaLabel: 'Start Growth Trial',
    ctaTo: '/signup',
    featured: true,
    badgeText: 'Most Popular',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    monthlyPriceKsh: 45000,
    description: 'For regional manufacturers and retail chains with custom integrations and SSO.',
    features: [
      'Unlimited users, branches & POS',
      'SAML SSO & Scace Auth MFA',
      'Webhooks, REST API & 99.95% SLA',
    ],
    ctaLabel: 'Contact Sales',
    ctaTo: '/demo',
  },
];

export const SEED_COMPARISON_ROWS: ComparisonRowItem[] = [
  {
    id: 'row-erp',
    capability: 'Vektor ERP · Multi-Branch Transfers & POs',
    starter: '1 Branch',
    growth: 'Up to 5 Branches',
    enterprise: 'Unlimited',
  },
  {
    id: 'row-pos',
    capability: 'Scace POS · M-Pesa STK & KRA eTIMS',
    starter: '2 Terminals',
    growth: '10 Terminals',
    enterprise: 'Unlimited',
  },
  {
    id: 'row-prod',
    capability: 'Vektor Production · Recipes, BOMs & Yield QC',
    starter: '—',
    growth: 'Included',
    enterprise: 'Included + Custom API',
  },
  {
    id: 'row-workforce',
    capability: 'Workforce Android & Scace Auth MFA',
    starter: 'Up to 5 Staff',
    growth: 'Up to 25 Staff',
    enterprise: 'Unlimited + SAML SSO',
  },
];

export const SEED_SUITE_DATA: SuiteOperationalData = {
  branches: [
    {
      id: 'nbo-central',
      name: 'Central Hub · Nairobi',
      city: 'Nairobi, Industrial Area',
      valuationKsh: 6450000,
      activeSkus: 680,
      openPOs: 5,
      status: 'Nominal',
    },
    {
      id: 'nbo-westlands',
      name: 'Westlands Retail',
      city: 'Nairobi, Westlands',
      valuationKsh: 3120500,
      activeSkus: 340,
      openPOs: 3,
      status: 'Restock Due',
    },
    {
      id: 'mba-depot',
      name: 'Mombasa Depot',
      city: 'Mombasa, Nyali',
      valuationKsh: 3480000,
      activeSkus: 245,
      openPOs: 2,
      status: 'Nominal',
    },
    {
      id: 'ksm-hub',
      name: 'Kisumu Hub',
      city: 'Kisumu, Milimani',
      valuationKsh: 1770000,
      activeSkus: 155,
      openPOs: 2,
      status: 'Nominal',
    },
  ],
  transfers: [
    {
      id: 'tr-101',
      reference: 'TRF-2026-418',
      fromBranch: 'Central Hub · Nairobi',
      toBranch: 'Westlands Retail',
      skuSummary: 'Artisan Flour 50kg (x18), Butter Unsalted 25kg (x6)',
      quantity: 24,
      valueKsh: 194500,
      status: 'Pending Receipt',
    },
    {
      id: 'tr-102',
      reference: 'TRF-2026-417',
      fromBranch: 'Central Hub · Nairobi',
      toBranch: 'Mombasa Depot',
      skuSummary: 'Cold-Brew Concentrate 5L (x40)',
      quantity: 40,
      valueKsh: 128000,
      status: 'Approved',
    },
    {
      id: 'tr-103',
      reference: 'TRF-2026-416',
      fromBranch: 'Mombasa Depot',
      toBranch: 'Kisumu Hub',
      skuSummary: 'Kraft Bakery Boxes 500pk (x12)',
      quantity: 12,
      valueKsh: 54000,
      status: 'Pending Receipt',
    },
  ],
  posCatalog: [
    {
      id: 'sku-01',
      sku: 'BK-SRD-01',
      name: 'Country Sourdough Loaf (800g)',
      category: 'Bakery',
      priceKsh: 600,
      stockQty: 42,
    },
    {
      id: 'sku-02',
      sku: 'BK-CRS-02',
      name: 'All-Butter Croissant (Box of 4)',
      category: 'Bakery',
      priceKsh: 1350,
      stockQty: 18,
    },
    {
      id: 'sku-03',
      sku: 'BV-CLD-03',
      name: 'Nairobi Blend Cold Brew (500ml)',
      category: 'Beverages',
      priceKsh: 450,
      stockQty: 64,
    },
    {
      id: 'sku-04',
      sku: 'BV-CHS-04',
      name: 'Spiced Masala Chai Concentrate (1L)',
      category: 'Beverages',
      priceKsh: 780,
      stockQty: 29,
    },
    {
      id: 'sku-05',
      sku: 'GR-FLR-05',
      name: 'Stoneground Wholemeal Flour (2kg)',
      category: 'Groceries',
      priceKsh: 380,
      stockQty: 95,
    },
    {
      id: 'sku-06',
      sku: 'PK-KFT-06',
      name: 'Compostable Kraft Carry Bag (10pk)',
      category: 'Packaging',
      priceKsh: 220,
      stockQty: 150,
    },
  ],
  productionBatches: [
    {
      id: 'batch-409',
      batchCode: 'Batch #B-409',
      recipeName: 'Country Sourdough Master Dough',
      lineName: 'Line B · Deck Oven 2',
      targetUnits: 240,
      yieldPercent: 98.4,
      status: 'Passed',
      ingredients: [
        {name: 'High-Protein Baker Flour', qtyRequired: '96.0 kg', deducted: true},
        {name: 'Filtered Water (24°C)', qtyRequired: '72.0 L', deducted: true},
        {name: 'Levain Starter Culture', qtyRequired: '19.2 kg', deducted: true},
        {name: 'Fine Sea Salt', qtyRequired: '2.1 kg', deducted: true},
      ],
    },
    {
      id: 'batch-410',
      batchCode: 'Batch #B-410',
      recipeName: 'Laminated Butter Croissant Sheet',
      lineName: 'Line A · Sheeter Station',
      targetUnits: 360,
      yieldPercent: 96.8,
      status: 'QC Pending',
      ingredients: [
        {name: 'T45 Pastry Flour', qtyRequired: '45.0 kg', deducted: true},
        {name: 'Cultured Laminating Butter', qtyRequired: '22.5 kg', deducted: true},
        {name: 'Fresh Whole Milk', qtyRequired: '18.0 L', deducted: true},
      ],
    },
    {
      id: 'batch-411',
      batchCode: 'Batch #B-411',
      recipeName: 'Nairobi Cold Brew Extraction',
      lineName: 'Line C · Steeping Tank 1',
      targetUnits: 180,
      yieldPercent: 99.1,
      status: 'In Progress',
      ingredients: [
        {name: 'Nyeri AA Washed Roast (Coarse)', qtyRequired: '16.5 kg', deducted: false},
        {name: 'Triple-Filtered Cold Water', qtyRequired: '110.0 L', deducted: false},
      ],
    },
  ],
  shifts: [
    {
      id: 'sh-1',
      staffName: 'Elena Rostova',
      role: 'Line B QA Lead',
      branch: 'Central Hub · Nairobi',
      shiftWindow: '06:00 – 14:00',
      clockedIn: true,
      tasksCompleted: 7,
      totalTasks: 8,
    },
    {
      id: 'sh-2',
      staffName: 'Marcus Vance',
      role: 'Branch Supervisor',
      branch: 'Westlands Retail',
      shiftWindow: '07:30 – 16:30',
      clockedIn: true,
      tasksCompleted: 5,
      totalTasks: 6,
    },
    {
      id: 'sh-3',
      staffName: 'Amina Wanjiku',
      role: 'Senior POS Cashier',
      branch: 'Westlands Retail',
      shiftWindow: '08:00 – 17:00',
      clockedIn: true,
      tasksCompleted: 4,
      totalTasks: 5,
      swapRequested: true,
    },
    {
      id: 'sh-4',
      staffName: 'Samuel Kamau',
      role: 'Warehouse Dispatch',
      branch: 'Central Hub · Nairobi',
      shiftWindow: '09:00 – 18:00',
      clockedIn: false,
      tasksCompleted: 2,
      totalTasks: 6,
    },
  ],
};

export const SEED_BLOG_POSTS: BlogPostItem[] = [
  {
    id: 'blog-mpesa-etims-reconciliation',
    slug: 'eliminating-end-of-day-mpesa-etims-reconciliation-gaps',
    title: 'How High-Volume Retail Counters Eliminate End-of-Day M-Pesa & eTIMS Gaps',
    excerpt:
      'When till callbacks and fiscal control units live in separate apps, cashiers spend hours matching receipts. Here is how Scace unifies STK Push settlement with KRA eTIMS signing in 1.4 seconds.',
    category: 'POS & M-Pesa',
    publishedAt: '2026-11-24',
    readTime: '6 min read',
    featured: true,
    authorName: 'Elena Rostova',
    authorRole: 'Head of Operations, Nairobi Bakehouse',
    authorMedia: {
      fallbackKey: 'elenaAvatar',
      fallbackInitials: 'ER',
      alt: 'Elena Rostova, Head of Operations',
    },
    coverMedia: {
      fallbackKey: 'scaceShowcase',
      fallbackInitials: 'SC',
      alt: 'Sunlit Nairobi bakery counter processing M-Pesa and KRA eTIMS receipts on Scace POS',
    },
    keyTakeaways: [
      'Bind every Daraja STK callback ID directly to the active POS invoice before drawer closeout.',
      'Trigger KRA eTIMS CU signing synchronously at settlement rather than in overnight batch scripts.',
      'Enforce 4-digit supervisor PIN handoffs whenever a shift closes with an unmatched variance.',
    ],
    sections: [
      {
        heading: 'Why disconnected payment terminals slow down peak hours',
        paragraphs: [
          'Across Nairobi and Mombasa retail counters, most checkout delays happen after the customer taps their M-Pesa PIN. Cashiers wait for SMS confirmations on a shared branch phone, copy transaction codes into a legacy POS, and then re-key totals into a standalone tax gadget.',
          'During Friday evening rushes, a single missed callback creates a cascading queue and forces branch managers to audit dozens of paper slips after closing.',
        ],
      },
      {
        heading: 'Event-driven settlement in Scace POS',
        paragraphs: [
          'Scace POS links the M-Pesa Daraja webhook directly to the open cart ticket. The moment Safaricom confirms settlement, the receipt is marked paid, stock quantities decrement across the central ledger, and the KRA eTIMS fiscal signature returns with a printable QR code.',
          'Nairobi Bakehouse reduced daily closeout reconciliation from three hours to under ten minutes across four outlets without adding extra counter hardware.',
        ],
      },
    ],
    seoTitle: 'Eliminating M-Pesa & KRA eTIMS Reconciliation Gaps — Scace Blog',
    seoDescription:
      'Learn how East African retail chains reconcile M-Pesa STK Push payments and KRA eTIMS fiscal invoices automatically at checkout.',
  },
  {
    id: 'blog-multi-branch-stock-transfers',
    slug: 'zero-variance-inter-branch-stock-transfers-nairobi-mombasa',
    title: 'Designing Zero-Variance Inter-Branch Transfers Between Central Depots and Outlets',
    excerpt:
      'Moving flour, cold-brew concentrates, and packaging between regional hubs fails when spreadsheets lag behind physical vans. Learn how two-step dispatch and QC receiving lock in stock accuracy.',
    category: 'Inventory & ERP',
    publishedAt: '2026-11-18',
    readTime: '5 min read',
    authorName: 'Marcus Vance',
    authorRole: 'Solutions Lead, East Africa',
    authorMedia: {
      fallbackKey: 'marcusAvatar',
      fallbackInitials: 'MV',
      alt: 'Marcus Vance, Solutions Lead',
    },
    coverMedia: {
      fallbackKey: 'scaceShowcase',
      fallbackInitials: 'SC',
      alt: 'Scace multi-branch stock transfer operations across Nairobi and Mombasa',
    },
    keyTakeaways: [
      'Separate in-transit inventory from sellable shelf stock until the destination branch confirms QC.',
      'Log damaged or short-shipped cartons inline without blocking valid SKUs from hitting the POS.',
      'Keep Ksh weighted-average valuation synchronized across Industrial Area, Westlands, and coastal depots.',
    ],
    sections: [
      {
        heading: 'The hidden cost of ghost stock in transit',
        paragraphs: [
          'When a central warehouse deducts 40 crates of cold-brew concentrate at 6:00 AM, the destination outlet often cannot sell them—or worse, receives all 40 on paper even when two arrived damaged.',
          'Vektor ERP models transfers as explicit two-stage state transitions: Dispatch Reserve and Destination QC Sign-Off.',
        ],
      },
      {
        heading: 'Fast branch receiving from any counter tablet',
        paragraphs: [
          'Branch supervisors open the pending manifest on Scace POS or Vektor ERP, tap Confirm Receipt, and flag any quantity discrepancy in real time. Finance sees clean Ksh ledger postings without waiting for end-of-month stocktakes.',
        ],
      },
    ],
    seoTitle: 'Zero-Variance Inter-Branch Stock Transfers — Scace Blog',
    seoDescription:
      'How Vektor ERP enforces two-step dispatch and branch QC receiving to eliminate inter-branch stock shrinkage.',
  },
  {
    id: 'blog-recipe-bom-yield-control',
    slug: 'automating-bakery-raw-material-deduction-with-multi-level-boms',
    title: 'Automating Bakery & Commissary Raw-Material Deduction with Multi-Level BOMs',
    excerpt:
      'Manual flour and butter tallies mask shrinkage until month-end margins collapse. See how Vektor Production ties deck-oven work orders to automatic ingredient drawdowns.',
    category: 'Production',
    publishedAt: '2026-11-09',
    readTime: '7 min read',
    authorName: 'Elena Rostova',
    authorRole: 'Head of Operations, Nairobi Bakehouse',
    authorMedia: {
      fallbackKey: 'elenaAvatar',
      fallbackInitials: 'ER',
      alt: 'Elena Rostova, Head of Operations',
    },
    coverMedia: {
      fallbackKey: 'scaceShowcase',
      fallbackInitials: 'SC',
      alt: 'Artisan bakery production floor connected to Scace Vektor Production BOM ledger',
    },
    keyTakeaways: [
      'Split master dough mixes from finished retail SKUs using nested sub-assembly BOMs.',
      'Deduct high-protein flour, cultured butter, and starter cultures automatically at batch release.',
      'Track moisture and weight yield percentages per oven line to catch equipment drift early.',
    ],
    sections: [
      {
        heading: 'Linking commissary batches directly to retail shelf stock',
        paragraphs: [
          'A single master sourdough batch feeds multiple loaf weights across four storefronts. Tracking those conversions manually in notebooks breaks down as soon as recipe quantities scale.',
          'In Vektor Production, operators start Batch #B-409 on Line B, verify ingredient drawdowns, and log the final yield percentage before finished loaves become available to POS counters.',
        ],
      },
      {
        heading: 'Catching yield drift before margins erode',
        paragraphs: [
          'When Line A lamination yield dips from 98% to 94%, managers spot the variance the same morning instead of discovering missing butter stock during quarterly audits.',
        ],
      },
    ],
    seoTitle: 'Bakery Raw-Material Deduction with Multi-Level BOMs — Scace Blog',
    seoDescription:
      'Automate commissary ingredient drawdowns and batch quality control yield tracking with Vektor Production.',
  },
  {
    id: 'blog-workforce-android-shift-handoffs',
    slug: 'mobile-first-shift-handoffs-and-biometric-clock-ins-on-android',
    title: 'Mobile-First Shift Handoffs & Biometric Clock-Ins for Distributed Store Teams',
    excerpt:
      'Paper attendance sheets and WhatsApp shift swaps break down at 10+ staff per branch. Discover how Scace Workforce Android keeps schedules, tasks, and cashiers synchronized.',
    category: 'Workforce',
    publishedAt: '2026-10-28',
    readTime: '4 min read',
    authorName: 'Amina Wanjiku',
    authorRole: 'Operations Lead, Savannah Mart',
    authorMedia: {
      fallbackKey: 'aminaAvatar',
      fallbackInitials: 'AW',
      alt: 'Amina Wanjiku, Operations Lead',
    },
    coverMedia: {
      fallbackKey: 'scaceShowcase',
      fallbackInitials: 'SC',
      alt: 'Retail floor team coordinating shifts and checklists on Scace Workforce Android',
    },
    keyTakeaways: [
      'Bind biometric Android clock-ins to branch geofences so payroll exports reflect true floor hours.',
      'Give cashiers guided opening and closing task checklists directly alongside shift rosters.',
      'Let supervisors approve peer shift swaps in one tap with instant POS PIN permission updates.',
    ],
    sections: [
      {
        heading: 'Ending last-minute WhatsApp roster confusion',
        paragraphs: [
          'When an afternoon cashier swaps shifts over chat, managers often forget to update till permissions or opening checklists. The result is stalled counter handoffs and manual payroll fixes.',
          'Scace Workforce Android puts live schedules, peer swap requests, and supervisor approvals inside one unified workspace tied directly to Scace Auth.',
        ],
      },
      {
        heading: 'Checklist accountability without micromanagement',
        paragraphs: [
          'Every shift surfaces clear floor milestones—temperature logs, eTIMS printer checks, and shelf restocks—so branch leads see live readiness across Nairobi, Kampala, and Kigali.',
        ],
      },
    ],
    seoTitle: 'Mobile-First Shift Handoffs & Biometric Clock-Ins — Scace Blog',
    seoDescription:
      'Coordinate store rosters, guided floor checklists, and supervisor shift swap approvals with Scace Workforce Android.',
  },
];
