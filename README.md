# Astro × Cloudflare Workers スターターテンプレート

Astro v6 + PICO CSS v2 + Cloudflare Workers を組み合わせた Web サイトのひな形です。  
コンタクトフォーム（Resend によるメール送信）と Cloudflare Turnstile（スパム対策）を実装済みです。

---

## 技術スタック

| 項目 | 内容 |
|------|------|
| フレームワーク | [Astro v6](https://astro.build/) |
| CSS | [PICO CSS v2](https://picocss.com/)（CDN 経由） |
| デプロイ先 | [Cloudflare Workers](https://developers.cloudflare.com/workers/) |
| Astro アダプタ | [@astrojs/cloudflare v13](https://docs.astro.build/en/guides/integrations-guide/cloudflare/) |
| スパム対策 | [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) |
| メール送信 | [Resend](https://resend.com/) |

> **注意：** `@astrojs/cloudflare` v13（Astro 6 対応）以降、Cloudflare Pages へのデプロイはサポートされなくなりました。このテンプレートは **Cloudflare Workers** 専用です。

---

## ページ構成

| ページ | パス | 説明 |
|--------|------|------|
| トップページ | `/` | PICO CSS のスタイル確認用サンプルコンテンツです。自由に書き換えてください。 |
| GEO 情報 | `/geo` | Cloudflare Workers のリクエスト情報（国・都市・ISP など）を表示します。Turnstile で保護されています。 |
| お問い合わせ | `/contact` | Resend API でメールを送信するフォームです。Turnstile で保護されています。 |
| 送信完了 | `/contact-success` | フォーム送信成功時のページです。 |
| エラー | `/contact-error` | フォーム送信失敗時のページです。 |

---

## ディレクトリ構成

```
./
├─ public/
│   └─ css/
│       └─ custom.css        # 独自 CSS（PICO で対応できない場合のみ記述）
│
├─ src/
│   ├─ components/
│   │   └─ TurnstileWidget.astro  # Turnstile ウィジェットコンポーネント
│   ├─ layouts/
│   │   └─ BaseLayout.astro       # 全ページ共通レイアウト
│   ├─ scripts/
│   │   └─ geo.ts                 # GEO ページのフロントエンドスクリプト
│   └─ pages/
│       ├─ index.astro
│       ├─ geo.astro
│       ├─ contact.astro
│       ├─ contact-success.astro
│       ├─ contact-error.astro
│       ├─ 404.astro              # 404 エラーページ
│       ├─ 500.astro              # 500 エラーページ
│       ├─ 500-test.astro         # 500 ページ確認用（公開前に削除）
│       └─ api/
│           ├─ geo.ts             # GEO 情報 API エンドポイント
│           └─ contact.ts         # お問い合わせ API エンドポイント
│
├─ astro.config.mjs
├─ wrangler.jsonc
├─ .dev.vars.sample          # 環境変数のサンプル（コピーして .dev.vars を作成）
└─ tsconfig.json
```

---

## セットアップ

### 1. リポジトリをクローン

```sh
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>
npm install
```

### 2. 外部サービスの準備

このテンプレートを使うには、以下のサービスへの登録が必要です。

#### Cloudflare アカウント（必須）
- [Cloudflare](https://dash.cloudflare.com/sign-up) に無料登録します。
- Workers にデプロイするため、ダッシュボードにアクセスできる状態にしておいてください。

#### Cloudflare Turnstile のキー取得（必須）
1. [Cloudflare ダッシュボード](https://dash.cloudflare.com/) → **Turnstile** を開きます。
2. 「サイトを追加」からサイトキーとシークレットキーを発行します。
3. ローカル開発用には「localhost」をドメインとして登録すると便利です。

#### Resend API キーの取得（コンタクトフォームを使う場合）
1. [Resend](https://resend.com/) に無料登録します。
2. API キーを発行します。
3. 送信元メールアドレスのドメイン認証が必要です（Resend のドキュメントを参照してください）。

### 3. 環境変数の設定

ルートディレクトリに `.dev.vars.sample` をコピーして `.dev.vars` を作成します。

```sh
copy .dev.vars.sample .dev.vars   # Windows
# または
cp .dev.vars.sample .dev.vars     # Mac / Linux
```

`.dev.vars` を開き、取得したキーを入力します。

```sh
RESEND_API_KEY="your_api_key"       # Resend で発行した API キー
MAIL_TO="fuga@example.com"          # 受信するメールアドレス
MAIL_FROM="hoge@example.com"        # 送信元メールアドレス（Resend で認証済みのもの）
TURNSTILE_SITEKEY="your_sitekey"    # Turnstile サイトキー
TURNSTILE_SECRET="your_secret"      # Turnstile シークレットキー
```

> **注意：** `.dev.vars` は機密情報を含むため、`.gitignore` に追加されていることを確認してください。このファイルは **絶対に Git にコミットしないでください。**

### 4. wrangler.jsonc の設定変更

`wrangler.jsonc` の `name` フィールドをご自身の Cloudflare Workers の名前に変更してください。

```jsonc
{
  "name": "your-worker-name",  // ← ここを変更
  ...
}
```

---

## ローカルで開発・確認する

```sh
npx astro build && npx wrangler dev
```

`http://localhost:8787` でアクセスできます。  
`.dev.vars` が読み込まれ、Turnstile や GEO 情報など Workers の動作も確認できます。

> **ローカル環境での制限：** GEO 情報の IP アドレスは、Cloudflare のネットワークを経由しないローカル環境では取得できません。これらの値は実際に Cloudflare Workers へデプロイした環境でのみ正しく取得されます。

---

## Cloudflare Workers へデプロイする

Cloudflare **Workers Builds** を使うと、GitHub にプッシュするたびに自動でビルド・デプロイされます。

### 初回セットアップ（Workers Builds の連携）

1. [Cloudflare ダッシュボード](https://dash.cloudflare.com/) を開き、**「Compute（コンピューティング）」→「Workers & Pages」** に移動します。
2. **「アプリケーションを作成」** をクリックします。
3. **「リポジトリをインポート」** から GitHub アカウントを連携し、対象リポジトリを選択します。
4. ビルド設定を以下のように入力します。

   | 項目 | 値 |
   |------|----|  
   | ビルドコマンド | `npx astro build` |
   | デプロイコマンド | `npx wrangler deploy` |

5. **「保存してデプロイ」** をクリックします。

初回デプロイが完了すると、`*.workers.dev` のサブドメインでアクセスできるようになります。  
以降は `main` ブランチへのプッシュで自動デプロイされます。

### 本番環境のシークレット（環境変数）を設定する

`.dev.vars` はローカル専用です。本番環境の環境変数は Cloudflare ダッシュボードから設定します。

1. [Cloudflare ダッシュボード](https://dash.cloudflare.com/) → **「Compute」→「Workers & Pages」** を開きます。
2. デプロイ済みの Worker を選択します。
3. **「設定」→「変数とシークレット」** を開きます。
4. **「追加」** をクリックし、以下の変数を登録します。タイプは **「シークレット」** を選択してください。

   | 変数名 | 説明 |
   |--------|------|
   | `RESEND_API_KEY` | Resend で発行した API キー |
   | `MAIL_TO` | 受信するメールアドレス |
   | `MAIL_FROM` | 送信元メールアドレス（Resend で認証済みのもの） |
   | `TURNSTILE_SITEKEY` | Turnstile サイトキー |
   | `TURNSTILE_SECRET` | Turnstile シークレットキー |

5. 保存後、次の GitHub へのプッシュで自動デプロイされ、設定が反映されます。

---

## コマンド一覧

| コマンド | 内容 |
|----------|------|
| `npm install` | 依存パッケージのインストール |
| `npm run dev` | Astro 開発サーバーを起動（localhost:4321） |
| `npx astro build && npx wrangler dev` | Workers 環境でローカルプレビュー（localhost:8787） |
| `npx astro build && npx wrangler deploy` | Cloudflare Workers へデプロイ |
| `npx wrangler secret put <KEY>` | 本番環境にシークレットを設定 |
| `npm run generate-types` | wrangler の型定義を生成 |

---

## カスタマイズのポイント

- **サイト名・ヘッダー・フッター：** `src/layouts/BaseLayout.astro` を編集してください。
- **トップページのコンテンツ：** `src/pages/index.astro` を自由に書き換えてください（現在は PICO CSS のスタイル確認用サンプルです）。
- **独自 CSS：** `public/css/custom.css` に記述してください（PICO CSS で対応できない場合のみ）。
- **ナビゲーション：** `src/layouts/BaseLayout.astro` の `<nav>` を編集してください。

---

## エラーページ

### 404 ページ

存在しないURLにアクセスされたとき、`src/pages/404.astro` が自動的に表示されます。  
内容は自由に編集してください。

### 500 ページ

SSR 処理中に予期しないエラーが発生したとき、`src/pages/500.astro` が自動的に表示されます。  
内容は自由に編集してください。

### 500 ページのテスト

`src/pages/500-test.astro` は 500 ページの表示を確認するためのテスト用ファイルです。  
`http://localhost:8787/500-test` にアクセスすると意図的にエラーを発生させ、`500.astro` が正しく表示されるか確認できます。

> **注意：** `500-test.astro` はテスト専用ファイルです。**サイトを公開する前に必ず削除してください。**

> **備考：** このテンプレートは Cloudflare Workers の SSR モード（`main` エントリポイントあり）で動作しているため、`wrangler.jsonc` への `not_found_handling` の設定は不要です。404/500 はいずれも Astro の Worker が自動的に処理します。

---

## ファビコンの差し替え

`public/` に以下のファイルが含まれています。

| ファイル | 説明 |
|---------|------|
| `public/favicon.ico` | すべてのブラウザ向けファビコン |
| `public/favicon.svg` | モダンブラウザ向けファビコン（ダークモード対応が可能） |

差し替えるには、これらのファイルをご自身の画像ファイルで上書きしてください。  
`favicon.svg` が不要な場合はファイルごと削除して構いません。ICO のみでも動作します。

> **備考：** `BaseLayout.astro` に `<link rel="icon">` タグは記述していません。ブラウザが `favicon.ico` を自動的にリクエストする仕様があるため、`public/` に置くだけで機能します。

---

## ライセンス

MIT License

Copyright (c) 2026 nhori

このリポジトリのコードは MIT ライセンスで公開しています。

利用している主なライブラリ・サービスのライセンスは以下のとおりです。

| ライブラリ / サービス | ライセンス |
|----------------------|------------|
| [Astro](https://astro.build/) | [Astro License](https://github.com/withastro/astro/blob/main/LICENSE) |
| [PICO CSS](https://picocss.com/) | [PICO CSS License](https://github.com/picocss/pico/blob/master/LICENSE.md) |
| [Cloudflare Workers / Turnstile](https://www.cloudflare.com/) | [Cloudflare 利用規約](https://www.cloudflare.com/website-terms/) |
| [Resend](https://resend.com/) | [Resend 利用規約](https://resend.com/legal/terms-of-service) |
