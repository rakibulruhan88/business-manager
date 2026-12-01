const path = require('node:path');
const fs = require('node:fs');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const contractsRoot = path.resolve(__dirname, '../../packages/contracts/src') + path.sep;

// Shared NodeNext sources use .js specifiers for their TypeScript files.
// Resolve those specifiers only inside contracts; keep native/Expo resolution intact.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  // The web workspace keeps its own React version. Every native import must
  // use the exact React version paired with this app's React Native renderer.
  if (moduleName === 'react' || moduleName.startsWith('react/')) {
    return context.resolveRequest(context, require.resolve(moduleName, { paths: [__dirname] }), platform);
  }
  if (context.originModulePath.startsWith(contractsRoot) && moduleName.startsWith('.') && moduleName.endsWith('.js')) {
    const sourceName = moduleName.slice(0, -3) + '.ts';
    if (fs.existsSync(path.resolve(path.dirname(context.originModulePath), sourceName))) {
      return context.resolveRequest(context, sourceName, platform);
    }
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
