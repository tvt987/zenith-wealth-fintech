# 02 — Hướng Dẫn Sử Dụng / User Guide: Zenith Wealth v5.0

> **Phạm vi / Scope:** Hướng dẫn thao tác chi tiết từng bước từ Thanh điều hướng, Sân khấu 3D Markowitz, 4 pha điều phối Living Advisory, Bộ điều khiển FISTA & `?replay=`, tới 6 Studio Định Lượng và Bản In Ủy Thác A4.

---

## 1. Thanh Điều Hướng Chính (Masthead Controls — `Header.tsx`)

Thanh tiêu đề cố định (`52px`) ở trên cùng cung cấp đầy đủ công cụ toàn cục mà không che khuất sân khấu 3D:

1. **Chuyển phân khu nhanh (Desktop Section Rail):** Nhấp `3D Zurich`, `Markowitz`, `FIRE`, `Stress`, `Estate`, hoặc `Advisory` để tự động nạp và cuộn chính xác tới phân khu định lượng tương ứng.
2. **Đơn vị tiền tệ (`VND` / `USD`):** Chuyển đổi tức thì toàn bộ biểu đồ, thẻ KPI, phiếu lệnh tái cân bằng và bản in A4 giữa **VND** và **USD** (quy đổi chuẩn `25,400 VND / USD`).
3. **Ngôn ngữ song ngữ (`VI` / `EN`):** Chuyển toàn bộ giao diện, nhãn 3D, kịch bản Living Advisory và hồ sơ xuất bản giữa Tiếng Việt và Tiếng Anh (phím tắt nhanh: `L`).
4. **Tài Liệu Dự Án (`Docs & Tech` / `Tài Liệu`):** Mở bảng đọc tài liệu kỹ thuật tương tác 4 phần ngay trong ứng dụng. Khi mở, WebGL nền tự động tạm dừng (`0% GPU`) để đọc mượt mà.
5. **Hồ Sơ Khách Hàng (`Profiles` / `Hồ Sơ`):** Mở ngăn kéo `SavedPlansDrawer` lưu trữ nhiều phương án khách hàng vào trình duyệt (`localStorage`), cho phép lưu mới, nạp lại đầy đủ danh mục/thuế/mục tiêu hoặc xóa hồ sơ.
6. **Ủy Thác A4 (`Mandate A4` / `Ủy Thác A4`):** Mở cửa sổ xem trước hồ sơ định lượng 6 mục chuẩn khổ giấy A4 (`BlueprintPrintModal`) kèm nút in trực tiếp ra PDF/giấy.
7. **Bảng Phím Tắt (`?`):** Mở hộp thoại hướng dẫn phím tắt nhanh của bàn điều khiển Zurich Desk.

---

## 2. Điều Khiển Sân Khấu 3D Zurich Bahnhofstrasse (`WealthFrontier3DStage.tsx`)

Sân khấu 3D chiếm hơn 70% chiều rộng khung hình Desktop (`600px` chiều cao canvas) với thanh công cụ phía trên và cụm điều khiển camera góc dưới trái:

### 2.1 Ba Chế Độ Hiển Thị 3D (3D Stage Modes)
- **`Efficient Surface` (Mặt Biên Hiệu Quả):** Hiển thị khối địa hình Markowitz `88x88` màu đá travertine -> xanh lục bảo -> đỉnh vàng champagne kèm đường đồng mức Sharpe, 5 khối cầu tài sản, điểm **FISTA Tangency** và con trỏ danh mục hiện tại.
- **`Monte Carlo Horizon` (Chân Trời GBM):** Chuyển góc nhìn sang dải lụa 200 kịch bản GBM kéo dài 20 năm với 3 nhãn phân vị cuối kỳ `20Y P90` (xanh ngọc), `20Y P50` (vàng champagne) và `20Y P10` (đồng hổ phách).
- **`Cutaway Drawdown` (Mặt Cắt Sụt Giảm):** Kích hoạt mặt cắt địa chất theo trục `Z`, để lộ các tầng iso-variance bên trong (`CutawayStrataGLSL`) và vùng nhiệt sụt giảm khi kết hợp với kịch bản `2022 Rate-Shock`.

### 2.2 Ánh Sáng IBL, Tạm Dừng & Telemetry
- **`Zurich Daylight` / `Obsidian Night`:** Chuyển tức thì giữa phòng trưng bày ban ngày Alabaster (`AtelierSoftboxPMREM`) và hầm vàng ban đêm (`ObsidianLabPMREM`) mà không cần nướng lại môi trường IBL.
- **`Pause` / `Play` (hoặc phím `Space`):** Tạm dừng hoặc tiếp tục vòng lặp hoạt ảnh 3D.
- **Nhãn FPS Telemetry (`FPS · ms | SW/GPU`):** Báo cáo tốc độ khung hình thực tế đã loại bỏ 5 khung hình làm nóng đầu tiên (`skipFirstN: 5`) và tầng phần cứng (`GPU` hoặc `SW` SwiftShader).

