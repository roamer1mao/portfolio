# Portfolio Site

Vite、Vanilla JavaScript、CSSで作られた1ページのポートフォリオサイトです。ヒーローは three.js の運転席のシーンで、ブラウザだけで動く小さなアプリ（ミニアプリ）も置いてあります。

公開先: https://roamer1mao.github.io/portfolio/

## 構成

```text
.
├── index.html          # HTMLエントリ
├── public/             # そのまま配信する静的ファイル（アイコン、logo.png、og.jpg、404.html、ミニアプリ）
│   ├── dodge/          # 弾幕を避けるゲーム
│   ├── tetris/         # テトリス
│   ├── pomodoro/       # ポモドーロタイマーと学習ログ
│   ├── regex/          # 正規表現テスター
│   ├── catgrid/        # 猫の論理パズル
│   └── urlchan/        # 線を描いて守る物理パズル
├── src/main.js         # 表示内容と画面の挙動
├── src/scene.js        # ヒーローの3Dシーン（three.js、遅延読み込み）
├── src/cockpit.svg     # ヒーロー手前の運転席
├── src/code.js         # ヒーローより下のコード背景（canvas）
├── src/style.css       # スタイル
├── vite.config.js      # ベースパス（BASE 環境変数）
├── .github/            # GitHub Pages へのデプロイ（workflows/）と Dependabot の設定
├── package.json        # 開発・ビルドコマンド、Bun のバージョン
├── bun.lock            # Bunの依存関係ロック
└── LICENSE             # ミニアプリは MIT、それ以外は All rights reserved
```

## セットアップ

[Bun](https://bun.sh)（`package.json` の `packageManager` と、デプロイは 1.4.5）が必要です。

```bash
bun install --frozen-lockfile
```

npm や pnpm は使いません（`bun.lock` だけを管理しています）。

## ローカル開発

```bash
bun run dev
```

Viteが表示したローカルURLをブラウザで開いて確認します。

## ビルドと確認

```bash
bun run build
bun run preview
```

生成物は `dist/` に出力されます。`dist/` と `node_modules/` はGit管理しません。

ベースパスはデプロイ時にリポジトリ名から自動で決まります。手元でサブパスを試すなら `BASE=/portfolio/ bun run build` です。

## ミニアプリの追加

1. `public/<名前>/` に `index.html`、CSS、JS を置く（ビルド不要。戻るリンクは `../`、共通の画像は `../logo.png` のように相対パスで書く）。
2. `src/main.js` の `CONFIG.projects` にカードを足す。リンクは `demo: \`${import.meta.env.BASE_URL}<名前>/\``。
   - `claude: "created"` か `"implemented"` で「Claude Code」のクレジットのバッジが付く。
   - `tool: true` を付けると、リンクの文言が「プレイ / Play」ではなく「開く / Open」になる。
   - `code` には、リポジトリのフォルダのURL（`https://github.com/roamer1mao/portfolio/tree/main/public/<名前>`）を書く。`"#"` なら、リンクは出ない。
3. `BASE=/portfolio/ bun run build` で、サブパスでも相対パスが壊れないことを確認する。

## 公開のしくみ

`main` へ push すると、`.github/workflows/deploy.yml` がビルドして GitHub Pages に公開します（1〜2分）。結果は Actions タブの `Deploy to Pages` で見られます。

- 公開URLは `https://roamer1mao.github.io/portfolio/`。リポジトリ名を変えると、URLも変わります。
- `index.html` の `og:image`・`og:url`・`canonical` はURLを直接書いているので、URLが変わったら直します。
- リポジトリを作り直したときは、Settings → Pages → Source を **GitHub Actions** にします（リポジトリ名が `<ユーザー名>.github.io` なら `/` 直下に公開されます）。

## ライセンス

- **ミニアプリのコード**（`public/` の dodge・tetris・pomodoro・catgrid・regex・urlchan）は MIT ライセンスです。自由に使えます。
- **それ以外**（ポートフォリオ本体、文章、デザイン、`public/dodge/img/` の画像、`public/logo.png`）は、見るために公開しているだけで、コピー・改変・再配布の許可は出していません。使いたいときは、事前に連絡してください。

詳しくは `LICENSE` を見てください。
