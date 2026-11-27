import type { AdvisoryTier } from '../types/wealth';

export const ADVISORY_TIERS: readonly AdvisoryTier[] = [
  {
    id: 'tier-private-audit',
    code: 'ZNW-AUDIT',
    badge: { vi: 'KHỞI TẠO KẾ HOẠCH', en: 'BLUEPRINT AUDIT' },
    name: { vi: 'Kiểm Toán Tài Sản & Lộ Trình FIRE', en: 'Private Wealth Audit & FIRE Blueprint' },
    cadence: { vi: 'Phí trọn gói 1 lần', en: 'One-time Mandate' },
    aumRange: { vi: 'Danh mục 1 – 5 tỷ ₫', en: '$40K – $200K Portfolio' },
    feeVnd: 12_500_000,
    deliverables: [
      {
        vi: 'Kiểm toán cấu trúc rủi ro danh mục & mô phỏng 200 kịch bản Monte Carlo cá nhân hóa',
        en: 'Full portfolio risk diagnostic & bespoke 200-path Monte Carlo stress test',
      },
      {
        vi: 'Bản tuyên ngôn chính sách đầu tư (IPS) chuẩn định chế xuất PDF A4',
        en: 'Institutional Investment Policy Statement (IPS) delivered in printable A4 blueprint',
      },
      {
        vi: 'Phiên tham vấn trực tiếp 90 phút cùng Chuyên gia Quản lý Gia sản (CFA Desk)',
        en: '90-minute 1-on-1 strategy session with Private Wealth Quantitative Desk',
      },
      {
        vi: 'Kịch bản tái cân bằng VN30 / ETF Quốc tế / Vàng & tối ưu dòng tiền thuế',
        en: 'Cross-asset VN30 / Global ETF / Gold rebalance sheet & tax-efficiency plan',
      },
    ],
  },
  {
    id: 'tier-sovereign-desk',
    code: 'ZNW-SOVEREIGN',
    badge: { vi: 'PHỔ BIẾN NHẤT · PRIVATE DESK', en: 'MOST SELECTED · PRIVATE DESK' },
    name: { vi: 'Sovereign Family Advisory Desk', en: 'Sovereign Family Advisory Desk' },
    cadence: { vi: 'Theo quý (3 tháng)', en: 'Quarterly Mandate' },
    aumRange: { vi: 'Danh mục 5 – 25 tỷ ₫', en: '$200K – $1M Portfolio' },
    feeVnd: 38_000_000,
    highlighted: true,
    deliverables: [
      {
        vi: 'Toàn bộ quyền lợi Gói Kiểm Toán + Tái cân bằng định lượng hàng quý theo Đường Biên Hiệu Quả',
        en: 'All Blueprint deliverables + Quarterly Efficient Frontier quantitative rebalancing',
      },
      {
        vi: 'Cảnh báo lệch tỷ trọng tự động (Drift Guard ±3%) & Phiếu lệnh BUY/SELL chuẩn xác',
        en: 'Automated ±3% Drift Guard alerts & precision BUY/SELL execution tickets',
      },
      {
        vi: 'Tối ưu tài khoản đa tiền tệ VNĐ / USD và phòng hộ rủi ro lạm phát dài hạn',
        en: 'Dual-currency VND / USD treasury structuring & multi-decade inflation hedging',
      },
      {
        vi: 'Đường dây riêng ưu tiên với Quản trị Danh mục & Báo cáo hiệu suất hàng tháng',
        en: 'Direct private banker desk access & monthly institutional performance attribution',
      },
    ],
  },
  {
    id: 'tier-institutional-uhnw',
    code: 'ZNW-UHNW',
    badge: { vi: 'ULTRA-HNW & GIA TỘC', en: 'ULTRA-HNW & FAMILY OFFICE' },
    name: { vi: 'Institutional Family Office', en: 'Institutional Family Office' },
    cadence: { vi: 'Bán niên (6 tháng)', en: 'Semi-Annual Mandate' },
    aumRange: { vi: 'Danh mục > 25 tỷ ₫', en: '$1M+ Multi-Jurisdiction' },
    feeVnd: 95_000_000,
    deliverables: [
      {
        vi: 'Kiến trúc quản trị gia sản đa thế hệ, phân bổ quỹ tín thác & thanh khoản doanh nghiệp',
        en: 'Multi-generational estate architecture, trust structuring & corporate liquidity desk',
      },
      {
        vi: 'Chiến lược Direct Indexing, phòng hộ phái sinh & trái phiếu chính phủ kỳ hạn bậc thang',
        en: 'Direct Indexing, options tail-risk hedging & laddered sovereign bond treasury',
      },
      {
        vi: 'Kiểm định sức chịu đựng vĩ mô (Macro Stress Test: lãi suất, tỷ giá, suy thoái 2008/2022)',
        en: 'Macro stress-testing across rate shocks, FX regimes & historical 2008/2022 drawdowns',
      },
      {
        vi: 'Hội đồng đầu tư định kỳ tại TP.HCM / Singapore kèm quyền truy cập dữ liệu định lượng',
        en: 'Dedicated Investment Committee reviews in HCMC / Singapore with full quant telemetry',
      },
    ],
  },
] as const;
