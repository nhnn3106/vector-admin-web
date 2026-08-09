# 🔐 IAM Service - Authentication API Specification

Tài liệu này mô tả chi tiết URL, nghiệp vụ (logic), Request Body (Input) và Response (Output) của các endpoint xác thực (Auth) để Frontend có thể tích hợp chuẩn xác với Backend.

> **Base URL:** `http://localhost:8081/api/v1/auth`  
> **Global Format Response:** 
> Backend luôn trả về JSON theo cấu trúc `AuthResponse` sau:
> ```json
> {
>   "status": 200, // HTTP Status code
>   "message": "...", // Thông báo từ server
>   "data": { ... } // Dữ liệu trả về (có thể null, string hoặc object)
> }
> ```

---

## 1. Đăng nhập (Login)
**URL:** `/api/v1/auth/login`  
**Method:** `POST`  
**Nghiệp vụ:** 
- Kiểm tra tài khoản và mật khẩu.
- Hỗ trợ khóa tài khoản tạm thời (15 phút) nếu đăng nhập sai 5 lần.
- Trả về Access Token và Refresh Token nếu thành công.

**Input (LoginRequest):**
```json
{
  "username": "email@example.com hoặc 0987654321",
  "password": "your_password"
}
```

**Output:**
- **Thành công (200):**
  ```json
  {
    "status": 200,
    "message": "Success",
    "data": {
      "accessToken": "eyJhbG...",
      "refreshToken": "uuid-string...",
      "tokenType": "Bearer",
      "expiresIn": 1800
    }
  }
  ```
- **Thất bại (401 / 403):** 
  - `401`: "Invalid credentials" (Sai tài khoản/mật khẩu).
  - `403`: "Account is locked" (Tài khoản bị khóa).

---

## 2. Đăng ký bằng Số điện thoại (Register by Phone)
**URL:** `/api/v1/auth/register/phone`  
**Method:** `POST`  
**Nghiệp vụ:** 
- Kiểm tra số điện thoại đã tồn tại chưa.
- Tạo mã OTP (5 số) và gửi SMS qua Zalo ZNS.
- Lưu thông tin đăng ký (password, displayName) tạm thời vào Redis. *Lúc này chưa tạo User trong DB.*

**Input (PhoneRegisterRequest):**
```json
{
  "phoneNumber": "0987654321",
  "password": "your_password",
  "displayName": "Nguyễn Văn A" 
}
```

**Output:**
- **Thành công (200):**
  ```json
  {
    "status": 200,
    "message": "OTP sent to phone",
    "data": null
  }
  ```
- **Thất bại (400):** "Phone number already exists".

---

## 3. Xác thực OTP & Hoàn tất đăng ký (Verify Phone OTP)
**URL:** `/api/v1/auth/verify-otp/phone`  
**Method:** `POST`  
**Nghiệp vụ:** 
- Kiểm tra mã OTP do người dùng nhập vào.
- Lấy thông tin (password, displayName) từ Redis ra.
- Tạo mới User vào Database và trả về Token (tự động đăng nhập).

**Input (OtpVerifyRequest):**
```json
{
  "target": "0987654321",
  "otp": "12345"
}
```

**Output:**
- **Thành công (200):** Trả về `TokenResponse` giống như API Login.
  ```json
  {
    "status": 200,
    "message": "Success",
    "data": {
      "accessToken": "...",
      "refreshToken": "...",
      "tokenType": "Bearer",
      "expiresIn": 1800
    }
  }
  ```
- **Thất bại (400):** "Invalid OTP" hoặc "Registration session expired".

---

## 4. Đăng ký bằng Email (Register by Email)
**URL:** `/api/v1/auth/register/email`  
**Method:** `POST`  
**Nghiệp vụ:** 
- Kiểm tra email đã tồn tại chưa.
- Tạo mã OTP (5 số) và gửi qua Resend Email.
- Lưu thông tin tạm thời vào Redis (chưa tạo User).

**Input (EmailRegisterRequest):**
```json
{
  "email": "user@example.com",
  "password": "your_password",
  "displayName": "Nguyễn Văn B"
}
```

**Output:**
- **Thành công (200):**
  ```json
  {
    "status": 200,
    "message": "OTP sent to email",
    "data": null
  }
  ```
- **Thất bại (400):** "Email already exists".

---

## 5. Xác thực OTP Email (Verify Email OTP)
**URL:** `/api/v1/auth/verify-otp/email`  
**Method:** `POST`  
**Nghiệp vụ:** 
- Xác minh mã OTP gửi qua Email.
- Nếu hợp lệ, hệ thống trả về một `registerToken` (string). 
*(Lưu ý: API này hiện tại ở backend đang trả về `registerToken` chứ chưa trực tiếp sinh User như đăng ký bằng số điện thoại. Frontend cần lưu lại token này để dùng ở bước tiếp theo)*.

**Input (OtpVerifyRequest):**
```json
{
  "target": "user@example.com",
  "otp": "12345"
}
```

**Output:**
- **Thành công (200):** `data` chứa `registerToken`.
  ```json
  {
    "status": 200,
    "message": "Email verified",
    "data": "uuid-register-token-string"
  }
  ```
- **Thất bại (400):** "Invalid OTP".

---

## 6. Đăng nhập Mạng xã hội (Social Login)
**URL:** `/api/v1/auth/social`  
**Method:** `POST`  
**Nghiệp vụ:** 
- Hỗ trợ đăng nhập qua Google. Frontend cần gửi Token nhận được từ Google SDK.
- Nếu User đã tồn tại và đã xác thực SĐT -> Trả về Access Token (đăng nhập thành công).
- Nếu User chưa tồn tại hoặc **chưa xác thực số điện thoại**, Backend trả về status `428` kèm theo một `registerToken`. Frontend cần dùng `registerToken` này để điều hướng user sang màn hình cập nhật SĐT.

**Input (SocialLoginRequest):**
```json
{
  "provider": "GOOGLE",
  "token": "google_id_token_nhan_tu_frontend_sdk"
}
```

**Output:**
- **Thành công (200 - Đã liên kết đủ SĐT):** 
  ```json
  {
    "status": 200,
    "message": "Success",
    "data": { "accessToken": "...", "refreshToken": "..." }
  }
  ```
- **Chưa hoàn thiện hồ sơ (428 Precondition Required):**
  ```json
  {
    "status": 428,
    "message": "Precondition Required: Phone number missing",
    "data": "uuid-register-token-string"
  }
  ```
- **Thất bại (400 / 401):** "Unsupported provider" hoặc "Invalid social token".
