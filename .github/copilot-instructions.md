# Project Instructions for GitHub Copilot

このリポジトリは Astro **v6**（minimal）をベースにした Web サイトです。
Cloudflare Workers にデプロイします。

Copilot は以下のルール・方針に従ってコード補完・提案を行ってください。

---

## 技術スタック
- Astro v6+
- TypeScript 有効
- Cloudflare Workers（Cloudflare Pages は非対応）
- @astrojs/cloudflare v13+ を使用
- CSS フレームワークとして PICO CSS v2 を使用（CDN 経由）
- スパム対策として Cloudflare Turnstile を使用
- メール送信に Resend API を使用

---

## MCP（Model Context Protocol）の方針

- このプロジェクトでは Astro MCP が利用可能である。
- Copilot は、Astroに関することは必ずMCP を利用して最新の情報を確認する。
- ただし、MCP を使う必要がない単純な処理（HTML/CSS/軽いロジック）は通常のコード補完を優先する。
- MCP を利用する際は、Astro v6 および Cloudflare Workers の実行環境に適した形式で提案すること。
- MCP を使った提案は、プロジェクトの構成（src/pages, src/components, src/pages/api/）に沿うこと。
- 不要な MCP 呼び出しや、プロジェクトに存在しない MCP ツールの利用を提案しない。

---

## Cloudflare Workers の仕様

- このプロジェクトは Cloudflare Workers にデプロイすることを前提とする。
- `@astrojs/cloudflare` v13 以降、Cloudflare Pages へのデプロイはサポートされていない。
- Astro のサーバーエンドポイントは `src/pages/api/*.ts` に配置する。ビルド時に `@astrojs/cloudflare` アダプタがこれらを Workers 用アーティファクトに変換してデプロイする。
- Astro 側のエンドポイントは通常 `GET` / `POST` 等の HTTP メソッド名でエクスポートする形式を用いる（アダプタが Workers 用ハンドラに変換するため、直接 `onRequest` を必須としない）。
- ランタイム API は Cloudflare Workers の Web Fetch API 互換仕様に従う。
- JSON レスポンスは明示的に JSON をシリアライズして `Content-Type: application/json` を付与した `Response` を返すパターンを推奨する。
- Cloudflare Workers ランタイムでは Node.js のビルトインモジュール（`fs`, `path`, `process` の一部など）は利用できない。Node API への依存は避けること。
- 環境変数・シークレットは `astro:env/server` の `getSecret()` で取得する。`import.meta.env` や `process.env` は使わない。
- ローカル開発では `.dev.vars` ファイルに環境変数を記述する（`.dev.vars.sample` を参照）。本番環境の環境変数は Cloudflare ダッシュボードで設定する。

---

## ディレクトリ構成の前提
```
./
├─ public/
│   └─ css/custom.css
│
├─ src/
│   ├─ components/
│   │   └─ TurnstileWidget.astro
│   ├─ layouts/
│   │   └─ BaseLayout.astro
│   ├─ scripts/
│   │   └─ geo.ts              # geo.astro のフロントエンドスクリプト
│   └─ pages/
│       ├─ index.astro
│       ├─ geo.astro
│       ├─ contact.astro
│       ├─ contact-success.astro
│       ├─ contact-error.astro
│       └─ api/
│           ├─ geo.ts
│           └─ contact.ts
│
├─ astro.config.mjs
├─ wrangler.jsonc
├─ .dev.vars.sample
└─ tsconfig.json
```

---

## Astro のコーディング方針

### レイアウト
- ページは必ず `BaseLayout.astro` を使用する。
- `<slot />` を使ってページ内容を挿入する。

### ページ作成
- `src/pages/` 配下に `.astro` を置くと自動でルーティングされる。
- ページ内のスクリプトは可能な限りフロント側に書かず、サーバー側で処理する。

### コンポーネント
- 再利用可能な UI は `src/components/` に配置。
- コンポーネント名は PascalCase。

---

## CSS の方針

- このプロジェクトでは CSS フレームワークとして **PICO CSS v2** を使用する。
- 基本的なスタイルは PICO CSS に任せ、独自の CSS は極力書かない。
- どうしても必要な場合のみ `public/css/custom.css` に記述する。
- PICO CSS は classless CSS を基本とするため、Copilot は不要な class 名を生成しないこと。
- レイアウト調整や細かい UI の調整が必要な場合も、まず PICO のユーティリティや構造を優先する。

---

### Cloudflare Workers（エンドポイント）の方針

- 配置: Astro のエンドポイントは `src/pages/api/*.ts` に置く。アダプタ経由で Workers にデプロイするワークフローを前提とする。
- 実装ルール: Astro 側では HTTP メソッド名でのエクスポート（`GET`/`POST` 等）を用いること。Workers ランタイムの直接ハンドラ（`fetch`／`onRequest` 等）を編集する必要は通常ない。
- レスポンス: JSON を返す場合は明示的なシリアライズと `Content-Type` ヘッダを付与する実装を推奨する。
- エラー時は適切な HTTP ステータスで `Response` を返すこと。
- 環境変数は `getSecret('KEY_NAME')` で取得すること（`import { getSecret } from 'astro:env/server'`）。
- Turnstile: フォームを持つページには `TurnstileWidget.astro` コンポーネントを使用し、サーバー側で `TURNSTILE_SECRET` を使って検証する。
- Contact フォーム: `contact.ts` は POST を受け取り、Turnstile 検証・バリデーション・Resend API によるメール送信を行う。成功時は `/contact-success`、失敗時は `/contact-error` にリダイレクトする。

---

## コーディング規約

### TypeScript
- `any` は禁止。
- 型定義は各ファイルで適切に定義する。

### インポート
- 絶対パスは使わず、相対パスで統一する。

### 命名
- ファイル名：kebab-case
- コンポーネント：PascalCase
- 関数：camelCase

---

## Copilot に求めること

- このプロジェクト構成に沿ったコードを提案すること。
- Cloudflare Workers の仕様に沿った API コードを生成すること。
- Astro のベストプラクティスに従うこと。
- 不要な JavaScript を生成しない（できるだけ Astro のサーバー側で処理）。
- CSS は `public/css/custom.css` に書く前提で補完すること。
- 環境変数は必ず `getSecret()` を使って取得すること。

---

## 禁止事項

- React/Next.js など Astro 以外のフレームワークのコードを提案しない。
- Node.js の `express` など、Cloudflare Workers で動かないコードを提案しない。
- `fetch` の Node.js 固有の使い方をしない（Cloudflare Runtime に準拠）。
- `any` を使わない。
- `import.meta.env` や `process.env` で環境変数を取得しない（`getSecret()` を使うこと）。
- Cloudflare Pages 向けのコード・設定を提案しない（Workers 専用）。
- `public/images/` ディレクトリは存在しないため、画像パスを `/images/...` で補完しない。
- エラーを隠蔽・無視するための場当たり的なフォールバックを多用しない。「とりあえず動けばいい」式のコードは禁止。原因を特定したうえで、意図が明確なエラーハンドリングのみ実装すること。

---

## 追加の注意

- このファイルの内容はプロジェクト全体に適用される。
- Copilot はこの方針に従って補完・提案を行うこと。
