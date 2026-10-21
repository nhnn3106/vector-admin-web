# Manual E2E — Dispatcher Agent, VRP và Human Approval

Ngày thực hiện **21/10/2026**, múi giờ người kiểm thử **Asia/Bangkok / UTC+7**. Workspace `D:\KLTN\project`. Đây là hướng dẫn thao tác trên browser với dữ liệu gõ tay; kết quả chạy thực tế được tách riêng ở cuối file.

> **Cách dùng giao diện đã rút gọn:** tại Dispatch, tìm **Đề xuất điều phối → Xem đề xuất**. Chọn đơn cần xem; giao diện hiện tên tài xế, biển số và thời gian dự kiến. **Gửi lời mời → Xác nhận** để chọn phương án; **Từ chối** để bỏ qua. Nút mũi tên xoay cập nhật trạng thái. “Đang chờ tài xế nhận chuyến” tương ứng OFFERED; “Tài xế đã nhận chuyến” mới là đã nhận. Mở **Lịch sử xử lý** để xem tên tài xế, mã chuyến và giờ cập nhật; **Điều kiện đã kiểm tra** để xem các kiểm tra bằng tiếng Việt tại thời điểm phân tích; **Vì sao có đề xuất này?** để xem chuyến trước và lý do. Khi mở mọi chi tiết, không hiển thị UUID, mã bằng chứng hay enum thô. Các tên nút “Phê duyệt”, “Đọc lại receipt”, “Thông tin đối chiếu” và ảnh ở biên bản phía dưới là bằng chứng của giao diện cũ; backend contract không đổi.

## 1. Phạm vi và điều kiện PASS

Luồng chính: **tạo đơn → offer bị từ chối/hết hạn → RETRY_EXHAUSTED → event/outbox → Agent Case/Run → advisory VRP → Admin phê duyệt → OFFERED**. Luồng thứ hai: Admin từ chối một phương án và đọc lại receipt.

**Agent không tự gán chuyến.** Advisory/Decision giữ `executionAuthority=false`; Human Approval có kiểm tra lại dữ liệu mới tạo offer. `OFFERED` chưa phải tài xế đã Accept, `ASSIGNED`, giao thành công hoặc thanh toán.

- **PASS**: đã thao tác và nhìn thấy kết quả tương ứng; không suy từ unit test sang E2E.
- **FAIL/BLOCKED**: ghi đúng lỗi hoặc điều kiện thiếu. `Run SUCCEEDED` có thể trả mô phỏng INFEASIBLE/INCOMPLETE; chỉ đạt happy path có phương án khi thực sự có proposal hợp lệ.
- **NOT RUN**: hướng dẫn/expected cho lần chạy sau, chưa phải kết quả thực tế.
- **EXCLUDED**: thanh toán, nạp/rút, xác nhận thu tiền, hoàn tất giao có settlement; LLM provider bên ngoài chưa được bật trong run này.

Không dùng `agentUiMock` để kết luận backend PASS. Không INSERT Case/Run/Decision/outbox giả hoặc sửa manifest thành RETRY_EXHAUSTED để vượt luồng.

## 2. Môi trường local đã chuẩn bị

| Thành phần | Địa chỉ / định danh |
| --- | --- |
| Admin | `http://localhost:3000/login`, rồi `/admin/dispatch#dispatcher-agent` |
| Business | `http://localhost:3001/login` |
| Driver Simulator | `http://localhost:9091/` |
| Gateway | `http://127.0.0.1:28080` |
| Docker project / prefix | `vector-browser-hp-20261020` / `browser-hp-` |
| Business Dispatcher DB | `dispatcher-browser-hp`, trong PostgreSQL local của project trên |
| Agent storage | DB riêng `agent_browser_hp_20261021`, cùng PostgreSQL local |
| Agent runtime | Tích hợp trong container Dispatcher; không cần mở thêm port Agent ra host |

Tài khoản local:

| Vai trò | Phone / password |
| --- | --- |
| Admin thao tác UI | `0900000000` / `admin` |
| Business 01 | `0900000101` / `VectorDemo123!` |
| Driver 01…05 | `0900000201`…`0900000205` / `VectorDemo123!`; Simulator tự lấy simulator-token |
| Service reader riêng | `0900000001` / `admin`, `agent-reader@vector.test`, chỉ dùng fixture local |

Service reader có identity SUPER_ADMIN riêng để đăng nhập UI không thu hồi service token do single-session. Đây là fixture chuẩn bị môi trường, không phải kết quả kiểm thử đăng ký/OTP. Không dùng credential demo này cho deployment thật.

