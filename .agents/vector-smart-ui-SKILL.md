---
name: vector-smart-ui
description: >
  Thiết kế và cải tiến giao diện Vector theo hướng "smart operations UX":
  làm cho người dùng cảm nhận hệ thống đang hiểu ngữ cảnh, tính toán tác động,
  giải thích quyết định và đề xuất hành động tiếp theo. Ưu tiên Business Portal,
  Admin/Dispatcher Portal và Driver App. Không tạo "AI-looking UI" giả tạo,
  không mock business logic, không hard-code kết quả thông minh.
---

# Vector Smart UI Skill

## 1. Mission

Mục tiêu của skill này không phải làm giao diện "trông giống AI".

Mục tiêu là làm người dùng cảm nhận:

> "Hệ thống đã hiểu tình huống, tính hộ mình, giải thích được lý do và chỉ ra việc nên làm tiếp theo."

Một giao diện chỉ đẹp hơn nhưng vẫn bắt người dùng tự suy luận mọi thứ KHÔNG được coi là "smart UI".

## 2. Core Product Principle

Mỗi màn hình nghiệp vụ quan trọng phải cố gắng trả lời đủ 5 câu hỏi:

1. What happened? — chuyện gì vừa xảy ra, trạng thái hiện tại là gì?
2. Why? — vì sao hệ thống đưa ra kết quả này, constraint nào tác động?
3. Impact? — tác động đến thời gian, tuyến đường, tải trọng, tiền, SLA là gì?
4. What next? — hành động tiếp theo phù hợp nhất là gì?
5. Can the system do it for me? — có thể tự động hóa bước này không?

Ưu tiên auto-action hoặc one-click action thay vì bắt người dùng thao tác thủ công.

## 3. Source-First Rule

Trước khi sửa UI, PHẢI audit source hiện tại.

Không được tự tưởng tượng backend có dữ liệu mà source/API chưa cung cấp.

Đọc:

- route/page/screen hiện tại
- component hiện tại
- RTK Query / API client
- DTO/type
- backend contract liên quan
- state machine liên quan

Phân loại mỗi thông tin muốn hiển thị:

```text
AVAILABLE_FROM_API
DERIVABLE_CLIENT_SIDE
NEEDS_BACKEND_FIELD
NOT_AVAILABLE
```

Nếu `NEEDS_BACKEND_FIELD`:

- ghi rõ field nào thiếu
- endpoint nào nên bổ sung
- không mock giá trị

## 4. Smart UI không phải AI decoration

KHÔNG dùng các pattern sau chỉ để "trông thông minh":

- badge "AI Powered" vô nghĩa
- gradient tím/xanh neon
- glassmorphism
- glowing cards
- chatbot gắn vào mọi màn hình
- random KPI cards
- fake confidence score
- fake recommendation
- fake ETA
- hard-coded explanation
- fake "optimized route"

Không được dùng từ "AI" nếu backend không thật sự dùng AI/optimization ở hành động đó.

## 5. UX Style của Vector

Vector là logistics operations platform.

Ưu tiên:

- operational clarity
- map + list + context panel
- timeline
- table
- status chip
- inline explanation
- reason badge
- compact impact summary
- next-action button
- warning có nguyên nhân
- progressive disclosure

Không biến mọi thứ thành dashboard card.

Không hy sinh mật độ thông tin chỉ để "trông hiện đại".

## 6. Intelligence Visibility Pattern

Khi hệ thống có logic thông minh ở backend, UI phải surface nó ra.

Thay vì:

```text
Điều phối thất bại
```

nên hiển thị:

```text
3 đơn chưa thể điều phối

• 2 đơn vượt tải trọng/thể tích của xe đang khả dụng
• 1 đơn không có tài xế có GPS đủ mới trong vùng tìm kiếm
```

Thay vì:

```text
Có đơn Add-on mới
```

nên hiển thị:

```text
Đơn mới gần tuyến hiện tại

+2.1 km
+6 phút ETA dự kiến
Tải trọng sau khi nhận: 74%
Thêm 1 điểm giao

[Nhận đơn] [Từ chối]
```

Thay vì:

```text
Không thể xác nhận đã đến
```

nên hiển thị:

```text
Chưa thể xác nhận đã đến

Khoảng cách hiện tại: 182 m
Bán kính cho phép: 150 m
GPS cập nhật: 8 giây trước

Server sẽ xác thực lại khi bạn bấm thử lại.
```

## 7. Persona Rules

