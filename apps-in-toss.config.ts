import { defineConfig } from '@apps-in-toss/web-framework/config';

export default defineConfig({
  appName: 'malmoon',
  permissions: [{ name: 'clipboard', access: 'write' }],
  navigationBar: {
    withBackButton: true,
    withHomeButton: false,
    withTitle: true,
  },
  webBundleDir: 'dist',
});
