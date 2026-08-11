# Local Learning Quiz Generator 並列改善実行プラン

作成日: 2026-08-11
対象リポジトリ: `sella-roum/local-learning-quiz-generator`
計画書ブランチ: `docs/parallel-improvement-worktree-plan`
前提ブランチ: `main`

## 1. 目的

PR #44 までの改善が完了し、現時点では open Issue / open PR がなく、主要CI・E2Eもgreenになっている。

一方で、過去の改善バックログには完了済み・未完了・条件付き対応が混在している。今後のAIエージェント実装で以下を防ぐ必要がある。

- 完了済みタスクの再実装
- 性質の異なる残タスクを1つの巨大PRへまとめること
- 複数エージェントが同じファイルを変更すること
- `package-lock.json` やUIファイルの競合で並列化メリットを失うこと
- Playwright E2Eが `localhost:3000` を取り合うこと
- 古い計画書を現行の実行正本として誤読すること
- 各PRマージのたびに全Laneを同期し、並列化より同期コストが大きくなること

この計画では、残タスクを4つの独立Laneへ分け、`git worktree` を使ってローカルで並列実装する。

目的は「最大限同時に変更すること」ではない。**競合を抑え、レビュー可能なPR単位で、必要な品質証明だけを行いながら並列開発すること**を目的とする。

---

## 2. この計画の位置付け

### 2.1 現行の実行正本

2026-08-11から開始する本並列改善フェーズでは、このファイルを実行計画の正本とする。

```text
docs/plans/2026-08-11_parallel-improvement-worktree-plan.md
```

過去の以下ドキュメントは履歴・背景資料として参照してよいが、現在の実行順を決める正本ではない。

- `docs/plans/2026-06-25_improvement-tasks.md`
- `docs/plans/2026-06-25_priority-implementation-steps.md`
- `docs/plans/2026-06-25_review-feedback-adjustments.md`
- `docs/plans/2026-07-03_repository-improvement-backlog.md`

本計画と過去計画のタスク状態・優先順位が矛盾する場合、**本計画を優先する**。

ただし `AGENTS.md` の以下は引き続き有効である。

- security / secrets handling
- prohibited actions
- scope restrictions
- PDF / external AI API sending policy
- CORS policy
- production log suppression

### 2.2 過去計画の扱い

過去計画本文を全面的に書き換えない。

Lane Aでは必要に応じて冒頭へ「historical / superseded」であることを示すnoticeを追加し、現行計画へのリンクを付ける程度にとどめる。

完了済みタスクすべてへ大量のチェックマーク・追記を行うようなdocs diffは作らない。

---

## 3. 現在地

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

したがって、過去の改善タスクリストを上から順に実施してはならない。

---

## 4. 今回の実装対象

| Lane | テーマ | 優先度 | 主目的 |
| --- | --- | --- | --- |
| A | Repository / CI maintenance | P1-P2 | 計画・CI・設定・export互換を整理する |
| B | IndexedDB storage management | P1 | ブラウザ容量逼迫を事前に把握・解消しやすくする |
| C | API request validation | P2 | 手書きvalidationをZod schemaへ集約する |
| D | UI quality / accessibility / mobile | P2 | 主要導線のa11yとmobile回帰を強化する |

4 Laneは同時に実装開始してよい。

ただし、**mainへの統合はA → C → B → Dの順を基本とし、各Laneは自分の統合順が来るまで不用意にmain追従を繰り返さない。**

---

# 5. Lane A: Repository / CI maintenance

## 5.1 ブランチ

`chore/repository-hardening`

## 5.2 目的

リポジトリの正本情報、CI警告、TypeScript設定、Export形式の残件を小さく整理する。

アプリの主要機能追加は行わない。

## 5.3 対応内容

### A-1. 過去バックログの位置付けを明確化

対象候補:

- `docs/plans/2026-06-25_improvement-tasks.md`
- `docs/plans/2026-07-03_repository-improvement-backlog.md`