Compose riêng đang lưu ở `C:\Users\phamd\AppData\Local\Temp\vector-browser-hp-20261020\compose.private.json`. Secret Agent ở `agent.private.json` cùng thư mục; **không commit, in nội dung hoặc chia sẻ hai file này**. Không dùng Compose mặc định của backend vì có thể trỏ tới Neon/Atlas của nhóm. Nếu Temp bị dọn, phải chuẩn bị lại cấu hình/identity/schema; tài liệu này không tự tái tạo secret bị mất.

```powershell
$agentCompose = Join-Path $env:TEMP 'vector-browser-hp-20261020\compose.private.json'
Test-Path -LiteralPath $agentCompose
docker compose -f $agentCompose up -d --no-build
docker compose -f $agentCompose ps
```

Web dùng env giống hướng dẫn E2E ngày 20/10: API Gateway `http://127.0.0.1:28080`; `AGENT_E2E_GATEWAY_URL=disabled`, `NEXT_PUBLIC_AGENT_E2E_REALM=disabled` để `.env.local` cũ không chuyển sang cổng 18080. Chạy `npm run dev:admin` và `npm run dev:business` tại `vector-admin-web`. Mở web bằng **localhost**, không đổi sang 127.0.0.1 khi dev resources chưa nằm trong allowed origins.

Simulator cần chạy **source hiện tại** tại `vector-backend/driver-simulator`, env `API_GATEWAY_URL=http://127.0.0.1:28080` và `INTERNAL_API_KEY` từ cấu hình local. Hướng dẫn nạp key và lệnh `node index.js` nằm ở phần 2 của file E2E tổng. Sau restart phải thấy 5/5 Fleet profiles, cả Location/Dispatch socket kết nối. Source hiện tại refresh token và gửi heartbeat vị trí; process cũ không tự nạp code mới.

### 2.1. Cấu hình Agent cần có trước khi tạo đơn

Các giá trị không chứa secret đang dùng:

```dotenv
AGENT_RUNTIME_OPT_IN=true
AGENT_ENABLED=true
AGENT_LLM_ENABLED=false
AGENT_RETENTION_ENABLED=false
AGENT_VRP_SIMULATION_ENABLED=true
AGENT_STORAGE_HOST=postgres
AGENT_STORAGE_PORT=5432
AGENT_STORAGE_DATABASE=agent_browser_hp_20261021
AGENT_STORAGE_USERNAME=browser_agent_runtime
AGENT_STORAGE_SSL=false
AGENT_PRODUCER_HOST=postgres
AGENT_PRODUCER_PORT=5432
AGENT_PRODUCER_DATABASE=dispatcher-browser-hp
AGENT_PRODUCER_USERNAME=browser_agent_reader
AGENT_PRODUCER_SSL=false
AGENT_ORDER_ORIGIN=http://order-service:8083
AGENT_FLEET_ORIGIN=http://fleet-service:8082
AGENT_LOCATION_ORIGIN=http://location-service:8085
AGENT_ROUTING_ORIGIN=http://ai-routing-service:8087
MANIFEST_MAX_REDISPATCH_ATTEMPTS=1
```

Các key bí mật phải được cấp riêng: `AGENT_STORAGE_PASSWORD`, `AGENT_PRODUCER_PASSWORD`, `AGENT_RABBITMQ_URL`, `AGENT_SERVICE_ACCESS_TOKEN`, `AGENT_SIMULATION_INTERNAL_API_KEY`. Không dùng chuỗi placeholder như token thật. Service token phải do IAM cấp, không tự ký JWT. Token hết hạn thì đăng nhập lại service account và cập nhật runtime, không đăng nhập bằng identity Admin đang thao tác UI.

`MANIFEST_MAX_REDISPATCH_ATTEMPTS=1` là cấu hình **test local** để rút ngắn đường đến exhaustion; tối đa offer attempt thông thường là initial + retry. Không thay production mặc định hoặc giả định mọi run sẽ có đúng hai nút Reject: scheduler/add-on/timeout có thể đã tiêu thụ một lần trước đó.

### 2.2. Schema và quyền đã chuẩn bị

