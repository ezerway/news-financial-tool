/**
 * Trigger the Daily Commodity Briefing (Oil & Gold Post + 9:16 Widget Reel) manually via CLI.
 *
 * Usage:
 *   pnpm daily:commodity                          # Run gold & oil (draft if auto_mode=false)
 *   pnpm daily:commodity -- --types=gold,oil      # Explicit commodities
 *   pnpm daily:commodity -- --force               # Ignore "already ran today" guard
 *   pnpm daily:commodity -- --publish             # Force auto-publish to Facebook & short-video platforms
 *   pnpm daily:commodity -- --draft               # Force draft-only (ignore auto_mode=true)
 *   pnpm daily:commodity -- --respect-window      # Only run if current VN hour is within configured window
 */

import 'dotenv/config';
import { runDailyCommodityBriefing } from '../src/services/daily-commodity';
import { CommodityType } from '../src/services/market-rates';

const VALID_TYPES = new Set<CommodityType>(['gold', 'oil', 'gas']);

function parseArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
}

async function main() {
  const typesArg = parseArg('types') || parseArg('type');
  const commodities = typesArg
    ? typesArg
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s): s is CommodityType => VALID_TYPES.has(s as CommodityType))
    : undefined;

  const force = process.argv.includes('--force');
  const ignoreWindow = !process.argv.includes('--respect-window');
  const forcePublish = process.argv.includes('--publish')
    ? true
    : process.argv.includes('--draft')
      ? false
      : undefined;

  console.log('=== Khởi chạy bản tin sáng Oil & Gold (Post + Reel) ===');
  console.log(`Danh mục: ${commodities ? commodities.join(', ') : 'Theo cấu hình DB (mặc định gold, oil)'}`);
  console.log(`Chế độ xuất bản: ${forcePublish === true ? 'Auto-Publish (--publish)' : forcePublish === false ? 'Draft (--draft)' : 'Theo auto_mode trong DB'}`);
  console.log(`Bỏ qua giới hạn đã chạy hôm nay (--force): ${force ? 'CÓ' : 'KHÔNG'}`);
  console.log(`Bỏ qua khung giờ 8-9h: ${ignoreWindow ? 'CÓ' : 'KHÔNG (--respect-window)'}\n`);

  const result = await runDailyCommodityBriefing({
    commodities,
    force,
    forcePublish,
    ignoreWindow,
  });

  console.log('\nKết quả:', JSON.stringify(result, null, 2));
  process.exit(result.success ? 0 : 1);
}

main().catch((err) => {
  console.error('Lỗi thực thi daily:commodity:', err);
  process.exit(1);
});
