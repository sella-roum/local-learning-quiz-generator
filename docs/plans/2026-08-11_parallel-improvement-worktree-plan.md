# Local Learning Quiz Generator 並列改善実行プラン

作成日: 2026-08-11
対象リポジトリ: `sella-roum/local-learning-quiz-generator`
計画書ブランチ: `docs/parallel-improvement-worktree-plan`
前提ブランチ: `main`

## 1. 目的

PR #44 までの改善が完了し、現時点では open Issue / open PR がなく、主要CI・E2Eもgreenになっている。

一方で、過去の改善バックログには完了済み・未完了・条件付き対応が混在しており、今後のAIエージェント実装で以下の問題が起きやすい。

- 完了済みタスクを再実装する
- 性質の異なる残タスクを1つの巨大PRへまとめる
- 複数エージェントが同じファイルを触り、競合解消に時間を使う
- `package-lock.json` やUIファイルの競合で並列化メリットを失う
- Playwright E2Eが `localhost:3000` を取り合う
- 古い計画書を正本として参照し、現状と異なる判断をする

この計画では、残タスクを4つの独立レーンへ分け、`git worktree` を使ってローカルで並列実装できる状態を定義する。

目的は「最大限同時に変更すること」ではない。**競合を抑えながら、レビュー可能なPR単位で並列開発すること**を目的とする。

---

## 2. 現在地

2026-08-11時点で、以下は完了済みとして扱う。

- Gemini 3系モデル / fallback / Thinking設定整理
- AI API shared token保護
- PDF 20MB上限・外部送信説明
- URL取得のserver-side Jina Reader化とURL validation
- ファイル保存とAI解析状態の分離
- Dexie DB v3
- Quiz生成メタデータ
- API response `{ data, meta }` 形式
- E2E基盤とPR自動実行
- Fisher-Yates shuffle
- 回答保存二重実行対策
- Import重複検知
- セッション整合性改善
- 弱点復習
- カテゴリ管理
- 生成数不足時の再生成
- hydration mismatch対策
- E2E IndexedDB初期化flaky対策
- Import/Export E2E round-trip安定化
- CIでのflaky検知

したがって、過去の `docs/plans/2026-06-25_improvement-tasks.md` や `docs/plans/2026-07-03_repository-improvement-backlog.md` を上から順に実施してはならない。

---

## 3. 今回の実装対象

今回の並列フェーズでは、以下の4レーンのみを対象とする。

| Lane | テーマ | 優先度 | 主目的 |
| --- | --- | --- | --- |
| A | Repository / CI maintenance | P1-P2 | 計画・CI・設定・export互換を整理する |
| B | IndexedDB storage management | P1 | ブラウザ容量逼迫を事前に把握・解消しやすくする |
| C | API request validation | P2 | 手書きvalidationをZod schemaへ集約する |
| D | UI quality / accessibility / mobile | P2 | 主要導線のa11yとmobile回帰を強化する |

4レーンは同時に実装開始してよい。

ただし、**マージは同時に行わず、後述の順序で1本ずつmainへ取り込む。**

---

# 4. Lane A: Repository / CI maintenance

## 4.1 ブランチ

`chore/repository-hardening`

## 4.2 目的

リポジトリの正本情報、CI警告、TypeScript設定、Export形式の残件を小さく整理する。

アプリの主要機能追加は行わない。

## 4.3 対応内容

### A-1. 改善バックログを現在地へ同期する

- `docs/plans/2026-06-25_improvement-tasks.md`
- `docs/plans/2026-07-03_repository-improvement-backlog.md`
- `AGENTS.md`

について、完了済みタスクを未完了として再実装しないように整理する。

原則として過去計画の履歴自体は消さない。

以下のいずれかで明確化する。

- 完了済みマークを付ける
- 現行の実行計画として本ドキュメントを案内する
- 過去計画であり、現在の優先順位ではないことを冒頭に明記する

`AGENTS.md` の古い初期優先順位も現状に合わせる。

### A-2. GitHub Actions runtime deprecation警告を解消する

現行CIで `actions/checkout@v4` / `actions/setup-node@v4` にNode runtime deprecation警告が出ている。

- 現在利用可能なサポート対象majorへ更新する
- CI / E2E / Dependabot workflowを横断確認する
- 不要なworkflow構造変更はしない

