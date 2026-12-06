# 01 — Tổng Quan Dự Án / Project Overview: Zenith Wealth v5.0

> **Phân loại / Classification:** Swiss Private Banking 3D WebGL2 & Full-Stack Quantitative Wealth Platform
> **Repository:** `zenith-wealth-fintech` (`v5.0.0`) | **Kiến trúc sư / Architect:** Truong Van Tinh (`tinhkun102@gmail.com`)
> **Bản live / Live Portal:** `https://tvt987.github.io/zenith-wealth-fintech/`

---

## 1. Tóm Tắt Điều Hành (Executive Summary)

**Tiếng Việt:**
**Zenith Wealth v5.0** là nền tảng quản trị gia sản định lượng (Quantitative Private Banking) theo phong cách **Zurich Bahnhofstrasse & Saigon Private Desk**, kết hợp sân khấu **3D WebGL2 thời gian thực** với bộ động cơ toán tài chính **song song 1:1 (Dual-Parity)** giữa **TypeScript Edge (trình duyệt)** và **Python 3.12 FastAPI + NumPy (máy chủ)**. Hệ thống cho phép cố vấn gia sản và khách hàng HNW/UHNW mô phỏng đường biên hiệu quả Markowitz 40 danh mục bằng thuật toán **FISTA**, chạy **200 kịch bản Monte Carlo GBM** chiết khấu lạm phát, tái cân bằng danh mục **tổng bằng 0 tuyệt đối (`Sum Delta = 0 VND`)**, kiểm thử 4 cuộc khủng hoảng lịch sử, phòng vệ tỷ giá đa ngoại tệ (`VND / USD / EUR / SJC Gold`), thu hoạch lỗ thuế an toàn Wash-Sale, và hoạch định chuyển giao di sản gia tộc 25 năm.

**English:**
**Zenith Wealth v5.0** is an institutional **Zurich Bahnhofstrasse Private Banking & Quantitative Wealth Platform** uniting a real-time **WebGL2 3D Frontier Stage** with **dual-parity quantitative engines** running identically in **TypeScript (browser edge, < 5 ms)** and **Python 3.12 FastAPI + NumPy (authoritative REST API)**. Designed for HNW/UHNW families and private wealth desks, it integrates **FISTA constrained Markowitz optimization**, **200-path inflation-adjusted GBM Monte Carlo FIRE simulation**, **strictly cash-neutral zero-sum VND rebalancing**, **4-regime historical crisis replay**, **multi-currency FX forward hedging**, **30-day wash-sale-safe tax-loss harvesting**, **30-year retirement glidepath drawdown**, and **25-year generational Family Trust modeling**.

---

## 2. Bài Toán Thực Tế Trong Quản Trị Gia Sản (Real-World Domain Problem)

Khách hàng HNW/UHNW tại Việt Nam và các văn phòng gia tộc (Family Office) xuyên biên giới đối mặt với 6 nút thắt mang tính hệ thống mà bảng tính rời rạc không thể giải quyết an toàn:

1. **Thiếu tính tái lập định lượng (Non-Reproducible Projections):** Các công cụ mô phỏng phổ thông sinh số ngẫu nhiên không kiểm soát seed khiến biểu đồ P10/P50/P90 thay đổi mỗi lần tải lại trang, không đạt chuẩn kiểm toán khi trình hội đồng đầu tư hoặc in Bản Ủy Thác A4.
2. **Biến dạng trọng số Markowitz & bẫy tiền mặt (Simplex & Cash-Trap Distortion):** Bộ tối ưu Markowitz không ràng buộc thường tạo tỷ trọng âm (bán khống không hợp lệ với danh mục cá nhân) hoặc dồn tỷ trọng quá lớn vào quỹ tiền tệ biến động thấp (`MMF 5.1%`, `sigma = 1.1%`), làm sai lệch bản chất phân bổ đa tài sản.
3. **Sai số làm tròn khi ra phiếu lệnh tái cân bằng (Integer VND Rounding Leakage):** Với tổng tài sản (AUM) là số nguyên bất kỳ bằng VND, phép làm tròn độc lập từng lớp tài sản gây lệch tiền mặt (`Total Buy != Total Sell`), làm hỏng tính toàn vẹn kế toán của phiếu lệnh.
4. **Ma sát thuế Việt Nam & chi phí quỹ ngầm (Vietnam Statutory Tax & TER Drag):** Theo **Thông tư 111/2013/TT-BTC**, thuế chuyển nhượng chứng khoán `0.1%` trên tổng giá trị bán (ngay cả khi bán lỗ), thuế TNCN cổ tức `5.0%`, cộng với phí quản lý quỹ chủ động `1.65%` TER có thể bào mòn `20%–35%` giá trị tích lũy sau 20 năm.
5. **Rủi ro tỷ giá đa ngoại tệ & chuỗi lợi suất đầu kỳ hưu trí (FX Shock & Sequence-of-Returns Risk):** Danh mục HNW nắm giữ đồng thời `VND`, `USD (VOO/QQQ)`, `EUR (UCITS)` và `Vàng SJC/XAU` chịu đồng thời cú sốc tỷ giá và nguy cơ cạn kiệt tài sản nếu thị trường sụt giảm mạnh trong 5 năm đầu giai đoạn rút vốn FIRE.
6. **Hao hụt chuyển giao di sản đa thế hệ (Estate Liquidation Slippage):** Thanh lý tài sản trực tiếp phát sinh phí chuyển giao (`6.5%`), trượt giá bán tháo tài sản kém thanh khoản (`3.2%`), thuế cổ tức và phân mảnh quản trị so với mô hình **Family Holding / Trust**.

---

## 3. Mục Tiêu Hệ Thống & Kiến Trúc Giá Trị (System Goals)

| Trụ Cột / Pillar | Mục Tiêu Định Lượng / Quantitative Target | Cơ Chế Thực Thi / Implementation Mechanism |
| :--- | :--- | :--- |
| **Determinism & Parity** | 100% tái lập giữa TypeScript & Python | `SplitMix32` / `Mulberry32` + `tests/golden_vectors.json` + `?replay=` SHA-256 codec |
| **Simplex Mathematical Rigor** | `w_i >= 0`, `sum(w_i) = 1.0`, `w_cash <= 15%` | Duchi (2008) Euclidean projection + 3-stage FISTA + Armijo monotonic Max-Sharpe |
| **Zero-Sum Accounting** | `sum(delta_vnd) === 0`, `Buy === Sell` | Anchor-asset integer residual reconciliation down to `1 VND` |
| **Real-Time 3D UX** | `60 FPS` hardware GPU / zero-lag SwiftShader | `88x88` Markowitz monolith, `0 PointLights`, upfront PMREM IBL, `fenceSync` pacing |
| **Regulatory & Tax Accuracy** | Chuẩn Thông tư `111/2013/TT-BTC` & Wash-Sale 30 ngày | Dedicated Vietnam tax drag model + 4-stage TLH compliance filter (`0.18%` swap friction) |
| **Print & Settlement Ready** | Hồ sơ A4 & thanh toán EMVCo VietQR | Printable A4 Mandate (`PrintBlueprint`) + NAPAS 247 MBBank `CRC-16/CCITT-FALSE` QR |

---

## 4. Các Phân Khu & Năng Lực Chủ Lực (Flagship Capabilities)