原則として過去計画本文を全面修正しない。

必要なファイルの冒頭へ以下の意味を持つnoticeを追加する。

```markdown
> [!IMPORTANT]
> この文書は過去の改善計画です。
> 現行の実行計画は `docs/plans/2026-08-11_parallel-improvement-worktree-plan.md` を参照してください。
```

完了済みタスクを再実装しないことが目的であり、過去計画の履歴を作り直すことが目的ではない。

### A-2. GitHub Actions runtime deprecation警告を解消

現行workflowで利用しているGitHub公式Actionのruntime deprecation警告を対象とする。

対象例:

- `actions/checkout`
- `actions/setup-node`

実装開始時にGitHub公式Repository / Releasesを確認し、**その時点の最新stable majorかつGitHub-hosted runnerで利用可能なmajor**へ更新する。

この計画書に将来陳腐化するAction majorを固定しない。

要件:

- CI / E2E / その他該当workflowを横断確認する
- Node runtime deprecation警告を解消する
- major更新によるbreaking changeを確認する
- cache動作の暗黙変更がある場合は既存CI意図を維持する
- unrelated workflow redesignは行わない

### A-3. Vitest config warningを解消

現行CIのESM / config loader warningを対象とする。

依存追加をせずに解消できる方法を優先する。

`package.json` 全体を `type: module` 化するような影響の広い変更は、必要性を示せない限り避ける。

実装後、warning本文が消えたことをCIまたはローカル実行ログで確認する。

### A-4. TypeScript `allowJs` を見直す

- アプリ・テスト配下に `.js` / `.jsx` が必要か確認する
- 必要なければ `allowJs: false`
- 必要なら `allowJs: true` を維持し、理由をmaintenance docsへ記録する

`strict` / `skipLibCheck` 等を緩めてはならない。

### A-5. unused import整理

明確な未使用importのみを削除する。

例:

- API routeの未使用 `NextResponse`

大規模lint rule追加や全面リファクタリングはしない。

### A-6. Export形式へ `exportType` を追加

新規quiz exportへ以下を追加する。

```json
{
  "exportType": "quizzes"
}
```

#### バージョン方針

`EXPORT_VERSION = "1.0"` は維持する。

`exportType` はversion 1.0内の後方互換な追加フィールドとして扱う。

#### Import契約

- `exportType` が存在しない
  - legacy quiz exportとして許可する
- `exportType === "quizzes"`
  - 許可する
- `exportType` が存在し、`"quizzes"` 以外
  - quiz importerでは拒否する

将来 `full-backup` 等を追加した際にquiz importerが誤読しない契約にする。

その他:

- FileItemはexport対象外のまま
- 完全バックアップへ拡張しない
- `generatedAt` 等の既存metadata互換を維持する
- legacy export round-tripを壊さない

### A-7. Required Check候補をdocsへ明記

GitHub Ruleset / Branch Protection自体を必須変更とはしない。

運用推奨として以下をRequired Check候補として記載する。

- CI
- E2E

## 5.4 主な所有ファイル

Lane Aが優先所有する。

```text
docs/plans/**
AGENTS.md の計画・優先順位記述
.github/**
tsconfig.json
vitest.config.*
src/lib/quiz-export-import.ts
quiz export/import関連tests
```

`docs/**` 全体をLane Aが独占するわけではない。

各Laneは、自分の実装に直接必要なREADME / maintenance docs更新を行ってよい。ただし、**過去バックログの状態管理・superseded noticeはLane Aが所有する。**

## 5.5 触らない範囲

- `src/app/files/page.tsx`
- `src/components/file-list.tsx`
- API validation構造変更
- Accessibility全面修正
- Recharts major upgrade

## 5.6 ローカル完了条件