### A-3. Vitest config warningを解消する

現行CIの以下warningを対象とする。

- ESM syntaxをCommonJSとして読むconfig loader警告

依存追加をせずに解消できる方法を優先する。

例:

- `vitest.config.ts` の拡張子・module解釈を明確化する

`package.json` 全体を `type: module` 化するような影響の広い変更は、必要性を示せない限り避ける。

### A-4. TypeScript `allowJs` を見直す

- アプリ・テスト配下に `.js` / `.jsx` が必要か確認する
- 必要なければ `allowJs: false`
- 必要なら `allowJs: true` を維持し理由を `docs/maintenance.md` に残す

`strict` / `skipLibCheck` を緩めてはならない。

### A-5. unused importを整理する

対象は明確な未使用importのみとする。

例:

- API routeの未使用 `NextResponse`

大規模lint rule追加や全面リファクタリングはしない。

### A-6. Export形式に対象種別を明示する

新規exportに以下を追加する。

```json
{
  "exportType": "quizzes"
}
```

ただし既存 `version: "1.0"` のexport JSONを壊してはならない。

要件:

- 新規export: `exportType: "quizzes"`
- 旧export: `exportType` なしでもimport可能
- FileItemはexport対象外のまま
- 完全バックアップへ拡張しない
- `generatedAt` 等の既存metadata互換を維持する

### A-7. Required Check候補をdocsへ明記する

GitHub Ruleset / Branch Protection自体をこのPRで必ず変更する必要はない。

ただし運用推奨として、以下をRequired Check候補として記載する。

- CI
- E2E

## 4.4 主な所有ファイル

Lane Aが優先的に所有する。

```text
docs/**
AGENTS.md
.github/**
tsconfig.json
vitest.config.*
src/lib/quiz-export-import.ts
tests/unit/quiz-export-import.test.ts
```

## 4.5 触らない範囲

- `src/app/files/page.tsx`
- `src/components/file-list.tsx`
- API validationの構造変更
- Accessibility全面修正
- Recharts major upgrade

## 4.6 完了条件

- 古い計画書から完了済みタスクが再実装されにくい
- CIのAction runtime deprecation警告が解消される
- Vitest config warningが解消される
- `allowJs` 方針が明確
- 新規exportに `exportType: "quizzes"` が入る
- legacy exportをimportできる
- `npm run check` 成功
- `npm run test:e2e` 成功

---

# 5. Lane B: IndexedDB storage management

## 5.1 ブランチ

`feat/indexeddb-storage-management`

## 5.2 目的

PDF・画像BlobをIndexedDBへ継続保存した際、ブラウザquota到達をユーザーが事前に把握し、大容量ファイルを削除しやすくする。

## 5.3 対応内容

### B-1. Storage estimate取得

`navigator.storage.estimate()` を利用する。

取得対象:

- `usage`
- `quota`

要件:

- API未対応ブラウザでも画面を壊さない
- `usage` / `quota` のどちらかが取得できない場合、割合警告は出さない
- 既存の保存済みファイル合計サイズ表示はfallbackとして維持する

### B-2. 使用量表示

取得できる場合は以下を表示する。

- 使用量
- quota
- 使用率

ブラウザのestimate値と、アプリが計算した保存済みファイル合計サイズは異なる概念なので、混同する文言にしない。

### B-3. 80%警告

`usage / quota >= 0.8` の場合のみ警告する。

警告はユーザーが取るべき行動を明確にする。

例:

- 大容量ファイルを削除する

### B-4. ファイルサイズソート

ファイル一覧で少なくとも以下を選択可能にする。

- 現行順
- サイズ大きい順

初期表示順を勝手に変更しない。

### B-5. 大容量ファイル削除導線

既存の1件削除機能を利用し、大容量ファイルを見つけて削除しやすくする。

新しい複雑なストレージ管理画面は作らない。

### B-6. テスト

最低限:

- estimate成功
- estimate APIなし
- quotaなし
- usageなし
- 80%未満
- 80%以上
- zero quota / 不正値
- サイズソート

主要UIについてE2Eまたはcomponent外の検証可能な形を追加する。

## 5.4 主な所有ファイル

