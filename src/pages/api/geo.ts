/**
 * src/pages/api/geo.ts
 *
 * GEO情報を返すサーバーAPIエンドポイントです。
 * POST リクエストを受け取り、以下の順で処理を行います。
 *   1. リクエストボディから Turnstile トークンを取得
 *   2. Cloudflare Turnstile によるスパム検証
 *   3. Cloudflare Workers のリクエスト情報（request.cf）から GEO 情報を取得して返却
 *
 * GEO 情報（国・都市・地域・緯度経度・ASN など）は Cloudflare Workers が
 * リクエストに自動付与する情報であり、外部APIは不要です。
 * ローカル開発（wrangler dev）でも一部の値を確認できます。
 *
 * 必要な環境変数（.dev.vars またはCloudflareダッシュボードで設定）:
 *   TURNSTILE_SECRET  ... Cloudflare Turnstile のシークレットキー
 */
import { getSecret } from 'astro:env/server';

/**
 * Cloudflare Workers が request.cf に付与する GEO 情報の型定義です。
 * 各フィールドは Workers の実行環境でのみ値が入ります。
 * ローカル開発では一部 undefined になる場合があります。
 */
interface CFData {
  country?: string;
  city?: string;
  region?: string;
  latitude?: number;
  longitude?: number;
  postalCode?: string;
  timezone?: string;
  asn?: number;
  asOrganization?: string;
}

/**
 * Cloudflare Turnstile のトークンをサーバー側で検証します。
 * フロントエンドで取得したトークンを Cloudflare の検証APIに送信し、
 * 正当なユーザーによる送信かどうかを確認します。
 *
 * @param secret   - TURNSTILE_SECRET（シークレットキー）
 * @param token    - フロントエンドから送られてきた Turnstile トークンの値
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

/**
 * POST /api/geo
 *
 * Astro のエンドポイント形式（HTTP メソッド名でエクスポート）です。
 * @astrojs/cloudflare アダプタがビルド時に Workers ハンドラへ変換します。
 */
export async function POST({ request }: { request: Request }) {
  try {
    // リクエストボディを JSON として解析します。
    // 解析に失敗した場合（空ボディなど）は null とし、後続の処理でエラーを返します。
    let body: unknown = null;
    try {
      body = await request.json();
    } catch (e) {
      body = null;
    }

    const headers = request.headers;
    // cf-connecting-ip は Cloudflare Workers が付与するクライアントIPのヘッダーです。
    const ip = headers.get('cf-connecting-ip') || headers.get('x-forwarded-for') || null;
    // request.cf は Cloudflare Workers のリクエストに付与される GEO 情報オブジェクトです。
    // 型定義上は標準の Request に存在しないため、型アサーションで取得します。
    const cf = (request as unknown as { cf?: CFData }).cf || {};

    // Turnstile 検証
    // フロントエンド（geo.astro / geo.ts）から送られてくる Turnstile トークンを取得します。
    // turnstileResponse または cf-turnstile-response のどちらかに値が入っている想定です。
    const TURNSTILE_SECRET = getSecret('TURNSTILE_SECRET');
    const token = (body && typeof body === 'object' && (body as any).turnstileResponse) ? String((body as any).turnstileResponse).trim() : ((body && typeof body === 'object' && (body as any)['cf-turnstile-response']) ? String((body as any)['cf-turnstile-response']).trim() : undefined);
    if (!TURNSTILE_SECRET || !token) {
      return new Response(JSON.stringify({ error: 'missing turnstile token' }), { status: 400, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    }

    // 送信者のIPアドレスを取得してTurnstile検証に渡します。
    const remoteip = headers.get('cf-connecting-ip') || (headers.get('x-forwarded-for') || '').split(',')[0] || undefined;
    const validation = await validateTurnstile(TURNSTILE_SECRET, token, remoteip);
    if (!validation.success) {
      return new Response(JSON.stringify({ error: 'turnstile validation failed', detail: validation }), { status: 400, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    }

    // Cloudflare Workers のリクエスト情報から GEO 情報を取り出してレスポンス用に整形します。
    // 値が取得できなかった場合は null を返します。
    const payload = {
      ip,
      country: cf.country ?? null,
      city: cf.city ?? null,
      region: cf.region ?? null,
      latitude: cf.latitude ?? null,
      longitude: cf.longitude ?? null,
      asn: cf.asn ?? null,
      asOrganization: cf.asOrganization ?? null,
    };

    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  } catch (err) {
    // 予期しない例外が発生した場合は 500 を返します。
    const body = { error: 'internal error' };
    return new Response(JSON.stringify(body), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
}

