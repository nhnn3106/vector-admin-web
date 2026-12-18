import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
  type Auth,
  type ConfirmationResult,
} from 'firebase/auth';
import { tr } from '@/i18n/runtime';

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
    throw phoneAuthError(tr('lib.phoneAuth.notConfigured'));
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
  'auth/invalid-phone-number': tr('lib.phoneAuth.invalidPhone'),
  'auth/invalid-verification-code': tr('lib.phoneAuth.invalidCode'),
  'auth/code-expired': tr('lib.phoneAuth.codeExpired'),
  'auth/too-many-requests': tr('lib.phoneAuth.tooManyRequests'),
  'auth/quota-exceeded': tr('lib.phoneAuth.quotaExceeded'),
  'auth/captcha-check-failed': tr('lib.phoneAuth.captchaFailed'),
  'auth/operation-not-allowed': tr('lib.phoneAuth.notAllowed'),
  'auth/billing-not-enabled': tr('lib.phoneAuth.billingDisabled'),
  'auth/invalid-app-credential': tr('lib.phoneAuth.captchaFailed'),
  'auth/missing-app-credential': tr('lib.phoneAuth.captchaFailed'),
  'auth/unauthorized-domain': tr('lib.phoneAuth.unauthorizedDomain'),
  'auth/network-request-failed': tr('lib.phoneAuth.network'),
  // Firebase chặn gửi SMS web tới vùng bị lạm dụng (SMS pumping) - app Android
  // đi qua Play Integrity nên vẫn gửi được. Thường gặp với số Việt Nam.
  'auth/error-code:-39': tr('lib.phoneAuth.webSmsBlocked'),
};

function toFriendlyError(error: unknown) {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  console.warn('[firebase phone auth]', code, message);
  if (code === 'auth/operation-not-allowed' && message?.includes('region')) {
    return phoneAuthError(tr('lib.phoneAuth.regionBlocked'));
  }
  const known = code && ERROR_MESSAGES[code];
  if (known) return phoneAuthError(known);
  // Mã lạ: giữ mã gốc trong câu báo để biết Firebase từ chối vì sao, thay vì
  // một câu chung chung không chẩn đoán được.
  return phoneAuthError(
    code ? tr('lib.phoneAuth.verifyFailedWithCode', { code }) : tr('lib.phoneAuth.verifyFailed'),
  );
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

// reCAPTCHA đã dựng sẵn (chưa dùng lần nào) — xem prepareRecaptcha.
let prewarmedVerifier: RecaptchaVerifier | null = null;

/**
 * Dựng + tải sẵn reCAPTCHA vô hình ngay khi mở trang, để lúc bấm "Gửi mã" không phải
 * chờ tải script/iframe của Google (vài vòng mạng tuần tự, là phần chậm nhất bên ta
 * kiểm soát được). Lỗi ở đây bỏ qua — lúc gửi mã sẽ dựng lại và báo lỗi đúng chỗ.
 */
export function prepareRecaptcha(): void {
  if (typeof document === 'undefined' || prewarmedVerifier) return;
  try {
    const verifier = freshRecaptcha(firebaseAuth());
    prewarmedVerifier = verifier;
    verifier.render().catch(() => {
      if (prewarmedVerifier === verifier) prewarmedVerifier = null;
    });
  } catch {
    prewarmedVerifier = null;
  }
}

/** Gửi mã SMS tới số điện thoại. Giữ lại kết quả để gọi confirmPhoneCode. */
export async function sendPhoneCode(phone: string): Promise<ConfirmationResult> {
  const auth = firebaseAuth();
  try {
    // Dùng bản dựng sẵn đúng một lần; gửi lại mã thì dựng mới như trước.
    const verifier = prewarmedVerifier ?? freshRecaptcha(auth);
    prewarmedVerifier = null;
    return await signInWithPhoneNumber(auth, toE164(phone), verifier);
  } catch (error) {
    recaptchaVerifier?.clear();
    recaptchaVerifier = null;
    throw toFriendlyError(error);
  }
}

/** Kiểm mã người dùng nhập, trả về Firebase ID token để gửi cho iam-service. */
export async function confirmPhoneCode(confirmation: ConfirmationResult | null, code: string): Promise<string> {
  if (!confirmation) {
    throw phoneAuthError(tr('lib.phoneAuth.sendCodeFirst'));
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
