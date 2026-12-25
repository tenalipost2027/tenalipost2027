const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');

const config = getDefaultConfig(__dirname);
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
config.resolver.blockList = new RegExp(escape(path.join(__dirname, 'builds')) + '[/\\\\].*');
// Only the separate web export substitutes the admin root. Native always uses App.tsx.
if (process.env.TENALI_BUILD === 'admin') {
  config.resolver.resolveRequest = (context, name, platform) => {
    if (platform === 'web' && name === './App' &&
        context.originModulePath === path.join(__dirname, 'index.ts')) {
      return context.resolveRequest(context, './admin/AdminApp', platform);
    }
    return context.resolveRequest(context, name, platform);
  };
}
module.exports = config;