- 過去計画を現行正本と誤読しにくい
- Action runtime warning対象が明確に解消される
- Vitest config warningが解消される
- `allowJs` 方針が明確
- 新規exportに `exportType: "quizzes"` が入る
- legacy exportをimportできる
- unsupported `exportType` を拒否できる
- `npm run check` 成功
- export/import関連targeted tests成功

full E2EはPR CIで実施する。Lane Aのローカル完了条件として毎回full E2Eを必須にしない。

---

# 6. Lane B: IndexedDB storage management

## 6.1 ブランチ

`feat/indexeddb-storage-management`

## 6.2 目的

PDF・画像BlobをIndexedDBへ継続保存した際、ブラウザquota到達をユーザーが事前に把握し、大容量ファイルを削除しやすくする。

## 6.3 対応内容

### B-1. Storage estimate取得

`navigator.storage.estimate()` を利用する。

取得対象:

- `usage`
- `quota`

要件:

- API未対応でも画面を壊さない
- `usage` / `quota` のどちらかが取得できない場合は割合を出さない
- `quota <= 0` は割合計算しない
- 負数、`NaN`、`Infinity` 等の不正値は割合計算へ利用しない
- 既存の保存済みファイル合計サイズ表示はfallback / 補助情報として維持する

### B-2. 使用量表示

estimateを利用できる場合:

- browser storage usage
- browser storage quota
- usage ratio

を表示する。

ブラウザestimate値と、アプリのFileItem合計サイズは異なる概念である。文言上も同一値として扱わない。

### B-3. 80%警告

有効な `usage` と `quota` があり、

```text
usage / quota >= 0.8
```

の場合だけ警告する。

警告にはユーザーが取るべき行動を含める。

例:

- サイズの大きい保存済みファイルを確認する
- 不要なファイルを削除する

### B-4. Storage情報の再取得タイミング

最低限以下で再取得する。

1. Files画面初回表示
2. ファイル保存成功後にFiles画面状態へ反映されるタイミング
3. 1件削除成功後
4. 全件削除成功後

不要なinterval pollingは行わない。

他タブの変更をリアルタイム同期する新機構は今回のscope外とする。

### B-5. ファイルサイズソート

ファイル一覧で少なくとも以下を選択可能にする。

- 現行順
- サイズ大きい順

初期表示順を勝手に変更しない。

### B-6. 大容量ファイル削除導線

既存の1件削除機能を利用し、大容量ファイルを見つけて削除しやすくする。

複雑な新規ストレージ管理画面は作らない。

### B-7. テスト

Unit / component相当で最低限:

- estimate成功
- estimate APIなし
- quotaなし
- usageなし
- 80%未満
- 80%以上
- zero quota
- 負数 / NaN / Infinity
- サイズソート
- 削除後再取得

E2Eで実ブラウザquota値へ依存してはならない。

`navigator.storage.estimate()` を `addInitScript` 等でstubし、決定論的に以下を検証する。

- 79% → warningなし
- 80% → warningあり
- API unavailable → fallback表示 / 画面正常

## 6.4 主な所有ファイル

```text
src/app/files/page.tsx
src/components/file-list.tsx
src/lib/storage-usage.ts
storage関連unit tests
storage関連E2E
```

## 6.5 触らない範囲

- Zod/API schema
- `package.json` / `package-lock.json`
- 複数ファイル一括アップロード
- step-based progress
- FileItem export

## 6.6 ローカル完了条件

- quota/usage取得可能時に容量状況を確認できる
- 80%以上でのみ警告する
- invalid estimateで誤った割合を表示しない
- estimate取得不可でも既存容量表示が使える
- 大容量ファイルを見つけやすい
- 削除後にstorage表示が更新される
- `npm run check` 成功
- storage targeted E2E成功

full E2EはPR CIで実施する。

---

# 7. Lane C: API request validation

## 7.1 ブランチ

`refactor/api-request-validation`

## 7.2 目的

API routeに散在している手書きrequest validationをZod schemaへ集約する。

