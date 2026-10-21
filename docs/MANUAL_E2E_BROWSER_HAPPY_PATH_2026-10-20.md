# Vector — Manual browser E2E, happy path, không thực hiện thanh toán

Ngày kiểm thử: **20/10/2026**, múi giờ **Asia/Bangkok (UTC+7)**. Workspace: `D:\KLTN\project`.

> **Cập nhật 21/10/2026:** phần bên dưới giữ nguyên bằng chứng ngày 20/10, không phải trạng thái source mới nhất. Source hiện tại đã bỏ trang danh mục xe cũ; Dispatch hiển thị kích thước cm và thể tích m³ đúng. Record local `TEST-HP-20261020-VAN` được sửa có điều kiện từ `3/1.6/1.6` sang `300/160/160 cm`, thể tích 7.68 m³, sau khi xác nhận chưa gắn xe. History đã dùng resolver chung theo shipment unit/physical holder, không suy “đã bàn giao” chỉ từ parent driverId thiếu; tài xế không còn active được ghi “lịch sử”. Promotion đã có chuyển VN↔UTC/V13 trong source mới, bổ sung hậu tố Z cho issuedAt/expiresAt/usedAt/revokedAt của voucher để UI không lệch 7 giờ. Migration V13 đã áp dụng thành công trên DB local, không chạy lại phép trừ giờ thủ công. Hướng dẫn và kết quả Agent mới nằm ở `MANUAL_E2E_DISPATCHER_AGENT_2026-10-21.md` cùng thư mục.

## 1. Cách đọc kết quả

Tài liệu này kết hợp **thao tác đã thực sự chạy trên trình duyệt** và hướng dẫn để người kiểm thử chạy lại. Các đơn, tên, người nhận, ghi chú và dữ liệu form thử nghiệm được nhập qua UI bằng bàn phím. GPS được nhập bằng cách kéo marker trong Driver Simulator — UI hiện tại không có ô nhập tọa độ. Không dùng script seed đơn, gọi API trực tiếp hay sửa trạng thái trong DB để vượt bước nghiệp vụ.

Tài khoản, xe demo và schema là dữ liệu nền do ứng dụng/khâu chuẩn bị môi trường tạo. Đây không phải dữ liệu đơn hàng thay thế thao tác UI. Shell chỉ dùng để kiểm tra source, khởi động/build service và chuẩn bị schema local.

| Nhãn | Ý nghĩa |
| --- | --- |
| **PASS** | Đã thao tác và nhìn thấy kết quả tương ứng trên UI; không suy ra thêm các nhánh chưa chạy. |
| **FAIL** | Đã quan sát kết quả sai với contract hoặc expected cụ thể; có bước tái hiện. |
| **PARTIAL** | Chạy được một đoạn hoặc chỉ xác nhận được giao diện/đọc dữ liệu. |
| **BLOCKED** | Có điều kiện hoặc lỗi cụ thể khiến chưa hoàn thành luồng. |
| **EXCLUDED** | Chủ động không thực hiện vì thuộc phạm vi thanh toán. |
| **NOT RUN** | Chưa chạy; expected result là tiêu chí kiểm thử, không phải kết quả thực tế. |

**Ranh giới thanh toán:** không nạp/rút tiền, không tạo QR/chuyển khoản, không xác nhận đã thu tiền, không giải ngân/ký quỹ có giá trị tiền và không bấm hoàn tất giao COD khi thao tác đó có thể phát sinh tất toán. `payment-service` vẫn cần chạy vì các service nghiệp vụ phụ thuộc contract của nó. Giá trị khai báo hàng bằng `0` không có nghĩa cước vận chuyển bằng `0`.

**Không được ghi toàn bộ vòng đời giao hàng là PASS** khi mới đến điểm giao: `ARRIVED` khác `COMPLETED`, và order `IN_TRANSIT` khác `DELIVERED`.

## 2. Môi trường chạy lại đã chuẩn bị

### 2.1. Các địa chỉ

| Thành phần | Địa chỉ |
| --- | --- |
| Admin Web | <http://localhost:3000/login> |
| Business Web | <http://localhost:3001/login> |
| Driver Simulator | <http://localhost:9091/> |
| Gateway của stack local riêng | `http://127.0.0.1:28080` |

Mở web bằng **`localhost`**, giữ hai cổng `3000`/`3001` để tách session Admin/Business. Trong lần chạy này, truy cập web bằng `127.0.0.1` khiến Next.js chặn tài nguyên dev do `allowedDevOrigins`: HTML có thể hiện nhưng form chưa hydrate, submit có thể chỉ tải lại `/login?`.

Stack riêng có project/network **`vector-browser-hp-20261020`**, container prefix **`browser-hp-`**, PostgreSQL và MongoDB local riêng. Các image ứng dụng được build lại từ source workspace với tag `vector-browser-hp-<service>:20261020`.

**Không dùng nhầm `docker compose up` mặc định ở `vector-backend`:** cấu hình dev ban đầu đang trỏ tới Neon/Atlas, không phải hai DB local của lần chạy này. Các container cũ `vector_*` đã được đưa về trạng thái dừng sau khi kiểm tra ban đầu; không xóa DB hay volume của nhóm.

File Compose riêng đã được tạo tại:

```text
C:\Users\phamd\AppData\Local\Temp\vector-browser-hp-20261020\compose.private.json
```

File này chứa cấu hình runtime và secret được kế thừa từ môi trường phát triển. Giữ ở máy local, không commit, không gửi kèm báo cáo. Nếu thư mục Temp đã bị dọn, phải dựng lại cấu hình local; không thay bằng Compose mặc định rồi cho rằng vẫn đang dùng DB local.

### 2.2. Khởi động lại stack đã có volume

Chạy trong PowerShell:

```powershell
$e2eCompose = Join-Path $env:TEMP 'vector-browser-hp-20261020\compose.private.json'
Test-Path -LiteralPath $e2eCompose
docker compose -f $e2eCompose up -d --no-build
docker compose -f $e2eCompose ps
```

Expected: `Test-Path` trả `True`; đủ 16 container `browser-hp-*` healthy. Kiểm tra thêm log sau khởi động, vì healthcheck mở được cổng **không bảo đảm consumer RabbitMQ hoạt động**:

```powershell
docker logs --since 2m browser-hp-order-service
docker logs --since 2m browser-hp-dispatcher-service
docker logs --since 2m browser-hp-iam-service
```

Không có lỗi `Mismatched queues`, `PRECONDITION_FAILED`, migration thất bại hay kết nối DB/broker lặp lại. Không chia sẻ log chưa kiểm tra secret.

Hai terminal web, cùng thư mục `D:\KLTN\project\vector-admin-web`:

```powershell
$env:API_GATEWAY_URL = 'http://127.0.0.1:28080'
$env:NEXT_PUBLIC_API_GATEWAY_URL = 'http://127.0.0.1:28080'
$env:AGENT_E2E_GATEWAY_URL = 'disabled'
$env:NEXT_PUBLIC_AGENT_E2E_REALM = 'disabled'
npm run dev:admin
```

Terminal thứ hai dùng cùng bốn biến trên và chạy `npm run dev:business`. Các biến `AGENT_E2E_*` cần được gán giá trị rõ ràng để `.env.local` cũ không nạp lại realm ở cổng `18080`. Không cần sửa/commit `.env.local`.

Terminal Simulator:

```powershell
Set-Location D:\KLTN\project\vector-backend\driver-simulator
$env:API_GATEWAY_URL = 'http://127.0.0.1:28080'
$simulatorConfig = @{}
Get-Content -LiteralPath '..\.env' | ForEach-Object {
    if ($_ -match '^([A-Za-z_][A-Za-z0-9_]*)=(.*)$') {
        $simulatorConfig[$matches[1]] = $matches[2].Trim('"').Trim("'")
    }
}
$env:INTERNAL_API_KEY = $simulatorConfig['INTERNAL_API_KEY']
node index.js
```

Expected: xác thực được 5 driver demo, resolve 5/5 Fleet profiles, kết nối được Location và Dispatch socket. Không in `$simulatorConfig` hoặc `$env:INTERNAL_API_KEY`. Source hiện tại của Simulator chỉ tự nạp `.env` ngay trong thư mục simulator, nên không giả định README cũ đã nạp giúp file gốc.

Nếu web đang giữ session của DB dev cũ: dùng **Đăng xuất → xác nhận → đăng nhập lại**. Không sửa token hoặc localStorage bằng DevTools để giả lập quyền.

### 2.3. Tài khoản nền local

| Vai trò | Số điện thoại dùng ở ô Phone Number | Mật khẩu demo | Email định danh |
| --- | --- | --- | --- |
| SUPER_ADMIN | `0900000000` | `admin` | `admin@vector.com` |
| BUSINESS 01 | `0900000101` | `VectorDemo123!` | `business01@vector.test` |
| DRIVER 01 | `0900000201` | `VectorDemo123!` | `driver01@vector.test` |
| DRIVER 02 | `0900000202` | `VectorDemo123!` | `driver02@vector.test` |

Đây là credential demo trong `iam-service/.../config/DataSeeder.java`, chỉ áp dụng DB local vừa khởi tạo. Seeder không đặt lại mật khẩu account đã tồn tại. Không dùng kết quả đăng nhập local để suy ra credential của DB dev dùng chung.

Simulator dùng simulator-token được cấp ở server; người kiểm thử không phải tự nhập JWT. Không dùng tài khoản driver mobile đăng nhập thêm nhiều thiết bị vì cơ chế single-session có thể thu hồi phiên cũ.

### 2.4. Các bước bootstrap đã phải xử lý

Phần này giải thích môi trường, **không phải lệnh reset để chạy trước mỗi test**:

- Dispatcher migration tham chiếu bảng `manifests` trước khi schema nền được tạo. Đã khởi tạo **7 core entities** bằng TypeORM trong DB local mới `dispatcher-browser-hp`, rồi để startup chạy migrations bình thường. Không sync trước các entity thuộc migration `arrival_exception_requests`/`escrow_acceptance_operations`, vì sẽ gây lỗi `already exists`.
- Order Flyway cần bảng nền như `shipment_units`. Đã cho Hibernate khởi tạo schema trên DB local trống trong bước chuẩn bị, xử lý các object migration bị trùng sau khi kiểm tra không có business record, rồi **bật lại Flyway**. Trạng thái dùng khi test là `SPRING_FLYWAY_ENABLED=true`; không tắt migration để chạy nghiệp vụ.
- Image cũ và source mới có khai báo DLQ khác nhau cho `order.driver-assigned.queue`. Sau build lại, đã chuyển RabbitMQ local sang **volume mới** `vector-browser-hp-20261020-rabbitmq-current-data`. Volume broker thử nghiệm trước đó vẫn được giữ; không purge queue của môi trường nhóm.
- Các tích hợp Gemini, Resend, push bên ngoài và credential upload S3 thật không được bật cho stack local này. Những luồng cần chúng phải được ghi BLOCKED/PARTIAL, không tự coi là PASS.

## 3. Dữ liệu nhập mẫu và oracle

Đổi hậu tố run nếu chạy lại, ví dụ `TEST-HP-20261020-R02`, để phân biệt record. Không dùng số thứ tự/mã đơn dưới đây làm giá trị cố định: mã do server sinh.

| Input | Giá trị đã dùng |
| --- | --- |
| Tìm pickup | `268 Lý Thường Kiệt, Thành phố Hồ Chí Minh` |
| Suggestion pickup thực sự được chọn | `KLU Asia - Thạc sĩ Quản lý Logistics và Chuỗi Cung ứng Toàn cầu, Thành phố Hồ Chí Minh, 72500, Việt Nam` |
| Nhãn pickup | `TEST-HP-20261020-PICKUP` |
| Tìm delivery | `Bưu điện trung tâm Sài Gòn` |
| Suggestion delivery được chọn | `Bưu điện Trung tâm Sài Gòn, Thành phố Hồ Chí Minh, 71000, Việt Nam` |
| Nhãn delivery | `TEST-HP-20261020-DELIVERY` |
| Người nhận | `TEST-HP-20261020-Receiver` |
| Số điện thoại nhận | `0900000099` |
| Ghi chú | `TEST-HP-20261020: call before arrival` |
| Dịch vụ | `Giao hàng Tiêu Chuẩn` / `STANDARD` |
| Phương thức | `Người nhận trả (COD)` |
| Tên kiện | `TEST-HP-20261020-BOX-01` |
| Khối lượng / số lượng | `1 kg` / `1` |
| Dài × rộng × cao | `20 × 20 × 20 cm` |
| Giá trị khai báo / dễ vỡ | `0 VND` / không bật |

**Phải chọn suggestion**, không chỉ gõ địa chỉ: routing cần tọa độ đã xác nhận. Mapbox có thể thay thứ tự/POI; nếu kết quả khác, chọn địa điểm đúng và ghi lại, không ép một địa chỉ khác thành input cũ.

Oracle chính xác cho kiện: `1 kiện`, `1.0 kg`, `0.008 m³` vì `20 × 20 × 20 / 1.000.000 = 0.008`. Quote local quan sát ban đầu: **23.000đ**, khoảng cách **6,3 km**, ETA khoảng **8 phút** sau khi backend báo giá. Đây là **snapshot**, không cố định ETA/giá cho mọi lần chạy; route, giờ, demand, chính sách và voucher có thể đổi. UI từng hiện ETA Mapbox khác trước khi quote backend trả về; không lấy hai thời điểm đó làm cùng một oracle.

## 4. HP-01 — Tạo đơn → điều phối → đến điểm giao

### 4.1. Điều kiện trước khi bắt đầu

- Đăng nhập Admin và Business trên hai cổng khác nhau.
- Có ít nhất một driver AVAILABLE, xe ACTIVE, có GPS mới và không bị ràng buộc manifest cũ.
- Đơn mẫu khai báo giá trị `0`; không bấm nạp ví/ký quỹ. Nếu backend yêu cầu giữ tiền có giá trị, dừng tại điều kiện đó.
- Xem cả danh sách chờ và manifest: scheduler nền có thể đã tạo offer trước khi admin bấm điều phối.

### 4.2. Thao tác và expected result