```text
src/app/files/page.tsx
src/components/file-list.tsx
src/lib/storage-usage.ts
tests/unit/*storage*
tests/e2e/*storage*
```

## 5.5 触らない範囲

- Zod/API schema
- `package.json` / `package-lock.json`
- 複数ファイル一括アップロード
- step-based progress
- FileItem export

## 5.6 完了条件

- quota/usageを取得できるブラウザで容量状況を確認できる
- 80%以上でのみ警告する
- estimateが取れなくても既存容量表示が使える
- 大容量ファイルを見つけやすい
- 削除で容量解放しやすい
- `npm run check` 成功
- storage関連E2E成功
- full E2E成功

---

# 6. Lane C: API request validation

## 6.1 ブランチ

`refactor/api-request-validation`

## 6.2 目的

API routeに散在している手書きrequest validationをZod schemaへ集約する。

レスポンス契約やGemini呼び出し仕様を変えることが目的ではない。

## 6.3 対応内容

### C-1. Zod導入

このレーンを**依存変更の所有者**とする。

- `zod` を追加
- lockfileを更新
- 不要な関連dependencyを増やさない

### C-2. Schema配置

例:

```text
src/lib/server/schemas/
├─ generate-quiz.ts
└─ extract-keywords-summary.ts
```

共通化が有効な部分のみ共通schemaへ切り出す。

### C-3. generate-quiz request schema

最低限以下を検証する。

- `keywords`
- `options`
- `options.count`
- `fileContent`
- `fileType`
- optional `summary`
- optional `structure`

上限値は既存 `AI_INPUT_LIMITS` / `validatePayloadSize` と競合する二重定義にしない。

### C-4. extract-keywords-summary request schema

最低限:

- `fileContent`
- `fileType`

をschema化する。

### C-5. Error contract維持

validation失敗は既存の形式を維持する。

```json
{
  "error": {
    "message": "...",
    "code": "VALIDATION_ERROR",
    "status": 400
  }
}
```

内部Zod error全文をそのままユーザーへ返さない。

### C-6. API route簡素化

routeには以下を残す。

- auth
- request parse
- schema validation
- payload size validation
- Gemini用contents構築
- Gemini実行
- response整形

大量の手書き `typeof` / `Array.isArray` request validationは削減する。

Gemini response validationは別責務なので、無理にrequest schemaへ混ぜない。

### C-7. テスト

最低限:

- valid request
- malformed body
- missing required field
- wrong type
- empty keywords
- invalid count
- unsupported file type
- payload limit
- validation error contract

を確認する。

## 6.4 主な所有ファイル

```text
package.json
package-lock.json
src/lib/server/schemas/**
src/app/api/generate-quiz/route.ts
src/app/api/extract-keywords-summary/route.ts
tests/api/**
```

## 6.5 触らない範囲

- Geminiモデル変更
- prompt変更
- API response `{ data, meta }` 再設計
- IndexedDB
- UI overhaul
- Recharts

## 6.6 完了条件

- request schemaがAPI routeから分離される
- routeの手書きvalidationが明確に減る
- `VALIDATION_ERROR` contractを維持する
- `AI_INPUT_LIMITS` と上限が二重管理されない
- Gemini prompt / response仕様に不要な差分がない
- `npm run check` 成功
- API tests成功
- full E2E成功

---

# 7. Lane D: UI quality / Accessibility / Mobile

## 7.1 ブランチ

`test/ui-quality-a11y-mobile`

## 7.2 目的

主要学習導線をキーボード・スクリーンリーダー・スマホ幅で利用しやすくし、回帰をPlaywrightで検出する。

大規模なデザイン刷新は行わない。

## 7.3 初期対象画面

優先順位:

1. `/play/session`
2. `/results`
3. `/play`
4. Import / Export dialog
5. クイズ作成画面の主要control
6. ファイル画面はLane B統合後に最終確認

## 7.4 Accessibility対応

確認項目:

- 選択肢をキーボードで操作できる
- focusが視認できる
- 正解/不正解を色だけで表現しない
- 正誤結果が必要に応じてscreen readerへ通知される
- icon-only buttonにaccessible nameがある
- Dialog開閉時のfocus挙動が不自然でない
- Form controlにlabel/nameがある
- heading構造が主要画面で破綻していない

