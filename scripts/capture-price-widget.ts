/**
 * Capture a 1080x1920 9:16 daily commodity price widget from financial-news.ezerway.com
 * and register a ready-to-publish Reel draft in SQLite for multi-platform publishing.
 *
 * Usage:
 *   pnpm widget:capture -- --type=gold --lang=vi --duration=21
 *   pnpm widget:capture -- --type=oil --lang=vi --duration=21
 *   pnpm widget:capture -- --type=gas --lang=vi --duration=21
 */

import 'dotenv/config';
import { captureCommodityWidgetReel } from '../src/services/commodity-widget';
import { CommodityType } from '../src/services/market-rates';

function parseArg(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const VALID_TYPES = new Set<CommodityType>(['gold', 'oil', 'gas']);

async function main() {
  const typeArg = parseArg('type', 'gold').toLowerCase() as CommodityType;
  if (!VALID_TYPES.has(typeArg)) {
    console.error(`Invalid --type=${typeArg}. Expected: gold | oil | gas`);
    process.exit(1);
  }

  const lang = parseArg('lang', 'vi').toLowerCase() === 'en' ? 'en' : 'vi';
  const durationSec = Math.min(Math.max(parseInt(parseArg('duration', '21'), 10) || 21, 9), 60);
  const withBgm = !process.argv.includes('--no-bgm');

  console.log(`[widget:capture] Capturing ${typeArg} (${lang}) for ${durationSec}s (1080x1920)...`);

  const result = await captureCommodityWidgetReel({
    type: typeArg,
    lang,
    durationSec,
    withBgm,
  });

  console.log(`[widget:capture] Done! Created Reel draft ID=${result.reel.id} -> ${result.videoPath}`);
  process.exit(0);
}

main().catch((err) => {
  console.error('[widget:capture] Fatal error:', err);
  process.exit(1);
});