- Agent DB mới được migrate bằng ba migration source: `AgentFoundationSchema1791763200000`, `AgentFoundationIntegrity1791763200001`, `AgentDecisionStorage1791763200002` trong transaction. Migration owner riêng `browser_agent_owner`; runtime là non-superuser, không tự synchronize/migrate/drop schema.
- `browser_agent_reader` chỉ CONNECT/USAGE/SELECT trên 5 bảng Dispatcher mà safety check yêu cầu, có `default_transaction_read_only=on`; không dùng writer credential của Dispatcher làm producer reader.
- Runtime storage được cấp DML cần thiết trên Agent tables; `agent_decisions` chỉ đọc/insert, có immutable guards. Không bỏ guard để chạy test.
- Broker user `browser_agent` riêng; queue `dispatcher.agent.redispatch_exhausted.v1`, quorum DLQ `.dead`, binding `vector.events` / `dispatch.redispatch_exhausted.v1`.
- Business DB phải có **`agent_approval_receipts`**, do migration `AgentApprovalReceipts1760000000004`. AppModule đã được bổ sung đăng ký migration này; startup healthy nhưng thiếu bảng vẫn làm receipt GET trả 503.
- Gateway Agent read và approval phải cùng business realm. Approval còn đối chiếu producer DB/origin; không trộn Agent storage/Order/Fleet của hai stack.

**Readiness gate:** Admin mở Dispatch, cuộn tới link **Dispatcher Agent · Case mới nhất / Phê duyệt**. Runtime mới trống phải hiện **“Chưa có case RETRY_EXHAUSTED được Agent tiếp nhận.”** Nếu hiện Agent đang tắt/không khả dụng/forbidden thì dừng ở precondition; chưa bắt đầu tạo case. Endpoint `/api/v1/agent/status` có auth phải báo `AGENT_READY`; request không token tới `/api/v1/wallets/user/1` vẫn phải 401. Các kiểm tra HTTP này là kiểm tra setup, không thay thao tác người dùng trong case.

## 3. Dữ liệu gõ tay

Đổi hậu tố run khi lặp lại, ví dụ `TEST-AGENT-20261021-R02`. Không copy UUID từ bảng kết quả vào run mới.

| Field | Input mẫu |
| --- | --- |
| Pickup | Chọn suggestion `Bưu điện Trung tâm Sài Gòn, Thành phố Hồ Chí Minh, 71000, Việt Nam`; có thể dùng địa chỉ mặc định đã lưu của Business 01 |
| Pickup label | `TEST-AGENT-20261021-PICKUP` |
| Delivery search | `268 Lý Thường Kiệt, Thành phố Hồ Chí Minh` |
| Delivery suggestion | `KLU Asia - Thạc sĩ Quản lý Logistics và Chuỗi Cung ứng Toàn cầu, Thành phố Hồ Chí Minh, 72500, Việt Nam` |
| Delivery label | `TEST-AGENT-20261021-DELIVERY` |
| Recipient / phone | `TEST-AGENT-20261021 Receiver` / `0900000097` |
| Note | `TEST-AGENT-20261021: retry exhausted and human approval.` |
| Service / method | STANDARD / Người nhận trả COD |
| Parcel | `TEST-AGENT-20261021-BOX`, 1 kiện, 1 kg, 20 × 20 × 20 **cm**, giá trị khai báo 0, không dễ vỡ |
| Voucher | Không chọn voucher cho case Agent; test khuyến mãi được ghi riêng |
| Reject reason của Human Approval | `TEST-AGENT-20261021: reject alternative route for manual E2E.` |

Expected kiện: **0.008 m³**. Snapshot quote buổi sáng run đầu là **32.000đ**, gồm base 21.000đ và phụ phí cao điểm 11.000đ, route khoảng **5.6 km / 7 phút**. Đây là quote vận chuyển Business; **không bằng** tổng route VRP từ vị trí tài xế đến pickup rồi delivery. Không cố định giá/ETA cho lần chạy khác.

## 4. AG-01 — Happy path advisory thật