レスポンス契約やGemini prompt / model仕様を変更することが目的ではない。

## 7.3 対応内容

### C-1. Zod導入

このLaneを**dependency変更の所有者**とする。

- `zod` を追加
- `package-lock.json` を更新
- 不要なdependencyは追加しない

Lane D等がa11y test libraryを勝手に追加しない。

### C-2. Schema配置

例:

```text
src/lib/server/schemas/
├─ generate-quiz.ts
├─ extract-keywords-summary.ts
└─ shared.ts        # 本当に共通化価値がある場合のみ
```

過剰なschema abstractionを作らない。

### C-3. generate-quiz request schema

最低限以下を検証する。

- `keywords`
- `options`
- `options.count`
- `options.difficulty`
- `options.category`
- `options.prompt`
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

### C-5. JSON parse失敗の契約

`request.json()` が失敗する malformed JSON はサーバー障害ではなく入力不正として扱う。

契約:

```json
{
  "error": {
    "message": "...",
    "code": "VALIDATION_ERROR",
    "status": 400
  }
}
```

HTTP statusは `400` とする。

Zod schema validation失敗と同じerror envelopeを利用する。

### C-6. 許可するfileType契約

request validationでは以下のみ許可する。

- `text/*`
- `application/pdf`
- `image/*`

それ以外のMIME typeは `400 / VALIDATION_ERROR` とする。

これは単なる内部リファクタではなく、未知MIME typeを早期拒否するbehavior tighteningであることをテスト・PR本文へ明記する。

### C-7. Payload size契約

schemaで型・基本形を検証後、既存 `validatePayloadSize()` を利用する。

payload size超過は既存契約を維持する。

- HTTP `413`
- `AI_PAYLOAD_TOO_LARGE`

`VALIDATION_ERROR` へ統合しない。

### C-8. Zod errorの外部公開

内部Zod issue全文をそのままレスポンスへ返さない。

ユーザー向けerror messageとcodeだけを返す。

production logへファイル本文等を出力しない。

### C-9. API route簡素化

routeには以下を残す。

- auth
- JSON parse
- schema validation
- payload size validation
- Gemini用contents構築
- Gemini実行
- response整形

大量の手書き `typeof` / `Array.isArray` request validationを削減する。

Gemini response validationは別責務なのでrequest schemaへ混ぜない。

### C-10. テスト

最低限:

- valid request
- malformed JSON → 400 `VALIDATION_ERROR`
- missing required field
- wrong type
- empty keywords
- invalid count
- invalid difficulty
- unsupported MIME type → 400 `VALIDATION_ERROR`
- payload limit → 413 `AI_PAYLOAD_TOO_LARGE`
- validation error envelope

## 7.4 主な所有ファイル

```text
package.json
package-lock.json
src/lib/server/schemas/**
src/app/api/generate-quiz/route.ts
src/app/api/extract-keywords-summary/route.ts
API validation tests
```

## 7.5 触らない範囲

- Gemini model変更
- prompt変更
- API response `{ data, meta }` 再設計
- IndexedDB
- UI overhaul
- Recharts

## 7.6 ローカル完了条件

- request schemaがrouteから分離される
- 手書きrequest validationが明確に減る
- malformed JSON契約が400で固定される
- unsupported MIME typeを早期拒否する
- payload size契約を維持する
- `AI_INPUT_LIMITS` と上限が二重管理されない
- Gemini prompt / response仕様に不要な差分がない
- `npm run check` 成功
- API targeted tests成功

full E2EはPR CIで実施する。

---

# 8. Lane D: UI quality / Accessibility / Mobile

## 8.1 ブランチ

`fix/ui-quality-a11y-mobile`

## 8.2 目的

主要学習導線をキーボード・スクリーンリーダー・スマホ幅で利用しやすくし、回帰をPlaywrightで検出する。

大規模デザイン刷新や全WCAG監査は行わない。