| Bước | Người thao tác / UI | Thao tác | Expected result |
| --- | --- | --- | --- |
| 1 | Business `/dashboard` | Chọn pickup và delivery theo mục 3; nhập nhãn, người nhận, phone, ghi chú. | Có hai địa điểm đã xác nhận; xuất hiện thông tin người nhận và phần khai báo kiện. |
| 2 | Business | Giữ COD; bấm **Khai báo thông tin đơn hàng**. | Panel **Thông tin đơn hàng / Quy cách kiện hàng** mở. |
| 3 | Business | Nhập tên kiện, 1 kg, số lượng 1, kích thước 20/20/20, khai giá 0. | Không có lỗi validation với input hợp lệ. Dùng `Ctrl+A` trước khi thay số mặc định để tránh nối số. |
| 4 | Business | **Xác nhận thông tin đơn**; chờ quote hoàn tất. | Panel đóng; đúng `1 kiện • 1.0 kg • 0.008 m³`; giá > 0; nút **Tạo Đơn Hàng** được bật. |
| 5 | Business | Bấm **Tạo Đơn Hàng** một lần. | Trạng thái đang xử lý rồi có đúng một mã đơn và một mã kiện `...-P001`; initial status `CREATED`; tiền hàng COD 0. Ghi mã thật vào biên bản. |
| 6 | Admin `/admin/dispatch` | **Làm mới dữ liệu**; tìm mã đơn. Nếu chưa có offer, bấm **Điều Phối Tự Động** với số đơn chờ đã kiểm tra. | Có manifest `OFFERED`, pickup đứng trước delivery, đúng 2 stop cho đơn một kiện. Nếu scheduler đã tạo offer thì dùng offer đó, không tạo thêm. |
| 7 | Simulator | Tìm card driver có đúng manifest; bấm **Accept** trước khi hết hạn. | Driver `BUSY`, manifest `IN_PROGRESS`, pickup `IN_PROGRESS`, delivery `PENDING`. Business hiện tài xế đang đến lấy; timeline có assignment. |
| 8 | Simulator | Kéo đúng marker driver tới góc gấp đầu tiên của đường nét đứt — điểm lấy. | Card Lat/Lng cập nhật; vị trí phải nằm trong pickup geofence. Không bấm trước khi vị trí được cập nhật. |
| 9 | Simulator | **Xác nhận đến nơi** ở stop #1. | Pickup `ARRIVED`; order vẫn `PICKING_UP`. ARRIVED không được làm kiện thành đã lấy. |
| 10 | Simulator | **Hoàn tất** ở pickup. | Pickup `COMPLETED`; delivery tự `IN_PROGRESS`; Business cuối cùng `IN_TRANSIT`, timeline có đã lấy hàng rồi đang giao. Simulator tự dùng POD placeholder; xem giới hạn bên dưới. |
| 11 | Simulator | Kéo marker tới đầu cuối chặng delivery. | GPS mới, trong delivery geofence. Tọa độ marker đã dùng thành công: khoảng `10.77969, 106.70008`. Đây là vị trí quan sát của run, không phải tọa độ cứng cho mọi POI. |
| 12 | Simulator | **Xác nhận đến nơi** ở stop #2. | Delivery `ARRIVED`; Business vẫn `IN_TRANSIT`, timeline bổ sung đã đến giao. |
| 13 | Điểm dừng của phạm vi | Giữ nguyên, **không bấm Giao hàng thành công**. | Manifest còn `IN_PROGRESS`, driver còn `BUSY`. Đây là trạng thái chủ đích khi chưa kiểm thử phần thu cước/tất toán. |

**Luồng đầy đủ ngoài phạm vi lần này:** chỉ sau khi được phép kiểm thử cả phần thu tiền/settlement mới hoàn tất delivery; expected lúc đó là stop `COMPLETED`, manifest `COMPLETED`, driver `AVAILABLE`, order eventually `DELIVERED`. Kết quả đó chưa được chứng minh bởi run dừng ở bước 12.

### 4.3. Kết quả đã quan sát trước khi rebuild toàn bộ service

| Thực thể | Giá trị |
| --- | --- |
| Order local ban đầu | `ORD-76488-EDE7` |
| Shipment unit | `ORD-76488-EDE7-P001` |
| Manifest | `MNF-079896-LQ4K` |
| Driver / xe | Vector Driver 02 / `51D-DEMO-02` |
| Quote | `23.000đ`; hàng khai báo `0đ` |
| Điểm lấy | `COMPLETED` |
| Điểm giao | `ARRIVED` |
| Order / manifest / driver | `IN_TRANSIT` / `IN_PROGRESS` / `BUSY` |

Run này dùng image cũ ở giai đoạn đầu; chỉ dùng làm bằng chứng của lần bootstrap. Kết quả kiểm tra lại với image build từ source hiện tại được ghi ở phần kết quả cuối tài liệu.

Một lần đặt marker cách delivery **126 m** bị từ chối `409 OUTSIDE_ARRIVAL_GEOFENCE`, allowed radius **100 m**. Sau khi kéo sát hơn, arrival thành công. Đây là lỗi vị trí khi thao tác, không phải lý do tắt geofence. Pickup mặc định 150 m; delivery mặc định 100 m; kiểm tra config runtime nếu đã thay đổi.

**Giới hạn POD:** `driver-simulator/public/index.html::advanceStop` tự gán `https://placehold.co/640x480?text=POD+...` và ghi chú `Simulated via driver-simulator`. Business hiển thị **Không thể tải ảnh bằng chứng**. Chuyển trạng thái qua simulator không chứng minh camera, upload S3, quyền xem ảnh hoặc Driver App mobile đã PASS.

## 5. Luồng xử lý và source tham gia HP-01

Các đường dẫn dưới đây tính từ workspace. Đây là source thực tế đã đọc, không suy từ tên các file SPEC ở thư mục gốc.

```mermaid
sequenceDiagram
    participant B as Business Web
    participant G as Gateway
    participant O as Order Service
    participant D as Dispatcher
    participant R as AI Routing / OSRM
    participant S as Driver Simulator
    participant Q as RabbitMQ
    B->>G: Quote and create order
    G->>O: Authenticate and proxy request
    O->>R: Pricing and routing contract
    O->>Q: order.created
    Q->>D: Order projection
    D->>R: VRP / packing
    D-->>S: Manifest OFFERED
    S->>G: Accept manifest
    G->>D: Accept with driver identity
    D->>Q: driver.assigned / task.status.changed
    Q->>O: Update lifecycle and history
    S->>G: ARRIVED / COMPLETED pickup
    G->>D: GPS, transition, proof checks
    D->>Q: Stop status outbox
    Q->>O: PICKED_UP / IN_TRANSIT
    S->>G: ARRIVED delivery
    D-->>B: Dispatch socket updates
    O-->>B: Read updated order projection through Gateway
    Note over B,S: Stop before delivery completion and settlement
```

