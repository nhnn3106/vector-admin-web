import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
  type Auth,
  type ConfirmationResult,
} from 'firebase/auth';

/**
 * Xác minh SĐT bằng Firebase Phone Auth: Firebase gửi SMS và kiểm mã, web chỉ lấy
 * Firebase ID token để gửi cho iam-service (backend tự kiểm token, lấy SĐT từ đó).
 * Phiên đăng nhập Firebase bị huỷ ngay sau khi lấy token — web vẫn dùng JWT của iam-service.
 */

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const RECAPTCHA_CONTAINER_ID = 'firebase-phone-recaptcha';

let recaptchaVerifier: RecaptchaVerifier | null = null;

function firebaseAuth(): Auth {
  if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
    throw phoneAuthError('Chưa cấu hình Firebase (NEXT_PUBLIC_FIREBASE_*)');
  }
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  auth.languageCode = 'vi';
  return auth;
}

/** Lỗi cùng dạng lỗi RTK Query ({ data: { message } }) để các chỗ gọi hiển thị toast như cũ. */
function phoneAuthError(message: string) {
  return { data: { message } };
}

const ERROR_MESSAGES: Record<string, string> = {
  'auth/invalid-phone-number': 'Số điện thoại không hợp lệ',
  'auth/invalid-verification-code': 'Mã xác thực không đúng',
  'auth/code-expired': 'Mã xác thực đã hết hạn, vui lòng gửi lại mã',
  'auth/too-many-requests': 'Bạn đã yêu cầu quá nhiều lần, vui lòng thử lại sau',
  'auth/quota-exceeded': 'Hệ thống đã hết hạn mức gửi SMS hôm nay, vui lòng thử lại sau',
  'auth/captcha-check-failed': 'Xác minh reCAPTCHA thất bại, vui lòng thử lại',
  'auth/operation-not-allowed': 'Firebase chưa bật đăng nhập bằng số điện thoại',
  'auth/billing-not-enabled': 'Dự án Firebase chưa bật thanh toán để gửi SMS',
};

function toFriendlyError(error: unknown) {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  console.warn('[firebase phone auth]', code, message);
  if (code === 'auth/operation-not-allowed' && message?.includes('region')) {
    return phoneAuthError('Firebase chưa cho phép gửi SMS tới Việt Nam (Authentication > Settings > SMS region policy)');
  }
  return phoneAuthError((code && ERROR_MESSAGES[code]) || 'Không thể xác minh số điện thoại, vui lòng thử lại');
}

/** 0912345678 -> +84912345678 (Firebase cần định dạng E.164). */
export function toE164(phone: string): string {
  const trimmed = phone.trim().replace(/\s/g, '');
  if (trimmed.startsWith('+')) return trimmed;
  if (trimmed.startsWith('0')) return `+84${trimmed.slice(1)}`;
  if (trimmed.startsWith('84')) return `+${trimmed}`;
  return trimmed;
}

export function isPhoneNumber(value: string): boolean {
  return /^(0|\+84)[35789]\d{8}$/.test(value.trim().replace(/\s/g, ''));
}

function freshRecaptcha(auth: Auth): RecaptchaVerifier {
  recaptchaVerifier?.clear();
  document.getElementById(RECAPTCHA_CONTAINER_ID)?.remove();
  const container = document.createElement('div');
  container.id = RECAPTCHA_CONTAINER_ID;
  document.body.appendChild(container);
  recaptchaVerifier = new RecaptchaVerifier(auth, container, { size: 'invisible' });
  return recaptchaVerifier;
}

/** Gửi mã SMS tới số điện thoại. Giữ lại kết quả để gọi confirmPhoneCode. */
export async function sendPhoneCode(phone: string): Promise<ConfirmationResult> {
  const auth = firebaseAuth();
  try {
    return await signInWithPhoneNumber(auth, toE164(phone), freshRecaptcha(auth));
  } catch (error) {
    recaptchaVerifier?.clear();
    recaptchaVerifier = null;
    throw toFriendlyError(error);
  }
}

/** Kiểm mã người dùng nhập, trả về Firebase ID token để gửi cho iam-service. */
export async function confirmPhoneCode(confirmation: ConfirmationResult | null, code: string): Promise<string> {
  if (!confirmation) {
    throw phoneAuthError('Vui lòng gửi mã xác thực trước');
  }
  const auth = firebaseAuth();
  try {
    const credential = await confirmation.confirm(code);
    return await credential.user.getIdToken();
  } catch (error) {
    throw toFriendlyError(error);
  } finally {
    await signOut(auth).catch(() => undefined);
  }
}
