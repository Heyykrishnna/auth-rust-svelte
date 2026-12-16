import type { TestingLibraryMatchers } from '@testing-library/jest-dom/matchers';

declare module 'vitest' {
  interface Matchers<R, T = unknown> extends TestingLibraryMatchers<R, T> {}
}
