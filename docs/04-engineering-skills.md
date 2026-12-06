# 04 — Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix: Zenith Wealth v5.0

> **Hồ sơ năng lực / Competency Dossier:** Minh chứng kỹ thuật cấp **Solution Architect & Principal/Master Full-Stack Engineer** thể hiện trực tiếp qua mã nguồn thực tế của `zenith-wealth-fintech` (`v5.0.0`).

---

## 1. Kiến Trúc Giải Pháp & Đồng Bộ Đa Ngôn Ngữ (Solution Architecture & Cross-Language Parity)

- **Dual-Parity Edge + Server Topology:** Thiết kế kiến trúc tính toán song song giữa **TypeScript Edge** (phản hồi thanh trượt `< 5 ms`, vận hành độc lập trên CDN tĩnh) và **Python 3.12 FastAPI + NumPy** (dịch vụ API cấp doanh nghiệp tại `/api/v1/wealth/*`), kiểm chứng sai số chặt qua tập vector dùng chung `tests/golden_vectors.json`.
- **Contract-First API & Architectural Governance:** Định nghĩa hợp đồng chuẩn **OpenAPI 3.1** (`docs/openapi.yaml`) khớp cả 6 endpoint FastAPI, đồng thời ghi chép quyết định kỹ thuật có đối chứng đánh đổi qua 2 bản **Architecture Decision Records** (`ADR-001`, `ADR-002`).
- **Pure Functional State Machines:** Tách bạch hoàn toàn logic điều phối hoạt ảnh (`src/engines/wealthActivityDirector.ts`) và các động cơ định lượng (`src/engines/*.ts`) khỏi React/DOM và Three.js, giúp kiểm thử đơn vị siêu nhanh trong môi trường Node thuần.
- **Production Container Orchestration:** Đóng gói đa tầng `Dockerfile` (Node 22 -> Nginx 1.27 non-bloated image), `backend/Dockerfile` (Python 3.12 non-root) và `docker-compose.yml` điều phối 4 dịch vụ (`web`, `api`, `postgres:16-alpine`, `redis:7-alpine`) có healthcheck phụ thuộc và mạng cầu cô lập.

---

## 2. Toán Tài Chính, Tối Ưu Hóa Số & Kế Toán Định Lượng (Quantitative Finance & Numerical Math)

- **Convex Quadratic Programming on the Probability Simplex:** Triển khai thuật toán chiếu Euclid chính xác độ phức tạp `O(N log N)` của **Duchi et al. (2008)** (`projectOntoSumSimplex`, `projectOntoCappedCashSimplex`) kết hợp **FISTA (Fast Iterative Shrinkage-Thresholding Algorithm)** với động lượng Nesterov và lịch trình phạt 3 tầng (`lambda = 40 -> 400 -> 2800`) để dựng đường biên hiệu quả Markowitz 40 danh mục không nội suy xấp xỉ thô.
- **Monotonic Max-Sharpe Optimization:** Tự xây dựng bộ giải hướng khả thi có tìm kiếm dòng backtracking (`solveFistaMaxSharpeSimplex`) bảo đảm hàm mục tiêu Sharpe tăng đơn điệu tại từng bước chấp nhận, kèm tinh chỉnh tọa độ rời rạc `1%` (`refineDiscreteOptimum`) để khớp tuyệt đối với UI slider.
- **Stochastic Calculus & Seeded Monte Carlo:** Mô hình hóa **Chuyển động Brown Hình Học (GBM)** có hiệu chỉnh độ trôi log-chuẩn Itô (`mu - 0.5 * sigma^2`), biến đổi **Box-Muller**, PRNG xác định `Mulberry32` và `SplitMix32`, nội suy phân vị tuyến tính đảm bảo bất biến `0 <= P10 <= P50 <= P90` trước và sau lạm phát.
- **Exact Integer Accounting Reconciliation:** Xử lý triệt để sai số dấu phẩy động khi chia tiền VND bằng thuật toán bù phần dư về tài sản neo (`generateRebalanceTickets`, `computeCanonicalZeroSumRebalance`), bảo đảm `sum(deltaVnd) === 0` ngay cả với tổng tài sản là số nguyên tố lẻ.
- **Domain-Specific Wealth & Regulatory Modeling:**
  - Mô hình ma sát thuế chứng khoán Việt Nam theo **Thông tư 111/2013/TT-BTC** (`0.1%` chuyển nhượng, `5.0%` cổ tức) và bài toán Sinking-Fund PMT (`taxGoalsEngine.ts`).
  - Ma trận hiệp phương sai FX `4x4`, định giá chi phí carry kỳ hạn (`bps`), tính **95% Parametric FX VaR (`z = 1.64485`)**, bộ luật **Tax-Loss Harvesting** chống Wash-Sale 30 ngày, và mô phỏng **Kitces-Pfau Rising Equity Tent** đánh giá rủi ro chuỗi lợi suất đầu kỳ (`taxFxEngine.ts`).
  - Định lượng bảo toàn gia sản liên thế hệ **25 năm** kèm **Estate Liquidity Coverage Ratio** (`estateTransferEngine.ts`).