### 2.3 Thao Tác Chuột & Camera Trên Canvas 3D
- **Xoay quỹ đạo (Orbit):** Giữ chuột trái và kéo trên canvas 3D.
- **Thu phóng an toàn (Safe Zoom):** Giữ `Ctrl`, `Cmd` hoặc `Alt` rồi lăn chuột, hoặc bấm nút `+` / `-` ở góc dưới bên trái. Lăn chuột thường **không bao giờ bị khóa** để người dùng cuộn trang tự nhiên.
- **Đặt lại góc nhìn (`Reset` / `Góc Chuẩn` hoặc phím `R`):** Đưa camera về góc nhìn toàn cảnh chuẩn Zurich Gallery.
- **Tương tác Raycast trực tiếp:**
  - **Nhấp vào 1 trong 5 Khối Cầu Tài Sản 3D** (hoặc thẻ tài sản ở thanh đáy): Chọn lớp tài sản đó; nhấp trực tiếp trên khối cầu 3D sẽ bật/tắt trạng thái ghim tỷ trọng (`[PIN]` / `[GHIM]`).
  - **Nhấp trực tiếp lên bề mặt địa hình Markowitz 3D:** Hệ thống chuyển tọa độ thế giới `(X, Z)` về lợi suất mục tiêu `mu`, tự động chạy bộ giải **FISTA Constrained Simplex** (`solveFistaConstrainedSimplex`) và cập nhật toàn bộ 5 tỷ trọng ngay lập tức trong khi vẫn tôn trọng tài sản đang ghim và trần tiền mặt `w_cash <= maxCashCapPct`.

---

## 3. Điều Phối Living Advisory — 4 Pha Hoạt Động 3D (`wealthActivityDirector.ts`)

Ngay dưới khung canvas 3D là thanh **`LIVING ADVISORY` / `TƯ VẤN TRỰC QUAN`** điều phối đồng bộ hai nhân vật 3D (**Chief Private Wealth Strategist** ở bàn chiến lược bên phải và **Family Office Client Advisor** cầm máy tính bảng ở cánh trái). Mặc định hệ thống tự động luân chuyển mỗi **`9.5 giây`** qua 4 pha; bạn có thể bấm trực tiếp từng pha để khóa kịch bản hoặc bấm nút **`Auto` / `Tự Động`** để bật/tắt vòng lặp:

| Pha / Phase | Mã / Code | Hành Động Của 2 Nhân Vật 3D | Hiệu Ứng Dữ Liệu 3D Trực Quan |
| :--- | :---: | :--- | :--- |
| **Client Brief** (Tư Vấn Danh Mục) | `01` | **Chief Strategist** thực hiện cử chỉ giới thiệu bình tĩnh hướng về đường biên Markowitz; **Family Office Advisor** rà soát bảng phân bổ nền trên tablet. | Dòng vốn nền ổn định (`0.42x`), màn hình bàn chiến lược hiển thị đường cong Frontier + KPI `SR / MU / SIG`. |
| **Rebalance** (Tái Cân Bằng Vốn) | `02` | **Chief Strategist** vung tay điều phối luồng phân bổ giữa các trụ tài sản; **Advisor** nâng tablet truyền tín hiệu uplink cường độ cao (`0.96`). | 8 cung năng lượng vàng/ngọc lục bảo và `24` hạt xung dòng vốn tăng tốc mạnh (`1.48x`) luân chuyển giữa 5 lớp tài sản; kích hoạt tự động khi bấm `Generate Rebalance Orders`. |
| **Stress Test** (Kiểm Thử Rủi Ro VaR) | `03` | **Chief Strategist** nghiêng người về phía trước ở tư thế phòng thủ đọc cảnh báo VaR trên màn hình; **Advisor** chuyển sang tư thế cảnh giác cao độ (`alert`). | Sóng xung kích biến động VaR 99% màu hổ phách quét ngang mặt biên; **Lá Chắn Phòng Vệ Geodesic (Defensive Risk-Shield Halo)** bật sáng bảo vệ vùng lõi danh mục. |
| **Alpha Lock** (Chốt Phân Bổ Tối Ưu) | `04` | **Chief Strategist** cúi xuống dùng bút đồng thau ký xác nhận lên **Mandate Folio** (con dấu đổi sang ngọc lục bảo `#34D399`) rồi nâng tay phê duyệt; **Advisor** gật đầu xác nhận. | Vòng hào quang Sharpe kép quanh đỉnh **FISTA Tangency** bùng sáng cùng `12` hạt **Alpha Crown** bay lên, hoàn tất ký duyệt ủy thác. |

