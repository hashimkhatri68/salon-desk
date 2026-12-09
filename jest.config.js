/** Unit tests for the pure business logic in src/lib (money, bills, reports, offline queue). */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  transform: { '^.+\\.tsx?$': ['ts-jest', { tsconfig: { strict: true, esModuleInterop: true, rootDir: '.', types: ['jest'] }, diagnostics: { ignoreCodes: [151002] } }] },
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
};