---

## 3. Đồ Họa Máy Tính 3D WebGL2, GLSL Shaders & Vật Liệu PBR (3D Graphics & Procedural Rendering)

- **Custom GLSL Shader Engineering (`zenithHeroShaders.ts`):** Viết tay 5 `ShaderMaterial` cấp sản xuất vận dụng đạo hàm màn hình `fwidth()` khử răng cưa đường đồng mức, chiếu sáng bán cầu + phản xạ GGX-like + viền **Schlick Fresnel**, mặt cắt địa chất `discard`, bóng tiếp xúc AO giải tích và xung chuyển động dọc đường cong tham số.
- **Procedural PBR Material Foundry (`zenithStageRuntime.ts`):** Lập trình bộ tổng hợp texture lặp tuần hoàn (Periodic Value Noise FBM + bộ lọc **Sobel** tạo `normalMap`, `roughnessMap`, `metalnessMap`) cho 6 loại vật liệu kiến trúc Thụy Sĩ và bộ chuẩn hóa UV không gian thế giới (`applyWorldBoxUv`) triệt tiêu méo texture trên mặt cạnh đứng.
- **Studio PMREM IBL & Zero-PointLight Rig:** Tự dựng 2 phòng chụp softbox ảo (`AtelierSoftboxPMREM`, `ObsidianLabPMREM`) nướng sẵn cubemap IBL lúc khởi tạo, đạt độ sâu vật liệu kim loại/đá cao cấp với đúng **0 PointLights**.
- **Articulated 3D Character Rigging & Choreography (`livingWealthActors.ts`):** Dựng hình thủ tục 2 nhân vật tư vấn có khớp phân cấp (`torsoPivot -> headPivot / eyeGroups / armPivots -> forearmPivots`), mái tóc nghiêng sau để lộ khuôn mặt sắc nét, đồng bộ cử chỉ mượt bằng bộ lọc tắt dần mũ `1 - exp(-7 * dt)` theo 4 pha hoạt động.
- **Spatial Frustum Line-of-Sight Verification:** Xây dựng thuật toán bắn 5 tia kiểm tra tầm nhìn không bị che khuất (`evaluateHeroLineOfSight`) cho chủ thể 3D và 4 góc bảng hiệu kiến trúc phía sau.

---

## 4. Kỹ Thuật Hiệu Năng & Hệ Thống Trình Duyệt (Performance & Systems Engineering)

- **Non-Blocking GPU Pacing (`WebGL2 fenceSync`):** Sử dụng `fenceSync` + `clientWaitSync(..., 0)` kiểm tra trạng thái hoàn tất khung hình GPU không chặn luồng chính, loại bỏ hiện tượng nghẽn hàng đợi lệnh khi chạy trên CPU/SwiftShader.
- **Zero-Allocation Render Loop & GPU Instancing:** Khử hoàn toàn cấp phát bộ nhớ trên mỗi khung hình bằng kho biến scratch dùng lại, gộp đối tượng lặp vào `InstancedMesh`, nướng sẵn 2 biến thể địa hình Calm/Rate-Shock và chỉ cập nhật `CanvasTexture` khi khóa metric thay đổi.
- **Adaptive Hardware Tiering & Telemetry Guard:** Tự phân loại GPU (`software / integrated / discrete`), điều chỉnh trần DPR (`0.85 / 1.25 / 1.5`), áp dụng bộ lọc `ClientPerfTelemetryGuard` (`skipFirstN: 5`, ring buffer `Float32Array`) và cơ chế nhường GPU `220 ms` khi cuộn trang + tạm dừng toàn bộ WebGL (`tvt:pause-bg-webgl`) khi người dùng mở hộp thoại đọc tài liệu.
- **React 19 Concurrency & Vite Bundle Architecture:** Kết hợp `useDeferredValue`, `startTransition`, `React.lazy`, `Suspense`, trì hoãn nạp khối phân tích sâu sau `280 ms` ổn định cuộn trang, và cấu hình `manualChunks` + `modulePreload` để giữ gói T=0 tinh gọn.

