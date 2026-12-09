/** Testes unitários: rodam no Windows sem TV conectada. */
module.exports = {
  preset: 'jest-expo/ios',
  roots: ['<rootDir>/tests/unit'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  clearMocks: true,
  // @noble/hashes é ESM e precisa ser transformado pelo Babel.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|react-native-svg|lucide-react-native|@noble/.*)',
  ],
};
