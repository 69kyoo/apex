import { existsSync } from 'node:fs';
import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(95);
Config.setOverwriteOutput(true);
Config.setEntryPoint('./src/index.ts');

// Offline sandbox: reuse the preinstalled Playwright headless shell instead of
// letting Remotion download one. Override with REMOTION_BROWSER_EXECUTABLE.
const candidates = [
  process.env.REMOTION_BROWSER_EXECUTABLE,
  '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',
].filter((p): p is string => Boolean(p));
const browser = candidates.find((p) => existsSync(p));
if (browser) Config.setBrowserExecutable(browser);