| Chặng | Hàm / module / file |
| --- | --- |
| Form, quote, create | `vector-admin-web/src/app/dashboard/page.tsx`: `DashboardPage`, `handlePickupSelect`, `handleDropoffSelect`, `handleCreateOrder`; `components/ui/OrderDetailsPanel.tsx`: `handleSave`, `validateNumericField`; `components/ui/LocationInput.tsx`. |
| Gắn token / session | `vector-admin-web/src/lib/authFetch.ts::authFetch`, `src/store/api/baseApi.ts`; `src/features/auth/api/authApi.ts`. |
| Next proxy | `vector-admin-web/next.config.ts::rewrites`: auth cắt prefix phù hợp IAM; các `/api/*` đi Gateway. |
| Gateway | `vector-backend/api-gateway/src/middleware/auth.middleware.ts`; `proxy.middleware.ts::use`, `upgrade`: xác thực, lọc route nội bộ, proxy REST/socket. |
| Quote và tạo order | `vector-backend/order-service/src/main/java/fit/iuh/se/orderservice/controller/OrderController.java::getPricingQuote`, `createOrder`; `service/OrderCreationService.java::create`; `service/impl/OrderServiceImpl.java`; `service/impl/AiRoutingPricingQuoteService.java`. |
| Projection assignment / stop | Cùng root Java Order: `listener/DispatcherEventListener.java::handleDriverAssigned`, `listener/FleetEventListener.java::handleTaskStatusChanged`; idempotency dùng `processed_assignment_events` / `processed_task_status_events` theo source. |
| Điều phối | `vector-backend/dispatcher-service/src/dispatch/dispatch.controller.ts`; `dispatch.service.ts::planAutoDispatchFromHttp`, `planAutoDispatch`, `acceptManifest`, `manualAssignOrder`, `updateStopStatus`; `dispatch.gateway.ts`. Chưa chạy một method không có nghĩa đã phủ tất cả các nhánh của method đó. |
| Geofence / ETA | `dispatcher-service/src/dispatch/arrival-geofence.service.ts`, `manifest-eta.service.ts`. |
| Outbox | `dispatcher-service/src/dispatch/stop-status-event-outbox.service.ts`, `stop-status-event-publisher.service.ts`, `assignment-event-publisher.service.ts`. UI happy path không chứng minh redelivery/DLQ failover. |
| VRP / packing | `vector-backend/ai-routing-service/app/services/vrp_service.py`, `bin_packing_service.py`; không suy solver optimality/traffic ML chỉ từ việc có manifest. |
| Simulator | `vector-backend/driver-simulator/public/index.html`: `acceptManifest`, `advanceStop`, `onMarkerDragEnd`; `index.js`: `authenticateMockDriver`, `forwardDispatcherAction`, `updateManifestStopStatus`, Location/Dispatch socket handlers. |
| Business tracking / history | `src/app/dashboard/page.tsx`, `src/app/dashboard/history/page.tsx::OrderHistoryPage`, `src/components/ui/OrderProgressDetails.tsx`, `OrderTrackingPanel.tsx`, `src/lib/order-history-timeline.ts`. |

## 6. Kết quả chạy lại với source hiện tại — R02

Đã build lại cả 11 application services từ source hiện tại, sau đó chạy lại HP-01 bằng một đơn mới. Build Docker dùng `-DskipTests` ở các Java service; build thành công không thay thế unit/integration test. Hai repo không có thay đổi business code trong lần kiểm thử này.

| Trường | Kết quả R02 đã quan sát |
| --- | --- |
| Source web / backend | `ffcff32` / `d6abde3` |
| Order / unit | `ORD-583766-A6D7` / `ORD-583766-A6D7-P001` |
| Manifest / driver / xe | `MNF-587070-ID6U` / Vector Driver 03 / `51D-DEMO-03` |
| Nhãn pickup / delivery | `TEST-HP-20261020-R02-PICKUP` / `TEST-HP-20261020-R02-DELIVERY` |
| Người nhận / điện thoại | `TEST-HP-20261020-R02-Receiver` / `0900000098` |
| Kiện / ghi chú | `TEST-HP-20261020-R02-BOX-01` / `TEST-HP-20261020-R02: source build verification` |
| Giá / route | `23.000đ`, `6,3 km`, khoảng `8 phút`; cùng cấu hình kiện phần 3 |
| Chuỗi quan sát | Tạo đơn → offer tự động → Accept → pickup ARRIVED → pickup COMPLETED → delivery IN_PROGRESS → delivery ARRIVED |
| Trạng thái dừng | Order `IN_TRANSIT`, pickup `COMPLETED`, delivery `ARRIVED`, manifest `IN_PROGRESS`, driver `BUSY` |
| GPS simulator lần cuối | Khoảng `10.77969, 106.69955`; đã qua kiểm tra arrival |
| Thời gian local | Tạo khoảng 22:36, đến delivery khoảng 22:37 ngày 20/10/2026 |
| Kết luận | **PASS đến ranh giới ARRIVED**, chưa chứng minh DELIVERED/settlement |

Driver 03 local: phone `0900000203`, password demo `VectorDemo123!`, email `driver03@vector.test`. Trên Simulator chọn đúng driver được scheduler gán; không ép dùng Driver 03 trong lần chạy tiếp theo nếu driver này còn BUSY.

Bằng chứng nằm cùng thư mục tài liệu: `e2e-browser-evidence-20261020/current-source-business.png` và `current-source-simulator.png`. Ảnh là snapshot; đối chiếu mã đơn khi mở lại UI.

## 7. Các happy path bổ sung — input, thao tác và kết quả

### HP-02 — Đăng nhập bằng số điện thoại

1. Mở `/login` trên đúng cổng. Focus ô số điện thoại, **Ctrl+A** rồi nhập credential phần 2.3; làm tương tự ô password nếu trình duyệt tự điền.
2. Bấm đăng nhập, chờ điều hướng và dữ liệu tải xong.
3. Expected: Admin tới `/admin`, Business tới `/dashboard`; menu đúng vai trò, tải được dữ liệu của tài khoản.

**Thực tế: PASS** cho Admin và Business 01 local. Đã đăng nhập lại Admin sau khi build source. Có lần autofill nối `admin@vector.com` với số điện thoại do nhập kiểu append; đây là lỗi thao tác test, đã khắc phục bằng Ctrl+A. Không kết luận IAM không hỗ trợ số điện thoại từ lần nhập đó. Logout đã dùng khi đổi từ DB dev sang local; chưa kiểm thử cưỡng chế single-session/refresh-token hết hạn.

### HP-03 — Sửa tên tài khoản

- Mở Business → **Tài khoản của tôi** (`/dashboard/account`). Sửa tên hiển thị thành `TEST-HP-20261020 Business 01`, lưu, tải lại trang.
- Expected: toast thành công và tên mới vẫn hiện sau reload; tên pháp nhân/mã số thuế chỉ đọc vẫn là dữ liệu doanh nghiệp nền.
- **Thực tế: PASS** lưu trước rebuild, đọc lại sau rebuild vẫn đúng. Không thay email, điện thoại, password, avatar hoặc giấy phép doanh nghiệp.

### HP-04 — Sổ địa chỉ, sửa liên hệ, đặt mặc định và dùng lại

1. Trong tài khoản, thêm địa chỉ: nhãn `TEST-HP-20261020-ADDRESS`; tìm/chọn POI Bưu điện Trung tâm Sài Gòn như phần 3; người liên hệ `TEST-HP-20261020-Contact`; phone `0900000099`.
2. Lưu; sửa người liên hệ thành `TEST-HP-20261020 Contact Updated`; lưu lại.
3. Đặt địa chỉ làm mặc định. Mở Dashboard/reload.
4. Expected: có một record vừa tạo; nội dung sửa được giữ; đúng một địa chỉ mặc định; pickup được điền từ địa chỉ đó. Khi chạy HP-01, chủ động đổi lại pickup KLU Asia thay vì vô tình dùng địa chỉ mặc định.

**Thực tế: PASS** tạo/sửa/default và auto-fill pickup; dữ liệu còn sau rebuild. Chưa xóa địa chỉ hoặc cấp quyền lấy vị trí thiết bị.

### HP-05 — Quản lý tài khoản: tìm → chi tiết → khóa → mở khóa

