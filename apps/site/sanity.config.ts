import {visionTool} from '@sanity/vision';
import {defineConfig} from 'sanity';
import {structureTool} from 'sanity/structure';
import {sanityEnv} from './src/sanity/env';
import {sanitySchemaTypes} from './src/sanity/schemas';

const singletonTypes = new Set(['siteSettings', 'homePage']);

export default defineConfig({
  name: 'scace-studio',
  title: 'Scace Operations CMS',
  projectId: sanityEnv.projectId || 'scace-demo',
  dataset: sanityEnv.dataset,
  basePath: '/studio',
  plugins: [
    structureTool({
      structure: (S) =>
        S.list()
          .title('Scace Content Management')
          .items([
            S.listItem()
              .title('Site Settings')
              .id('siteSettings')
              .child(S.document().schemaType('siteSettings').documentId('siteSettings')),
            S.listItem()
              .title('Home Page')
              .id('homePage')
              .child(S.document().schemaType('homePage').documentId('homePage')),
            S.divider(),
            ...(S.documentTypeListItems() ?? []).filter(
              (listItem) => !singletonTypes.has(listItem.getId() ?? ''),
            ),
          ]),
    }),
    visionTool({defaultApiVersion: sanityEnv.apiVersion}),
  ],
  schema: {
    types: sanitySchemaTypes,
  },
});