| Bước | Thao tác manual | Expected / điều kiện quan sát |
| --- | --- | --- |
| 1 | Đăng nhập Admin và Business trên hai cổng. Focus input, Ctrl+A trước khi gõ để tránh nối autofill | Đúng vai trò; Agent đạt readiness gate |
| 2 | Simulator kiểm tra ít nhất **3 cặp driver/xe** AVAILABLE, APPROVED, không khóa, xe ACTIVE và ghép đúng hai chiều, GPS mới | Có tài xế cho offer/retry và còn ứng viên thay thế. Không chỉ nhìn badge AVAILABLE nếu driver còn manifest cũ |
| 3 | Nếu cần kéo marker của các driver rảnh gần pickup; không dùng driver đang có đơn cũ | Lat/Lng mới và xe hiện trên bản đồ Admin; không tắt GPS/geofence. Restart simulator làm vị trí RAM quay về fixture mặc định |
| 4 | Business gõ tuyến, chọn suggestion, nhập recipient/note, mở khai báo kiện và điền mẫu phần 3 | Quote xong; đúng 1 kiện/1 kg/0.008 m³, COD hàng 0 |
| 5 | Bấm Tạo Đơn Hàng một lần | Có mã order/unit thật, unit CREATED; ghi mã vào biên bản |
| 6 | Admin làm mới Dispatch; dùng offer scheduler đã tạo, hoặc Điều Phối Tự Động nếu còn đơn chờ và chưa có offer | Đúng đơn nằm trong OFFERED; không điều phối lặp hoặc accept add-on nhầm manifest cũ |
| 7 | Simulator tìm card chứa đúng offer và bấm **Reject**; nếu có retry mới, tiếp tục Reject đúng offer của cùng đơn | Các offer REJECTED, stop CANCELED; cuối cùng native Dispatcher đặt `offer_resolution=RETRY_EXHAUSTED` và phát event. Timeout cũng là trigger hợp lệ nhưng phải ghi đúng, không ghi mọi lần là đã click Reject |
| 8 | Admin bấm link Agent, chờ polling; có thể reload một lần sau khi event đã phát | Case gắn source manifest, Run PENDING/RUNNING rồi SUCCEEDED; có stored advisory, timestamp và evidence refs |
| 9 | Đọc VRP proposals và mở **Ràng buộc đã kiểm chứng** | FEASIBLE có tối đa 3 phương án; driver/vehicle/order/unit đúng; pickup trước delivery; distance nguồn OSRM, ETA ước tính, TTL có thật |
| 10 | Chưa bấm approval: kiểm tra không có offer mới do chính Agent tạo | Advisory chỉ đọc, không thay unit/assignment; approval riêng ở AG-02 |

Nếu nhận INCOMPLETE/UNAVAILABLE/INFEASIBLE, ghi lý do UI; không coi phương án rỗng là happy path có proposal. Không có baseline thì không báo “tối ưu hơn X%”.

## 5. AG-02 — Phê duyệt phương án còn TTL

**Thực hiện ngay khi case mới có kết quả.** Snapshot hết hạn khoảng 120 giây sau snapshotAt, không phải 120 giây từ lúc người kiểm thử mở trang. UI poll mỗi 15 giây nên phần thời gian còn lại có thể ngắn hơn.

1. Trong case OPEN mới nhất, chọn một phương án đã kiểm tra. Đọc driver/vehicle/unit, tuyến, evidence và thời gian hết hạn.
2. Chờ readback receipt xong. Nếu hiện **Chưa đọc được receipt** hoặc lỗi 503 thì nút phải khóa; sửa precondition trước, không bypass UI.
3. Bấm **Phê duyệt**. Expected khung xác nhận ghi rõ gửi đề nghị nhận chuyến, kết quả **OFFERED chưa phải ASSIGNED**.
4. Bấm **Xác nhận** một lần. Trong lúc gửi, expected loading/khóa nút, UI kiểm tra receipt đã lưu.
5. Expected thông báo **“Đã phê duyệt · OFFERED (chưa phải ASSIGNED)”**, receipt UUID, manifest UUID, trạng thái offer hiện tại và timestamp. Ghi lại các giá trị thật.
6. Bấm **Đọc lại receipt**, reload trang và xem lại cùng case. Expected giữ cùng receipt/manifest, không thêm offer thứ hai. Đổi tab hay reload không được tự xem là thành công nếu GET chưa trả receipt.
7. Simulator có offer gửi cho đúng driver của phương án. **Dừng ở OFFERED** trong run không thanh toán. Driver Accept và tiến trình giao là case riêng; approval không thay thế Accept.

Backend revalidate GPS, identity, trạng thái kiện, reservation, route/packing và cùng realm. Nếu có 409 vì TTL/trạng thái đổi thì expected fail closed, cần case/proposal mới; không sửa TTL trong DB để thử lại.

## 6. AG-03 — Từ chối phương án

1. Dùng proposal còn TTL, chưa có receipt; ưu tiên case/run riêng để không lẫn với order đã được APPROVE.
2. Bấm **Từ chối**, nhập lý do phần 3, **Xác nhận**.
3. Expected **“Đã từ chối · REJECTED”**, receipt UUID/createdAt, **không có manifest mới** cho hành động REJECT.
4. **Đọc lại receipt** và reload: vẫn cùng receipt; không cho đổi một quyết định đã chốt sang APPROVE bằng request mới.

Từ chối một proposal không tự chứng minh mọi proposal khác của case đều bị từ chối hoặc case đã đóng. Đọc status thật từ backend.

### AG-04 — LLM reasoning (NOT RUN trong lượt này)

