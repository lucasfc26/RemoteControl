/** Testes unitários: rodam no Windows sem TV conectada. */
module.exports = {
  preset: 'jest-expo/ios',
  roots: ['<rootDir>/tests/unit'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  clearMocks: true,
};
