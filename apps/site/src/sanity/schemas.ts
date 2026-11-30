import {defineArrayMember, defineField, defineType} from 'sanity';

export const siteSettingsSchema = defineType({
  name: 'siteSettings',
  title: 'Site Settings',
  type: 'document',
  fields: [
    defineField({
      name: 'brandName',
      title: 'Brand Name',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'contactEmail',
      title: 'Contact Email',
      type: 'string',
      validation: (rule) => rule.required().email(),
    }),
    defineField({
      name: 'contactPhone',
      title: 'Contact Phone',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'regionsLabel',
      title: 'Regional Hubs Label',
      type: 'string',
    }),
    defineField({
      name: 'copyrightText',
      title: 'Copyright Notice',
      type: 'string',
    }),
    defineField({
      name: 'defaultSeoTitle',
      title: 'Default SEO Title',
      type: 'string',
    }),
    defineField({
      name: 'defaultSeoDescription',
      title: 'Default SEO Description',
      type: 'text',
      rows: 2,
    }),
  ],
});

export const homePageSchema = defineType({
  name: 'homePage',
  title: 'Home Page',
  type: 'document',
  fields: [
    defineField({name: 'heroEyebrow', title: 'Hero Eyebrow', type: 'string'}),
    defineField({name: 'heroHeadlinePrefix', title: 'Hero Headline Prefix', type: 'string'}),
    defineField({
      name: 'heroHeadlineAccent',
      title: 'Hero Headline Underlined Word',
      type: 'string',
    }),
    defineField({name: 'heroHeadlineSuffix', title: 'Hero Headline Suffix', type: 'string'}),
    defineField({name: 'heroDescription', title: 'Hero Description', type: 'text', rows: 3}),
    defineField({name: 'primaryCtaLabel', title: 'Primary CTA Label', type: 'string'}),
    defineField({name: 'secondaryCtaLabel', title: 'Secondary CTA Label', type: 'string'}),
    defineField({name: 'partnerCaption', title: 'Partner Strip Caption', type: 'string'}),
    defineField({
      name: 'partners',
      title: 'Partner Logos / Names',
      type: 'array',
      of: [defineArrayMember({type: 'string'})],
    }),
    defineField({name: 'suiteEyebrow', title: 'Operational Suite Eyebrow', type: 'string'}),
    defineField({name: 'suiteHeadline', title: 'Operational Suite Headline', type: 'string'}),
    defineField({
      name: 'suiteDescription',
      title: 'Operational Suite Description',
      type: 'text',
      rows: 2,
    }),
    defineField({name: 'erpCardTitle', title: 'ERP Bento Card Title', type: 'string'}),
    defineField({
      name: 'erpCardDescription',
      title: 'ERP Bento Card Description',
      type: 'text',
      rows: 2,
    }),
    defineField({name: 'posCardTitle', title: 'POS Bento Card Title', type: 'string'}),
    defineField({
      name: 'posCardDescription',
      title: 'POS Bento Card Description',
      type: 'text',
      rows: 2,
    }),
    defineField({name: 'workforceCardTitle', title: 'Workforce Card Title', type: 'string'}),
    defineField({
      name: 'workforceCardDescription',
      title: 'Workforce Card Description',
      type: 'text',
      rows: 2,
    }),
    defineField({name: 'integrationsEyebrow', title: 'Integrations Eyebrow', type: 'string'}),
    defineField({name: 'integrationsHeadline', title: 'Integrations Headline', type: 'string'}),
    defineField({
      name: 'integrationsDescription',
      title: 'Integrations Description',
      type: 'text',
      rows: 2,
    }),
    defineField({
      name: 'featuredTestimonial',
      title: 'Featured Testimonial',
      type: 'reference',
      to: [{type: 'testimonial'}],
    }),
    defineField({
      name: 'showcaseImage',
      title: 'Storefront Operations Image (Served as WebP)',
      type: 'image',
      options: {hotspot: true},
      fields: [defineField({name: 'alt', title: 'Alternative Text', type: 'string'})],
    }),
    defineField({
      name: 'stats',
      title: 'Platform Statistics Strip',
      type: 'array',
      of: [
        defineArrayMember({
          type: 'object',
          fields: [
            defineField({name: 'value', title: 'Metric Value', type: 'string'}),
            defineField({name: 'label', title: 'Metric Label', type: 'string'}),
          ],
        }),
      ],
    }),
  ],
});