Đây là nhánh bổ sung, không phải điều kiện để deterministic VRP/approval hoạt động. Dùng episode mới; reload case cũ không chạy lại LLM. Khi đã có provider/credential test và cho phép gửi projection synthetic tới provider đó, giữ các gate runtime/simulation, bổ sung:

```dotenv
AGENT_LLM_ENABLED=true
AGENT_LLM_LIVE_APPROVED=true
AGENT_LLM_MODEL=nvidia/nemotron-3-super-120b-a12b:free
AGENT_LLM_MAX_TOKENS=1024
```

Cấp riêng `AGENT_LLM_ENDPOINT` (HTTPS, path kết thúc `/chat/completions`) và `AGENT_LLM_API_KEY`; không chép key vào tài liệu. Source chỉ nhận hai model: model trên hoặc `apodex/apodex-1.1-mini:free`. Provider request khóa model/provider, không fallback, privacy `data_collection=deny`, `zdr=true`, `max_price=0`. Không gán GEMINI_API_KEY của assistant thành credential Agent hoặc thay model tùy ý.

Chạy lại AG-01 với ít nhất hai phương án FEASIBLE. Expected UI có **“LLM reasoning thành công · Chờ xem xét”**, khuyến nghị và thứ tự các phương án đã được backend kiểm chứng, explanation/reason codes/evidence refs; metrics/constraints vẫn thuộc VRP. Sau đó thao tác Human Approval như AG-02; LLM không tự chọn rồi tạo offer. Nếu provider không đáp ứng policy/quota/schema hoặc timeout, expected **“LLM reasoning không khả dụng. Các phương án VRP được giữ nguyên.”**, có reason code, không tự coi response raw là thành công.

Source: `src/agent/runtime/agent-reasoning.provider.ts::createReasoningProvider`, `agent-reasoning.runner.ts`; web `AgentReasoning.tsx`. Lượt kiểm thử ngày 21/10 không cấu hình/call provider; chỉ xác nhận UI trạng thái LLM chưa bật, không báo AG-04 PASS.

## 7. Luồng xử lý và source tham gia

```mermaid
sequenceDiagram
    participant B as Business Web
    participant D as Dispatcher
    participant S as Driver Simulator
    participant Q as RabbitMQ
    participant A as Agent worker / storage
    participant R as Routing / OSRM
    participant H as Admin Web
    B->>D: Order created event projection
    D-->>S: Native offer and retry
    S->>D: Reject own offer
    D->>D: Exhaustion and outbox transaction
    D->>Q: dispatch.redispatch_exhausted.v1
    Q->>A: Attest and durably admit event
    A->>D: Read producer facts (SELECT only)
    A->>R: VRP and packing calculations
    A->>A: Persist evidence and immutable Decision
    H->>A: Poll cases through Gateway
    H->>D: Human approval with references and idempotency key
    D->>R: Revalidate simulation and live state
    D->>D: Commit receipt and OFFERED manifest atomically
    D-->>S: Offer notification
    D-->>H: Durable receipt readback
```

Các path tính từ workspace. Business create form/module đã mô tả chi tiết trong file E2E tổng ngày 20/10.

