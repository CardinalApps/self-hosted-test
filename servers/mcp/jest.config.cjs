/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/test/**/*.test.ts'],
  // The build copies package.json into dist; without this Jest sees two
  // modules with the same name.
  modulePathIgnorePatterns: ['<rootDir>/dist/'],
  moduleNameMapper: {
    '^@cardinalapps/(.*)$': '<rootDir>/../../libraries/$1',
  },
  transform: {
    '^.+\\.tsx?$': ['ts-jest', {
      tsconfig: {
        esModuleInterop: true,
        resolveJsonModule: true,
      },
    }],
  },
  testTimeout: 30000,
}