`aria-*` を大量に付けること自体を目的にしない。

ネイティブHTML / Radixの既存semanticsで十分な箇所は変更しない。

## 7.5 Mobile regression

PlaywrightはChromiumを維持する。

multi-browser化はしない。

mobile viewport smokeとして最低限:

- files
- quizzes
- create
- play
- play/session
- results
- import/export dialog

について、主要操作がviewport外へ破綻していないことを確認する。

必要ならPlaywright projectを増やすのではなく、対象spec内でviewportを設定する方式も許容する。

CI時間が大きく増えない設計を優先する。

## 7.6 主な所有ファイル

```text
src/app/play/**
src/app/results/**
src/components/*dialog*.tsx
tests/e2e/*accessibility*
tests/e2e/*mobile*
```

## 7.7 Lane Bとの境界

`src/app/files/page.tsx` / `src/components/file-list.tsx` はLane Bが先に所有する。

Lane Dは並列作業中にこれらを直接変更しない。

Lane Bマージ後、必要なa11y修正が残る場合だけ最新mainを取り込んで対応する。

## 7.8 触らない範囲

- 全画面デザイン刷新
- Tailwind theme全面変更
- Recharts v3
- 複数ファイル一括アップロード
- 学習分析機能追加

## 7.9 完了条件

- 主要quiz操作がkeyboardで完結できる
- 正誤が色のみで伝達されない
- 重要な状態変化がscreen reader利用時にも理解可能
- mobile smokeがCIで安定して成功する
- desktop E2Eを壊さない
- `npm run check` 成功
- full E2E成功

---

# 8. ファイル所有ルール

並列開発で最も重要なのは「ブランチを分けること」ではなく、**同時に同じファイルを変更しないこと**である。

基本所有は以下とする。

| ファイル/領域 | Owner |
| --- | --- |
| `docs/**`, `AGENTS.md`, `.github/**`, `tsconfig.json`, Vitest config | Lane A |
| `src/lib/quiz-export-import.ts` | Lane A |
| `src/app/files/page.tsx`, `src/components/file-list.tsx`, `src/lib/storage-usage.ts` | Lane B |
| `package.json`, `package-lock.json` | Lane C |
| `src/app/api/generate-quiz/**`, `src/app/api/extract-keywords-summary/**`, server schemas | Lane C |
| `src/app/play/**`, `src/app/results/**`, a11y/mobile E2E | Lane D |

例外が必要な場合は、実装前にそのLaneの担当を移す。

同じファイルを両方で変更してから競合解消する進め方は避ける。

---

# 9. Git worktree構成

## 9.1 方針

元のcheckoutを `main` / 統合確認専用とする。

```text
<parent>/
├─ local-learning-quiz-generator/              # main / integration only
├─ local-learning-quiz-generator-maintenance/  # Lane A
├─ local-learning-quiz-generator-storage/      # Lane B
├─ local-learning-quiz-generator-api/          # Lane C
└─ local-learning-quiz-generator-ui-quality/   # Lane D
```

元の `local-learning-quiz-generator/` では原則実装しない。

用途:

- main同期
- PRマージ後の統合確認
- full E2E
- worktree管理

## 9.2 準備

この計画書PRをmainへマージしてから、最新mainを取得する。

PowerShell例:

```powershell
git switch main
git pull --ff-only origin main
git status
```

working treeがcleanであることを確認する。

## 9.3 Worktree作成

```powershell
git worktree add ../local-learning-quiz-generator-maintenance `
  -b chore/repository-hardening origin/main

git worktree add ../local-learning-quiz-generator-storage `
  -b feat/indexeddb-storage-management origin/main

git worktree add ../local-learning-quiz-generator-api `
  -b refactor/api-request-validation origin/main

git worktree add ../local-learning-quiz-generator-ui-quality `
  -b test/ui-quality-a11y-mobile origin/main
```

確認:

```powershell
git worktree list
```

## 9.4 依存インストール

各worktreeは個別の `node_modules` を持つ。

各ディレクトリで一度:

```powershell
npm ci
```

Lane CでZodを追加するときだけ依存変更を行う。

```powershell
npm install zod
```

依存変更後はLane Cの `package.json` / `package-lock.json` を正本とする。