### 7.1 Business Portal

Business không muốn hiểu microservice hay thuật toán.

Họ muốn biết:

```text
Đơn của tôi đang ở đâu?
Bao giờ đến?
Chi phí bao nhiêu?
Có vấn đề gì không?
Tôi cần làm gì?
```

#### Create Order

UI nên chủ động hỗ trợ:

- validate kích thước/trọng lượng trước submit
- giải thích pricing
- báo nếu kiện hàng khó xếp
- gợi ý loại xe nếu backend/API hỗ trợ
- hiển thị ETA dự kiến nếu contract có
- cảnh báo địa chỉ/tọa độ không hợp lệ
- preview package summary

Không bắt người dùng hiểu:

```text
volume m3
constraint violation
vehicle dimension mismatch
```

Hãy dịch ra ngôn ngữ nghiệp vụ.

Ví dụ:

```text
Kiện hàng này dài 2.4 m, lớn hơn khoang của các xe van hiện có.
Hệ thống có thể cần xe tải.
```

#### Tracking

Không chỉ hiển thị:

```text
IN_TRANSIT
```

Nên ưu tiên:

```text
Đang giao đến người nhận
ETA khoảng 18 phút
Tài xế đang cách điểm giao 6.2 km
```

Nếu ETA thay đổi đáng kể:

```text
ETA tăng 7 phút do tuyến vừa được cập nhật.
```

Chỉ hiển thị nguyên nhân nếu có evidence từ backend.

#### Cancellation

Trước khi cancel, giải thích consequence:

```text
Hàng chưa được lấy
→ có thể hủy trực tiếp

Hàng đã được lấy
→ hệ thống sẽ tạo luồng trả hàng về điểm lấy
```

### 7.2 Dispatcher/Admin

Dispatcher là nơi cần thể hiện intelligence mạnh nhất.

#### Auto Dispatch

Sau Auto Dispatch không chỉ báo:

```text
Điều phối thành công
```

Phải cố gắng hiển thị:

```text
Đã tạo 3 chuyến
Đã xếp 11/13 kiện
2 kiện chưa được xếp
```

Cho phép mở:

```text
Vì sao chưa xếp được?
```

Reason examples:

- quá tải trọng
- quá thể tích
- kích thước không vừa
- không có tài xế khả dụng
- GPS tài xế stale
- ngoài vùng tìm kiếm
- không có vehicle hợp lệ

Không tự suy đoán reason nếu API không trả.

#### Manifest Detail

Nên cho Dispatcher thấy:

```text
Vehicle
Driver
Current load
Max load
Volume utilization
Route stops
ETA
Active constraints
```

Có thể dùng:

```text
420 / 900 kg
2.8 / 5.5 m³
```

Không cần gamification.

#### 3D Packing

Không bắt buộc render 3D phức tạp.

Ưu tiên thông tin có ích:

```text
Package A → Van 01
Package B → Truck 03

Package C chưa xếp được:
Chiều dài 2.4 m > khoang Van 01 2.1 m
```

Nếu có dữ liệu placement thật, có thể render preview.

Nếu không có placement API, không tạo hình giả.

## 8. Add-on Smart UX

Add-on phải cho user thấy impact trước khi quyết định.

Ưu tiên hiển thị:

```text
Đơn ADD-2034

Khoảng cách tăng: +2.1 km
ETA toàn chuyến tăng: +6 phút
Điểm dừng tăng: +1
Tải trọng: 51% → 74%
Thể tích: 43% → 61%
```

Nếu backend chưa trả delta:

- ghi rõ thiếu API contract
- không hard-code
- không lấy khoảng cách thẳng rồi gọi đó là route impact

## 9. Geofence Smart UX

ARRIVED là server-authoritative.

UI không được tự quyết định:

```text
distance <= radius → enable
```

Driver có thể thấy distance để tham khảo nhưng server quyết định cuối cùng.

UI cần phân biệt ít nhất:

```text
GPS unavailable
GPS stale
Outside geofence
Stop location unavailable
Invalid state transition
Wrong ownership / permission
```

Không gom hết thành:

```text
Có lỗi xảy ra
```

## 10. ETA Smart UX

ETA phải có ngữ cảnh.

Tốt:

```text
ETA 14:35
Còn khoảng 22 phút
```

Nếu fallback, chỉ ghi:

```text
Ước tính tạm thời
```

nếu backend/API thực sự cung cấp metadata đủ để biết fallback.

