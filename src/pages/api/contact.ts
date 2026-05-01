/**
 * src/pages/api/contact.ts
 *
 * お問い合わせフォームの送信を処理するサーバーAPIエンドポイントです。
 * POST リクエストを受け取り、以下の順で処理を行います。
 *   1. 環境変数（APIキーなど）の存在確認
 *   2. フォームデータの取得とサニタイズ（入力値の正規化・文字数制限）
 *   3. Cloudflare Turnstile によるスパム検証
 *   4. 必須項目のバリデーション
 *   5. Resend API を使ったメール送信
 *
 * 成功時: /contact-success へリダイレクト
 * 失敗時: /contact-error へリダイレクト
 *
 * 必要な環境変数（.dev.vars またはCloudflareダッシュボードで設定）:
 *   RESEND_API_KEY    ... Resend で発行した API キー
 *   MAIL_TO           ... 受信するメールアドレス
 *   MAIL_FROM         ... 送信元メールアドレス（Resend で認証済みのもの）
 *   TURNSTILE_SECRET  ... Cloudflare Turnstile のシークレットキー
 */
import type { APIRoute } from 'astro';
import { getSecret } from 'astro:env/server';

/**
 * メール本文に挿入する文字列をHTMLエスケープします。
 * XSS（クロスサイトスクリプティング）対策として、ユーザー入力を必ずこの関数に通してください。
 */
function escapeHtml(s: string) {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Cloudflare Turnstile のトークンをサーバー側で検証します。
 * フロントエンドで取得したトークンを Cloudflare の検証APIに送信し、
 * 正当なユーザーによる送信かどうかを確認します。
 *
 * @param secret   - TURNSTILE_SECRET（シークレットキー）
 * @param token    - フロントエンドから送られてきた cf-turnstile-response の値
 * @param remoteip - 送信者のIPアドレス（省略可・精度向上のために渡すことを推奨）
 */
async function validateTurnstile(secret: string, token: string | undefined, remoteip?: string) {
  if (!secret || !token) return { success: false, reason: 'missing-secret-or-token' };

  try {
    const params = new URLSearchParams();
    params.append('secret', secret);
    params.append('response', token);
    if (remoteip) params.append('remoteip', remoteip);

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    if (!res.ok) return { success: false, reason: 'siteverify-http-error', status: res.status };

    const json = await res.json();
    return { success: Boolean(json?.success), detail: json };
  } catch (err) {
    return { success: false, reason: 'fetch-error' };
  }
}

export const POST = (async ({ request, redirect }) => {
  // 環境変数を取得します。
  // 値が設定されていない場合は undefined になります。
  const RESEND_API_KEY = getSecret('RESEND_API_KEY');
  const MAIL_TO = getSecret('MAIL_TO');
  const MAIL_FROM = getSecret('MAIL_FROM');
  const TURNSTILE_SECRET = getSecret('TURNSTILE_SECRET');

  // メール送信に必須の環境変数が未設定の場合はエラーページへ遷移します。
  // .dev.vars（ローカル）またはCloudflareダッシュボード（本番）での設定を確認してください。
  if (!RESEND_API_KEY || !MAIL_TO || !MAIL_FROM) {
    return redirect('/contact-error', 303);
  }

  try {
    // Content-Type に応じて JSON またはフォームデータとして解析します。
    const contentType = (request.headers.get('content-type') || '').toLowerCase();
    let formData: Record<string, string> = {};

    if (contentType.includes('application/json')) {
      const j = (await request.json()) as Record<string, unknown>;
      for (const [k, v] of Object.entries(j || {})) formData[k] = String(v ?? '');
    } else {
      const fd = await request.formData();
      for (const [k, v] of fd.entries()) formData[k] = String(v ?? '');
    }

    // フォームの各フィールドを取得し、前後の空白を除去します。
    const name = (formData.name || '').trim();
    const company = (formData.company || '').trim();
    const email = (formData.email || '').trim();
    const message = (formData.message || '').trim();

    // 改行コードによるヘッダーインジェクション対策と文字数制限を行います。
    // フォームの maxlength 属性と合わせて二重のチェックになっています。
    const MAX_NAME_LENGTH = 30;
    const sanitizedName = name.replace(/[\r\n]/g, ' ').slice(0, MAX_NAME_LENGTH).trim();

    const MAX_COMPANY_LENGTH = 50;
    const sanitizedCompany = company.replace(/[\r\n]/g, ' ').slice(0, MAX_COMPANY_LENGTH).trim();

    const MAX_MESSAGE_LENGTH = 1000;
    const sanitizedMessage = message.slice(0, MAX_MESSAGE_LENGTH).trim();

    // Turnstile token validation
    // フロントエンドの TurnstileWidget.astro がセットした隠しフィールドの値を取得します。
    const token = (formData['cf-turnstile-response'] || formData['turnstile-response'] || '').trim() || undefined;
    if (!TURNSTILE_SECRET || !token) {
      return redirect('/contact-error', 303);
    }

    // 送信者のIPアドレスを取得します。
    // Cloudflare Workers 環境では cf-connecting-ip ヘッダーから取得できます。
    const remoteip = request.headers.get('cf-connecting-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0] || undefined;
    const validation = await validateTurnstile(TURNSTILE_SECRET, token, remoteip);
    if (!validation.success) {
      return redirect('/contact-error', 303);
    }

    // 必須項目（名前・メールアドレス・内容）が空でないか確認します。
    if (!sanitizedName || !email || !sanitizedMessage) {
      return redirect('/contact-error', 303);
    }

    // メールの件名と本文（HTML形式）を組み立てます。
    // ユーザー入力は必ず escapeHtml() を通してXSS対策を行っています。
    const subject = `サイトからのお問い合わせがありました: ${sanitizedName}様`;
    const html = `
      <p><strong>会社・所属:</strong> ${escapeHtml(sanitizedCompany)}</p>
      <p><strong>お名前:</strong> ${escapeHtml(sanitizedName)}</p>
      <p><strong>メールアドレス:</strong> ${escapeHtml(email)}</p>
      <p><strong>電話番号:</strong> ${escapeHtml(formData.tel || '')}</p>
      <hr />
      <p><strong>内容:</strong></p>
      <div>${escapeHtml(sanitizedMessage).replaceAll(/\r?\n/g, '<br/>')}</div>
    `;

    const body = {
      from: MAIL_FROM,
      to: MAIL_TO,
      subject,
      html,
    };

    // Resend API を呼び出してメールを送信します。
    // Resend の詳細: https://resend.com/docs
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    // Resend API がエラーを返した場合（認証失敗・送信先ドメイン未認証など）はエラーページへ遷移します。
    if (!res.ok) {
      return redirect('/contact-error', 303);
    }

    return redirect('/contact-success', 303);
  } catch (err) {
    // 予期しない例外が発生した場合もエラーページへ遷移します。
    return redirect('/contact-error', 303);
  }
}) satisfies APIRoute;