export const solutionModuleSchema = defineType({
  name: 'solutionModule',
  title: 'Solution Module',
  type: 'document',
  fields: [
    defineField({name: 'order', title: 'Display Order', type: 'number'}),
    defineField({name: 'code', title: 'Module Code (e.g. 01 · VEKTOR ERP)', type: 'string'}),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      options: {source: 'title'},
    }),
    defineField({name: 'title', title: 'Module Title', type: 'string'}),
    defineField({name: 'description', title: 'Module Description', type: 'text', rows: 3}),
    defineField({
      name: 'tags',
      title: 'Capability Tags',
      type: 'array',
      of: [defineArrayMember({type: 'string'})],
    }),
    defineField({name: 'metricLabel', title: 'Highlight Card Label', type: 'string'}),
    defineField({name: 'metricBadge', title: 'Highlight Card Badge', type: 'string'}),
    defineField({name: 'metricValue', title: 'Highlight Card Primary Value', type: 'string'}),
    defineField({name: 'metricSubtext', title: 'Highlight Card Subtext', type: 'string'}),
    defineField({name: 'ctaLabel', title: 'CTA Label', type: 'string'}),
    defineField({name: 'ctaTo', title: 'Target Route', type: 'string'}),
    defineField({name: 'darkAccent', title: 'Use Dark Forest Card Theme', type: 'boolean'}),
    defineField({name: 'compactGroup', title: 'Render in Bottom 2-Column Row', type: 'boolean'}),
  ],
});

export const integrationItemSchema = defineType({
  name: 'integrationItem',
  title: 'Integration Connector',
  type: 'document',
  fields: [
    defineField({name: 'order', title: 'Display Order', type: 'number'}),
    defineField({name: 'name', title: 'Connector Name', type: 'string'}),
    defineField({
      name: 'category',
      title: 'Category',
      type: 'string',
      options: {
        list: ['Native', 'Messaging', 'Accounting', 'Commerce', 'Payments', 'Developer'],
      },
    }),
    defineField({name: 'badgeLabel', title: 'Badge Label', type: 'string'}),
    defineField({name: 'isNativeBadge', title: 'Highlight as Native Connector', type: 'boolean'}),
    defineField({name: 'description', title: 'Description', type: 'text', rows: 2}),
    defineField({name: 'syncCadence', title: 'Sync Cadence', type: 'string'}),
    defineField({
      name: 'iconKey',
      title: 'Icon Key',
      type: 'string',
      options: {
        list: [
          'payments',
          'receipt',
          'chat',
          'bank',
          'calculator',
          'shopping',
          'smartphone',
          'forum',
          'webhook',
          'creditCard',
          'store',
          'mail',
          'code',
        ],
      },
    }),
  ],
});

export const pricingTierSchema = defineType({
  name: 'pricingTier',
  title: 'Pricing Tier',
  type: 'document',
  fields: [
    defineField({name: 'order', title: 'Display Order', type: 'number'}),
    defineField({name: 'name', title: 'Plan Name', type: 'string'}),
    defineField({name: 'monthlyPriceKsh', title: 'Monthly Price (Ksh)', type: 'number'}),
    defineField({name: 'description', title: 'Plan Description', type: 'text', rows: 2}),
    defineField({
      name: 'features',
      title: 'Included Features',
      type: 'array',
      of: [defineArrayMember({type: 'string'})],
    }),
    defineField({name: 'ctaLabel', title: 'CTA Label', type: 'string'}),
    defineField({name: 'ctaTo', title: 'CTA Route', type: 'string'}),
    defineField({name: 'featured', title: 'Featured Forest Card', type: 'boolean'}),
    defineField({name: 'badgeText', title: 'Featured Badge Text', type: 'string'}),
  ],
});

export const pricingComparisonRowSchema = defineType({
  name: 'pricingComparisonRow',
  title: 'Pricing Comparison Row',
  type: 'document',
  fields: [
    defineField({name: 'order', title: 'Row Order', type: 'number'}),
    defineField({name: 'capability', title: 'Module & Capability', type: 'string'}),
    defineField({name: 'starter', title: 'Starter Allowance', type: 'string'}),
    defineField({name: 'growth', title: 'Growth Allowance', type: 'string'}),
    defineField({name: 'enterprise', title: 'Enterprise Allowance', type: 'string'}),
  ],
});

