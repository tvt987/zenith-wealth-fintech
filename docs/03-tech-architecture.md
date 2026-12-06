# 03 — Công Nghệ Bên Trong / Tech Stack & Architecture: Zenith Wealth v5.0

> **Kiến trúc tổng thể / Architecture Pattern:** Dual-Parity Edge-First SPA + Authoritative Quantitative Microservice + Hardened WebGL2 3D Runtime

---

## 1. Danh Mục Công Nghệ Chính Xác (Verified Tech Stack)

Toàn bộ phiên bản dưới đây được đối chiếu trực tiếp từ `package.json`, `backend/requirements.txt`, `Dockerfile` và `docker-compose.yml`:

| Lớp / Layer | Công Nghệ & Phiên Bản / Technology & Version | Vai Trò Cốt Lõi / Primary Role |
| :--- | :--- | :--- |
| **UI Framework** | `React 19.1.0` + `React DOM 19.1.0` | Concurrent rendering (`startTransition`, `useDeferredValue`, `React.lazy`, `Suspense`) |
| **Language** | `TypeScript ~5.8.3` (`strict: true`, `ES2022`) | Static type safety (`noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`) |
| **Build Tool** | `Vite 6.3.5` + `@vitejs/plugin-react 4.4.1` | ES2022 code-splitting (`manualChunks`), custom `modulePreload` filtering, `?raw` docs import |
| **Styling** | `Tailwind CSS 4.1.4` (`@tailwindcss/vite`) | Swiss Alabaster Daylight (`#F6F4EE`) & Obsidian Night (`#080D0C`) CSS variable token system |
| **3D Engine** | `Three.js 0.187.0` + `@types/three 0.187.0` | Custom WebGL2 runtime, 5 GLSL shaders, procedural PBR texture foundry, PMREM IBL |
| **Payment QR** | `qrcode 1.5.4` (isolated in lazy `VietQrCheckoutModal`) | Browser-side EMVCo NAPAS 247 MBBank QR synthesis with `CRC-16/CCITT-FALSE` |
| **Frontend Test** | `Vitest 3.1.3` (`environment: node`) | Deterministic math invariants, 3D surface engine, choreography director & golden-vector parity |
| **Backend API** | `Python 3.12` + `FastAPI >=0.115.0` + `Uvicorn >=0.32.0` | Authoritative `/api/v1/wealth/*` 5-engine quantitative REST service + OpenAPI 3.1 |
| **Validation & Math** | `Pydantic >=2.10.0` + `NumPy >=2.0.0` | Strict payload schema enforcement & vectorized `float64` Monte Carlo / FISTA math |
| **Backend Test** | `Pytest >=8.3.0` + `HTTPX >=0.27.0` | `FastAPI TestClient` integration tests + cross-language `golden_vectors.json` verification |
| **Edge & Storage** | `Nginx 1.27` + `PostgreSQL 16-alpine` + `Redis 7-alpine` | Strict CSP edge proxy, immutable 1y asset cache, client mandate ledger & `128MB` LRU cache |

---

## 2. Sơ Đồ Kiến Trúc Mô-Đun (Modular Architecture)

```text
+---------------------------------------------------------------------------------+
|                         CLIENT BROWSER (React 19 + Vite)                        |
|                                                                                 |
|  +---------------------------+      +----------------------------------------+  |
|  | Eager T=0 Hero Shell      |      | Lazy On-Demand Modules (Suspense)      |  |
|  | - Header + App State      |      | - WorkbenchDeepSuite (6 Quant Studios) |  |
|  | - WealthFrontier3DStage   |      | - BlueprintPrintModal (A4 Mandate)     |  |
|  | - ZenithStageRuntime      |      | - VietQrCheckoutModal (qrcode chunk)   |  |
|  | - LivingWealthActors      |      | - ProjectDocsDrawer (4 .md?raw docs)   |  |
|  +-------------+-------------+      +-------------------+--------------------+  |
|                |                                        |                       |
|                +-------------------+--------------------+                       |
|                                    v                                            |
|  +---------------------------------------------------------------------------+  |
|  | Pure Deterministic TypeScript Engines (src/engines/*, 0 DOM Coupling)     |  |
|  | frontierEngine | wealthEngine | portfolio | stressTestEngine              |  |
|  | taxFxEngine | taxGoalsEngine | estateTransferEngine | vietqr              |  |
|  | deterministicReplayCodec | wealthActivityDirector | clientPerfTelemetry   |  |
|  +---------------------------------+-----------------------------------------+  |
+------------------------------------|--------------------------------------------+
                                     |  1:1 Mathematical Parity
                                     |  (tests/golden_vectors.json)
                                     v
+---------------------------------------------------------------------------------+
|                  NGINX 1.27 EDGE GATEWAY (Strict CSP + Gzip)                    |
|        / -> Static Hashed SPA      |      /api/* & /health -> Reverse Proxy     |
+------------------------------------+--------------------------------------------+
                                     |
                                     v
+---------------------------------------------------------------------------------+
|              PYTHON 3.12 FASTAPI + NUMPY SERVICE (backend/zenith_api)           |
|  POST /api/v1/wealth/monte-carlo      POST /api/v1/wealth/efficient-frontier    |
|  POST /api/v1/wealth/rebalance        POST /api/v1/wealth/fx-tax-hedge          |
|  POST /api/v1/wealth/estate-transfer  GET  /health                              |
+--------------------------+-------------------------------+----------------------+
                           |                               |
                           v                               v
             [ PostgreSQL 16-alpine ]            [ Redis 7-alpine (LRU) ]
```