---

## 4. Bảng Điều Khiển FISTA Frontier & Bằng Chứng `?replay=` (Right Drawer)

Cột điều khiển `372px` bên phải cho phép tinh chỉnh định lượng tức thì với độ trễ phản hồi `0 ms`:

1. **4 Thẻ KPI Trực Tiếp:** Theo dõi `RETURN mu / VOL sigma`, `SHARPE / FISTA MAX`, `20Y GBM MEDIAN (P50)` (sức mua thực), và `REAL FIRE CORPUS` (ngưỡng tự do tài chính đã nhân lạm phát).
2. **4 Chế Độ Vĩ Mô & Khẩu Vị (`MANDATE & SHOCK PRESETS`):**
   - `Conservative` (Bảo Toàn Vốn): 18% Equity / 7% Tech / 44% Bonds / 18% Gold / 13% Cash.
   - `Balanced` (Cân Bằng): 35% Equity / 20% Tech / 25% Bonds / 12% Gold / 8% Cash.
   - `Growth` (Tăng Trưởng): 38% Equity / 36% Tech / 11% Bonds / 10% Gold / 5% Cash.
   - `2022 Rate-Shock` (Sốc Lãi 2022): 24% Equity / 12% Tech / 22% Bonds / 28% Gold / 14% Cash — lập tức làm biến dạng địa hình 3D sang chế độ sốc lãi suất (`Rf = 6.0%`), hạ thấp vùng trái phiếu kỳ hạn dài và cổ phiếu tăng trưởng cao.
3. **3 Thanh Trượt FISTA Chính Xác:**
   - **`FISTA Risk Tolerance (0%–100%)`:** Giải bài toán quy hoạch bậc hai lồi trên simplex tại mức lợi suất mục tiêu từ `5.4%` đến `15.2%`.
   - **`IPS Max Cash Cap (2%–15%)`:** Khóa trần dự phòng tiền mặt (`w_cash <= maxCashCapPct`) theo chính sách đầu tư Private Banking.
   - **`Selected Asset Allocation` + nút `PIN / GHIM`:** Tinh chỉnh tỷ trọng từng lớp tài sản đang chọn (`0%–75%`, riêng tiền mặt giới hạn theo trần IPS); các tài sản còn lại tự động chuẩn hóa để `Sum w = 100%`.
4. **3 Nút Tác Vụ Chính & Dải Xác Thực:**
   - **`Generate Rebalance Orders` (`Tạo Lệnh Tái Cân Bằng`):** Kích hoạt pha 3D `Rebalance`, bật cờ `BUY / SELL` trên 5 thẻ tài sản và hiển thị tỷ lệ luân chuyển với cam kết kế toán `Sum Delta = 0 VND`.
   - **`Deep Workbench` (`Bàn Định Lượng`):** Mở ngay tổ hợp 6 Studio định lượng chuyên sâu phía dưới.
   - **`Seal ?replay=` (`Niêm Phong URL`):** Đóng gói seed, chân trời năm, ánh sáng, chế độ 3D, preset vĩ mô, trần tiền mặt và 5 tỷ trọng thành mã Base64URL kèm chữ ký **SHA-256** (`?replay=<token>`), cập nhật thanh địa chỉ và sao chép vào clipboard. Nếu bất kỳ ký tự nào trong URL bị chỉnh sửa, dải xác thực lập tức cảnh báo `TAMPER`.

---

## 5. Quy Trình Sử Dụng 6 Studio Định Lượng & Bản In Ủy Thác A4

Cuộn xuống quá `24px` (hoặc bấm `Deep Workbench`) sẽ mở khu vực phân tab `WorkbenchDeepSuite` (chỉ render đúng 1 studio đang chọn để giữ cuộn mượt tuyệt đối):