---

## 5. An Toàn Bảo Mật & Toàn Vẹn Mật Mã (Security & Cryptographic Rigor)

- **Defense-in-Depth XSS Prevention:** Toàn bộ giao diện và trình đọc Markdown nội tuyến (`ProjectDocsDrawer.tsx`) render thuần bằng cây **React JSX**, tuyệt đối không dùng `dangerouslySetInnerHTML`, `innerHTML` hay `eval`, kết hợp chính sách **OWASP Strict CSP** trên cả HTML lẫn Nginx.
- **Tamper-Evident Proof Bundles (`deterministicReplayCodec.ts`):** Thiết kế giao thức chia sẻ trạng thái URL `?replay=` không cần máy chủ với định dạng JSON chuẩn tắc nguyên micro, dấu vân tay `SplitMix32 + FNV-1a`, băm **WebCrypto SHA-256** có phân tách miền, so sánh hằng thời gian và chống **Prototype Pollution**.
- **Banking Payment Protocol Implementation (`vietqr.ts`):** Cài đặt chuẩn mã hóa thẻ TLV **EMVCo / NAPAS 247** và phép tính checksum **CRC-16/CCITT-FALSE** (`0x1021`, `init 0xFFFF`) trực tiếp bằng TypeScript thuần không phụ thuộc SDK bên thứ ba.

---

## 6. Ma Trận Kiểm Chứng Kỹ Năng (Skills-to-Evidence Matrix)

| Nhóm Kỹ Năng / Skill Domain | Tệp Mã Nguồn Minh Chứng / Concrete Artifact | Bằng Chứng Kiểm Chứng / Verified Proof |
| :--- | :--- | :--- |
| **Quantitative Optimization (FISTA / MPT)** | `src/engines/frontierEngine.ts`, `backend/zenith_api/quant_wealth.py` | 40 frontier nodes, `sum(w) = 1.0 (1e-9)`, `w_cash <= 0.15`, monotonic Sharpe ascent |
| **Stochastic Simulation (GBM / FIRE)** | `src/engines/wealthEngine.ts`, `tests/golden_vectors.json` | Cross-language TS/Python bit-parity on `SplitMix32`, strict `0 <= P10 <= P50 <= P90` |
| **Financial Accounting & Tax Systems** | `portfolio.ts`, `taxGoalsEngine.ts`, `taxFxEngine.ts`, `estateTransferEngine.ts` | Exact `sum(delta_vnd) === 0`, Circular `111/2013/TT-BTC`, 30-day Wash-Sale block, 25Y Trust |
| **WebGL2 / GLSL / Procedural 3D** | `zenithStageRuntime.ts`, `zenithHeroScene.ts`, `zenithHeroShaders.ts`, `livingWealthActors.ts` | 5 custom GLSL shaders, `0 PointLights`, upfront PMREM IBL, 5-ray LOS clear, 4-phase choreography |
| **60 FPS & SwiftShader Engineering** | `zenithStageRuntime.ts`, `clientPerfTelemetryGuard.ts`, `vite.config.ts` | Non-blocking `fenceSync`, zero-alloc ticks, `tvt:pause-bg-webgl`, lazy chunks |
| **Security & Cryptography** | `deterministicReplayCodec.ts`, `vietqr.ts`, `nginx.conf`, `index.html`, `ProjectDocsDrawer.tsx` | Strict CSP, SHA-256 tamper rejection, CRC-16 VietQR, `0` XSS sinks |
| **Automated QA & Verification** | `src/engines/**/*.test.ts`, `src/components/__tests__/projectDocs.test.ts`, `backend/tests/*.py` | `140+` Vitest unit/invariant tests + `33+` Pytest FastAPI tests + Playwright `1440x900` & `390x844` E2E |
