import type { Locale } from '../types/wealth';

export interface CopyDictionary {
  brandSubtitle: string;
  navFire: string;
  navPortfolio: string;
  navAdvisory: string;
  navPlans: string;
  printBlueprint: string;
  heroEyebrow: string;
  heroTitle: string;
  heroTitleAccent: string;
  heroLead: string;
  ctaLaunchFire: string;
  ctaOptimize: string;
  kpiP50Real: string;
  kpiFireTarget: string;
  kpiSuccessProb: string;
  kpiSharpe: string;
  kpiFireYearPrefix: string;
  kpiFireUnreached: string;
  simSectionTag: string;
  simSectionTitle: string;
  simSectionDesc: string;
  simEngineLatency: string;
  modeReal: string;
  modeNominal: string;
  syncPortfolioBtn: string;
  syncedPortfolioActive: string;
  exportCsvBtn: string;
  savePlanBtn: string;
  sliderInitialCapital: string;
  sliderMonthlyDca: string;
  sliderHorizon: string;
  sliderInflation: string;
  sliderSwr: string;
  sliderRetirementExpense: string;
  riskProfileLabel: string;
  chartTitleReal: string;
  chartTitleNominal: string;
  chartSubtitle: string;
  legendP90: string;
  legendP50: string;
  legendP10: string;
  legendFireTarget: string;
  legendPrincipal: string;
  safePassiveIncome: string;
  compoundingAlpha: string;
  totalContributed: string;
  yearsUnit: string;
  yearPrefix: string;
  fireAchievedBadge: string;
  fireAccumulatingBadge: string;
  portfolioTag: string;
  portfolioTitle: string;
  portfolioDesc: string;
  presetsLabel: string;
  allocationSlidersTitle: string;
  totalAllocationLabel: string;
  applyToFireBtn: string;
  frontierTitle: string;
  frontierSubtitle: string;
  frontierXAxis: string;
  frontierYAxis: string;
  frontierCurrentPortfolio: string;
  frontierMaxSharpe: string;
  frontierMinVol: string;
  frontierCurveLabel: string;
  metricExpectedReturn: string;
  metricVolatility: string;
  metricSharpe: string;
  metricYield: string;
  metricMaxDrawdown: string;
  metricDiversification: string;
  rebalanceTitle: string;
  rebalanceSubtitle: string;
  rebalanceExecuteBtn: string;
  rebalanceResetDriftBtn: string;
  rebalanceExportCsvBtn: string;
  rebalanceTotalAum: string;
  rebalanceTurnover: string;
  rebalanceMaxDrift: string;
  rebalanceNetBalance: string;
  colAsset: string;
  colCurrentHolding: string;
  colWeightCompare: string;
  colDrift: string;
  colAction: string;
  colOrderAmount: string;
  advisoryTag: string;
  advisoryTitle: string;
  advisoryDesc: string;
  bookMandateBtn: string;
  plansDrawerTitle: string;
  plansDrawerSubtitle: string;
  planNamePlaceholder: string;
  planSaveAction: string;
  planLoadAction: string;
  planDeleteAction: string;
  bookingTitle: string;
  bookingSubtitle: string;
  fieldFullName: string;
  fieldEmail: string;
  fieldAum: string;
  fieldDate: string;
  confirmBookingBtn: string;
  vietQrSectionTitle: string;
  vietQrScanHint: string;
  copyAccountBtn: string;
  copyMemoBtn: string;
  copiedLabel: string;
  bookingConfirmedTitle: string;
  closeBtn: string;
  footerTagline: string;
  footerDisclaimer: string;
  footerRights: string;
}