Không expose từ "Haversine" cho end-user.

Dispatcher có thể xem technical detail trong expandable diagnostics nếu cần.

## 11. Offline First UX

Driver phải luôn biết hệ thống đang ở trạng thái nào.

Các trạng thái nên phân biệt:

```text
Online
Offline
Đang đồng bộ
Có thao tác chờ
Cần người dùng xử lý
Sync failed
```

Ví dụ:

```text
Mất kết nối

3 thao tác đang chờ đồng bộ
• Hoàn tất pickup
• Upload POD
• Hoàn tất delivery
```

Nhưng `ARRIVED` KHÔNG được queue offline.

UI phải giải thích:

```text
Xác nhận "Đã đến nơi" cần kết nối mạng để server kiểm tra vị trí hiện tại.
```

## 12. Incident / Accident UX

Không chỉ hiện:

```text
Incident reported
```

Dispatcher nên thấy:

```text
Xe gặp sự cố

2 kiện chưa lấy
→ đang chờ redispatch

3 kiện đang trên xe
→ cần handoff

GPS hiện tại:
...
```

Nếu thiếu GPS:

```text
Không thể tự động tạo điểm handoff vì chưa có vị trí hợp lệ.
Cần xử lý thủ công.
```

Phân biệt rõ:

```text
AUTO RECOVERY
MANUAL ATTENTION REQUIRED
```

## 13. Payment / NEEDS_REVIEW UX

Không dùng:

```text
Payment error
```

Cho Admin biết:

```text
Giao dịch chưa khớp

Số tiền: ...
Reference: ...
Thời gian: ...
Lý do: không tìm thấy order phù hợp

[Duyệt thông tin]
[Bỏ qua giao dịch]
```

Nếu dismiss:

- yêu cầu reason
- hiển thị reviewer
- timestamp
- không tạo cảm giác tiền đã được cộng ví

## 14. POD UX

Business cần thấy:

```text
Đã giao hàng
Thời gian
Tài xế
Ghi chú
Ảnh bằng chứng
```

Nếu evidence chưa load:

```text
Đang tải bằng chứng
```

Nếu user không có quyền:

```text
Bạn không có quyền xem bằng chứng này.
```

Không hiển thị raw S3 URL.

## 15. Smart Error Handling

Mỗi error phải được map thành một trong:

```text
USER_ACTION_REQUIRED
RETRYABLE
WAIT_AND_RETRY
PERMISSION_DENIED
BUSINESS_CONSTRAINT
SYSTEM_ERROR
```

Ví dụ:

```text
OUTSIDE_ARRIVAL_GEOFENCE
→ BUSINESS_CONSTRAINT

DRIVER_LOCATION_STALE
→ WAIT_AND_RETRY

409 Idempotency conflict
→ USER_ACTION_REQUIRED / conflict explanation

401
→ auth/session

403
→ permission
```

Không dùng generic toast cho mọi lỗi.

## 16. Context-Aware CTA

Mỗi màn hình phải có primary action dựa trên state hiện tại.

Ví dụ Driver Stop:

```text
ASSIGNED
→ Bắt đầu di chuyển

EN_ROUTE
→ Xác nhận đã đến

ARRIVED + PICKUP
→ Chụp ảnh & xác nhận lấy hàng

ARRIVED + DELIVERY
→ Chụp POD & hoàn tất giao
```

Không hiển thị 5 nút rồi bắt user đoán bước nào tiếp theo.

## 17. Progressive Disclosure

Thông tin nên có 3 tầng.

### Tier 1 — Immediate

Người dùng nhìn thấy ngay:

```text
status
next action
warning
ETA
critical impact
```

### Tier 2 — Explanation

Click/expand:

```text
why
constraints
route impact
capacity
payment reason
```

### Tier 3 — Technical detail

Chỉ cho operator/dev nếu cần:

```text
manifestId
eventId
operationId
version
raw code
```

Không bắt Business/Driver nhìn thấy internal identifiers trừ khi cần hỗ trợ.

## 18. Loading UX

Không chỉ spinner.

Nếu action > 1 bước và client thật sự biết các stage, có thể hiển thị:

```text
Đang tìm xe phù hợp...
Đang tối ưu tuyến...
Đang tạo chuyến...
```

Nhưng KHÔNG fake stage nếu client không biết backend đang ở stage nào.

Nếu chỉ biết request pending:

```text
Đang xử lý điều phối...
```

## 19. Empty State phải hữu ích