1. Admin `/admin/users`, tìm phone `0900000105`, chờ debounce. Expected chỉ còn Business 05; mở **Xem chi tiết**.
2. Kiểm tra đúng email `business05@vector.test`, role BUSINESS, ACTIVE, contact verified. Đây là account local chưa có phiên đang mở; không dùng Admin hoặc Business 01 đang chạy đơn để thử khóa.
3. **Khoá Tài Khoản**; nhập lý do `TEST-HP-20261020: temporary local E2E account lock.`; xác nhận.
4. Expected: **ĐÃ KHOÁ**, audit có người thực hiện/thời điểm/lý do.
5. **Mở Khoá**; nhập `TEST-HP-20261020: local E2E completed; restore account.`; xác nhận.
6. Expected: **HOẠT ĐỘNG**, audit giữ cả hai thao tác, account được khôi phục.

**Thực tế: PASS** UI và audit; khóa 22:43:46, mở 22:43:55. Không có phiên Business 05 để kiểm chứng thu hồi session, và chưa thử login khi bị khóa, nên hai nhánh bảo mật đó **NOT RUN**. Tìm phone `0900000101` và đọc chi tiết Business 01 cũng đã chạy.

### HP-06 — Danh mục xe: tạo và sửa

1. Admin `/admin/vehicle-categories` → thêm danh mục `TEST-HP-20261020-VAN`, loại VAN, tải trọng `1000 kg`, kích thước theo nhãn UI **`3 × 1.6 × 1.6 m`**.
2. Lưu. Expected UI có row mới, thể tích `7.68 m³`.
3. Sửa tải trọng thành `1200 kg`, lưu. Expected row thể hiện `1.2 t` và giữ tên/kích thước.

**Thực tế: PASS riêng thao tác tạo/sửa/persist; FAIL contract đơn vị**, xem F-01. Không gán danh mục mới cho xe để kết luận packing đúng. Không thử xóa: source `handleDelete` hiện chỉ confirm rồi báo chức năng đang hoàn thiện, chưa gọi delete mutation.

### HP-07 — Đăng ký một xe mới

1. Admin `/admin/drivers` → **Đăng Ký Xe Mới**.
2. Nhập biển `51D-99220`, VAN, `1200 kg`, **`300 × 160 × 160 cm`**. Đổi biển cho lần chạy khác để tránh trùng.
3. Lưu; xem Tổng quan nguồn lực.
4. Expected: toast đăng ký thành công; tổng xe tăng 1, tổng tải tăng 1200 kg. Xe chưa gắn tài xế có thể chưa xuất hiện trong bảng lấy tài xế làm trung tâm.

**Thực tế: PASS**, sau tải xong tổng quan có **6/6 xe, 10.200 kg**, 4/5 tài xế sẵn sàng khi Driver 03 BUSY. **Thêm Tài Xế Mới: PARTIAL**: form yêu cầu IAM USER UUID có thật và bằng lái, không tự tạo IAM account. Đã mở và hủy form; không bịa UUID hoặc gán lại 5 identity driver đã có Fleet profile.

### HP-08 — Chat trong đơn và thông báo

- Với đơn R02, mở chat từ Dashboard; gõ `TEST-HP-20261020-R02: please call before arrival.` và gửi. Đóng/mở chat, expected còn đúng tin nhắn, đúng đơn, đúng nội dung. **PASS** gửi và đọc lại; chưa có client driver trả lời, chưa kiểm thử thoại/video.
- Sau pickup, mở chuông → danh sách thông báo → thông báo mới của đúng mã đơn → chi tiết. Expected nội dung gắn với trạng thái đơn; mở chi tiết đánh dấu đọc; **Đánh dấu tất cả đã đọc** xóa badge.
- **PASS**: R02 có thông báo lấy hàng/đang giao; chi tiết hiển thị “Đơn hàng đang trên đường giao.”; unread giảm 4→3, sau mark-all badge hết. Không suy ra Expo push tới mobile đã hoạt động.

### HP-09 — Báo cáo CSV và bảng kê Excel chỉ đọc

1. Business `/dashboard/reports`, chọn khoảng `2026-09-21` đến `2026-10-20` (30 ngày trong run này); đổi khoảng phù hợp nếu chạy ngày khác.
2. Expected cuối run hiện **2 đơn**, **2 đang xử lý**, **0 kết thúc**, **46.000đ chi phí vận chuyển**, **COD 0đ**. Tỷ lệ giao thành công và thời gian giao TB hiện `—` vì chưa có đơn kết thúc; không mong đợi 100%.
3. **Xuất CSV**; mở file và kiểm tra header, tổng/ngày đúng snapshot tại thời điểm tải.
4. Mở **Bảng kê đối soát**, giữ cùng khoảng, chỉ xem/tải **Excel**. Expected không có đơn đã chốt, không có biến động tiền, số dư 0; đơn chưa kết thúc được tách ra, không coi 46.000đ báo cáo là tiền đã thanh toán.

**Thực tế: PASS** đọc báo cáo cuối run với 2 đơn/46.000đ. CSV đã tải **trước R02**, vì vậy dòng cuối đúng là `Tổng,1,0,0,23000`; header `Ngày,Số đơn,Đã giao,Đã huỷ,Chi phí vận chuyển (VND)`. Đây không phải CSV của snapshot 2 đơn.

- CSV: `C:\Users\phamd\Downloads\bao-cao-don-hang_2026-09-21_2026-10-20.csv`.
- Excel: `C:\Users\phamd\Downloads\bang-ke-doi-soat_BKDS-20260921-20261020-94A0C2CA.xlsx`; đã nhận download/toast, UI bảng kê 0 biến động, 1 đơn đang xử lý tại thời điểm tải. Chưa kiểm tra từng cell workbook hoặc print/PDF.

### HP-10 — Bảng giá và calculator

- Business `/dashboard/pricing`: kiểm tra base `10.000đ`, `2.000đ/km`, Express ×1.5, peak ×1.5 (07–09h, 17–19h), rain theo các ngưỡng hiển thị, demand và cap hiển thị.
- Admin `/admin/pricing`: nhập khoảng cách **10 km**, STANDARD. Expected calculator trong chính sách đang dùng: bình thường `30.000đ`; peak `45.000đ`; rain 4 mm/h `33.000đ`; peak + rain + demand 2 `54.000đ`.
- **PASS** trang đọc và bốn giá calculator. Tab phí: đã đọc Bronze 0%/10%, Silver 3%/9%, Gold 5%/8%, Diamond 8%/7%, return fee 50%. Không lưu thay đổi giá hoặc lập lịch chính sách mới; calculator không chứng minh mọi quote live sử dụng cùng tổ hợp.

### HP-11 — Promotion: preview → draft → active → phát voucher

| Input form | Giá trị đã nhập |
| --- | --- |
| Name / description | `TEST-HP-20261020-PROMO` / `Local browser happy path campaign` |
| Trigger / per enterprise | `BULK_GRANT` / `1` |
| Completed orders minimum | Xóa giá trị mặc định `10`, để không áp điều kiện này |
| Discount / minimum base fee | FIXED `5000 VND` / `10000 VND` |
| Quota / budget | `5` / `25000 VND` |
| Start / end theo form | `2026-10-20T22:15` / `2026-11-19T22:15` |
| Voucher validity | `30` ngày |
| Tier / service / enterprise | Tất cả, không nhập UUID tùy ý |

1. Admin `/admin/promotions`, thêm form trên; **Preview**. Expected số enterprise đủ điều kiện, số voucher và chi phí không vượt quota/budget.
2. **Tạo**: expected DRAFT; mở chi tiết và **Kích hoạt**: expected ACTIVE.
3. **Phát ngay** và xác nhận dialog. Expected nếu campaign thực sự trong thời gian chạy: issued tăng đúng preview; Business đủ điều kiện thấy voucher; phát lặp không vượt max-per-enterprise/quota. Nhánh phát lặp thuộc phase 2.

