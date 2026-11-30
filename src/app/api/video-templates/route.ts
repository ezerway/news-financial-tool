import { NextRequest, NextResponse } from 'next/server';
import { getAllVideoTemplates, renderVideoTemplate, calculateVideoDuration, VideoTemplateId } from '@/services/video/templates';
import { getDefaultVideoTemplate } from '@/lib/db';
import { VideoSlideScript } from '@/services/video-script-generator';

const DEMO_SCRIPT_VI: VideoSlideScript = {
  intro: {
    categoryLabel: 'TIÊU ĐIỂM THỊ TRƯỜNG',
    mainTitle: 'VN-INDEX VƯỢT MỐC 1.300 ĐIỂM, THANH KHOẢN BÙNG NỔ',
    tagline: 'Dòng tiền ngoại và khối tự doanh đẩy mạnh mua ròng toàn thị trường.',
  },
  slide1: {
    category: 'CHỨNG KHOÁN & TÀI CHÍNH',
    headline: 'Thanh khoản khớp lệnh toàn thị trường đạt kỷ lục 35.000 tỷ đồng',
    timestamp: 'Vừa cập nhật 10 phút trước',
  },
  contentSlides: [
    {
      title: 'Tăng trưởng nhóm ngành & Dòng tiền',
      fragments: [
        'Nhóm cổ phiếu ngân hàng và chứng khoán dẫn sóng với mức tăng bình quân +3.8%, đóng góp hơn 15 điểm cho chỉ số chung.',
        'Khối ngoại quay lại mua ròng mạnh mẽ hơn 1.250 tỷ đồng sau 4 phiên bán ròng liên tiếp, tập trung vào nhóm vốn hóa lớn.',
      ],
    },
    {
      title: 'Dự báo chuyên gia & Khuyến nghị',
      fragments: [
        'Các quỹ đầu tư nhận định ngưỡng hỗ trợ ngắn hạn được thiết lập vững chắc tại vùng 1.280 điểm.',
        'Nhà đầu tư được khuyến nghị duy trì tỷ trọng cổ phiếu ở mức 70% danh mục và quản trị rủi ro đòn bẩy margin.',
      ],
    },
  ],
  outro: {
    ctaText: 'Đăng ký để nhận tin mỗi ngày',
    subText: 'CẢM ƠN BẠN ĐÃ THEO DÕI',
  },
};

const DEMO_SCRIPT_EN: VideoSlideScript = {
  intro: {
    categoryLabel: 'MARKET SPOTLIGHT',
    mainTitle: 'GLOBAL MARKETS SURGE ON STRONG TECH EARNINGS',
    tagline: 'Institutional capital and retail inflows drive major indexes higher.',
  },
  slide1: {
    category: 'STOCKS & FINANCE',
    headline: 'Nasdaq and S&P 500 reach fresh all-time highs on record volume',
    timestamp: 'Updated 10m ago',
  },
  contentSlides: [
    {
      title: 'Sector Performance & Capital Flows',
      fragments: [
        'Semiconductor and cloud computing sectors led market gains with an average surge of +3.8%.',
        'Foreign institutional investors net bought over $1.2B, ending a 4-day selling streak.',
      ],
    },
    {
      title: 'Analyst Outlook & Strategy',
      fragments: [
        'Leading asset managers project a robust technical support zone above key moving averages.',
        'Investors are advised to maintain balanced exposure and practice active risk management.',
      ],
    },
  ],
  outro: {
    ctaText: 'Follow for daily market insights',
    subText: 'THANK YOU FOR WATCHING',
  },
};

const DEMO_SCRIPT_JA: VideoSlideScript = {
  intro: {
    categoryLabel: 'マーケット注目',
    mainTitle: '日経平均株価が大幅反発、半導体株主導で続伸',
    tagline: '国内外の機関投資家による買いが相場を牽引。',
  },
  slide1: {
    category: '株式・金融市場',
    headline: 'プライム市場の売買代金が活況、4兆円超えを記録',
    timestamp: '10分前に更新',
  },
  contentSlides: [
    {
      title: 'セクター動向と資金の流れ',
      fragments: [
        '半導体・ハイテク関連銘柄を中心に買われ、指数を大きく押し上げました。',
        '海外投資家が大幅な買い越しに転じ、大型主力株への資金回帰が鮮明に。',
      ],
    },
    {
      title: '市場関係者の見通し',
      fragments: [
        '短期的には良好な決算発表を背景に下値支持線が堅調に推移する見通し。',
        '過度なレバレッジを避けつつ、厳選した銘柄への分散投資が推奨されます。',
      ],
    },
  ],
  outro: {
    ctaText: '毎日の最新情報をフォロー',
    subText: 'ご視聴ありがとうございました',
  },
};

function resolveDemoScript(language?: string): VideoSlideScript {
  const lang = (language || 'vi').toLowerCase();
  if (lang.startsWith('en')) return DEMO_SCRIPT_EN;
  if (lang.startsWith('ja')) return DEMO_SCRIPT_JA;
  return DEMO_SCRIPT_VI;
}

/**
 * GET: Lấy danh sách thông tin templates và template mặc định
 */
export async function GET() {
  try {
    const templates = getAllVideoTemplates();
    const defaultTemplate = getDefaultVideoTemplate();

    return NextResponse.json({
      success: true,
      templates,
      defaultTemplate,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Lỗi khi lấy danh sách templates' },
      { status: 500 }
    );
  }
}

/**
 * POST: Tạo preview HTML cho một template cụ thể
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const templateId = (body.templateId as VideoTemplateId) || 'modern_dark';
    const language = body.language || 'vi';
    const script: VideoSlideScript = body.script || resolveDemoScript(language);
    const duration = body.duration || calculateVideoDuration(script);

    const { html, usedTemplateId } = renderVideoTemplate(templateId, script, {
      width: 720,
      height: 1280,
      duration,
      language,
    });

    return NextResponse.json({
      success: true,
      templateId: usedTemplateId,
      html,
      duration,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Lỗi khi tạo HTML preview' },
      { status: 500 }
    );
  }
}
