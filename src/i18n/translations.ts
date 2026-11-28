import type { Locale } from '../types/wealth';

export interface CopyDictionary {
  brandSubtitle: string;
  navFire: string;
  navPortfolio: string;
  navStress: string;
  navTaxGoals: string;
  navFxLab: string;
  navEstate: string;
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
  frontierOptimizeBtn: string;
  frontierMinVarBtn: string;
  frontierOptimalBadge: string;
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
  stressTag: string;
  stressTitle: string;
  stressDesc: string;
  stressResilienceLabel: string;
  stressRunwayLabel: string;
  stressDrawdownLabel: string;
  stressRecoveryLabel: string;
  stressProtectedLabel: string;
  stressApplyHedgeBtn: string;
  stressApplyMaxSharpeBtn: string;
  stressChartTitle: string;
  stressChartSubtitle: string;
  stressAttributionTitle: string;
  taxGoalsTag: string;
  taxGoalsTitle: string;
  taxGoalsDesc: string;
  taxPanelTitle: string;
  taxPanelSubtitle: string;
  taxHorizonLabel: string;
  taxTurnoverLabel: string;
  taxFundTerLabel: string;
  taxTransferLabel: string;
  taxDividendLabel: string;
  taxAlphaSavedLabel: string;
  taxTotalDragLabel: string;
  taxAnnualBpsLabel: string;
  goalsPanelTitle: string;
  goalsPanelSubtitle: string;
  goalsSyncFireBtn: string;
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
    brandSubtitle: 'ZÜRICH · SAIGON · PRIVATE DESK',
    navFire: 'FIRE',
    navPortfolio: 'Markowitz',
    navStress: 'Khủng Hoảng',
    navTaxGoals: 'Thuế VN',
    navFxLab: 'FX & TLH',
    navEstate: 'Di Sản Trust',
    navAdvisory: 'Cố Vấn',
    navPlans: 'Hồ Sơ',
    printBlueprint: 'Mandate A4',
    heroEyebrow: 'ZENITH WEALTH v5.0 · SWISS PRIVATE BANKING 3D PBR & FASTAPI QUANT',
    heroTitle: 'Kiến Tạo & Kế Thừa Gia Sản Với ',
    heroTitleAccent: 'Chuẩn Mực Thụy Sĩ',
    heroLead:
      'Nền tảng Private Banking định lượng Full-Stack: 200 kịch bản Monte Carlo FIRE, Đường Biên Markowitz 40 danh mục, Tái Hiện Khủng Hoảng 4 chế độ, Phòng Ngừa FX & Tax-Loss Harvesting, và Chuyển Giao Di Sản & Quỹ Tín Thác Gia Tộc 25 năm.',
    ctaLaunchFire: 'Chạy Mô Phỏng FIRE',
    ctaOptimize: 'Studio Markowitz 40 Điểm',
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
    savePlanBtn: 'Lưu Hồ Sơ',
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
    portfolioTag: 'STUDIO ĐƯỜNG BIÊN HIỆU QUẢ MARKOWITZ · 40 DANH MỤC TỐI ƯU',
    portfolioTitle: 'Tối Ưu Hóa Danh Mục & Tái Cân Bằng Tự Động',
    portfolioDesc:
      'Phân bổ linh hoạt 5 lớp tài sản tự động chuẩn hóa về đúng 100%, đối chiếu trực tiếp với 40 danh mục Đường Biên Hiệu Quả Markowitz, điểm Max Sharpe Tangency, Min Variance và phiếu lệnh BUY/SELL cân bằng tuyệt đối.',
    presetsLabel: 'Danh Mục Mẫu Định Chế',
    allocationSlidersTitle: 'Tỷ Trọng Mục Tiêu (Tự Động Chuẩn Hóa 100%)',
    totalAllocationLabel: 'Tổng Tỷ Trọng',
    applyToFireBtn: 'Đưa Tham Số Này Lên Mô Phỏng FIRE',
    frontierTitle: 'Interactive Markowitz Efficient Frontier Studio (40 Danh Mục)',
    frontierSubtitle:
      'Di chuột hoặc nhấp bất kỳ điểm nào trong 40 danh mục biên hiệu quả để nạp ngay tỷ trọng tối ưu vào thanh trượt.',
    frontierXAxis: 'Độ Biến Động Hàng Năm σ (%)',
    frontierYAxis: 'Lợi Nhuận Kỳ Vọng μ (%)',
    frontierCurrentPortfolio: 'Danh Mục Hiện Tại',
    frontierMaxSharpe: 'Max Sharpe Tangency',
    frontierMinVol: 'Min Variance (GMV)',
    frontierCurveLabel: '40 Danh Mục Biên Markowitz',
    frontierOptimizeBtn: 'Tối Ưu Max Sharpe',
    frontierMinVarBtn: 'Min Variance',
    frontierOptimalBadge: 'ĐANG Ở ĐIỂM MAX SHARPE',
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
    stressTag: 'BỘ MÁY TÁI HIỆN KHỦNG HOẢNG LỊCH SỬ · 4 CHẾ ĐỘ VĨ MÔ',
    stressTitle: 'Kiểm Định Sức Chịu Đựng Khủng Hoảng & Đệm Thanh Khoản',
    stressDesc:
      'Mô phỏng chính xác mức sụt giảm tối đa (Drawdown), số tháng phục hồi và điểm Sức Bền Đệm Tiền Mặt của danh mục hiện tại qua 4 cuộc khủng hoảng khắc nghiệt nhất lịch sử.',
    stressResilienceLabel: 'Điểm Sức Bền Đệm Thanh Khoản',
    stressRunwayLabel: 'Đệm Chi Tiêu Không Bán Tháo',
    stressDrawdownLabel: 'Sụt Giảm Đỉnh-Đáy (Max DD)',
    stressRecoveryLabel: 'Thời Gian Phục Hồi Ước Tính',
    stressProtectedLabel: 'Giảm Thiệt Hại vs 100% Cổ Phiếu',
    stressApplyHedgeBtn: 'Phòng Thủ +10% Vàng & Tiền Mặt',
    stressApplyMaxSharpeBtn: 'Áp Dụng Danh Mục Max Sharpe',
    stressChartTitle: 'Đường Cong Tái Hiện Khủng Hoảng & Phục Hồi 36 Tháng (Chỉ Số = 100)',
    stressChartSubtitle: 'So sánh Danh mục của bạn, 100% Cổ phiếu (VN30/S&P) và Danh mục Max Sharpe Tangency.',
    stressAttributionTitle: 'Phân Rã Tác Động Từng Lớp Tài Sản Trong Khủng Hoảng',
    taxGoalsTag: 'TỐI ƯU THUẾ & PHÍ VIỆT NAM · HOẠCH ĐỊNH ĐA MỤC TIÊU CUỘC ĐỜI',
    taxGoalsTitle: 'Mô Hình Bào Mòn Thuế/Phí Việt Nam & Thác Vốn Đa Mục Tiêu',
    taxGoalsDesc:
      'Đo lường tác động lãi kép của thuế chuyển nhượng chứng khoán 0.1%, thuế cổ tức 5% và phí TER quỹ qua 10–30 năm, đồng thời kiểm chứng khả năng tài trợ đồng thời Hưu trí FIRE, Du học quốc tế và Bất động sản.',
    taxPanelTitle: 'Tối Ưu Hóa Thuế & Phí Quỹ Việt Nam (10 – 30 Năm)',
    taxPanelSubtitle:
      'Theo Thông tư 111/2013/TT-BTC: 0.1% thuế bán chứng khoán + 5% thuế TNCN cổ tức/trái tức + phí quản lý TER.',
    taxHorizonLabel: 'Chu Kỳ Tính Thuế & Phí',
    taxTurnoverLabel: 'Tỷ Lệ Xoay Vòng Danh Mục / Năm',
    taxFundTerLabel: 'Phí Quản Lý Quỹ Hiện Tại (TER)',
    taxTransferLabel: 'Thuế Chuyển Nhượng (0.1% Bán)',
    taxDividendLabel: 'Thuế Cổ Tức & Trái Tức (5%)',
    taxAlphaSavedLabel: 'Giá Trị Tiết Kiệm Với Cấu Trúc Zenith ETF',
    taxTotalDragLabel: 'Tổng Tổn Thất Bào Mòn (Phí + Lãi Kép Mất)',
    taxAnnualBpsLabel: 'Bào Mòn Hiệu Dụng / Năm',
    goalsPanelTitle: 'Hoạch Định Đa Mục Tiêu Gia Sản (Thác Dòng Tiền Thực)',
    goalsPanelSubtitle:
      'Kiểm chứng khả năng đáp ứng tuần tự Bất động sản, Du học quốc tế và Hưu trí FIRE trên đường trung vị P50 thực.',
    goalsSyncFireBtn: 'Đồng Bộ Mục Tiêu Hưu Trí Từ FIRE',
    advisoryTag: 'ỦY THÁC CỐ VẤN PRIVATE BANKING · SAIGON & SINGAPORE DESK',
    advisoryTitle: 'Gói Ủy Thác Private Advisory VIP PRO',
    advisoryDesc:
      'Lựa chọn gói đồng hành định lượng phù hợp quy mô gia sản. Quyết toán đặt lịch trực tiếp qua chuẩn NAPAS 247 MBBank VietQR (BIN 970422) kèm biên nhận điện tử và Private Wealth Mandate PDF A4.',
    bookMandateBtn: 'Đăng Ký Onboarding & MBBank VietQR',
    plansDrawerTitle: 'Hồ Sơ Gia Sản Khách Hàng (LocalStorage)',
    plansDrawerSubtitle:
      'Lưu trữ vĩnh viễn nhiều hồ sơ khách hàng gồm FIRE, tỷ trọng danh mục, cấu hình thuế và mục tiêu cuộc đời.',
    planNamePlaceholder: 'Tên hồ sơ khách hàng (VD: Gia Đình Minh Quân 2046)...',
    planSaveAction: 'Lưu Hồ Sơ Hiện Tại',
    planLoadAction: 'Nạp Hồ Sơ',
    planDeleteAction: 'Xóa',
    bookingTitle: 'Đăng Ký Onboarding Private Advisory VIP PRO',
    bookingSubtitle:
      'Hoàn tất thông tin khách hàng để khởi tạo mã ủy thác chính thức và mã MBBank VietQR thanh toán tức thì.',
    fieldFullName: 'Họ và Tên Khách Hàng',
    fieldEmail: 'Email Nhận Bản Mandate PDF A4',
    fieldAum: 'Quy Mô Tài Sản Dự Kiến (AUM)',
    fieldDate: 'Ngày Ưu Tiên Phiên Tham Vấn',
    confirmBookingBtn: 'Khởi Tạo Mã Ủy Thác & MBBank VietQR',
    vietQrSectionTitle: 'Thanh Toán Nhanh MBBank VietQR (NAPAS 247)',
    vietQrScanHint: 'Quét trực tiếp bằng ứng dụng MBBank, Vietcombank, Techcombank hoặc MoMo.',
    copyAccountBtn: 'Sao Chép STK',
    copyMemoBtn: 'Sao Chép Nội Dung',
    copiedLabel: 'Đã sao chép',
    bookingConfirmedTitle: 'Đã Khởi Tạo Mã Ủy Thác VIP PRO Thành Công',
    closeBtn: 'Đóng',
    footerTagline:
      'Nền tảng Swiss Private Banking 3D PBR & Quản trị Gia sản Định lượng Full-Stack v5.0 bởi Trương Văn Tình · TVT Studio.',
    footerDisclaimer:
      'Lưu ý: Các mô hình Monte Carlo, Đường Biên Markowitz, Stress-Test khủng hoảng, Phòng ngừa FX, Thu hoạch lỗ thuế, Glidepath 30 năm và Chuyển giao Di sản Family Trust phục vụ mục đích hoạch định định lượng, không cấu thành cam kết lợi nhuận tuyệt đối.',
    footerRights: 'Zenith Wealth v5.0 Private · TVT Studio 2026',
  },
  en: {
    brandSubtitle: 'ZÜRICH · SAIGON · PRIVATE DESK',
    navFire: 'FIRE',
    navPortfolio: 'Markowitz',
    navStress: 'Crisis',
    navTaxGoals: 'VN Tax',
    navFxLab: 'FX & TLH',
    navEstate: 'Estate Trust',
    navAdvisory: 'Advisory',
    navPlans: 'Profiles',
    printBlueprint: 'Mandate A4',
    heroEyebrow: 'ZENITH WEALTH v5.0 · SWISS PRIVATE BANKING 3D PBR & FASTAPI QUANT',
    heroTitle: 'Architect & Preserve Generational Wealth With ',
    heroTitleAccent: 'Swiss Precision',
    heroLead:
      'Full-Stack Quantitative Private Banking monorepo: 200-path Monte Carlo FIRE, 40-portfolio Markowitz Frontier, 4-regime Crisis Replay, Multi-Currency FX & Tax-Loss Harvesting, and 25-Year Generational Estate Transfer & Family Trust Simulator.',
    ctaLaunchFire: 'Launch FIRE Simulator',
    ctaOptimize: '40-Point Markowitz Studio',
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
    savePlanBtn: 'Save Profile',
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
    portfolioTag: 'INTERACTIVE MARKOWITZ EFFICIENT FRONTIER STUDIO · 40 OPTIMAL PORTFOLIOS',
    portfolioTitle: 'Portfolio Optimizer & Auto-Rebalancer',
    portfolioDesc:
      'Balance 5 institutional asset classes auto-normalized to 100%, inspect 40 Markowitz Efficient Frontier portfolios with 1-click Max Sharpe optimization, and generate cash-neutral BUY/SELL rebalance tickets.',
    presetsLabel: 'Institutional Model Presets',
    allocationSlidersTitle: 'Target Weights (Auto-Normalized to 100%)',
    totalAllocationLabel: 'Total Weight',
    applyToFireBtn: 'Sync Return & σ to FIRE Simulator',
    frontierTitle: 'Interactive Markowitz Efficient Frontier Studio (40 Portfolios)',
    frontierSubtitle:
      'Hover or click any of the 40 Markowitz frontier nodes to inspect weights or immediately adopt optimal allocations.',
    frontierXAxis: 'Annual Volatility σ (%)',
    frontierYAxis: 'Expected Annual Return μ (%)',
    frontierCurrentPortfolio: 'Your Current Portfolio',
    frontierMaxSharpe: 'Max Sharpe Tangency',
    frontierMinVol: 'Min Variance (GMV)',
    frontierCurveLabel: '40 Markowitz Frontier Portfolios',
    frontierOptimizeBtn: 'Optimize to Max Sharpe',
    frontierMinVarBtn: 'Min Variance',
    frontierOptimalBadge: 'AT MAX SHARPE OPTIMUM',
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
    stressTag: 'HISTORICAL CRISIS STRESS-TEST REPLAY ENGINE · 4 MACRO REGIMES',
    stressTitle: 'Historical Crisis Stress-Test & Cash Buffer Resilience',
    stressDesc:
      'Replay exact portfolio peak-to-trough drawdowns, recovery months, and defensive liquidity runway across 4 severe historical market regimes.',
    stressResilienceLabel: 'Cash Buffer Resilience Score',
    stressRunwayLabel: 'Forced-Sell Liquidity Runway',
    stressDrawdownLabel: 'Peak-to-Trough Drawdown',
    stressRecoveryLabel: 'Est. Recovery Duration',
    stressProtectedLabel: 'Cushion vs 100% Equities',
    stressApplyHedgeBtn: 'Hedge +10% Gold & Cash',
    stressApplyMaxSharpeBtn: 'Apply Max Sharpe Mix',
    stressChartTitle: '36-Month Crisis Drawdown & Recovery Replay (Indexed = 100)',
    stressChartSubtitle: 'Comparing Your Portfolio, 100% Equity Benchmark (VN30/S&P), and Max Sharpe Tangency.',
    stressAttributionTitle: 'Per-Asset Crisis Shock Contribution Breakdown',
    taxGoalsTag: 'VIETNAM TAX & FEE DRAG OPTIMIZER · MULTI-MILESTONE LIFE GOALS',
    taxGoalsTitle: 'Vietnam Tax/Fee Compounding Drag & Life Goals Waterfall',
    taxGoalsDesc:
      'Quantify 10–30 year compounding leakage from Vietnam 0.1% securities transfer tax, 5% dividend withholding PIT, and fund TER, alongside multi-milestone funding for Retirement, Overseas Tuition, and Real Estate.',
    taxPanelTitle: 'Vietnam Tax & Fund Fee Drag Optimizer (10 – 30 Years)',
    taxPanelSubtitle:
      'Statutory Circular 111/2013/TT-BTC: 0.1% sell transfer tax + 5% dividend/coupon PIT + annual fund TER.',
    taxHorizonLabel: 'Compounding Horizon',
    taxTurnoverLabel: 'Annual Sell Turnover',
    taxFundTerLabel: 'Current Fund TER',
    taxTransferLabel: 'Securities Transfer Tax (0.1%)',
    taxDividendLabel: 'Dividend Withholding Tax (5%)',
    taxAlphaSavedLabel: 'Wealth Preserved via Zenith ETF Structure',
    taxTotalDragLabel: 'Total Wealth Drag (Direct + Lost Growth)',
    taxAnnualBpsLabel: 'Effective Annual Drag',
    goalsPanelTitle: 'Multi-Milestone Life Goals (Real Waterfall Engine)',
    goalsPanelSubtitle:
      'Sequential funding verification for Real Estate, Overseas Tuition, and Early Retirement against P50 real wealth.',
    goalsSyncFireBtn: 'Sync Retirement From FIRE',
    advisoryTag: 'PRIVATE BANKING ADVISORY · SAIGON & SINGAPORE DESK',
    advisoryTitle: 'VIP PRO Private Advisory Mandates',
    advisoryDesc:
      'Engage our quantitative wealth desk for institutional optimization, historical crisis structuring, and multi-goal tax planning with instant MBBank VietQR (BIN 970422) onboarding.',
    bookMandateBtn: 'Onboard via MBBank VietQR',
    plansDrawerTitle: 'Client Wealth Profiles (LocalStorage)',
    plansDrawerSubtitle:
      'Persist complete private client profiles including FIRE inputs, asset weights, Vietnam tax settings, and multi-milestone goals.',
    planNamePlaceholder: 'Client profile name (e.g., Nguyen Family 2046)...',
    planSaveAction: 'Save Current Profile',
    planLoadAction: 'Load Profile',
    planDeleteAction: 'Delete',
    bookingTitle: 'VIP PRO Private Advisory Onboarding',
    bookingSubtitle:
      'Complete your client mandate profile to issue an official reference code and live MBBank VietQR settlement code.',
    fieldFullName: 'Client Full Name',
    fieldEmail: 'Email for A4 Private Mandate PDF',
    fieldAum: 'Estimated Investable AUM',
    fieldDate: 'Preferred Desk Session Date',
    confirmBookingBtn: 'Generate Mandate & MBBank VietQR',
    vietQrSectionTitle: 'Live MBBank VietQR Settlement (NAPAS 247)',
    vietQrScanHint: 'Scan directly via MBBank, Vietcombank, Techcombank, or MoMo mobile apps.',
    copyAccountBtn: 'Copy Account',
    copyMemoBtn: 'Copy Memo',
    copiedLabel: 'Copied',
    bookingConfirmedTitle: 'VIP PRO Advisory Mandate Reserved',
    closeBtn: 'Close',
    footerTagline:
      'Flagship v5.0 Swiss Private Banking 3D PBR & Quantitative Estate Platform engineered by Truong Van Tinh · TVT Studio.',
    footerDisclaimer:
      'Notice: Monte Carlo paths, Markowitz Frontier analytics, historical crisis replays, FX hedging, tax-loss harvesting, 30-year glidepath, and generational family trust models are quantitative planning instruments and do not constitute guaranteed future returns.',
    footerRights: 'Zenith Wealth v5.0 Private · TVT Studio 2026',
  },
};