---

## 3. Động Cơ Định Lượng & Mật Mã Lõi (Core Engines Breakdown)

### 3.1 Bộ Tối Ưu Markowitz FISTA Simplex (`src/engines/frontierEngine.ts` & `backend/zenith_api/quant_wealth.py`)
- **Ma trận hiệp phương sai `5x5`:** Xây dựng trực tiếp từ kỳ vọng lợi suất, độ lệch chuẩn và ma trận tương quan của 5 lớp tài sản (`equity-etf`, `tech-ai`, `vn-bonds`, `gold-commodities`, `cash-reserve`).
- **Phép chiếu Euclid chính xác lên Simplex (Duchi et al., 2008):** `projectOntoSumSimplex` và `projectOntoCappedCashSimplex` đảm bảo `w_i >= 0`, `sum(w_i) === 1.0` (sai số `< 1e-9`) và khóa trần tiền mặt `w_cash <= maxCashWeight` (mặc định `0.15`).
- **3-Stage FISTA Continuation:** Giải bài toán `min 0.5 * w^T Sigma w + 0.5 * lambda * (w^T mu - mu_target)^2` qua 3 giai đoạn phạt `lambda in {40, 400, 2800}` (`140 / 180 / 260` vòng lặp) với bước `0.9 / (trace(Sigma) + lambda * ||mu||^2)` và gia tốc động lượng Nesterov để sinh đúng **40 danh mục biên hiệu quả** mượt mà.
- **Max-Sharpe Tangency đơn điệu (`solveFistaMaxSharpeSimplex`):** Tối ưu hướng khả thi có chiếu kết hợp tìm kiếm dòng backtracking (Armijo-style, `alpha *= 0.5`), bảo chứng tỷ số Sharpe không giảm ở mọi bước chấp nhận (`trajectoryMonotonic === true`), kèm `refineDiscreteOptimum` tinh chỉnh bước `1%` để khớp hoàn hảo với thanh trượt số nguyên.

### 3.2 Bộ Mô Phỏng GBM Monte Carlo & Đối Soát Song Ngữ (`src/engines/wealthEngine.ts`)
- **Phương trình rời rạc hóa theo tháng (`dt = 1/12`):**
  `W_{t+dt} = max(0, W_t * exp((mu - 0.5 * sigma^2) * dt + sigma * sqrt(dt) * Z_t) + C_monthly)`
- **Cặp bộ sinh giả ngẫu nhiên xác định (Deterministic PRNG):**
  - `Mulberry32` + Box-Muller (lưu biến chuẩn dự phòng) chạy `200 paths x 240 months` trong `< 5 ms` cho giao diện FIRE.
  - `SplitMix32` (`0x9e3779b9`, `0x85ebca6b`, `0xc2b2ae35`) dùng chung chính xác từng bit giữa TypeScript (`runSplitMixGbm200Quantiles`) và Python (`run_splitmix_gbm_200_quantiles`), xác minh bằng `tests/golden_vectors.json`.
- **Bất biến bắt buộc:** Ở mọi năm `y in [0..T]`, nội suy phân vị tuyến tính trên mảng đã sắp xếp bảo chứng `0 <= P10(y) <= P50(y) <= P90(y)` cho cả giá trị danh nghĩa lẫn giá trị thực sau khi chiết khấu `(1 + inflation)^y`.