**Thực tế:** preview **1 enterprise / 1 voucher / 5.000đ**; tạo/kích hoạt **PASS**, campaign ID `58fe4b04-ab0b-4bef-86a2-2a6497dfad2c`. Không mặc định 5 business demo đều thuộc candidate pool. **Phát voucher BLOCKED bởi F-02**: issued vẫn 0, Business chưa có voucher; không áp voucher vào quote. Không test redeem/revoke/budget concurrency.

Browser bị treo khi điều khiển native confirm; người dùng đã tự nhấn OK, Gateway có request grant. Sau đó đã kiểm tra UI/DB chỉ đọc, không phát thêm để che lỗi. Nếu chạy lại happy path trước khi sửa timezone contract, dùng campaign mới có **start ngày trước đó** và end trong tương lai so với cả hai clock, ghi rõ workaround; lần chạy dùng workaround này **chưa được thực hiện**.

### HP-12 — KYC, sự cố và Agent: chỉ kiểm tra phần có điều kiện

- `/admin/kyc`: mở pending/approved và đọc danh sách. Seed có 5 driver/5 business APPROVED, không có hồ sơ pending hợp lệ; danh sách approved driver đã render. **PARTIAL**, chưa duyệt/từ chối. Fixture có doc placeholder/không có giấy tờ thật nên không dùng làm bằng chứng xác minh danh tính hay upload. Chưa thử từng filter business.
- `/admin/incidents`: đã mở danh sách rỗng. **PARTIAL** phần đọc; chưa tạo tai nạn/hỏng xe vì sẽ làm lệch happy path hiện tại.
- `/admin/arrival-exceptions`: đã mở trang; chưa xác nhận đầy đủ nội dung sau load hoặc xử lý yêu cầu. **NOT RUN** cho approval/rejection.
- Panel Agent tại điều phối hiện **“Agent đang tắt. Chưa có kết quả runtime để hiển thị.”**: **BLOCKED** cho reasoning/proposal/approve, chỉ xác nhận trạng thái tắt render đúng. Không dùng mock để báo Agent PASS.
- Assistant AI: không bật Gemini key ở local; **BLOCKED** cho hỏi đáp/tool actions. Không thử trợ lý tài chính.

## 8. Các phát hiện cần xử lý trước khi nghiệm thu rộng

### F-01 — Đơn vị kích thước danh mục xe không nhất quán

- **Tái hiện:** mở `/admin/vehicle-categories`; seed VAN hiện `300m × 160m × 160m`, thể tích **7.680.000 m³**. Chi tiết xe/tài xế cùng bộ giá trị hiển thị **cm**. Danh mục nhập `3 × 1.6 × 1.6` hiển thị 7.68 m³ nhưng payload không đổi đơn vị.
- **Source đã xác định:** `src/app/(admin)/admin/vehicle-categories/page.tsx::handleSubmit` gửi thẳng `boxLength/boxWidth/boxHeight`; row nhân trực tiếp và thêm nhãn m. Dispatcher/packing dùng contract cm và có phép đổi sang m/m³.
- **Ảnh hưởng:** dễ cấu hình xe nhỏ/lớn sai hệ số 100 mỗi chiều, làm sai khả năng xếp hàng. CRUD thành công không đủ để kết luận packing đúng.
- **Hướng sửa cần review sau:** thống nhất contract cm và convert ở UI nếu nhập m; đối chiếu dữ liệu đã lưu trước khi migrate, không đổi nhãn hoặc nhân toàn bộ DB một cách mù quáng. **Chưa sửa source** trong nhiệm vụ kiểm thử.

### F-02 — ACTIVE nhưng chưa nằm trong giờ chạy do datetime thiếu timezone

- Form local hiển thị start `20/10 22:15`; DB lưu timestamp `2026-10-20 22:15:00`. Container Order ghi nhận `2026-10-20T15:33:19+00:00` khi chẩn đoán; cùng thời điểm ở máy là 22:33 UTC+7.
- `src/lib/promotions.ts::promotionRequestFrom` gửi `form.startsAt` không offset. `PromotionIssuer.bulkGrant` lấy `LocalDateTime.now()` và kiểm tra `PromotionCampaign.runningAt`; start đang ở tương lai theo clock UTC của service nên không đủ điều kiện phát (`PROMOTION_NOT_RUNNING` theo nhánh source).
- **Kết luận:** status ACTIVE chỉ là đã kích hoạt, không bảo đảm đang trong khoảng thời gian phát. Issued thực tế 0; không có bằng chứng voucher được cấp.
- **Hướng sửa cần review:** thống nhất Instant/offset trên API và business ZoneId khi hiển thị/tính kỳ; kiểm thử thời điểm biên và DST nếu hỗ trợ nhiều vùng. Đổi giờ hệ điều hành để làm test xanh sẽ che contract sai.

### F-03 — History gắn nhãn tài xế “đã bàn giao” trong đơn đang chạy

- `/dashboard/history` của `ORD-583766-A6D7` hiện **“Vector Driver 03 (đã bàn giao)”**, tooltip không còn phụ trách, trong khi Simulator Driver 03 BUSY, manifest IN_PROGRESS, order IN_TRANSIT; chưa thực hiện handoff.
- **Điểm code không nhất quán đã đọc:** `history/page.tsx` so sánh mọi history driver với `order.driverId` để phân loại previous. `src/lib/order.ts::getAssignedDriverIdsForOrder` và `getActiveDriverIdsForOrder` đã hỗ trợ `shipmentUnits[].driverId`/history. Chưa chụp payload list để xác nhận đầy đủ mọi trường trả về, nên không kết luận backend đã mất assignment.
- **Expected:** driver đang thực hiện kiện phải được hiển thị là hiện tại; chỉ gắn đã bàn giao khi có căn cứ lifecycle. Dùng cùng resolver có xét unit/manifest sau khi review contract.

### F-04 — Sau rebuild, driver của run cũ AVAILABLE dù manifest chưa kết thúc

Driver 02 của đơn đầu local được thấy AVAILABLE sau restart/rebuild trong khi manifest cũ vẫn IN_PROGRESS. R02 được tạo mới sau build và giữ BUSY đúng tới điểm dừng. **Chưa xác định nguyên nhân**; chưa chứng minh seeder, restart consumer hay reconcile nào đã đổi status. Không dùng run này để khẳng định recover/restart an toàn. Cần case riêng ghi DB/event trước–sau, dùng cùng version, theo dõi replay seed và active manifest reconciliation.

### F-05 — Các giới hạn khác

- Ảnh POD placeholder không tải được trên Business: cần asset fixture/luồng upload hợp lệ rồi mới nghiệm thu proof. Chuyển trạng thái pickup vẫn đã được kiểm chứng.
- **Copy tracking link** hiển thị toast đã sao chép, nhưng clipboard tool trả chuỗi rỗng. Public tracking page chưa mở được; đây là giới hạn quan sát của tool, chưa đủ bằng chứng để gắn lỗi chức năng copy.
- Category delete chỉ có toast chưa hoàn thiện theo source. Không đánh dấu delete PASS.
- Fresh DB bootstrap cần can thiệp schema có kiểm soát như phần 2.4. Đây là khoảng trống khả năng dựng môi trường từ đầu, khác với kết quả chạy trên volume đã chuẩn bị.

## 9. Ma trận phủ chức năng và hướng dẫn phần chưa chạy