| Chặng | File / hàm chính |
| --- | --- |
| Reject/timeout và exhaustion | `vector-backend/dispatcher-service/src/dispatch/dispatch.service.ts`: `rejectManifest`, `expireManifestOffer`, `closeOfferedManifest`, `redispatchClosedManifestOffer`; native outbox ghi cùng transaction với exhaustion |
| Publisher | `src/dispatch/stop-status-event-outbox.service.ts`, `stop-status-event-publisher.service.ts`; dùng event ID/correlation nguồn |
| Agent gates / host | `src/agent/host/agent-host.config.ts::readAgentHostSettings`, `agent-host.service.ts::start`, `agent-host.connections.ts::openAgentHostSession`, `agent-host.data-source.ts` |
| Broker / worker | `src/agent/runtime/agent-event.consumer.ts::start`, `handle`; `agent-advisory.orchestrator.ts`, `agent-runtime.composition.ts` |
| Read safety | `src/agent/runtime/agent-runtime-safety.ts::createAgentBusinessRead`, `createAgentStorageSafetyCheck`; `agent-production-read.ports.ts`, `agent-backend-get.ts` |
| VRP | `src/agent/runtime/agent-vrp.simulation.ts::AgentVrpSimulation`, `agent-simulation.http.ts`; `vector-backend/ai-routing-service/app/services/vrp_service.py`, `bin_packing_service.py` |
| Persistence/read | `src/agent/persistence/agent-run.repository.ts`, `agent-decision.repository.ts`; `src/agent/host/agent-case.reader.ts`, `agent.controller.ts::recent`, `byManifest`, `read` |
| Frontend panel | `vector-admin-web/src/hooks/useDispatcherAgent.ts`, `src/store/api/agentApi.ts`, `src/lib/agentAdvisory.ts`, `src/features/agent/components/DispatcherAgentPanel.tsx`, `AgentVrpProposals.tsx`, `AgentReasoning.tsx` |
| Approval UI | `src/features/agent/components/AgentProposalApproval.tsx::submit`; `src/lib/agentApproval.ts::retainApproval`, `readPendingApproval`; UUID key giữ trong sessionStorage, readback trước retry và sau POST |
| Approval server | `vector-backend/dispatcher-service/src/dispatch/agent-approval.service.ts::read`, `decide`, `execute`; `agent-approval-receipt.repository.ts`; `dispatch.service.ts::prepareManualAssignment` |
| Approval contract/migration | `src/dispatch/dto/agent-proposal-approval.schemas.ts`; `src/migrations/1760000000004-AgentApprovalReceipts.ts`; đăng ký tại `src/app.module.ts` |
| Gateway/auth | `vector-backend/api-gateway/src/middleware/proxy.middleware.ts`; Dispatcher `dispatcher-auth.guard.ts`, Agent `agent-read-auth.guard.ts`. Vai trò hiện tại: SUPER_ADMIN |
| Simulator | `vector-backend/driver-simulator/public/index.html::rejectManifest`; `index.js`: auth, proxy action, token refresh và Location heartbeat |

## 8. Khi gặp lỗi / case tiếp theo

| Hiện tượng | Kiểm tra và expected |
| --- | --- |
| Agent đang tắt | Kiểm tra cả runtime opt-in và enabled; không đổi sang UI mock |
| Agent unavailable | Schema 3 migration, non-superuser identity, reader không có write grants, DB/origin đúng, broker quorum/DLQ, service token còn hạn |
| Không có case | Xác minh đúng đơn/manifest đã native RETRY_EXHAUSTED; queue binding có trước event; không chỉ thấy REJECTED rồi kết luận exhaustion |
| Chỉ có add-on offer | Đơn đang được đề nghị ghép vào manifest BUSY cũ. Không Accept nếu đang giữ run cũ; chờ native timeout hoặc tạo run riêng với trạng thái resource phù hợp |
| Receipt 503 | Business DB có agent_approval_receipts và migration đã chạy; Agent READY không đủ chứng minh receipt storage tồn tại |
| Nút khóa sau 120 giây | Expected TTL; case đã lưu không tự sinh proposal mới khi reload. Tạo episode mới hợp lệ, không sửa immutable Decision |
| Approval 409 | GPS/order/reservation/source thay đổi, TTL hoặc fingerprint mismatch; cần proposal mới. Không lấy route từ client để ép server chấp nhận |
| POST timeout | **Đọc lại receipt** trước; retry **giữ nguyên key/payload** qua nút Kiểm tra và thử lại. Không mở phiên khác/tự xóa sessionStorage để tạo key mới |
| UI MOCK | Chỉ test display; mutation controls không được mount. Không tính là Agent runtime PASS |

Phase 2: auth 401/403 và tenant isolation; duplicate/out-of-order broker events; retry/DLQ recovery; mất kết nối DB/HTTP; storage unavailable sau commit; concurrent approval/manual/auto reservations; stale GPS/changed coordinates/capacity; INFEASIBLE/INCOMPLETE; service token hết hạn; provider timeout/quota nếu sau này bật LLM. Không suy khả năng exactly-once/HA từ happy path.

## 9. Biên bản chạy thực tế ngày 21/10

Source nền web `62e197f`, backend `0745133`, cộng working tree patch của lượt sửa này; chưa commit/push. Hai service Order/Dispatcher đã build và recreate từ source sau sửa. Các image tag vẫn mang hậu tố `20261020` của stack local, nên không dùng tên tag để suy ra commit/image bất biến.

### 9.1. Episode đầu — advisory thật và phát hiện thiếu receipt migration