他Laneがlockfileを同時更新しない。

---

# 10. AIエージェント並列実行ルール

各worktreeを別VS Code window / terminalで開いてよい。

```powershell
code ../local-learning-quiz-generator-maintenance
code ../local-learning-quiz-generator-storage
code ../local-learning-quiz-generator-api
code ../local-learning-quiz-generator-ui-quality
```

各AIエージェントには最低限以下を指示する。

```text
このworktree内だけを変更すること。
他worktreeや親のmain checkoutを変更しないこと。
担当Lane外のファイル変更は原則行わないこと。
Git操作（branch/commit/push/merge/rebase/PR作成）は行わないこと。
既存のAGENTS.mdと本計画を読むこと。
担当Laneの完了条件まで実装・テストすること。
```

AIエージェントがscope外の問題を見つけた場合、その場で修正範囲を拡張せず報告する。

---

# 11. テスト並列実行方針

## 11.1 並列実行してよいもの

各worktreeで以下は同時実行してよい。

```powershell
npm run typecheck
npm run lint
npm run test:unit
npm run build
npm run check
```

CPU / memoryが不足する場合だけ同時数を減らす。

## 11.2 E2Eの注意

Playwrightの既定base URLは `http://localhost:3000` である。

複数worktreeで同時に `npm run test:e2e` を実行すると3000番portを取り合うため、原則としてE2Eは各Laneで順番に実行する。

通常の推奨:

1. 各Laneで `npm run check` は並列
2. 各Laneの対象E2Eは必要に応じて実施
3. merge前full E2Eは順番に実施
4. main統合後にfull E2Eを再実施

どうしても並列化する場合は、各worktreeでdev server portを分ける。

例 Lane B:

```powershell
$env:PORT="3001"
npm run dev
```

別terminal:

```powershell
$env:PLAYWRIGHT_BASE_URL="http://localhost:3001"
npm run test:e2e
```

ただしcustom `PLAYWRIGHT_BASE_URL` 利用時はPlaywright configの `webServer` 自動起動対象外となるため、dev serverを手動で起動する。

E2E並列化のためだけにPlaywright configを複雑化しない。

---

# 12. 推奨PR構成

## PR A

Branch:

`chore/repository-hardening`

想定タイトル:

`chore: リポジトリ設定と残バックログを整理`

Scope:

- backlog/docs同期
- Actions warning
- Vitest warning
- allowJs
- unused import
- exportType + legacy compatibility

## PR B

Branch:

`feat/indexeddb-storage-management`

想定タイトル:

`feat: IndexedDBストレージ容量管理を強化`

## PR C

Branch:

`refactor/api-request-validation`

想定タイトル:

`refactor: API入力検証をZod schemaへ統一`

## PR D

Branch:

`test/ui-quality-a11y-mobile`

想定タイトル:

`test: 主要画面のアクセシビリティとモバイル回帰を強化`

---

# 13. マージ順と追従ルール

実装開始はA/B/C/D同時でよい。

推奨マージ順は以下。

1. **PR A** — repository hardening
2. **PR C** — API validation
3. **PR B** — storage management
4. **PR D** — UI quality

理由:

- Aで正本docs・設定を先に安定させる
- Cで唯一のdependency変更を先にmainへ載せる
- BはアプリUIだが比較的独立
- Dは最終UI状態に対してa11y/mobileを確認する方がよい

各PRがmainへマージされたら、未マージLaneは最新mainを取り込む。

例:

```powershell
git fetch origin
git rebase origin/main
```

またはチーム方針でmergeを使う場合:

```powershell
git fetch origin
git merge origin/main
```

履歴を単純に保てる場合はrebaseを推奨する。

追従後は最低限:

```powershell
npm ci
npm run check
npm run test:e2e
```

を再確認する。

---

# 14. 最終統合ゲート

4 PR完了後、main checkoutで以下を実施する。

```powershell
git switch main
git pull --ff-only origin main
npm ci
npm run check
npm run test:e2e
```

確認内容:

- typecheck 0 error
- lint 0 error
- unit/API tests all pass
- production build success
- E2E 0 failed
- E2E 0 flaky
- hydration errorなし
- IndexedDB blocked warningなし
- retry #1なし
- new storage tests pass
- new API validation tests pass
- new mobile/a11y tests pass