Các dòng NOT RUN/BLOCKED dưới đây là công việc còn lại. Tài liệu không chứng nhận toàn bộ sản phẩm đạt E2E.

| Khu vực | Mức đã chạy | Để manual chạy tiếp / expected chính |
| --- | --- | --- |
| Login/logout Admin, Business | PASS phạm vi HP-02 | Hết hạn token, nhiều phiên, sai quyền: phase 2; không dùng tài khoản thật |
| Register Business, forgot password, đổi contact/password | NOT RUN / cần OTP hoặc email provider | Dùng inbox/phone fixture thuộc quyền tester, điền form, tự hoàn tất OTP; expected trạng thái xác minh và route đúng. Không có OTP mẫu hoặc tài khoản đã tạo từ flow này để cung cấp |
| Account, saved addresses | PASS phần HP-03/04 | Delete, upload avatar/docs và enterprise resubmit chưa chạy |
| Tạo đơn một kiện STANDARD COD0 | PASS đến ARRIVED | Multi-unit, Express, import file, split nhiều driver, reroute chưa chạy |
| Cancel trước pickup | PASS một đơn dev ban đầu | `ORD-428244-43B8` đã tạo rồi hủy qua UI, order/unit CANCELED; nằm ở DB dev, không thuộc tổng 2 đơn local. Chưa lặp lại cancel trên current local build |
| Cancel sau pickup, return, handoff, rating | NOT RUN | Dùng run riêng; return/rating cần lifecycle terminal, có thể chạm settlement nên tách khỏi phạm vi hiện tại |
| Điều phối tự động, accept, GPS, stop progression | PASS bounded HP-01 | Manual assign/reorder stops, decline/timeout, add-on, recovery cần run riêng; kiểm tra ràng buộc capacity và thứ tự pickup trước delivery |
| Business active tracking / history | PASS đọc trạng thái, có F-03 | Driver marker/map chạy; public tracking chưa xác minh qua clipboard. Chạy thủ công: Copy link → mở cửa sổ riêng không đăng nhập → expected chỉ dữ liệu được phép của đúng token |
| Chat / thông báo web | PASS phần HP-08 | Chat hai chiều, attachment, WebRTC, Expo push chưa chạy |
| Báo cáo / bảng kê đọc, export | PASS/PARTIAL theo HP-09 | Mở CSV/Excel đối chiếu đúng thời điểm export; print/PDF, workbook từng cell chưa kiểm tra |
| Pricing/calculator/fees | PASS đọc và preview | Save/schedule policy chưa chạy. Nếu chạy riêng, dùng ngày hiệu lực hợp lệ theo rule báo trước, preview diff, kiểm tra quote tại biên |
| Promotion/voucher | PARTIAL, grant BLOCKED F-02 | Sửa contract giờ hoặc ghi workaround; grant → Business voucher list → quote có giảm đúng; không tạo payment để chứng minh redeem |
| Loyalty tiers / monthly vouchers | PARTIAL đọc hạng, NOT RUN issuance | Cần lịch sử đơn hợp lệ và kỳ xác định; không seed giả DELIVERED để báo E2E PASS |
| Admin resource overview/users | PASS đọc và HP-05 | Force logout thực tế, status/role isolation: phase 2 |
| Vehicle category / đăng ký xe | PASS CRUD giới hạn, F-01 | Driver create cần IAM identity mới hợp lệ; category delete chưa triển khai |
| KYC / incidents / arrival exceptions | PARTIAL/NOT RUN theo HP-12 | Hồ sơ pending thật trong test env; đọc docs → approve/reject với lý do; accident/exception có driver/order liên quan trong run riêng |
| Admin account/notifications | NOT RUN riêng vai trò | Tái sử dụng thao tác tương ứng Business, kiểm tra ownership và không rò thông báo chéo tài khoản |
| `/admin/vehicles` | Source là redirect | `VehiclesPageRedirect` chuyển `/admin/drivers`; chưa xác minh riêng bằng browser |
| `/admin/bookings`, `/admin/tasks` | Source là trang deprecated | Chỉ thông báo chuyển module sang Dispatcher; không có CRUD hiện tại để nghiệm thu tại hai URL này |
| Agent runtime / AI assistant | BLOCKED cấu hình local | Bật runtime/key theo môi trường test có kiểm soát rồi chạy riêng; không dùng mock thay E2E |
| Wallet, finance, withdraw, revenue settlement, payment review | EXCLUDED mutation | Chỉ báo cáo/bảng kê read-only như trên; không click xác nhận thu/chi/hoàn tiền |

### Source map cho các luồng bổ sung

Root web bên dưới là `vector-admin-web/`; root IAM là `vector-backend/iam-service/src/main/java/fit/iuh/se/iamservice/`; root Fleet là `vector-backend/fleet-service/src/main/java/iuh/fit/se/fleetservice/`; root Order là `vector-backend/order-service/src/main/java/fit/iuh/se/orderservice/`.

| Luồng | File / hàm tham gia, theo source đã đọc |
| --- | --- |
| Profile | Web `src/components/account/AccountView.tsx`, `src/features/auth/api/authApi.ts`; IAM `controller/AccountController.java::updateProfile`, `service/impl/AuthServiceImpl.java` |
| Address book | Web `src/components/account/SavedAddressBookCard.tsx::handleCreate`, `handleUpdate`, `handleSetDefault`, `src/store/api/savedAddressApi.ts`, `src/components/ui/SavedAddressQuickPick.tsx`; IAM `SavedAddressController.java`, `SavedAddressServiceImpl.java::create`, `update`, `setDefault` trong controller/service/impl tương ứng |
| Admin user lock/unlock | Web `src/app/(admin)/admin/users/page.tsx::submitLock`, `submitUnlock`, `src/store/api/iamApi.ts`; IAM `controller/AdminUserController.java`, `service/impl/AdminUserServiceImpl.java` |
| KYC | Web `src/app/(admin)/admin/kyc/page.tsx`; IAM `controller/AdminKycController.java`, `service/impl/AdminKycServiceImpl.java` |
| Category / vehicle | Web `src/app/(admin)/admin/vehicle-categories/page.tsx::handleSubmit`, `src/app/(admin)/admin/drivers/page.tsx::handleVehicleSubmit`, `handleDriverSubmit`, `src/store/api/fleetApi.ts`; Fleet `controller/VehicleCategoryController.java`, `controller/VehiclesController.java`, `service/impl/VehiclesServiceImpl.java::create`, `update` |
| Chat | Web `src/components/chat/OrderChatWidget.tsx`; `vector-backend/chat-service/src/chat/chat.gateway.ts`, `chat.controller.ts`, `chat.service.ts::saveMessage`, `getMessagesForOrder`, `order-participants.service.ts`; lưu Mongo và kiểm tra người tham gia đơn |
| Notification | Web `src/hooks/useNotificationSocket.ts`, `src/store/api/notificationApi.ts`, `src/components/notifications/NotificationListView.tsx`, `NotificationDetailView.tsx`; `vector-backend/notification-service/src/notification/notification.consumer.ts`, `notification.service.ts::createAndNotify`, `markAsRead`, `markAllAsRead`, `notification.gateway.ts` |
| Reports | Web `src/app/dashboard/reports/page.tsx::ReportsPage`, `src/store/api/orderApi.ts`; tổng hợp theo dữ liệu order và filter của Business; không coi số tổng hợp là ledger tiền |
| Statements | Web `src/app/dashboard/statements/page.tsx::exportXlsx`; Order `controller/BusinessStatementController.java`; downstream payment chỉ đọc trong run |
| Pricing / promotions | Web `src/app/(admin)/admin/pricing/page.tsx`, `src/app/dashboard/pricing/page.tsx`, `src/lib/promotions.ts::promotionRequestFrom`, `previewPromotionDraft`, `createPromotion`, `changePromotionStatus`, `grantPromotion`; Order `controller/AdminPromotionController.java`, `service/promotion/PromotionCampaignService.java`, `PromotionIssuer.java::bulkGrant`, `PromotionCampaign.java::runningAt` |
| Voucher list / tier | Web `src/app/dashboard/vouchers/page.tsx`, `src/store/api/loyaltyVoucherApi.ts`, `src/components/account/MembershipTierCard.tsx`; Order `controller/EnterprisePromotionController.java`, `EnterpriseLoyaltyController.java`, `TierController.java` |

