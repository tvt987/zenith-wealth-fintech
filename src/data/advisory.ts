import type { AdvisoryTier } from '../types/wealth';

export const ADVISORY_TIERS: readonly AdvisoryTier[] = [
  {
    id: 'tier-private-audit',
    code: 'ZNW-AUDIT',
    badge: { vi: 'KHỞI TẠO KẾ HOẠCH', en: 'QUANTITATIVE AUDIT' },
    name: { vi: 'Kiểm Toán Tài Sản & Lộ Trình FIRE', en: 'Private Wealth Audit & FIRE Blueprint' },
    cadence: { vi: 'Phí trọn gói 1 lần', en: 'One-time Mandate' },
    aumRange: { vi: 'Danh mục 1 – 5 tỷ ₫', en: '$40K – $200K Portfolio' },
    feeVnd: 12_500_000,
    deliverables: [
      {
        vi: 'Kiểm toán cấu trúc rủi ro & mô phỏng 200 kịch bản Monte Carlo cá nhân hóa',
        en: 'Full portfolio risk diagnostic & bespoke 200-path Monte Carlo stress test',
      },
      {
        vi: 'Bản tuyên ngôn chính sách đầu tư (IPS) chuẩn định chế xuất PDF A4',
        en: 'Institutional Investment Policy Statement (IPS) delivered in printable A4 mandate',
      },
      {
        vi: 'Phiên tham vấn trực tiếp 90 phút cùng Chuyên gia Quản lý Gia sản',
        en: '90-minute 1-on-1 strategy session with Private Wealth Quantitative Desk',
      },
      {
        vi: 'Phân tích thuế chuyển nhượng 0.1%, thuế cổ tức 5% & tối ưu phí TER dài hạn',
        en: 'Vietnam 0.1% transfer tax, 5% dividend withholding & TER fee drag audit',
      },
    ],
  },
  {
    id: 'tier-vip-pro-banking',
    code: 'ZNW-VIP-PRO',
    badge: { vi: 'VIP PRO · PRIVATE BANKING', en: 'VIP PRO · PRIVATE BANKING' },
    name: { vi: 'Zenith VIP PRO Private Banking Mandate', en: 'Zenith VIP PRO Private Banking Mandate' },
    cadence: { vi: 'Ủy thác trọn gói · VIP PRO', en: 'Flagship VIP PRO Mandate' },
    aumRange: { vi: 'Danh mục 5 – 25 tỷ ₫', en: '$200K – $1M Portfolio' },
    feeVnd: 18_900_000,
    highlighted: true,
    deliverables: [
      {
        vi: 'Tối ưu danh mục 40 điểm Đường Biên Hiệu Quả Markowitz & tái cân bằng Max Sharpe tự động',
        en: '40-portfolio Markowitz Efficient Frontier optimization & 1-click Max Sharpe rebalancing',
      },
      {
        vi: 'Kiểm định khủng hoảng lịch sử 4 chế độ (2008 GFC, 2020 COVID, VN-Index 2022 -33%, +400bps)',
        en: '4-regime Historical Crisis Stress-Test Replay (2008 GFC, 2020 COVID, 2022 VN-Index, +400bps)',
      },
      {
        vi: 'Hoạch định đa mục tiêu (Hưu trí FIRE · Du học quốc tế · Bất động sản) & Tối ưu thuế Việt Nam',
        en: 'Multi-milestone life goals waterfall (Retirement · Overseas Tuition · Real Estate) & VN tax shield',
      },
      {
        vi: 'Quyết toán trực tiếp MBBank VietQR (BIN 970422) · Bàn giao Private Wealth Mandate PDF A4',
        en: 'Instant MBBank VietQR (BIN 970422) onboarding · Official A4 Private Wealth Mandate PDF',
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
    feeVnd: 68_000_000,
    deliverables: [
      {
        vi: 'Kiến trúc quản trị gia sản đa thế hệ, phân bổ quỹ tín thác & thanh khoản doanh nghiệp',
        en: 'Multi-generational estate architecture, trust structuring & corporate liquidity desk',
      },
      {
        vi: 'Chiến lược Direct Indexing, phòng hộ phái sinh & trái phiếu chính phủ kỳ hạn bậc thang',
        en: 'Direct Indexing, tail-risk hedging & laddered sovereign bond treasury',
      },
      {
        vi: 'Cảnh báo lệch tỷ trọng Drift Guard ±3% & Phiếu lệnh BUY/SELL kiểm soát thuế hàng quý',
        en: 'Quarterly ±3% Drift Guard alerts & tax-aware BUY/SELL institutional execution tickets',
      },
      {
        vi: 'Hội đồng đầu tư định kỳ tại TP.HCM / Singapore kèm toàn quyền truy cập kho hồ sơ định lượng',
        en: 'Dedicated Investment Committee reviews in HCMC / Singapore with full quant telemetry',
      },
    ],
  },
] as const;