可能ならVercel preview / production相当でも主要導線を目視確認する。

---

# 15. 今回含めないタスク

以下は4レーン完了後に再評価する。

## 15.1 Recharts v3

現行v2はmaintenance終了warningがあるがmajor migrationである。

別PRとする。

- migration guide確認
- chart表示差分確認
- visual regression相当確認

## 15.2 複数ファイル一括アップロード

現在最初の1ファイルのみ処理しているが、新機能なので今回のhardeningと分離する。

## 15.3 Step-based progress

固定percentから処理step表示への変更はUX改善として別PR候補。

## 15.4 クイズ一覧の複数選択操作

- 複数削除
- 一括カテゴリ変更
- 重複管理

はデータ量増加後のUX改善として再評価する。

## 15.5 学習分析拡張

弱点復習は実装済み。

残る以下は別フェーズとする。

- カテゴリ別正答率
- 苦手カテゴリランキング
- 最近間違えた問題一覧

## 15.6 Gemini Files API / Interactions API

移行自体を目的にしない。

現行方式で実際の制約が顕在化した場合に対応する。

## 15.7 PWA再実装

現在は意図的にdisabledであるため欠陥扱いしない。

## 15.8 Playwright multi-browser

今回のmobile regressionはChromiumで実施する。

Firefox/WebKit追加は別判断とする。

---

# 16. 条件付き別タスク: 公開運用の認証強化

現在の `APP_ACCESS_TOKEN` はshared secretであり、個人利用・限定共有向けである。

不特定多数向け公開を行う場合は、今回の4レーンとは別にP0/P1として以下を検討する。

- proper authentication
- server-side rate limiting
- user-owned Gemini API key

公開要件がない段階で過剰な認証基盤を作らない。

---

# 17. Worktree削除

各PRがmergeされ、branchが不要になった後に削除する。

```powershell
git worktree remove ../local-learning-quiz-generator-maintenance
git worktree remove ../local-learning-quiz-generator-storage
git worktree remove ../local-learning-quiz-generator-api
git worktree remove ../local-learning-quiz-generator-ui-quality
```

確認:

```powershell
git worktree list
```

local branchも不要なら:

```powershell
git branch -d chore/repository-hardening
git branch -d feat/indexeddb-storage-management
git branch -d refactor/api-request-validation
git branch -d test/ui-quality-a11y-mobile
```

remote branch削除はPR merge時のGitHub設定に従う。

---

# 18. 実行順まとめ

## Phase 0: 本計画をmainへ入れる

1. 本計画書をレビュー
2. 計画書PRをmerge
3. mainを最新化

## Phase 1: Worktree構築

1. A/B/C/D用branch + worktreeを作る
2. 各worktreeで `npm ci`
3. 4 AIエージェントを起動

## Phase 2: 並列実装

4レーンを同時実行。

- A: repository/CI/docs/export
- B: IndexedDB storage
- C: Zod/API validation
- D: a11y/mobile

## Phase 3: 個別レビュー・PR

各Laneで:

1. scope外変更がないか確認
2. `npm run check`
3. 必要な対象E2E
4. full E2E
5. PR作成

## Phase 4: 順次mainへ統合

A → C → B → D

各merge後、残Laneへ最新mainを取り込む。

## Phase 5: 最終統合確認

mainで:

```powershell
npm ci
npm run check
npm run test:e2e
```

全greenを確認後、次フェーズの残タスクを再評価する。

---

# 19. 成功条件

この並列フェーズは、コード量ではなく以下を満たした時点で完了とする。

- 4 PRがそれぞれ独立した責務を持つ
- 大きなcross-branch競合なしで統合できる
- 古いバックログを完了済みタスクの正本として誤読しない
- IndexedDB容量逼迫をユーザーが把握できる
- API request validationがschema化される
- 主要導線のa11y/mobile回帰が強化される
- CI warningのうち今回対象としたものが解消される
- `npm run check` がmainで成功する
- `npm run test:e2e` がmainで `0 failed / 0 flaky`
- scope外の新機能・major migrationを混在させていない

この状態になった後、Recharts v3・複数アップロード・step-based progress・一括操作・学習分析などの次フェーズへ進む。
