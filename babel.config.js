module.exports = function (api) {
  api.cache(true);
  return {
    // babel-preset-expo já inclui o plugin do react-native-worklets (Reanimated 4).
    presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }], 'nativewind/babel'],
  };
};