## 8.3 初期対象画面

優先順位:

1. `/play/session`
2. `/results`
3. `/play`
4. Import / Export dialog
5. `/quizzes/create`
6. `/quizzes/create-multi`
7. ファイル画面はLane B統合後に最終確認

## 8.4 Accessibility対象

今回のscope:

- keyboard操作
- visible focus
- icon-only buttonのaccessible name
- form controlのlabel/name
- 必要な状態変化のlive notification
- 正解/不正解を色だけで表現しない
- Dialog focus挙動
- 主要heading構造

今回のscope外:

- 全WCAG success criteria監査
- 全画面contrast全面改修
- デザインシステム全面変更
- axe系dependency追加

`aria-*` の大量追加自体を目的にしない。

ネイティブHTML / Radixの既存semanticsで十分な箇所は変更しない。

## 8.5 Mobile regression

PlaywrightはChromiumを維持する。

multi-browser化しない。

代表mobile viewportは `390x844` 程度を基本とする。

対象:

- files
- quizzes
- create
- create-multi
- play
- play/session
- results
- import/export dialog

各対象で最低限以下を確認する。

- document全体に意図しないhorizontal overflowがない
- primary actionがviewportから失われず操作できる
- navigationが操作できる
- dialogがviewport外へはみ出して操作不能にならない
- 長いdialog contentは必要に応じて内部scrollできる
- 主要button/inputがclick/focus可能

horizontal overflowは必要に応じて以下のような実測で確認する。

```js
document.documentElement.scrollWidth <=
  document.documentElement.clientWidth
```

対象spec内でviewportを設定してもよい。新しいPlaywright projectを増やす必要はない。

CI時間を大きく増やさない設計を優先する。

## 8.6 主な所有ファイル

```text
src/app/play/**
src/app/results/**
src/app/quizzes/create/page.tsx
src/app/quizzes/create-multi/page.tsx
関連dialog components
a11y/mobile E2E
```

作成画面は**a11y/mobile修正に限って**Lane Dが変更してよい。新機能追加はしない。

## 8.7 Lane Bとの境界

`src/app/files/page.tsx` / `src/components/file-list.tsx` はLane Bが先に所有する。

Lane Dは並列作業中にこれらを直接変更しない。

Lane Bマージ後、Lane Dの統合順が来た時点で最新mainを取り込み、Files画面に必要なa11y/mobile修正が残る場合だけ対応する。

## 8.8 Dependency方針

Lane Dでは原則、新規dependencyを追加しない。

既存Playwright / React / Radix / HTML semanticsで確認・修正する。

新規dependencyが不可欠な場合はscopeを拡張せず報告し、別判断とする。

## 8.9 ローカル完了条件

- 主要quiz操作がkeyboardで完結できる
- 正誤が色のみで伝達されない
- 重要状態変化がscreen reader利用時にも理解可能
- representative mobile viewportで意図しないhorizontal overflowがない
- dialog / primary actionがmobileで操作可能
- desktop E2Eを壊さない
- `npm run check` 成功
- a11y/mobile targeted E2E成功

full E2EはPR CIで実施する。

---

# 9. ファイル所有ルール

並列開発で最も重要なのは、branchを分けることではなく**同時に同じファイルを変更しないこと**である。

基本所有:

| ファイル/領域 | Owner |
| --- | --- |
| `docs/plans/**`, 過去backlog notice, `AGENTS.md`計画部分 | Lane A |
| `.github/**`, `tsconfig.json`, Vitest config | Lane A |
| `src/lib/quiz-export-import.ts` | Lane A |
| `src/app/files/page.tsx`, `src/components/file-list.tsx`, `src/lib/storage-usage.ts` | Lane B |
| `package.json`, `package-lock.json` | Lane C |
| generate/extract API routes, server schemas | Lane C |
| play/results/create/create-multiのa11y/mobile変更 | Lane D |
| a11y/mobile E2E | Lane D |

