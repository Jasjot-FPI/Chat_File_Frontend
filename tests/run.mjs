import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Starts Vitest from the real path of the project. Windows terminals may report "c:\" instead of "C:\",
 * which makes Node load Vitest twice and fail with "Vitest failed to find the current suite".
 */
const root = realpathSync.native(process.cwd());
process.chdir(root);
await import(pathToFileURL(join(root, 'node_modules/vitest/vitest.mjs')).href);