export const testimonialSchema = defineType({
  name: 'testimonial',
  title: 'Customer Testimonial',
  type: 'document',
  fields: [
    defineField({name: 'quote', title: 'Quote', type: 'text', rows: 3}),
    defineField({name: 'authorName', title: 'Author Name', type: 'string'}),
    defineField({name: 'authorRole', title: 'Author Role & Company', type: 'string'}),
    defineField({
      name: 'avatar',
      title: 'Author Portrait (Served as WebP)',
      type: 'image',
      options: {hotspot: true},
      fields: [defineField({name: 'alt', title: 'Alternative Text', type: 'string'})],
    }),
    defineField({name: 'featured', title: 'Featured on Home Page', type: 'boolean'}),
  ],
});

export const demoLeadSchema = defineType({
  name: 'demoLead',
  title: 'Demo Request Lead',
  type: 'document',
  fields: [
    defineField({name: 'fullName', title: 'Full Name', type: 'string'}),
    defineField({name: 'workEmail', title: 'Work Email', type: 'string'}),
    defineField({name: 'companyName', title: 'Company Name', type: 'string'}),
    defineField({name: 'branchCount', title: 'Branches / Locations', type: 'string'}),
    defineField({
      name: 'selectedModules',
      title: 'Requested Modules',
      type: 'array',
      of: [defineArrayMember({type: 'string'})],
    }),
    defineField({name: 'submittedAt', title: 'Submitted At', type: 'datetime'}),
  ],
});

export const blogPostSchema = defineType({
  name: 'blogPost',
  title: 'Blog Post',
  type: 'document',
  fields: [
    defineField({
      name: 'title',
      title: 'Article Title',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'slug',
      title: 'URL Slug',
      type: 'slug',
      options: {source: 'title', maxLength: 96},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'category',
      title: 'Category',
      type: 'string',
      options: {
        list: ['Inventory & ERP', 'POS & M-Pesa', 'Production', 'Workforce'],
      },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'publishedAt',
      title: 'Published Date',
      type: 'datetime',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'readTime',
      title: 'Estimated Read Time (e.g. 6 min read)',
      type: 'string',
    }),
    defineField({
      name: 'featured',
      title: 'Feature as Lead Story',
      type: 'boolean',
    }),
    defineField({
      name: 'excerpt',
      title: 'Short Excerpt',
      type: 'text',
      rows: 3,
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'coverImage',
      title: 'Cover Image (Served as WebP)',
      type: 'image',
      options: {hotspot: true},
      fields: [defineField({name: 'alt', title: 'Alternative Text', type: 'string'})],
    }),
    defineField({name: 'authorName', title: 'Author Name', type: 'string'}),
    defineField({name: 'authorRole', title: 'Author Role', type: 'string'}),
    defineField({
      name: 'authorAvatar',
      title: 'Author Portrait (Served as WebP)',
      type: 'image',
      options: {hotspot: true},
      fields: [defineField({name: 'alt', title: 'Alternative Text', type: 'string'})],
    }),
    defineField({
      name: 'keyTakeaways',
      title: 'Key Operational Takeaways',
      type: 'array',
      of: [defineArrayMember({type: 'string'})],
    }),
    defineField({
      name: 'sections',
      title: 'Article Body Sections',
      type: 'array',
      of: [
        defineArrayMember({
          type: 'object',
          fields: [
            defineField({name: 'heading', title: 'Section Heading', type: 'string'}),
            defineField({
              name: 'paragraphs',
              title: 'Paragraphs',
              type: 'array',
              of: [defineArrayMember({type: 'text', rows: 4})],
            }),
          ],
        }),
      ],
    }),
    defineField({name: 'seoTitle', title: 'SEO Title Override', type: 'string'}),
    defineField({name: 'seoDescription', title: 'SEO Description Override', type: 'text', rows: 2}),
  ],
});

export const sanitySchemaTypes = [
  siteSettingsSchema,
  homePageSchema,
  solutionModuleSchema,
  integrationItemSchema,
  pricingTierSchema,
  pricingComparisonRowSchema,
  testimonialSchema,
  demoLeadSchema,
  blogPostSchema,
];
