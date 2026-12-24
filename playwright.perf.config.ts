import type { PlaywrightTestConfig } from '@playwright/test';
import base from './playwright.config.ts';

const config: PlaywrightTestConfig = { ...base, testDir: 'tests/perf', workers: 1, retries: 0, timeout: 90_000 };
export default config;