README / maintenance docsは、そのLaneの実装契約を説明するために必要なら各Laneが変更してよい。

ただし同じdocsファイルを複数Laneで同時変更する必要が出た場合は、実装前にownerを1 Laneへ寄せる。

同じファイルを複数Laneで変更してから競合解消する進め方は避ける。

---

# 10. Git worktree構成

## 10.1 方針

元checkoutを `main` / 統合確認専用とする。

```text
<parent>/
├─ local-learning-quiz-generator/              # main / integration only
├─ local-learning-quiz-generator-maintenance/  # Lane A
├─ local-learning-quiz-generator-storage/      # Lane B
├─ local-learning-quiz-generator-api/          # Lane C
└─ local-learning-quiz-generator-ui-quality/   # Lane D
```

元checkoutでは原則実装しない。

用途:

- main同期
- PRマージ後の統合確認
- 最終full E2E
- worktree管理

## 10.2 Preflight

本計画書PRをmainへマージした後、元checkoutで実施する。

```powershell
git switch main
git fetch origin --prune
git pull --ff-only origin main
git status
git worktree prune
git worktree list
git branch --list
```

確認事項:

- working treeがclean
- 同名worktreeが残っていない
- 同名local branchが残っていない
- `main` が `origin/main` と一致

同名branchが既にある場合、内容を確認せず `-b` で作り直さない。

## 10.3 Worktree作成

```powershell
git worktree add ../local-learning-quiz-generator-maintenance `
  -b chore/repository-hardening origin/main

git worktree add ../local-learning-quiz-generator-storage `
  -b feat/indexeddb-storage-management origin/main

git worktree add ../local-learning-quiz-generator-api `
  -b refactor/api-request-validation origin/main

git worktree add ../local-learning-quiz-generator-ui-quality `
  -b fix/ui-quality-a11y-mobile origin/main
```

確認:

```powershell
git worktree list
```

## 10.4 依存インストール

各worktreeは個別の `node_modules` を持つ。

各ディレクトリで一度:

```powershell
npm ci
```

Lane CでZodを追加するときだけdependency変更を行う。

```powershell
npm install zod
```

Lane Cの `package.json` / `package-lock.json` をdependency変更の正本とする。

他Laneはlockfileを同時更新しない。

## 10.5 `.env` / secret運用

worktreeへignoredな`.env.local`等は自動コピーされない。

方針:

- `npm run check` / mock中心E2Eだけならsecretを複製しない
- real Gemini API manual testが必要なLaneだけローカルで必要なenvを設定する
- real secretをtracked fileへコピーしない
- `.env` / `.env.local` の実値をcommitしない
- AIエージェントへsecret値を出力させない

---

# 11. AIエージェント並列実行ルール

各worktreeを別VS Code window / terminalで開いてよい。

```powershell
code ../local-learning-quiz-generator-maintenance
code ../local-learning-quiz-generator-storage
code ../local-learning-quiz-generator-api
code ../local-learning-quiz-generator-ui-quality
```

各AIエージェントへ最低限以下を指示する。

```text
このworktree内だけを変更すること。
他worktreeやmain checkoutを変更しないこと。
担当Lane外の変更は原則行わないこと。
Git操作（branch/commit/push/merge/rebase/PR作成）は行わないこと。
AGENTS.mdと本計画を読むこと。
2026-08-11並列改善フェーズでは本計画のタスク状態・優先順位を過去計画より優先すること。
既存AGENTS.mdのsecurity/prohibited actionsは引き続き遵守すること。
担当Laneのローカル完了条件まで実装・テストすること。
scope外の問題は修正せず報告すること。
```

---

# 12. ローカル検証の並列実行方針

## 12.1 軽量検証

以下は複数Laneで並列実行してよい。

```powershell
npm run typecheck
npm run lint
npm run test:unit
```

## 12.2 Heavy validation

