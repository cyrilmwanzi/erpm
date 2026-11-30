import {createServerFn} from '@tanstack/react-start';
import {z} from 'zod';
import {getSanityWriteClient} from '@/sanity/client';
import {isSanityConfigured} from '@/sanity/env';
import {
  fetchBlogPostBySlug,
  fetchBlogPosts,
  fetchHomePage,
  fetchIntegrations,
  fetchPricingData,
  fetchSiteSettings,
  fetchSolutions,
  fetchSuiteOperationalData,
} from '@/sanity/queries';

export const getSiteSettingsFn = createServerFn({method: 'GET'}).handler(async () => {
  return {
    settings: await fetchSiteSettings(),
    sanityConnected: isSanityConfigured(),
  };
});

export const getHomePageFn = createServerFn({method: 'GET'}).handler(async () => {
  const [settings, home] = await Promise.all([fetchSiteSettings(), fetchHomePage()]);
  return {settings, home};
});

export const getSolutionsPageFn = createServerFn({method: 'GET'}).handler(async () => {
  const [settings, modules] = await Promise.all([fetchSiteSettings(), fetchSolutions()]);
  return {settings, modules};
});

export const getIntegrationsPageFn = createServerFn({method: 'GET'}).handler(async () => {
  const [settings, integrations] = await Promise.all([fetchSiteSettings(), fetchIntegrations()]);
  return {settings, integrations};
});

export const getPricingPageFn = createServerFn({method: 'GET'}).handler(async () => {
  const [settings, pricing] = await Promise.all([fetchSiteSettings(), fetchPricingData()]);
  return {settings, ...pricing};
});

export const getSuiteDataFn = createServerFn({method: 'GET'}).handler(async () => {
  const [settings, suite] = await Promise.all([fetchSiteSettings(), fetchSuiteOperationalData()]);
  return {settings, suite};
});

export const getBlogsPageFn = createServerFn({method: 'GET'}).handler(async () => {
  const [settings, posts] = await Promise.all([fetchSiteSettings(), fetchBlogPosts()]);
  return {settings, posts};
});

const blogSlugSchema = z.object({
  slug: z.string().trim().min(1).max(160),
});

export const getBlogPostPageFn = createServerFn({method: 'GET'})
  .validator((input: unknown) => blogSlugSchema.parse(input))
  .handler(async ({data}) => {
    const [settings, post, allPosts] = await Promise.all([
      fetchSiteSettings(),
      fetchBlogPostBySlug(data.slug),
      fetchBlogPosts(),
    ]);
    const relatedPosts = allPosts.filter((item) => item.slug !== data.slug).slice(0, 2);
    return {settings, post, relatedPosts};
  });

const demoLeadSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name.'),
  workEmail: z.string().trim().email('Please enter a valid work email address.'),
  companyName: z.string().trim().min(2, 'Please enter your company name.'),
  branchCount: z.string().trim().min(1),
  selectedModules: z.array(z.string().trim()).min(1, 'Select at least one Scace module.'),
});

export const submitDemoLeadFn = createServerFn({method: 'POST'})
  .validator((input: unknown) => demoLeadSchema.parse(input))
  .handler(async ({data}) => {
    const submittedAt = new Date().toISOString();
    const writeClient = getSanityWriteClient();

    if (writeClient) {
      try {
        const created = await writeClient.create({
          _type: 'demoLead',
          fullName: data.fullName,
          workEmail: data.workEmail,
          companyName: data.companyName,
          branchCount: data.branchCount,
          selectedModules: data.selectedModules,
          submittedAt,
        });
        return {
          ok: true as const,
          persistedToSanity: true,
          leadId: created._id,
          submittedAt,
        };
      } catch (err) {
        console.error('Sanity demoLead write failed:', err);
      }
    }

    return {
      ok: true as const,
      persistedToSanity: false,
      leadId: `local-${Date.now()}`,
      submittedAt,
    };
  });