### 4.1 Sân Khấu 3D Zurich Bahnhofstrasse (`WealthFrontier3DStage` & `zenithHeroScene.ts`)
- **Địa hình Markowitz 3D (`88x88` trên GPU / `56x56` trên SwiftShader):** Biểu diễn không gian `(Volatility sigma, Expected Return mu)` với đường đồng mức Sharpe chống răng cưa `fwidth`, hai chế độ ánh sáng **Zurich Daylight** (`#F6F4EE`) và **Obsidian Night** (`#080D0C`).
- **5 Khối Cầu Tài Sản Đa Diện (5 Faceted Asset-Class Orbs):** `VN30 Equities (VN30/VOO)`, `Global Tech ETF (QQQ/FPT)`, `Sovereign Bonds (VGB/TCBF)`, `Gold SJC (SJC/XAU)`, và `T-Bill Cash (T-BILL/MMF)` hỗ trợ click trực tiếp trên canvas để chọn/ghim tỷ trọng (`[PIN]`).
- **3 Chế Độ Trực Quan Hóa:** `Efficient Surface` (mặt biên Markowitz), `Monte Carlo Horizon` (200 đường GBM 20 năm với dải phân vị `P10 / P50 / P90`), và `Cutaway Drawdown` (mặt cắt địa chất sụt giảm & dải nhiệt ứng suất).

### 4.2 Hệ Sinh Thái 6 Studio Định Lượng Chuyên Sâu (`WorkbenchDeepSuite.tsx`)
1. **Studio 01 — Markowitz 40 Danh Mục & Tái Cân Bằng 0 VND (`frontierEngine.ts`, `portfolio.ts`):** Tính chính xác 40 điểm trên đường biên Pareto, áp dụng 1-click **Max Sharpe Tangency** và **Global Min Variance**, sinh phiếu lệnh `BUY / SELL / HOLD` tự động với chênh lệch tiền mặt đúng bằng `0 VND`.
2. **Studio 02 — Mô Phỏng FIRE 200 Kịch Bản GBM (`wealthEngine.ts`):** Phân tích sức mua thực (chiết khấu lạm phát) và danh nghĩa trong `1–45` năm, xác suất thành công FIRE, năm đạt ngưỡng FIRE phân số (`fireYearP50 / P10 / P90`), và thu nhập thụ động an toàn theo tỷ lệ rút vốn `SWR`.
3. **Studio 03 — Kiểm Định Khủng Hoảng 4 Thời Kỳ & Thuế Việt Nam (`stressTestEngine.ts`, `taxGoalsEngine.ts`):** Tái hiện 36 tháng sụt giảm và phục hồi cho **2008 GFC**, **2020 COVID Shock**, **2022 VN-Index Bear (-33%)**, và **+400bps Rate Spike** kèm điểm **Cash Buffer Resilience (`0–100`)**; song hành bộ đo bào mòn thuế `0.1% / 5.0%` và thác mục tiêu đời người (Bất động sản, Du học quốc tế, Hưu trí FIRE).
4. **Studio 04 — Phòng Vệ Tỷ Giá, Thu Hoạch Lỗ Thuế & Glidepath 30 Năm (`taxFxEngine.ts`):** Ma trận hiệp phương sai FX 4 rổ tiền tệ (`VND / USD / EUR / XAU_SJC`), chi phí carry hợp đồng kỳ hạn (`135 bps`), bộ lọc TLH chặn Wash-Sale 30 ngày (`VOO -> IVV`, `QQQ -> QQQM`, `VGK -> IEUR`), và mô phỏng 30 năm rút vốn hưu trí (`Rising Equity Tent 40%->70%`, `Descending 65%->30%`, `Static 60/40`) đo riêng xác suất sống sót nhóm 25% chuỗi đầu kỳ xấu nhất.
5. **Studio 05 — Chuyển Giao Di Sản 25 Năm & Quỹ Tín Thác Gia Tộc (`estateTransferEngine.ts`):** Phân bổ chính xác `2–4` người thừa kế + `0–20%` Quỹ Thiện Nguyện (`sum = 100%`), so sánh Thanh Lý Trực Tiếp với Family Holding/Trust, tính **Liquidity Coverage Ratio** (`SOVEREIGN / ADEQUATE / TIGHT / ILLIQUID_RISK`), xuất hồ sơ `.md` UTF-8 BOM 1-click.
6. **Studio 06 — Cố Vấn Gia Sản, Ủy Thác A4 & VietQR (`PrintBlueprint.tsx`, `vietqr.ts`):** Xem trước và in hồ sơ Ủy Thác A4 chuẩn ngân hàng Thụy Sĩ cùng thanh toán EMVCo NAPAS 247 MBBank (`BIN 970422`).

