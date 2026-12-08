const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
// Vigila todo el monorepo: sin esto, los cambios en packages/* no llegan a la app en desarrollo.
config.watchFolders = [path.resolve(__dirname, "../..")];

module.exports = config;