export const TRANSLATIONS: Record<Locale, CopyDictionary> = {
  vi: {
    brandSubtitle: 'PRIVATE WEALTH TERMINAL',
    navFire: 'Mô Phỏng FIRE',
    navPortfolio: 'Tối Ưu Danh Mục',
    navAdvisory: 'Cố Vấn Private',
    navPlans: 'Kế Hoạch Đã Lưu',
    printBlueprint: 'In Blueprint A4',
    heroEyebrow: 'ĐỊNH CHẾ TÀI CHÍNH CÁ NHÂN · MONTE CARLO ENGINE v4.2',
    heroTitle: 'Kiến Tạo Gia Sản Bền Vững Bằng ',
    heroTitleAccent: 'Độ Chính Xác Định Lượng',
    heroLead:
      'Mô phỏng tức thì 200 kịch bản Monte Carlo điều chỉnh lạm phát, hoạch định cột mốc Tự do Tài chính (FIRE) và tối ưu hóa danh mục đa tài sản Việt Nam & Toàn cầu theo Đường Biên Hiệu Quả Markowitz.',
    ctaLaunchFire: 'Chạy Mô Phỏng FIRE',
    ctaOptimize: 'Tối Ưu Danh Mục',
    kpiP50Real: 'Tài Sản Trung Vị (Thực Tế)',
    kpiFireTarget: 'Mục Tiêu FIRE (Sức Mua Hiện Tại)',
    kpiSuccessProb: 'Xác Suất Đạt FIRE',
    kpiSharpe: 'Chỉ Số Sharpe Danh Mục',
    kpiFireYearPrefix: 'Đạt FIRE sau',
    kpiFireUnreached: 'Chưa chạm ngưỡng trong kỳ',
    simSectionTag: 'BỘ MÁY ĐỊNH LƯỢNG MONTE CARLO · 200 KỊCH BẢN NGẪU NHIÊN CÓ HẠT GIỐNG',
    simSectionTitle: 'Mô Phỏng Tích Lũy Kép & Cột Mốc FIRE',
    simSectionDesc:
      'Tinh chỉnh vốn khởi điểm, dòng tiền DCA hàng tháng, lạm phát và tỷ lệ rút an toàn (SWR). Toàn bộ đường cong P10/P50/P90 được tính toán trực tiếp trên trình duyệt trong dưới 5ms.',
    simEngineLatency: '200 kịch bản ·',
    modeReal: 'Giá Trị Thực (Sau Lạm Phát)',
    modeNominal: 'Giá Trị Danh Nghĩa',
    syncPortfolioBtn: 'Đồng Bộ Tham Số Danh Mục',
    syncedPortfolioActive: 'Đang Đồng Bộ Danh Mục',
    exportCsvBtn: 'Xuất CSV (UTF-8 BOM)',
    savePlanBtn: 'Lưu Kế Hoạch',
    sliderInitialCapital: 'Vốn Khởi Điểm',
    sliderMonthlyDca: 'Đầu Tư Định Kỳ (DCA / Tháng)',
    sliderHorizon: 'Chân Trời Đầu Tư',
    sliderInflation: 'Lạm Phát / Năm',
    sliderSwr: 'Tỷ Lệ Rút SWR',
    sliderRetirementExpense: 'Chi Tiêu Hưu Trí Mục Tiêu / Tháng',
    riskProfileLabel: 'Khẩu Vị Rủi Ro & Kỳ Vọng Lợi Nhuận',
    chartTitleReal: 'Monte Carlo Fan-Chart — Sức Mua Thực',
    chartTitleNominal: 'Monte Carlo Fan-Chart — Giá Trị Danh Nghĩa',
    chartSubtitle: 'Di chuột hoặc chọn từng năm để đối chiếu P10 (Gấu), P50 (Trung Vị), P90 (Bò) với ngưỡng FIRE.',
    legendP90: 'P90 Kịch Bản Tích Cực',
    legendP50: 'P50 Trung Vị Kỳ Vọng',
    legendP10: 'P10 Kịch Bản Thận Trọng',
    legendFireTarget: 'Ngưỡng FIRE',
    legendPrincipal: 'Tổng Vốn Gốc Góp',
    safePassiveIncome: 'Thu Nhập Thụ Động An Toàn / Tháng (P50 Thực)',
    compoundingAlpha: 'Lợi Nhuận Lãi Kép Tạo Thêm (Danh Nghĩa)',
    totalContributed: 'Tổng Vốn Gốc Đã Góp',
    yearsUnit: 'năm',
    yearPrefix: 'Năm',
    fireAchievedBadge: 'ĐẠT NGƯỠNG FIRE',
    fireAccumulatingBadge: 'GIAI ĐOẠN TÍCH LŨY',
    portfolioTag: 'QUẢN TRỊ DANH MỤC ĐA TÀI SẢN · VIỆT NAM & TOÀN CẦU',
    portfolioTitle: 'Tối Ưu Hóa Danh Mục & Tái Cân Bằng Tự Động',
    portfolioDesc:
      'Phân bổ linh hoạt 5 lớp tài sản cốt lõi tự động chuẩn hóa về đúng 100%, đo lường tương quan ma trận hiệp phương sai, hiển thị Đường Biên Hiệu Quả và sinh phiếu lệnh BUY/SELL chuẩn xác.',
    presetsLabel: 'Danh Mục Mẫu Định Chế',
    allocationSlidersTitle: 'Tỷ Trọng Mục Tiêu (Tự Động Chuẩn Hóa 100%)',
    totalAllocationLabel: 'Tổng Tỷ Trọng',
    applyToFireBtn: 'Đưa Tham Số Này Lên Mô Phỏng FIRE',
    frontierTitle: 'Đường Biên Hiệu Quả Markowitz (Efficient Frontier)',
    frontierSubtitle: 'Đối chiếu danh mục hiện tại so với 180+ tổ hợp khả thi, điểm Sharpe Tối Đa và Rủi Ro Tối Thiểu.',
    frontierXAxis: 'Độ Biến Động Hàng Năm σ (%)',
    frontierYAxis: 'Lợi Nhuận Kỳ Vọng μ (%)',
    frontierCurrentPortfolio: 'Danh Mục Của Bạn',
    frontierMaxSharpe: 'Sharpe Tối Đa (Tangency)',
    frontierMinVol: 'Biến Động Tối Thiểu',
    frontierCurveLabel: 'Đường Biên Hiệu Quả',
    metricExpectedReturn: 'Lợi Nhuận Kỳ Vọng / Năm',
    metricVolatility: 'Độ Biến Động (σ)',
    metricSharpe: 'Chỉ Số Sharpe',
    metricYield: 'Dòng Tiền Cổ Tức / Lãi',
    metricMaxDrawdown: 'Sụt Giảm Ước Tính (95%)',
    metricDiversification: 'Hệ Số Đa Dạng Hóa',
    rebalanceTitle: 'Trình Tạo Phiếu Lệnh Tái Cân Bằng Tự Động',
    rebalanceSubtitle:
      'Chỉnh sửa giá trị đang nắm giữ thực tế từng lớp tài sản để tính độ lệch tỷ trọng và xuất danh sách lệnh MUA / BÁN cân bằng tuyệt đối (Tổng chênh lệch = 0).',
    rebalanceExecuteBtn: 'Áp Dụng Tái Cân Bằng (Xem Trước)',
    rebalanceResetDriftBtn: 'Mô Phỏng Lệch Thị Trường',
    rebalanceExportCsvBtn: 'Xuất Phiếu Lệnh CSV',
    rebalanceTotalAum: 'Tổng Giá Trị Danh Mục (AUM)',
    rebalanceTurnover: 'Tỷ Lệ Luân Chuyển',
    rebalanceMaxDrift: 'Độ Lệch Lớn Nhất',
    rebalanceNetBalance: 'Cân Bằng Dòng Tiền (ΣΔ)',
    colAsset: 'Lớp Tài Sản / Mã Tham Chiếu',
    colCurrentHolding: 'Đang Nắm Giữ (Chỉnh Trực Tiếp)',
    colWeightCompare: 'Hiện Tại → Mục Tiêu',
    colDrift: 'Độ Lệch',
    colAction: 'Lệnh Đề Xuất',
    colOrderAmount: 'Giá Trị Giao Dịch',
    advisoryTag: 'DỊCH VỤ CỐ VẤN GIA SẢN CHUYÊN BIỆT · SAIGON & SINGAPORE DESK',
    advisoryTitle: 'Ủy Thác Cố Vấn Private Wealth',
    advisoryDesc:
      'Lựa chọn gói đồng hành định lượng phù hợp quy mô tài sản. Thanh toán đặt lịch tức thì qua chuẩn NAPAS 247 Techcombank VietQR kèm biên nhận điện tử và bản Blueprint A4.',
    bookMandateBtn: 'Đặt Lịch Tư Vấn & VietQR',
    plansDrawerTitle: 'Kho Kế Hoạch Gia Sản (LocalStorage)',
    plansDrawerSubtitle: 'Lưu trữ nhiều kịch bản FIRE và cấu trúc danh mục để đối chiếu nhanh trên thiết bị của bạn.',
    planNamePlaceholder: 'Đặt tên kế hoạch (VD: Hưu Trí Sớm 2042)...',
    planSaveAction: 'Lưu Kịch Bản Hiện Tại',
    planLoadAction: 'Nạp Kịch Bản',
    planDeleteAction: 'Xóa',
    bookingTitle: 'Đặt Lịch Ủy Thác Private Advisory',
    bookingSubtitle: 'Hoàn tất thông tin liên hệ để khởi tạo mã tham chiếu và mã Techcombank VietQR thanh toán tức thì.',
    fieldFullName: 'Họ và Tên Khách Hàng',
    fieldEmail: 'Email Nhận Báo Cáo IPS',
    fieldAum: 'Quy Mô Tài Sản Dự Kiến (AUM)',
    fieldDate: 'Ngày Ưu Tiên Phiên Tham Vấn',
    confirmBookingBtn: 'Khởi Tạo Lịch Hẹn & Mã VietQR',
    vietQrSectionTitle: 'Thanh Toán Nhanh Techcombank VietQR (NAPAS 247)',
    vietQrScanHint: 'Quét trực tiếp bằng ứng dụng ngân hàng Techcombank, Vietcombank, MB hoặc MoMo.',
    copyAccountBtn: 'Sao Chép STK',
    copyMemoBtn: 'Sao Chép Nội Dung',
    copiedLabel: 'Đã sao chép',
    bookingConfirmedTitle: 'Đã Khởi Tạo Mã Ủy Thác Thành Công',
    closeBtn: 'Đóng',
    footerTagline:
      'Nền tảng mô phỏng gia sản định lượng & quản trị danh mục đa tài sản chuẩn Private Banking bởi Trương Văn Tình · TVT Studio.',
    footerDisclaimer:
      'Lưu ý: Các chỉ số mô phỏng Monte Carlo và Đường Biên Hiệu Quả phục vụ mục đích hoạch định định lượng, không cấu thành cam kết lợi nhuận tuyệt đối.',
    footerRights: 'Zenith Wealth Terminal · TVT Studio 2026',
  },
  en: {
    brandSubtitle: 'PRIVATE WEALTH TERMINAL',
    navFire: 'Monte Carlo FIRE',
    navPortfolio: 'Portfolio Optimizer',
    navAdvisory: 'Private Advisory',
    navPlans: 'Saved Plans',
    printBlueprint: 'Print A4 Blueprint',
    heroEyebrow: 'QUANTITATIVE PRIVATE BANKING · MONTE CARLO ENGINE v4.2',
    heroTitle: 'Architect Generational Wealth With ',
    heroTitleAccent: 'Institutional Precision',
    heroLead:
      'Simulate 200 seeded inflation-adjusted Monte Carlo trajectories in under 5ms, pinpoint your exact Financial Independence year, and rebalance multi-asset Vietnam & Global portfolios along the Markowitz Efficient Frontier.',
    ctaLaunchFire: 'Launch FIRE Simulator',
    ctaOptimize: 'Optimize Portfolio',
    kpiP50Real: 'Projected Median (Real)',
    kpiFireTarget: 'FIRE Target (Real Terms)',
    kpiSuccessProb: 'FIRE Success Probability',
    kpiSharpe: 'Portfolio Sharpe Ratio',
    kpiFireYearPrefix: 'FIRE reached in',
    kpiFireUnreached: 'Not reached within horizon',
    simSectionTag: 'DETERMINISTIC MONTE CARLO ENGINE · 200 SEEDED PATHS',
    simSectionTitle: 'Compounding Fan-Chart & FIRE Simulator',
    simSectionDesc:
      'Calibrate initial capital, monthly DCA contribution, inflation, and safe withdrawal rate. P10/P50/P90 nominal and inflation-discounted curves recompute deterministically in <5ms.',
    simEngineLatency: '200 paths ·',
    modeReal: 'Real (Inflation-Adjusted)',
    modeNominal: 'Nominal Terms',
    syncPortfolioBtn: 'Sync Portfolio Risk/Return',
    syncedPortfolioActive: 'Synced With Portfolio',
    exportCsvBtn: 'Export CSV (UTF-8 BOM)',
    savePlanBtn: 'Save Plan',
    sliderInitialCapital: 'Initial Capital',
    sliderMonthlyDca: 'Monthly DCA Contribution',
    sliderHorizon: 'Investment Horizon',
    sliderInflation: 'Inflation / Yr',
    sliderSwr: 'SWR Rate',
    sliderRetirementExpense: 'Target Monthly Retirement Spend',
    riskProfileLabel: 'Risk Profile & Return Regime',
    chartTitleReal: 'Monte Carlo Fan-Chart — Real Power',
    chartTitleNominal: 'Monte Carlo Fan-Chart — Nominal Terms',
    chartSubtitle: 'Hover or scrub any year to inspect Bear (P10), Median (P50), and Bull (P90) vs FIRE target.',
    legendP90: 'P90 Bull Case',
    legendP50: 'P50 Median',
    legendP10: 'P10 Bear Case',
    legendFireTarget: 'FIRE Target',
    legendPrincipal: 'Cumulative Principal',
    safePassiveIncome: 'Safe Monthly Passive Income (P50 Real)',
    compoundingAlpha: 'Compounding Gain Over Principal',
    totalContributed: 'Total Principal Contributed',
    yearsUnit: 'yrs',
    yearPrefix: 'Year',
    fireAchievedBadge: 'FIRE ACHIEVED',
    fireAccumulatingBadge: 'ACCUMULATION PHASE',
    portfolioTag: 'VIETNAM & GLOBAL MULTI-ASSET ALLOCATION ENGINE',
    portfolioTitle: 'Portfolio Optimizer & Auto-Rebalancer',
    portfolioDesc:
      'Balance 5 institutional asset classes auto-normalized to 100%, evaluate full covariance Sharpe efficiency on the Efficient Frontier, and generate zero-sum BUY/SELL rebalance tickets.',
    presetsLabel: 'Institutional Model Presets',
    allocationSlidersTitle: 'Target Weights (Auto-Normalized to 100%)',
    totalAllocationLabel: 'Total Weight',
    applyToFireBtn: 'Sync Return & σ to FIRE Simulator',
    frontierTitle: 'Markowitz Efficient Frontier',
    frontierSubtitle: 'Compare your live allocation against 180+ feasible combinations, Tangency Max-Sharpe, and Minimum Volatility portfolios.',
    frontierXAxis: 'Annual Volatility σ (%)',
    frontierYAxis: 'Expected Annual Return μ (%)',
    frontierCurrentPortfolio: 'Your Portfolio',
    frontierMaxSharpe: 'Max Sharpe (Tangency)',
    frontierMinVol: 'Min Volatility',
    frontierCurveLabel: 'Efficient Frontier',
    metricExpectedReturn: 'Expected Annual Return',
    metricVolatility: 'Annual Volatility (σ)',
    metricSharpe: 'Sharpe Ratio',
    metricYield: 'Est. Income Yield',
    metricMaxDrawdown: '95% Drawdown Proxy',
    metricDiversification: 'Diversification Ratio',
    rebalanceTitle: 'Auto-Rebalance Trade Ticket Generator',
    rebalanceSubtitle:
      'Adjust current holdings per asset class to diagnose allocation drift and generate cash-neutral BUY / SELL execution tickets (Sum of Deltas = 0).',
    rebalanceExecuteBtn: 'Execute Rebalance (Preview)',
    rebalanceResetDriftBtn: 'Simulate Market Drift',
    rebalanceExportCsvBtn: 'Export Tickets CSV',
    rebalanceTotalAum: 'Total Portfolio AUM',
    rebalanceTurnover: 'Rebalance Turnover',
    rebalanceMaxDrift: 'Max Weight Drift',
    rebalanceNetBalance: 'Cash Net Balance (ΣΔ)',
    colAsset: 'Asset Class / Benchmark',
    colCurrentHolding: 'Current Holding (Editable)',
    colWeightCompare: 'Current → Target',
    colDrift: 'Drift',
    colAction: 'Trade Side',
    colOrderAmount: 'Exact Order Size',
    advisoryTag: 'PRIVATE WEALTH ADVISORY · SAIGON & SINGAPORE DESK',
    advisoryTitle: 'Bespoke Private Advisory Mandates',
    advisoryDesc:
      'Engage our quantitative wealth desk for an institutional portfolio audit, quarterly rebalancing oversight, or family office treasury architecture with instant Techcombank VietQR settlement.',
    bookMandateBtn: 'Book Advisory & VietQR',
    plansDrawerTitle: 'Saved Wealth Blueprints (LocalStorage)',
    plansDrawerSubtitle: 'Snapshot multiple FIRE horizons and portfolio models directly in your browser vault.',
    planNamePlaceholder: 'Blueprint name (e.g., Saigon FIRE 2042)...',
    planSaveAction: 'Save Current Blueprint',
    planLoadAction: 'Load Plan',
    planDeleteAction: 'Delete',
    bookingTitle: 'Private Advisory Mandate Booking',
    bookingSubtitle: 'Complete your client profile to issue a formal mandate reference and instant Techcombank VietQR settlement code.',
    fieldFullName: 'Client Full Name',
    fieldEmail: 'Email for IPS Delivery',
    fieldAum: 'Estimated Investable AUM',
    fieldDate: 'Preferred Desk Session Date',
    confirmBookingBtn: 'Generate Mandate & VietQR',
    vietQrSectionTitle: 'Instant Techcombank VietQR (NAPAS 247)',
    vietQrScanHint: 'Scan directly via Techcombank, Vietcombank, MB Bank, or MoMo mobile apps.',
    copyAccountBtn: 'Copy Account',
    copyMemoBtn: 'Copy Memo',
    copiedLabel: 'Copied',
    bookingConfirmedTitle: 'Advisory Mandate Reserved',
    closeBtn: 'Close',
    footerTagline:
      'Institutional-grade quantitative wealth simulation & multi-asset portfolio terminal engineered by Truong Van Tinh · TVT Studio.',
    footerDisclaimer:
      'Notice: Monte Carlo paths and Efficient Frontier analytics are quantitative planning models and do not constitute guaranteed future investment returns.',
    footerRights: 'Zenith Wealth Terminal · TVT Studio 2026',
  },
};
