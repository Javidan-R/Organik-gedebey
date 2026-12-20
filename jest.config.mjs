import nextJest from 'next/jest.js';

export default nextJest({ dir: './' })({
  testEnvironment: 'node',
  modulePathIgnorePatterns: ['<rootDir>/.next/standalone/'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
});
