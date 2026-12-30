import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { appRoutes } from '../helpers/describe-route';

test('every page in the app directory has a route.test.tsx', () => {
  const tested = readdirSync('tests/unit', { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('route.test.tsx'))
    .map((file) => /describeRoute\('([^']+)'/.exec(readFileSync(`tests/unit/${file}`, 'utf8'))?.[1]);
  expect(tested.sort()).toEqual(appRoutes());
});