1. **Tab `00` — Executive Mandate Brief:** Tổng quan 4 chỉ số cốt lõi (Sharpe/Frontier Score, P50 Real, FIRE Success %, `Sum Delta = 0 VND`), nút xuất nhanh phiếu lệnh `.CSV` (UTF-8 BOM) và mở **Mandate A4**.
2. **Tab `01` — Markowitz & 0 VND Rebalance:** Tương tác trực tiếp trên đồ thị SVG 40 điểm đường biên hiệu quả, bấm áp dụng **Max Sharpe Tangency** hoặc **Global Min Variance**, nhập số dư thực tế từng lớp tài sản (`Current Holdings`), bấm **Execute Rebalance** để đưa sai lệch về `0%`, hoặc bấm **Sync to FIRE** để đẩy cặp `(mu, sigma)` sang mô phỏng hưu trí.
3. **Tab `02` — 200-Path FIRE Horizon:** Chuyển đổi góc nhìn biểu đồ quạt giữa **Giá trị thực (Real)** và **Danh nghĩa (Nominal)**; điều chỉnh vốn ban đầu, đóng góp DCA hàng tháng, số năm (`1–45`), lạm phát, tỷ lệ rút vốn `SWR` và chi tiêu hưu trí hàng tháng; xuất `.CSV` hoặc lưu hồ sơ.
4. **Tab `03` — Crisis Replay & Tax Goals:** Chọn lần lượt 4 cuộc khủng hoảng (`GFC-2008`, `COVID-2020`, `VN-BEAR-22`, `RATE+400BPS`) để xem quỹ đạo 36 tháng so với Benchmark 100% cổ phiếu và áp dụng nhanh **Khiên Vàng & Tiền Mặt +10%**; phía dưới điều chỉnh vòng quay danh mục (`Turnover %`) và phí TER để đo khoản tiết kiệm thuế `0.1% / 5.0%` Việt Nam cùng thác vốn cho 3 cột mốc đời người (Bất động sản, Du học, Hưu trí FIRE).
5. **Tab `04` — FX Forward & 30Y Glidepath:** Trượt biên độ cú sốc `USD/VND`, `EUR/VND`, `SJC Gold`, điều chỉnh tỷ lệ phòng vệ kỳ hạn (`0–100%`) và chi phí carry (`bps`) để quan sát độ nén **FX VaR 95%**; kiểm tra 6 lô thuế trong bảng **Tax-Loss Harvesting** (lưu ý lô `E1VFVN30` mới mua 12 ngày bị khóa `WASH_SALE_LOCK`); cuối cùng kiểm định khả năng sống sót 30 năm hưu trí với chiến lược `Rising Tent (40->70%)`, `Descending (65->30%)` hoặc `Static 60/40`.
6. **Tab `05` — 25Y Estate & Family Trust:** Chọn `2`, `3` hoặc `4` người thừa kế, trượt tỷ lệ từng nhánh và Quỹ Thiện Nguyện (`0–20%`), so sánh sức mua thực sau 25 năm giữa Thanh Lý Trực Tiếp và Family Trust, kiểm tra chỉ số **Liquidity Coverage Ratio**, và bấm tải xuống **Hồ Sơ Ủy Thác Di Sản (`.md` UTF-8 BOM)**.
7. **Tab `06` — Zurich Private Advisory & Bản In Ủy Thác A4 (`Mandate A4`):**
   - Chọn gói cố vấn để mở `BookingModal` tích hợp mã thanh toán **EMVCo NAPAS 247 MBBank VietQR** tạo trực tiếp trên trình duyệt.
   - Bấm **`Mandate A4`** trên thanh Header (hoặc trong tab `00` / `05`) để mở `BlueprintPrintModal` chứa trọn bộ 6 bảng số liệu định lượng: (1) Lộ trình Monte Carlo P10/P50/P90, (2) Bảng phân bổ Markowitz & phiếu lệnh `Sum Delta = 0`, (3) Ma trận 4 khủng hoảng lịch sử, (4) Bào mòn thuế Việt Nam, (5) Mục tiêu đời người, (6) Chuyển giao di sản Family Trust + khung ký duyệt hai bên và thông tin quyết toán MBBank, tối ưu sẵn `@page { size: A4 portrait; margin: 12mm; }`.

---

## 6. Bảng Phím Tắt Nhanh (Studio Keyboard Shortcuts)

| Phím / Key | Chức Năng (Tiếng Việt) | Function (English) |
| :--- | :--- | :--- |
| `1` – `4` | Nhảy nhanh: `1` Sân khấu 3D, `2` Markowitz, `3` FIRE, `4` Di sản Estate | Jump directly to core sections (`3D`, `Markowitz`, `FIRE`, `Estate`) |
| `Space` | Tạm dừng / Chạy lại sân khấu 3D WebGL2 | Play / Pause 3D WebGL2 Stage |
| `R` | Đặt lại góc nhìn camera 3D về chuẩn Zurich | Reset 3D camera orbit & zoom |
| `L` | Chuyển đổi nhanh ngôn ngữ `EN` / `VI` | Toggle `EN` / `VI` bilingual UI |
| `?` | Bật / Tắt bảng hướng dẫn phím tắt | Open / Close shortcut legend |
| `Esc` | Đóng cửa sổ Tài Liệu, Ủy Thác A4, Hồ Sơ hoặc Phím Tắt | Close active drawer or modal dialog |