### 3.3 Tái Cân Bằng Tổng Bằng 0 & Các Động Cơ Chuyên Sâu
- **Zero-Sum Rebalancer (`portfolio.ts`):** Làm tròn số tiền mục tiêu theo từng VND nguyên, tính phần dư làm tròn `residual = totalPortfolioVnd - sum(rawTargets)` rồi cộng bù vào tài sản có tỷ trọng mục tiêu lớn nhất -> bảo chứng đại số `sum(deltaVnd) === 0` và `totalBuyVnd === totalSellVnd`.
- **Historical Stress Test (`stressTestEngine.ts`):** Mô phỏng 4 chế độ khủng hoảng 36 tháng với đường cong hồi phục hình học lồi và chỉ số `Cash Buffer Resilience Score (0..100)` kết hợp kiểm soát sụt giảm (`55đ`), đường băng thanh khoản (`30đ`) và tỷ trọng tài sản phòng thủ (`15đ`).
- **Multi-Currency FX, Wash-Sale TLH & 30Y Glidepath (`taxFxEngine.ts`):** Ma trận hiệp phương sai FX `4x4` chứng minh giảm đơn điệu `FX VaR 95%` theo tỷ lệ phòng vệ kỳ hạn `h`; bộ lọc TLH 4 tầng (`UNREALIZED_GAIN`, `DE_MINIMIS < 5M VND`, `WASH_SALE_LOCK <= 30d`, `HARVEST_READY` sau `18 bps` ma sát); mô phỏng 30 năm rút vốn có đo riêng `sequenceShockSurvivalPct` trên nhóm 25% kịch bản 5 năm đầu xấu nhất.
- **Tamper-Evident Replay Codec (`deterministicReplayCodec.ts`):** Chuẩn hóa số dấu phẩy động về đơn vị micro nguyên (`1e-6`), sắp xếp khóa từ điển, gắn dấu vân tay `SplitMix32 + FNV-1a` (`prngCheck`), băm **WebCrypto SHA-256** với tiền tố miền `TVT-REPLAY-V1\n`, so sánh hằng thời gian (`timingSafeHexEqual`), và chặn khóa ô nhiễm prototype (`__proto__`, `constructor`, `prototype`).

---

## 4. Kiến Trúc Đồ Họa 3D WebGL2 & Chiến Lược Chống Giật 60 FPS / SwiftShader

Toàn bộ đường ống 3D (`zenithStageRuntime.ts`, `zenithHeroScene.ts`, `zenithHeroShaders.ts`, `livingWealthActors.ts`, `clientPerfTelemetryGuard.ts`) được thiết kế để đạt **60 FPS** trên GPU thực và vận hành mượt mà không nghẽn trên trình kết xuất phần mềm SwiftShader:

1. **Tuyệt Đối `0 PointLights`:** Toàn cảnh sử dụng duy nhất 1 `HemisphereLight` + 3 `DirectionalLight` (chỉ 1 nguồn key-light đổ bóng: `512x512 PCFShadowMap` trên SwiftShader, `1024x1024 PCFSoftShadowMap` trên GPU rời) kết hợp 2 môi trường Studio IBL nướng sẵn một lần lúc khởi tạo (`AtelierSoftboxPMREM` & `ObsidianLabPMREM`). Chuyển đổi Ngày/Đêm mất `0 ms`, không gây khựng khung hình.
2. **5 Shader GLSL Tùy Biến (`zenithHeroShaders.ts`):**
   - `MarkowitzSurfaceGLSL`: Đổ bóng chiều cao Travertine -> Emerald -> Gold, đường đồng mức `fwidth`, viền Schlick Fresnel, nhiệt ứng suất sụt giảm và lát cắt `discard` theo mặt phẳng `uCutawayZ`.
   - `TravertinePlinthGLSL`: Lưới tọa độ đồng thau khắc chìm và bóng tiếp xúc AO giải tích dưới khối địa hình cùng 5 khối cầu tài sản.
   - `MonteCarloFanGLSL`: Dải mật độ xác suất `P10 / P50 / P90` có sóng xung chạy dọc trục thời gian 20 năm.
   - `CovarianceFilamentGLSL`: Sợi hiệp phương sai và xung hướng mua/bán (`BUY` lục bảo, `SELL` đồng đỏ) dọc cung Bezier.
   - `CutawayStrataGLSL`: Tường địa tầng cắt ngang hiển thị các dải Sharpe nằm ngang và tia quét chẩn đoán.
