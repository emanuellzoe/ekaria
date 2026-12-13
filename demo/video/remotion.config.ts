import { Config } from "@remotion/cli/config";

// If Remotion's own headless Chrome won't start on this Mac, point it at an installed Chromium browser:
//   REMOTION_BROWSER="/Applications/Brave Browser.app/Contents/MacOS/Brave Browser" pnpm render
if (process.env.REMOTION_BROWSER) Config.setBrowserExecutable(process.env.REMOTION_BROWSER);
Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(92);