`npm run build` / `npm run check` はCPU・memory・disk I/O負荷が高い。

推奨:

- AI実装: 最大4並列
- typecheck/lint/unit: 最大4並列
- build/check: **最大2並列を目安**
- Playwright E2E: **原則1 Laneずつ**

PC性能に余裕がない場合はさらに同時数を減らす。

並列数を増やすこと自体を目的にしない。

## 12.3 E2Eのポート競合

Playwrightの既定base URLは `http://localhost:3000` である。

複数worktreeで同時にfull E2Eを実行すると3000番portを取り合うため、原則として順番に実行する。

E2E並列化のためだけにPlaywright configを複雑化しない。

どうしても並列化する場合のみ、Laneごとにportを分け、custom `PLAYWRIGHT_BASE_URL` と手動dev serverを利用する。

---

# 13. ローカルとCIの品質責務

同じfull E2Eを何度も繰り返して並列化メリットを失わない。

## 13.1 各Laneのローカル完了時

必須:

```powershell
npm run check
```

加えて、そのLaneに直接関係するtargeted test / targeted E2Eを実施する。

例:

- A: export/import tests
- B: storage tests / storage E2E
- C: API validation tests
- D: a11y/mobile E2E

## 13.2 PR CI

PR作成後、GitHub Actionsで以下を証明する。

- CI
- full E2E
- flaky 0

ローカルで全Laneが毎回full E2Eを実行することを必須にしない。

## 13.3 最終main

4 PR統合後のみ、main checkoutでfull validationを再実施する。

```powershell
npm ci
npm run check
npm run test:e2e
```

---

# 14. 推奨PR構成

## PR A

Branch:

`chore/repository-hardening`

想定タイトル:

`chore: リポジトリ設定と残バックログを整理`

Scope:

- backlog位置付け
- Actions runtime warning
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

`fix/ui-quality-a11y-mobile`

想定タイトル:

`fix: 主要画面のアクセシビリティとモバイル表示を改善`

---

# 15. マージ順とmain追従ルール

## 15.1 実装開始

A / B / C / Dは同時開始してよい。

## 15.2 推奨マージ順

1. **PR A** — repository hardening
2. **PR C** — API validation
3. **PR B** — storage management
4. **PR D** — UI quality

理由:

- Aで正本docs・設定を先に安定させる
- Cで唯一のdependency変更を先にmainへ載せる
- BはアプリUIだが比較的独立
- Dは最終UI状態に対してa11y/mobileを確認する方がよい

## 15.3 不要な逐次rebaseをしない

先行PRがmergeされたからといって、**実装途中の全Laneを即座にrebaseしない。**

各Laneは以下のタイミングで最新mainを取り込む。

1. 自Laneの実装が完了
2. ユーザーが変更をcommit済み
3. 自Laneのレビュー・統合順が来た
4. その時点で `origin/main` へ1回rebaseする

例:

```powershell
git fetch origin --prune
git rebase origin/main
```

rebase後:

```powershell
npm ci
npm run check
```

さらに自Laneのtargeted testを再実施する。

full E2EはPR CIへ委譲する。

### 例

```text
A/B/C/D 同時実装
   ↓
A 完了・commit → PR → CI → merge
   ↓
C 完了・commit → 最新mainへrebase → check/API tests → PR → CI → merge
   ↓
B 完了・commit → 最新mainへrebase → check/storage tests → PR → CI → merge
   ↓
D 完了・commit → 最新mainへrebase → check/a11y-mobile tests → PR → CI → merge
```

これにより「AがmergeされたのでB/C/D全部を即rebase」のような同期作業を避ける。

---

# 16. 最終統合ゲート

4 PR完了後、main checkoutで実施する。