---

## 5. Các Nhân Vật Living World 3D & Kịch Bản Điều Phối (Living Advisory Actors)

Để biến bàn định lượng thành một **phòng tư vấn sống động tại Zurich Bahnhofstrasse**, module `src/stage3d/livingWealthActors.ts` phối hợp cùng máy trạng thái thuần túy `src/engines/wealthActivityDirector.ts` vận hành 2 nhân vật 3D có khớp cử động đầy đủ (thở tự nhiên, chớp mắt theo chu kỳ, xoay đầu/thân/cánh tay/cẳng tay mượt bằng nội suy mũ):

- **Chief Private Wealth Strategist (Chiến Lược Gia Gia Sản Trưởng — Khán đài phải):** Trang phục vest xanh navy đặt may (`#132440`), cà vạt và khăn túi lụa champagne-gold, tay phải cầm bút máy đồng thau, đứng cạnh **Bàn Chiến Lược Đá Obsidian & Đồng Thau** tích hợp màn hình telemetry `320x200` cập nhật động đường cong Frontier + chỉ số `SR / MU / SIG`, cặp hồ sơ **Mandate Folio** có con dấu vàng/ngọc lục bảo và bộ phát tín hiệu holographic.
- **Family Office Client Advisor (Cố Vấn Khách Hàng Family Office — Cánh trái):** Trang phục blazer xanh lục bảo Thụy Sĩ (`#134234`), mặt dây chuyền vàng, cầm **Máy Tính Bảng Phân Bổ (`256x180`)** hiển thị biểu đồ donut tỷ trọng + 4 thanh tài sản (`EQ / BD / AU / TC`) cùng nón tín hiệu uplink kết nối trực tiếp vào con trỏ danh mục trên mặt biên 3D.
- **Hiệu Ứng Dòng Vốn & Bảo Vệ Rủi Ro Không Cấp Phát Động (Zero-Alloc):** 8 cung năng lượng Quadratic-Bezier kết nối các lớp tài sản, bàn chiến lược và máy tính bảng; `24` hạt xung dòng vốn (`InstancedMesh`), vòng hào quang Sharpe kép + `12` hạt Alpha Crown bay lên, sóng xung kích biến động VaR màu hổ phách và **Lá Chắn Phòng Vệ Geodesic (Defensive Risk-Shield Halo)**.

---

## 6. Giá Trị Kinh Doanh & Hiệu Quả Kỹ Thuật (Business & Engineering ROI)

| Đối Tượng / Stakeholder | Giá Trị Thực Tiễn / Measurable ROI |
| :--- | :--- |
| **Private Banker / Family Office** | Rút ngắn thời gian chuẩn bị buổi trình bày IPS từ nhiều giờ xử lý Excel xuống dưới **2 phút**, với bằng chứng tái lập `?replay=` SHA-256 và bản in Ủy Thác A4 tức thì. |
| **Khách Hàng HNW / UHNW** | Định lượng minh bạch khoản tiết kiệm từ tối ưu thuế ETF Việt Nam (`1.65% -> 0.30%` TER), thu hoạch lỗ thuế ròng (sau `18 bps` ma sát), và mức bảo toàn sức mua thực qua cấu trúc Family Trust 25 năm. |
| **Đội Ngũ Kỹ Thuật & Doanh Nghiệp** | Một nguồn chân lý toán học duy nhất (TS Edge + Python FastAPI + `golden_vectors.json`), sẵn sàng triển khai Docker Compose (`web + api + postgres + redis`) với tiêu chuẩn bảo mật CSP và 138+ bài test tự động. |