| Trường | Thực tế |
| --- | --- |
| Order / unit code | `ORD-433246-ED1F` / `ORD-433246-ED1F-P001` |
| Order UUID / unit UUID | `2566596d-3e4f-4cf7-8c2d-095aa2573e98` / `220eb3d4-4047-407d-b4a3-77b7d2cdfc14` |
| Source manifest | `MNF-503912-HP1X`, UUID `b684c613-2a92-497c-9422-50a2746722da` |
| Native trigger | Đã có add-on offer vào chuyến BUSY cũ trong giai đoạn Simulator chưa kết nối lại; sau đó offer manifest attempt 2 cho Driver 04. Đã click Reject manifest; DB xác nhận REJECTED / RETRY_EXHAUSTED. Không ghi là đã click hai lần Reject manifest |
| Case / Decision | `e18e2f40-4c3d-4f5a-8a20-46eb4dce63bc` / `74f16552-9efb-4102-91e0-b429a50938d6` |
| Run / advisory | SUCCEEDED, STORED, `VRP_PROPOSALS_AVAILABLE`, 3 evidence refs |
| Phương án | Driver 01: 11.18 km / 32.4 phút; Driver 05: 14.92 km / 39.8 phút |
| Snapshot / TTL | `2026-10-21T01:02:07.352Z` → `01:04:07.352Z`, tức 08:02:07 → 08:04:07 local |
| Approval ban đầu | BLOCKED: GET receipt 503 vì bảng chưa tồn tại. Sau sửa registration/migration, GET đọc được; proposal cũ đã hết TTL và UI khóa đúng |
| Kết luận | PASS advisory/VRP và chặn TTL; không có approval của episode đầu |

### 9.2. R02 — REJECT một phương án, APPROVE phương án còn lại

Input đổi hậu tố R02 ở cả nhãn/tên kiện; recipient `TEST-AGENT-20261021-R02 Receiver`, phone `0900000096`, note `TEST-AGENT-20261021-R02: fresh approval after receipt migration.`. Tuyến/kiện/quote vẫn như phần 3, không áp voucher.

| Trường | Thực tế |
| --- | --- |
| Order / unit code | `ORD-919429-51B8` / `ORD-919429-51B8-P001` |
| Order UUID / unit UUID | `9f2a1011-a172-4bfc-8ad8-a94ab87b7f0c` / `621aaca1-bfac-46f3-831c-152e87c6adbf` |
| Native trigger | Click Reject add-on ở Driver 03; offer tiếp `MNF-945676-KXWR` cho Driver 01; click Reject manifest. Source attempt 2, RETRY_EXHAUSTED |
| Source manifest UUID | `2cb00371-92a6-4fe5-903e-e1bab886e516` |
| Case / Decision | `33d4df6d-1666-42df-bdb8-f83c46a6a17f` / `98c6ce84-1639-4c01-bede-d3b81bd79c30` |
| Run / snapshot / TTL | SUCCEEDED; `2026-10-21T01:09:32.899Z` → `01:11:32.899Z` |
| Phương án thứ nhất | Driver 05 / xe `52ec5126-5fe9-4e75-8090-c5a8350c389e`; 14.92 km / 39.8 phút; pickup ETA 17, delivery ETA 28 phút |
| Phương án thứ hai | Driver 04 / xe `5303c560-0d6e-4fac-afe7-169b867c7e8d`; 17.95 km / 45.9 phút |
| REJECT | Proposal `dfba60d62862bdba7e3a6425caeb362e76f1a36bd3ea653d99c2fd4c08cc02ec`; receipt `057dfba1-0b6d-496d-9ed5-b9c6066f8c7b`, `2026-10-21T01:10:04.470Z`; không có manifest |
| APPROVE | Proposal `31001dd83abf1c891f64e446841664059578a9033e69f388ee3f93bf1f1d092b`; receipt `f448a45e-319a-44ed-b390-0f1b7ca9f753`, `2026-10-21T01:10:17.521Z` |
| Offer mới | `MNF-017482-ARFH`, UUID `9ecb6df7-ef66-475f-84ed-522024bf0ab5`, Driver 05, **OFFERED** |
| Kiểm chứng | UI đọc lại receipt, Simulator nhận đúng offer; read-only DB có 2 receipt (1 REJECT không manifest, 1 APPROVE có manifest), 2 Case / 2 Run / 2 Decision tại snapshot kiểm tra |
| Kết luận | **PASS AG-01/02/03 trong phạm vi trên**; không driver Accept, không thu/chi/settlement |

R02 cố ý REJECT phương án Driver 04 trước, rồi APPROVE Driver 05 **trong cùng case còn TTL**. UI/backend cho phép xử lý từng proposal; từ chối một phương án không đóng cả case. Không kiểm thử POST timeout/retry, race hoặc replay broker trong lượt này. Offer có thời hạn, có thể chuyển REJECTED sau khi để nguyên quá hạn; receipt OFFERED là bằng chứng lịch sử tạo offer, không cam kết offer luôn còn mở khi đọc tài liệu.

### 9.3. Xác minh ba lỗi đã báo trước đó