Không:

```text
No data
```

Tốt:

```text
Chưa có chuyến đang hoạt động.
Khi có đơn được điều phối, chuyến sẽ xuất hiện tại đây.
```

Hoặc:

```text
Không có giao dịch cần kiểm tra.
Tất cả giao dịch hiện đã được đối soát.
```

## 20. State Coverage Checklist

Mọi feature mới/sửa phải kiểm tra:

```text
loading
empty
success
partial success
business rejection
permission denied
network error
offline
stale data
409 conflict
retry
terminal state
```

Không chỉ làm happy path.

## 21. No Fake Intelligence Rule

TUYỆT ĐỐI KHÔNG:

```text
Math.random()
hard-coded AI score
hard-coded ETA
hard-coded distance
hard-coded route delta
hard-coded confidence
fake analytics
fake reason
```

Nếu API không có dữ liệu:

UI phải nói đúng sự thật hoặc agent phải đề xuất contract bổ sung.

## 22. Respect Backend Invariants

Không phá các invariant sau:

```text
ARRIVED = online only
ARRIVED decision = server-side

ManifestStop = source of truth cho stop

Add-on proposal không mutate route trước accept

Idempotency-Key replay cùng payload = idempotent
khác payload = conflict

Stop status + outbox = same DB transaction

RabbitMQ = at-least-once
không gọi exactly-once

Order consumer dedup theo eventId

Cash/QR settlement phải mutually exclusive

Unmatched payment → NEEDS_REVIEW

Evidence phải giữ private/authorized
```

## 23. Workflow Khi Nhận Task UI

Luôn làm theo thứ tự.

### Step 1 — Audit

Đọc source hiện tại.

Output:

```text
CURRENT SCREEN
CURRENT DATA
CURRENT API
CURRENT STATES
CURRENT PROBLEMS
```

### Step 2 — Intelligence Gap

Cho mỗi screen trả lời:

```text
Người dùng đang phải tự suy luận điều gì?
Backend đã biết điều đó chưa?
Có thể surface thông tin nào?
Có thể tự động hóa thao tác nào?
```

### Step 3 — UX Proposal

Đề xuất:

```text
Primary information
Primary CTA
Explanation
Impact
Error states
Empty states
Offline states
```

### Step 4 — Contract Check

Ghi rõ:

```text
No backend change
```

hoặc:

```text
Backend field required
```

### Step 5 — Implement

Reuse design system hiện tại.

Không rewrite screen không cần thiết.

### Step 6 — Verify

Kiểm tra:

```text
typecheck
build
real API
role access
responsive
error states
```

## 24. Required Output Before Coding

Trước khi sửa source, trả:

```text
# SMART UI AUDIT

## Screen
...

## User goal
...

## Current friction
...

## Intelligence already available in backend
...

## Intelligence not visible in UI
...

## Proposed changes
...

## Backend contract impact
...

## Files to modify
...

## Risks
...
```

Sau đó mới code.

## 25. Required Output After Coding

```text
# SMART UI IMPLEMENTATION REPORT

## Changed screens

## Intelligence surfaced

## New user-visible explanations

## New next-action logic

## Error states handled

## Backend/API changes

## Build/typecheck

## Runtime verification

## Remaining gaps
```

## 26. Definition of Done

Một screen chỉ được coi là smart khi:

```text
User biết trạng thái hiện tại
+
User hiểu lý do quan trọng
+
User thấy impact nếu có
+
User biết bước tiếp theo
+
System tự động hóa phần có thể tự động
+
Không fake intelligence
+
Không phá business invariant
```

Nếu chỉ:

```text
đẹp hơn
nhiều animation hơn
nhiều card hơn
```

thì KHÔNG đạt.

## 27. Vector-Specific Priority

Ưu tiên cải tiến UI theo thứ tự:

1. Dispatcher Auto Dispatch explanations
2. Add-on impact preview
3. Driver geofence feedback
4. Driver Offline Sync visibility
5. Business ETA/tracking explanation
6. Incident recovery state
7. Payment NEEDS_REVIEW reasoning
8. Package/vehicle fit explanation
9. POD/evidence clarity
10. Operational alerts

## 28. Final Design Principle

Mỗi khi chuẩn bị thêm UI mới, hỏi:

> "UI này có giúp người dùng phải suy nghĩ ít hơn nhưng vẫn hiểu hệ thống đang làm gì không?"

Nếu câu trả lời là không:

Không thêm.
