/**
 * Testes de integração com a TV real. Só executam quando TV_HOST está definido,
 * por exemplo (PowerShell):  $env:TV_HOST="192.168.0.50"; npm run test:integration
 */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests/integration'],
  transform: { '^.+\\.[jt]sx?$': 'babel-jest' },
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  testTimeout: 120000,
  transformIgnorePatterns: ['node_modules/(?!(@noble)/)'],
};