- **History:** `ORD-583766-A6D7` và `ORD-76488-EDE7` vẫn Đang giao, tên Driver 03/02 không còn nhãn “đã bàn giao”. Resolver lấy current drivers theo shipment units và người đang giữ hàng vật lý; các participant không active ghi “lịch sử”, không tự suy handoff. Unit tests có current unit thiếu parent driverId, nhiều tài xế, completed unit, handoff trước/sau pickup, legacy/terminal.
- **Kích thước:** current Dispatch Board hiện VAN 7.7 m³ (làm tròn từ 7.68), TRUCK 24.2 m³; source dùng cm và chia 1.000.000. Trang category nhập m cũ đã bị bỏ ở source nền, không khôi phục lại. Riêng fixture local `TEST-HP-20261020-VAN` được sửa có điều kiện từ 3/1.6/1.6 sang 300/160/160 cm sau khi kiểm tra chưa gắn xe; SQL cập nhật đúng 1 record, thể tích 7.68 m³. Không sửa các category khác.
- **Voucher:** V13 đã áp dụng; campaign `58fe4b04-ab0b-4bef-86a2-2a6497dfad2c` lưu start UTC `2026-10-20 15:15`, UI giữ 22:15 local. Đã phát voucher `KM-58FE4B04-EE9B753494` 5.000đ; issued 1, chưa dùng. Sau bổ sung UTC Z ở DTO, Admin hiện phát **08:02 21/10**, hết hạn **08:02 20/11**, Business thấy voucher Khả dụng và đúng giờ hết hạn. Không redeem/payment. Test PostgreSQL riêng kiểm chứng campaign nhập giờ VN gần hiện tại có thể phát ngay và phát lại không nhân đôi; dữ liệu fixture trong integration test không được tính là browser E2E.

### 9.4. Validation và bằng chứng

| Check | Kết quả |
| --- | --- |
| Web tests order/history/promotion | 41 passed |
| Web Agent components/approval helpers | 45 passed |
| Web `npx tsc --noEmit` | PASS sau tái sinh Next route types và chuyển validator cache cũ ra Temp; không xóa source page để qua check |
| Order Maven suite liên quan | 39 passed, gồm 15 PostgreSQL integration tests; `-DargLine=-Duser.timezone=UTC` |
| Dispatcher TypeScript / approval Jest | PASS / 27 passed |
| Docker build Order + Dispatcher | PASS; Docker package dùng skipTests, bộ test được chạy riêng như trên |
| Migration receipt / Agent readiness | Bảng tồn tại, migration đã ghi trong migrations; AGENT_READY |
| Gateway không token tới wallet | 401; không thực hiện wallet mutation |

Ảnh ở `docs/e2e-agent-evidence-20261021/`: `history-driver-fixed.png`, `voucher-timezone-fixed.png`, `business-voucher-available.png`, `agent-first-case-expired.png`, `agent-approval-offered.png`. Các ảnh là snapshot theo mã/giờ trên UI. `agent-approval-offered.png` thể hiện receipt và trạng thái OFFERED; ảnh không chứng minh driver đã nhận chuyến.

## 10. Lưu kết quả và dừng môi trường

```text
Run ID / tester / local time:
Web commit / backend commit / working tree patch:
Agent READY / LLM flag / test realm:
Order / shipment unit / native offer chain:
Exhaustion source manifest / Case / Run / Decision:
Proposal / snapshotAt / expiresAt / evidence refs:
Action / receipt / resulting manifest / current status:
Expected / actual / PASS-FAIL-BLOCKED-NOT RUN:
Screenshot / server diagnostics / issue to retest:
```

Giữ dữ liệu test để đối chiếu. Không xóa Case/Decision/receipt, không đổi order thành DELIVERED để dọn test. Khi dừng, `docker compose -f $agentCompose stop` giữ volume; không thêm `-v`, không prune và không dừng container dev của nhóm. Tắt Agent runtime bằng cấu hình riêng nếu không cần chạy nền; bật/tắt không xóa dữ liệu đã lưu. Khi khởi động lại, kiểm tra token và readiness trước episode mới.

**Giới hạn kiến trúc:** read-only Agent giúp cách ly quyền tư vấn khỏi quyền điều phối; đổi lại cần thêm storage, broker topology, service identity và vận hành TTL. Offer/receipt commit trong business DB nhưng không phải distributed transaction với Order/Fleet/Location/Agent storage. Server revalidation và kiểm tra lúc driver Accept vẫn cần thiết. OR-Tools/OSRM + deterministic checks hoạt động khi LLM tắt; không gọi kết quả đó là LLM reasoning.
