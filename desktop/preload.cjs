const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('latexStudioDesktop', {
  isDesktop: true,
  platform: process.platform,
});
