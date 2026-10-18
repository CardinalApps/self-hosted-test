module.exports = {
  setupFiles: ['<rootDir>/jest.setup.cjs'],
  modulePathIgnorePatterns: ['<rootDir>/dist/'],
  // jose 6 ships ES modules only, so Jest has to transform it like the source.
  transformIgnorePatterns: ['/node_modules/(?!jose/)'],
}
