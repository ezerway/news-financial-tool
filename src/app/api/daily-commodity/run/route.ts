import { NextRequest, NextResponse, connection } from 'next/server';
import {
  isInDailyCommodityWindow,
  runDailyCommodityBriefing,
} from '@/services/daily-commodity';
import { CommodityType } from '@/services/market-rates';
import { resolveRequestProfileId, runWithProfile } from '@/lib/profile-context';

const VALID_COMMODITIES = new Set<CommodityType>(['gold', 'oil', 'gas']);

export async function GET(req: NextRequest) {
  await connection();
  const profileId = resolveRequestProfileId(req);
  try {
    return runWithProfile(profileId, () => {
      const status = isInDailyCommodityWindow();
      return NextResponse.json({
        success: true,
        ...status,
      });
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to read daily commodity status';
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  await connection();
  const profileId = resolveRequestProfileId(req);
  try {
    const body = await req.json().catch(() => ({}));
    return await runWithProfile(profileId, async () => {
      const commodities = Array.isArray(body.commodities)
        ? body.commodities.filter((c: unknown): c is CommodityType =>
            typeof c === 'string' && VALID_COMMODITIES.has(c as CommodityType)
          )
        : undefined;

      const forcePublish =
        typeof body.forcePublish === 'boolean'
          ? body.forcePublish
          : typeof body.publish === 'boolean'
            ? body.publish
            : undefined;

      const result = await runDailyCommodityBriefing({
        commodities: commodities && commodities.length > 0 ? commodities : undefined,
        force: Boolean(body.force),
        forcePublish,
        ignoreWindow: body.ignoreWindow !== undefined ? Boolean(body.ignoreWindow) : true,
      });

      return NextResponse.json({
        success: result.success,
        result,
      });
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to run daily commodity briefing';
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
