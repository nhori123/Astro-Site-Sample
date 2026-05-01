/**
 * src/scripts/geo.ts
 *
 * geo.astro ページのフロントエンドスクリプトです。
 * 「GEO情報を表示」ボタンが押されたときに /api/geo へリクエストを送り、
 * 取得した GEO 情報をページの表に表示します。
 *
 * 処理の流れ:
 *   1. Turnstile の検証が完了しているか確認する
 *   2. Turnstile トークンを取得する
 *   3. /api/geo に POST リクエストを送信する
 *   4. レスポンスの GEO 情報をテーブルに表示する
 *   5. 成功時はボタンを無効化、失敗時はアラートを表示して Turnstile をリセットする
 *
 * このスクリプトはブラウザ上で実行されます（サーバー側では動作しません）。
 */

// 値が取得できなかった場合に表示するデフォルト文字列です。
const UNKNOWN = '不明';

/**
 * 値が有効であれば文字列として返し、そうでなければ UNKNOWN を返します。
 * API から返ってきた各フィールドの表示に使用します。
 */
function showOrUnknown(value: unknown): string {
  return (value !== undefined && value !== null && String(value) !== '') ? String(value) : UNKNOWN;
}

/**
 * GEO データから「場所」の表示文字列を組み立てます。
 * 都市・地域名が取得できればそれを使い、取得できなければ緯度経度を表示します。
 */
function formatLocation(data: any): string {
  const city = data?.city || null;
  const region = data?.region || null;
  const lat = data?.latitude;
  const lon = data?.longitude;
  if (city && region) return `${city}, ${region}`;
  if (city) return city;
  if (region) return region;
  if (typeof lat === 'number' && typeof lon === 'number') return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  return UNKNOWN;
}

/**
 * GEO データから「ISP（インターネットサービスプロバイダ）」の表示文字列を組み立てます。
 * 組織名と AS番号を組み合わせて表示します。
 */
function formatISP(data: any): string {
  const org = data?.asOrganization || data?.as_organization || null;
  const asn = data?.asn || null;
  if (org && asn) return `${org} (AS${asn})`;
  if (org) return org;
  if (asn) return `AS${asn}`;
  return UNKNOWN;
}

/**
 * GEO情報を取得してページに表示するメイン処理です。
 * 「GEO情報を表示」ボタンのクリックイベントから呼び出されます。
 */
async function fetchGeo(): Promise<void> {
  // 表示対象の DOM 要素を取得します。
  // いずれかが存在しない場合は処理を中断します。
  const btn = document.getElementById('geo-btn') as HTMLButtonElement | null;
  const ipEl = document.getElementById('geo-ip');
  const countryEl = document.getElementById('geo-country');
  const locationEl = document.getElementById('geo-location');
  const ispEl = document.getElementById('geo-isp');
  if (!btn || !ipEl || !countryEl || !locationEl || !ispEl) return;

  btn.disabled = true;
  const originalText = btn.textContent || '';
  btn.textContent = '取得中...';
  let hadError = false;
  let hadSuccess = false;
  try {
    // TurnstileWidget.astro が定義する ensureTurnstile() でトークンの有無を確認します。
    if (typeof (window as any).ensureTurnstile === 'function') {
      if (!(window as any).ensureTurnstile()) throw new Error('turnstile-not-validated');
    }

    // 隠しフィールド（TurnstileWidget.astro が設定）から Turnstile トークンを取得します。
    const tokenEl = document.getElementById('cf-turnstile-response');
    const token = tokenEl instanceof HTMLInputElement ? tokenEl.value : '';
    if (!token) {
      alert('検証を完了してください。');
      throw new Error('no-token');
    }

    // /api/geo に POST リクエストを送信します。
    // トークンは JSON ボディの turnstileResponse フィールドに含めます。
    const res = await fetch('/api/geo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ turnstileResponse: token })
    });
    if (!res.ok) throw new Error('fetch failed');
    const data = await res.json();

    // 取得した GEO 情報をテーブルの各セルに反映します。
    ipEl.textContent = showOrUnknown(data.ip);
    countryEl.textContent = showOrUnknown(data.country);
    locationEl.textContent = formatLocation(data);
    ispEl.textContent = formatISP(data);

    // 成功時の挙動: ボタンを「取得済み」にして無効化（永久）
    btn.textContent = '取得済み';
    btn.disabled = true;
    hadSuccess = true;
  } catch (err) {
    hadError = true;
    console.error(err);
    // フォーム内のトークンをクリア
    const tokenEl = document.getElementById('cf-turnstile-response');
    if (tokenEl instanceof HTMLInputElement) tokenEl.value = '';
    // Turnstile のリセットを試みる（存在すれば）
    try {
      const t = (window as any).turnstile;
      if (t && typeof t.reset === 'function') t.reset();
    } catch (_) {}
    // 失敗時はボタンを無効化して指定メッセージを alert 表示
    btn.disabled = true;
    alert('予期せぬエラーが発生しました。ページを再読み込みしてください。\n改善しない場合は、しばらくしてから再試行してください。');
    ipEl.textContent = UNKNOWN;
    countryEl.textContent = UNKNOWN;
    locationEl.textContent = UNKNOWN;
    ispEl.textContent = UNKNOWN;
  } finally {
    // 成功でも失敗でもない（途中キャンセル等）の場合のみ元に戻す
    if (!hadSuccess && !hadError) {
      btn.disabled = false;
      btn.textContent = originalText;
    }
  }
}

/**
 * ページの初期化処理です。
 * ボタンにクリックイベントリスナーを登録します。
 */
function init(): void {
  const btn = document.getElementById('geo-btn');
  if (!btn) return;
  btn.addEventListener('click', fetchGeo);
}

// DOM の読み込み状態に応じて init() を呼び出します。
// すでに読み込み済みであればすぐに実行し、読み込み中であれば完了後に実行します。
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

export {};