3. **Xưởng Vật Liệu PBR Thủ Tục & Chống Kéo Giãn UV:** Sinh đồng bộ `albedo`, `Sobel normalMap` (giới hạn `normalStrength <= 0.62`), `roughnessMap` và `metalnessMap` bằng nhiễu tuần hoàn FBM (Italian Travertine, Champagne Gold, Fluted Bronze, Brushed Platinum, Emerald Bullion, Smoked Walnut), kết hợp chuẩn hóa tọa độ hộp thế giới `applyWorldBoxUv` loại bỏ 100% vệt sọc kéo giãn.
4. **Zero-Allocation Hot Loop & GPU Instancing:**
   - Gộp lưới lặp vào `InstancedMesh` (`24` hạt xung dòng vốn, `12` hạt Alpha Crown, `8` trụ cột đồng thau, `4` khung viền đồng thau), tái sử dụng toàn bộ vector/object nháp (`_ptA`, `_ptB`, `_dummy`).
   - Nướng sẵn cả 2 ảnh chụp lưới hình học `Calm` và `Rate-Shock` lúc khởi tạo -> chuyển kịch bản vĩ mô mất `0 ms`.
   - Chỉ vẽ lại `CanvasTexture` màn hình bàn chiến lược và tablet khi `renderKey` (`phaseId|sharpe|return|vol`) thực sự thay đổi.
5. **Điều Tiết GPU Không Chặn (`ZenithStageRuntime`):**
   - `preserveDrawingBuffer: false`; phát hiện tầng phần cứng `classifyGpuHardware` giới hạn DPR (`0.85` SwiftShader / `1.25` GPU tích hợp / `1.5` GPU rời) và tự động giảm bậc DPR mượt nếu GPU thực chậm liên tiếp 6 khung hình.
   - Cơ chế đồng bộ không chặn **`WebGL2 fenceSync`** (`clientWaitSync` với timeout `0`): nếu hàng đợi GPU khung trước chưa hoàn tất, bỏ qua tối đa 2 chu kỳ `rAF` thay vì làm treo luồng chính.
   - `shadowMap.autoUpdate = false` kết hợp `invalidateShadows(signature)` tránh nướng lại bóng thừa.
   - Tạm nhường GPU `220 ms` trong cơn lướt cuộn trang (`onPassiveScrollBurst`), tự ngủ khi ra khỏi viewport (`IntersectionObserver`) hoặc ẩn tab (`visibilitychange`), và lắng nghe sự kiện **`tvt:pause-bg-webgl`** để đưa tải GPU về **0%** khi mở hộp thoại Tài Liệu, Ủy Thác A4, Hồ Sơ hoặc Phím Tắt.
   - Nhịp độ khóa chuẩn `130 ms` cho SwiftShader sau giai đoạn warmup và thước đo `ClientPerfTelemetryGuard` (`skipFirstN: 5`, bộ đệm vòng `Float32Array(16)`) đảm bảo chỉ số FPS luôn nhất quán theo công thức Rule 14.
6. **Phân Tách Gói & Trì Hoãn Tải (`vite.config.ts` + `App.tsx`):**
   - `manualChunks` tách gọn `vendor-react`, `vendor-three`, `hero-stage` và `workbench-deep`; `modulePreload.resolveDependencies` loại bỏ toàn bộ module trễ (bao gồm `ProjectDocsDrawer`) khỏi giai đoạn tải T=0.
   - `WorkbenchDeepSuite` chỉ nạp sau khi cuộn trang ổn định `280 ms` (qua `startTransition`), còn tính toán Monte Carlo khi kéo thanh trượt được ưu tiên mượt bằng `useDeferredValue`.

---

## 5. Bảo Mật OWASP Strict CSP & Vệ Sinh Mã Nguồn (Security Architecture)

| Biện Pháp Bảo Mật / Control | Triển Khai Thực Tế / Verified Implementation |
| :--- | :--- |
| **Strict Content-Security-Policy** | Áp dụng đồng bộ trong `index.html` và `nginx.conf`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';` |
| **Zero-XSS React Architecture** | Tuyệt đối `0` lệnh `dangerouslySetInnerHTML`, `0` `innerHTML`, `0` `eval` trên toàn bộ ứng dụng và cả bộ đọc Markdown JSX tích hợp (`ProjectDocsDrawer.tsx`). Liên kết ngoài trong Markdown chỉ chấp nhận giao thức `http(s)://` và gắn `rel="noopener noreferrer"`. |
| **HTTP & API Hardening** | `Nginx 1.27` và middleware `FastAPI` gắn đầy đủ `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, cùng `Cache-Control: no-store` cho dữ liệu định lượng API. |
| **Prototype Pollution & Tamper Defense** | `decodeAndVerifyReplayToken` lọc từ chối ngay khóa `__proto__ / constructor / prototype`, xác thực khóa bao bọc nghiêm ngặt và kiểm tra chữ ký SHA-256 hằng thời gian. |
| **Container & Runtime Hygiene** | `backend/Dockerfile` chạy Python 3.12 non-root; `docker-compose.yml` cấu hình healthcheck đầy đủ cho `api`, `postgres` và `redis` trên mạng nội bộ tách biệt `zenith-net`. |