## 10. Cách ghi kết quả và chạy lại mà không làm sai dữ liệu

### Checklist một lần manual run

1. Ghi commit/image, URL, giờ máy và giờ container, DB local nào đang dùng; đủ service/consumer hoạt động.
2. Dùng hậu tố mới (`TEST-HP-YYYYMMDD-R03`), biển số mới nếu tạo xe; không đổi credential mặc định của người khác.
3. Kiểm tra driver AVAILABLE **và không có manifest cũ đang chạy**. Không chọn Driver 02 của run trước chỉ dựa vào badge AVAILABLE (F-04), không chọn Driver 03 đang BUSY.
4. Chạy HP-02 → HP-04 → HP-01; ghi mã order/unit/manifest thật. Chờ UI/event projection hoàn tất trước bước tiếp theo, không bấm lặp khi đang loading.
5. Chạy HP-08 → HP-10; sau đó HP-05/06/07/11 nếu cần kiểm tra quản trị. Với F-01/F-02, ghi FAIL/BLOCKED đúng điều kiện thay vì cưỡng ép kết quả.
6. Chụp screenshot có mã đơn và trạng thái, giữ timestamp/export; không chụp token/secret. Record kết quả từng bước ngay khi chạy.
7. Dừng đúng ranh giới payment; ghi những nhánh chưa chạy. Tài liệu này dùng PASS cho từng bước đã thấy, không đặt một nhãn PASS chung cho toàn hệ thống.

Mẫu biên bản copy cho run mới:

```text
Run ID:
Tester / local time / service time zone:
Web commit / backend commit / image tags:
Environment / URLs:
Case ID / sample input:
Order / unit / manifest / driver:
Steps performed:
Expected result:
Actual UI result / timestamp:
Result: PASS | FAIL | PARTIAL | BLOCKED | EXCLUDED | NOT RUN
Evidence file / export snapshot:
Issue / condition to retest:
```

**Dữ liệu còn lại sau run:** hai đơn local chưa terminal, hai manifest còn IN_PROGRESS; R02 Driver 03 BUSY; tên Business 01/sổ địa chỉ/danh mục/xe mới còn lưu; Business 05 đã được mở khóa; campaign ACTIVE nhưng chưa phát voucher. Không tự xóa volume hoặc sửa DB thành DELIVERED để dọn test. Đơn dev `ORD-428244-43B8` đã được hủy và container dev đã dừng.

Stack local đang được giữ để mở UI đối chiếu. Khi không dùng nữa có thể dừng đúng project riêng, giữ volume:

```powershell
$e2eCompose = Join-Path $env:TEMP 'vector-browser-hp-20261020\compose.private.json'
docker compose -f $e2eCompose stop
```

Không thêm `-v`, không prune, không reset schema. Dừng ba terminal web/simulator nếu cần giải phóng cổng. Khi restart, phải kiểm tra F-04 trước khi chạy đơn mới.

## 11. Phase 2 và đánh giá kiến trúc

Happy path hiện tại chứng minh request/UI → nhiều service → broker → projection → UI có thể đi đến ARRIVED bằng dữ liệu gõ tay. Chưa đo SLA độ trễ, tải, availability 24/7, security audit hay phục hồi sự cố. Các case cần chạy sau khi ổn định F-01/F-02/F-03:

- **Validation/ownership:** số âm, kích thước rỗng, thiếu suggestion tọa độ, sai OTP, tài khoản khóa, đổi role/token hết hạn, đọc đơn/chat/thông báo của tenant khác.
- **Dispatch:** driver từ chối/offer hết hạn, GPS stale, ngoài geofence (đã tình cờ quan sát 126 m bị từ chối, chưa có bộ regression), xe thiếu tải/thể tích, nhiều kiện/driver, chạy solver đồng thời, manual override.
- **Event consistency:** phát lại event/duplicate, out-of-order, consumer downtime, DLQ/retry và outbox recovery; phải đối chiếu không nhân đôi assignment/history/notification, không chỉ kiểm tra queue tồn tại.
- **Lifecycle:** cancel trước/sau pickup, hỏng xe/tai nạn, handoff, delivery exception/return; tách phần tiền và chạy với phạm vi riêng nếu cần terminal state.
- **Time/concurrency:** promotion start/end, timezone UTC/+7, quota/budget cạnh tranh, phát lặp max-per-enterprise, lịch pricing hiệu lực; không chờ cron rồi suy ra idempotency.
- **Frontend/realtime:** mất socket/kết nối lại, reload ở mỗi trạng thái, chat hai chiều, public token tracking, asset upload/POD thật, mobile driver và call permissions.

Các luận điểm kiến trúc có thể dùng khi trình bày, kèm giới hạn bằng chứng:

| Quyết định / trade-off | Lập luận và giới hạn |
| --- | --- |
| Event-driven projection | Tách service giảm phụ thuộc đồng bộ; UI có độ trễ hội tụ như nhiều quầy cập nhật cùng một phiếu giao. Cần idempotency/outbox/DLQ và đo lag; một happy path không chứng minh exactly-once hoặc tự hồi phục |
| Stack local tách DB/broker | Tái lập và tránh nhiễu dữ liệu dev, không tốn thêm Neon/Atlas cho test; đổi lại 16 container tốn RAM/CPU, OSRM + Java build nặng. Không đại diện topology HA/chi phí production |
| Simulator thay mobile | Có ích để kiểm tra driver identity, GPS/geofence và lifecycle nhanh; không thay camera, push, GPS thực địa, network mobile hay xác thực upload |
| Gateway kiểm tra quyền | Giảm phân tán rule ở biên; vẫn cần service kiểm tra ownership/quyền nội bộ, mạng riêng và secret lifecycle. Chưa có phép thử đủ để tuyên bố perimeter-only là an toàn |
| Tách read report khỏi settlement | Có thể kiểm thử số liệu đơn và export mà không chuyển tiền; chưa chứng minh ledger/đối soát tài chính chỉ từ báo cáo bằng 0 |
| Bootstrap và clock contract | Có thể nêu là phạm vi kỹ thuật cần hoàn thiện, kèm F-02 và kế hoạch migration tự động. Không dùng lý do đồ án để coi lỗi đang tái hiện là chấp nhận được |

**Điều kiện nghiệm thu tiếp:** chuẩn hóa đơn vị xe và datetime, xác minh nhãn driver ở history, chạy fresh DB migration tự động, rồi chạy lại happy path và phase 2 có log/event/evidence. Kết quả hiện tại là bằng chứng của phạm vi đã nêu, chưa phải chứng nhận hoàn tất mọi chức năng ngoài thanh toán.
