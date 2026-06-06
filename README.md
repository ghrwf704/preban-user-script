# Preban User Script

プレミアムバンダイ向けの Tampermonkey / Userscripts 用ユーザースクリプトです。

## 機能

- GAS + スプレッドシートからアカウントを取得
- プレバンへのログイン補助
- `/mydata/` から登録情報を取得してシートへ同期
- 抽選商品ページへの遷移と応募フロー補助
- 画面上の操作パネル（ON/OFF、登録情報取得、抽選応募）

## 設定

`.env.example` を参考に `.env` を作成します。

```env
VITE_DATA_SOURCE=gas
VITE_GAS_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
VITE_TERMINAL_EID=RFCY2050DNN
VITE_LOGIN_PASSWORD_FALLBACK=your-password
VITE_PREBAN_TASK=profile
VITE_ITEM_NO=1000250967
```

`VITE_PREBAN_TASK`:

- `profile`: 登録情報取得・確認
- `lottery`: ログイン後に抽選応募（登録情報取得はしない）
- `mixed`: 抽選優先、必要時に登録情報へ

## 開発コマンド

```bash
npm run fix
npm run typecheck
npm run build
```

ビルド後は `dist/preban-user-script.user.js` を Tampermonkey に入れてください。