```powershell
git switch main
git fetch origin --prune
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
- storage tests pass
- API validation tests pass
- mobile/a11y tests pass

可能ならVercel preview / production相当でも主要導線を目視確認する。

---

# 17. 今回含めないタスク

## 17.1 Recharts major migration

major migrationのため別PRとする。

- 公式migration情報確認
- chart表示差分確認
- visual regression相当確認

## 17.2 複数ファイル一括アップロード

新機能なので今回のhardeningと分離する。

## 17.3 Step-based progress

固定percentから処理step表示への変更はUX改善として別PR候補。

## 17.4 クイズ一覧の複数選択操作

- 複数削除
- 一括カテゴリ変更
- 重複管理

は別フェーズで再評価する。

## 17.5 学習分析拡張

弱点復習は実装済み。

残候補:

- カテゴリ別正答率
- 苦手カテゴリランキング
- 最近間違えた問題一覧

## 17.6 Gemini Files API / Interactions API

移行自体を目的にしない。

現行方式で実際の制約が顕在化した場合に対応する。

## 17.7 PWA再実装

現在は意図的にdisabledであるため欠陥扱いしない。

## 17.8 Playwright multi-browser

今回のmobile regressionはChromiumで実施する。

Firefox/WebKit追加は別判断とする。

---

# 18. 条件付き別タスク: 公開運用の認証強化

現在の `APP_ACCESS_TOKEN` はshared secretであり、個人利用・限定共有向けである。

不特定多数向け公開を行う場合は、今回の4 Laneとは別にP0/P1として以下を検討する。

- proper authentication
- server-side rate limiting
- user-owned Gemini API key

公開要件がない段階で過剰な認証基盤を作らない。

---

# 19. Worktree削除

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
git branch -d fix/ui-quality-a11y-mobile
```

remote branch削除はPR merge時のGitHub設定に従う。

---

# 20. 実行順まとめ

## Phase 0: 本計画をmainへ入れる

1. 本計画書と `AGENTS.md` の優先順位記述をレビュー
2. 計画書PRをmerge
3. mainを最新化

## Phase 1: Worktree構築

1. preflight
2. A/B/C/D用branch + worktree作成
3. 各worktreeで `npm ci`
4. 4 AIエージェント起動

## Phase 2: 並列実装

- A: repository/CI/docs/export
- B: IndexedDB storage
- C: Zod/API validation
- D: a11y/mobile

各Laneは自分のscopeとfile ownershipを守る。

## Phase 3: Lane単位のローカル完了

各Lane:

1. scope外変更がないか確認
2. `npm run check`
3. targeted tests / targeted E2E
4. ユーザーがcommit

## Phase 4: 順次mainへ統合

A → C → B → D

各Laneは**自分の統合順が来た時だけ**最新mainへrebaseする。

PR CIでfull E2Eを確認する。

## Phase 5: 最終統合確認

mainで:

```powershell
npm ci
npm run check
npm run test:e2e
```

全greenを確認後、次フェーズの残タスクを再評価する。

---

# 21. 成功条件

この並列フェーズはコード量ではなく、以下を満たした時点で完了とする。

- 4 PRが独立した責務を持つ
- 大きなcross-branch競合なしで統合できる
- 過去バックログを現行正本として誤読しない
- 各Laneのmain追従は必要最小限である
- ローカルとCIで同じfull E2Eを過剰に重複実行しない
- IndexedDB容量逼迫をユーザーが把握できる
- storage情報が削除等の主要操作後に更新される
- API request validationがschema化される
- malformed JSON / unsupported MIME契約が明確
- Export 1.0のlegacy互換を維持しつつ `exportType` を扱える
- 主要導線のa11y/mobile回帰が強化される
- mobile viewportで意図しないhorizontal overflowを検出できる
- CI warningのうち今回対象としたものが解消される
- `npm run check` がmainで成功する
- `npm run test:e2e` がmainで `0 failed / 0 flaky`
- scope外の新機能・major migrationを混在させていない

この状態になった後、Recharts major migration・複数アップロード・step-based progress・一括操作・学習分析などの次フェーズへ進む。
