# Local Learning Quiz Generator 並列改善実行プラン

作成日: 2026-08-11
対象リポジトリ: `sella-roum/local-learning-quiz-generator`
計画書ブランチ: `docs/parallel-improvement-worktree-plan`
前提ブランチ: `main`

## 1. 目的

PR #44 までの改善で主要CI・E2Eはgreenとなっている。一方、過去の改善計画には完了済み・未完了・条件付き対応が混在している。

このフェーズでは、残存する品質・運用改善を4つの独立Laneへ分け、`git worktree` を使ってローカルで並列実装する。

目的は最大並列数ではなく、以下を同時に満たすこととする。

- 完了済みタスクを再実装しない
- 同じファイルを複数Laneで同時編集しない
- `package-lock.json` 等の競合を避ける
- AIエージェントのscopeを明確にする
- 不要なrebase / full E2Eの繰り返しを避ける
- PR単位で責務・検証結果をレビューできる状態を保つ

---

## 2. この計画の位置付け

2026-08-11から開始する並列改善フェーズでは、本ファイルを実行計画の正本とする。

```text
docs/plans/2026-08-11_parallel-improvement-worktree-plan.md
```

以下は履歴・背景資料であり、現在の実行順を決める正本ではない。

- `docs/plans/2026-06-25_improvement-tasks.md`
- `docs/plans/2026-06-25_priority-implementation-steps.md`
- `docs/plans/2026-06-25_review-feedback-adjustments.md`
- `docs/plans/2026-07-03_repository-improvement-backlog.md`

本計画と過去計画が矛盾する場合、本計画を優先する。

ただし `AGENTS.md` のsecurity、secrets handling、prohibited actions、scope restrictions、PDF / external AI API、CORS、production loggingのルールは引き続き必須とする。

### 2.1 この計画の自己失効条件

本計画のSection 21「成功条件」をすべて満たした時点で、このファイルは**active implementation queueではなくhistorical plan**として扱う。

以降のAIエージェントは本計画のLane A-Dを再実行してはならない。次フェーズの計画が作成された場合は、その新しい計画を優先する。

---

## 3. 現在地

以下は完了済みとして扱う。

- Gemini 3系モデル / fallback / Thinking設定整理
- AI API shared token保護
- PDF 20MB上限・外部送信説明
- URL取得のserver-side Jina Reader化とURL validation
- ファイル保存とAI解析状態の分離
- Dexie DB v3
- Quiz生成メタデータ
- API response `{ data, meta }`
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

過去タスクリストを上から順に再実装してはならない。

---

## 4. 並列Lane

| Lane | Theme | Priority | Main goal |
| --- | --- | --- | --- |
| A | Repository / CI maintenance | P1-P2 | docs・CI・設定・export互換を整理 |
| B | IndexedDB storage management | P1 | quota逼迫を把握・解消しやすくする |
| C | API request validation | P2 | request validationをZodへ集約 |
| D | UI quality / accessibility / mobile | P2 | a11yとmobile回帰を強化 |

A/B/C/Dは同時実装開始してよい。

統合依存は以下とする。

```text
A
├─ B ─┐
└─ C ─┼─> D
      ┘
```

- Aを最初にmainへ統合する
- BとCには直接依存がないため、**完成・レビュー可能になった方から統合してよい**
- DはB/C双方のmain統合後に最終調整して統合する

したがって固定順ではなく、基本は以下とする。

```text
A -> (B or C) -> (remaining B or C) -> D
```

---

# 5. Lane A: Repository / CI maintenance

## 5.1 Branch

`chore/repository-hardening`

## 5.2 対応内容

### A-1. 過去バックログの位置付けを明確化

過去計画本文を全面改修しない。

必要な計画ファイルの冒頭へ、historical / supersededであることと本計画への参照を追記する程度にとどめる。

大量の完了チェック追記は行わない。

### A-2. GitHub Actions runtime deprecation警告

対象例:

- `actions/checkout`
- `actions/setup-node`

実装開始時にGitHub公式Repository / Releasesを確認し、その時点のstable majorかつGitHub-hosted runnerで利用可能なmajorへ更新する。

- CI / E2E / その他該当workflowを横断確認
- breaking changeを確認
- cache等の既存意図を維持
- unrelated workflow redesignは行わない

### A-3. Vitest config warning

ESM / config loader warningを、依存追加なしの最小変更で解消する。

`package.json` 全体のmodule方式を安易に変更しない。

### A-4. TypeScript `allowJs`

- `.js` / `.jsx` の必要性を確認
- 不要なら `allowJs: false`
- 必要なら維持理由をmaintenance docsへ記録
- `strict` / `skipLibCheck` 等を緩めない

### A-5. unused import整理

**Lane A所有ファイル内の未使用importだけ**を整理する。

API routeはLane C所有のため、Lane Aでは変更しない。

API routeに存在する未使用importはLane Cのroute整理時に対応する。

### A-6. Export `exportType`

新規quiz exportへ追加する。

```json
{
  "exportType": "quizzes"
}
```

契約:

- `EXPORT_VERSION = "1.0"` 維持
- `exportType`なし: legacy quiz exportとして許可
- `exportType === "quizzes"`: 許可
- それ以外の`exportType`: quiz importerでは拒否
- FileItemはexport対象外
- full backupへ拡張しない
- `generatedAt`等のmetadata互換維持

### A-7. Required Check候補

運用推奨として以下をdocsへ記録する。

- CI
- E2E

Ruleset / Branch Protection自体の変更は本PRの必須scopeにしない。

## 5.3 Ownership

```text
docs/plans/**
過去backlogのsuperseded notice
AGENTS.md の計画・優先順位記述
.github/**
tsconfig.json
vitest.config.*
src/lib/quiz-export-import.ts
quiz export/import tests
```

README / maintenance docsは各Laneが自分の実装説明に必要な範囲で変更してよい。

## 5.4 Local completion

- 過去計画を現行正本と誤読しにくい
- Action runtime warning対象が解消
- Vitest config warning解消
- allowJs方針明確
- exportType contract実装
- legacy import互換維持
- unsupported exportType拒否
- `npm run check`
- export/import targeted tests

full E2EはPR CIへ委譲する。

---

# 6. Lane B: IndexedDB storage management

## 6.1 Branch

`feat/indexeddb-storage-management`

## 6.2 対応内容

### B-1. Storage estimate

`navigator.storage.estimate()` から `usage` / `quota` を取得する。

- API未対応でも画面を壊さない
- usage/quotaの片方がない場合はratioを出さない
- `quota <= 0` はratio計算しない
- 負数 / NaN / Infinityはinvalidとして扱う
- 保存済みFileItem合計サイズ表示はfallback / 補助情報として維持

### B-2. 表示

estimateが有効な場合:

- browser storage usage
- browser storage quota
- usage ratio

を表示する。

ブラウザ全体のestimateとアプリ保存ファイル合計は別概念として表示する。

### B-3. 80% warning

有効なusage/quotaがあり、`usage / quota >= 0.8` の場合のみ警告する。

警告には「大きい保存済みファイルを確認」「不要ファイルを削除」等の次アクションを含める。

### B-4. 再取得タイミング

最低限:

1. Files画面初回表示
2. ファイル保存成功後にFiles画面へ反映されるタイミング
3. 1件削除成功後
4. 全件削除成功後

interval pollingや他タブ同期はscope外。

### B-5. サイズソート

- 現行順
- サイズ大きい順

を選択可能にする。初期順は変更しない。

### B-6. 削除導線

既存1件削除機能を利用し、大容量ファイルを見つけて削除しやすくする。

新しい複雑なstorage管理画面は作らない。

### B-7. Tests

Unit/component相当:

- estimate成功
- APIなし
- quotaなし
- usageなし
- 80%未満
- 80%以上
- zero quota
- 負数 / NaN / Infinity
- サイズソート
- 削除後再取得

E2Eでは実ブラウザquotaへ依存しない。

`navigator.storage.estimate()` をstubし、最低限:

- 79% -> warningなし
- 80% -> warningあり
- API unavailable -> fallback / 正常表示

を決定論的に確認する。

## 6.3 Ownership

```text
src/app/files/page.tsx
src/components/file-list.tsx
src/lib/storage-usage.ts
storage related tests
```

`package.json` / `package-lock.json` は変更しない。

## 6.4 Local completion

- valid estimate表示
- 80%以上のみwarning
- invalid estimateで誤表示なし
- fallback維持
- サイズ順で大容量ファイル発見可能
- 削除後再取得
- `npm run check`
- storage targeted tests / E2E

full E2EはPR CIへ委譲する。

---

# 7. Lane C: API request validation

## 7.1 Branch

`refactor/api-request-validation`

## 7.2 Dependency ownership

Lane Cをdependency変更の所有者とする。

- `zod` を追加
- `package-lock.json` 更新
- 不要なdependency追加禁止
- 他Laneは同時にpackage filesを変更しない

## 7.3 Schema placement

例:

```text
src/lib/server/schemas/
├─ generate-quiz.ts
├─ extract-keywords-summary.ts
└─ shared.ts  # 共通化価値がある場合のみ
```

過剰な抽象化は避ける。

## 7.4 generate-quiz input contract

以下を**required**とする。

- `keywords`: 1件以上のstring配列。各要素はtrim後non-empty
- `options`: object
- `options.count`: positive integer
- `options.difficulty`: `easy | medium | hard`
- `options.category`: trim後non-empty string
- `options.prompt`: string。空文字は許可
- `fileContent`: non-empty string
- `fileType`: allowed MIME

以下は**optional**とし、存在する場合stringであることを検証する。

- `summary`
- `structure`

`summary` / `structure`省略時は既存挙動と同様に空相当として扱えること。

未知のadditional keyを今回新たにエラー化することは目的外とする。Zodの通常のobject parsingで不要keyが除去される場合は許容するが、strict object化による新たな400契約追加は行わない。

このrequired化は現行アプリクライアントが送信しているrequest contractをserver側でも明示するためのvalidation強化である。PR本文にbehavior tighteningとして記載する。

## 7.5 extract-keywords-summary contract

required:

- `fileContent`: non-empty string
- `fileType`: allowed MIME

## 7.6 Allowed MIME

許可:

- `text/*`
- `application/pdf`
- `image/*`

それ以外:

- HTTP 400
- `VALIDATION_ERROR`

## 7.7 Malformed JSON

`request.json()` のparse失敗は:

- HTTP 400
- `VALIDATION_ERROR`

とする。

Zod validation失敗と同じerror envelopeを利用する。

## 7.8 Payload size

型・基本形をschemaで検証後、既存 `validatePayloadSize()` を利用する。

サイズ超過:

- HTTP 413
- `AI_PAYLOAD_TOO_LARGE`

この契約は変更しない。

## 7.9 Error disclosure

Zod issue全文をユーザーへ返さない。

production logへfileContent等を出力しない。

## 7.10 Route cleanup

routeには以下を残す。

- auth
- JSON parse
- schema validation
- payload size validation
- Gemini contents構築
- Gemini実行
- response整形

手書きrequest validationを削減する。

**API routeのunused import整理もLane Cで実施する。**

Gemini response validationは別責務であり、request schemaへ混ぜない。

## 7.11 Tests

最低限:

- valid request
- malformed JSON -> 400 VALIDATION_ERROR
- missing required field
- wrong type
- empty keywords array
- empty keyword element
- invalid count
- invalid difficulty
- empty category
- empty prompt allowed
- omitted summary/structure allowed
- unsupported MIME -> 400 VALIDATION_ERROR
- payload limit -> 413 AI_PAYLOAD_TOO_LARGE
- validation error envelope

## 7.12 Ownership

```text
package.json
package-lock.json
src/lib/server/schemas/**
src/app/api/generate-quiz/route.ts
src/app/api/extract-keywords-summary/route.ts
API validation tests
```

## 7.13 Local completion

- schema分離
- request contract明確化
- malformed JSON 400
- MIME早期拒否
- payload size契約維持
- `AI_INPUT_LIMITS`二重管理なし
- prompt/model/response contractに不要な変更なし
- unused import整理
- `npm run check`
- API targeted tests

full E2EはPR CIへ委譲する。

---

# 8. Lane D: UI quality / Accessibility / Mobile

## 8.1 Branch

`fix/ui-quality-a11y-mobile`

## 8.2 Scope

対象優先順:

1. `/play/session`
2. `/results`
3. `/play`
4. Import / Export dialog
5. `/quizzes/create`
6. `/quizzes/create-multi`
7. Files画面はLane B統合後に最終確認

### Accessibility

対象:

- keyboard操作
- visible focus
- icon-only buttonのaccessible name
- form label/name
- 必要な状態変化のlive notification
- 正解/不正解のcolor-only回避
- Dialog focus
- 主要heading構造

scope外:

- 全WCAG監査
- 全画面contrast全面改修
- design system全面変更
- axe等の新規dependency追加

ネイティブHTML / Radixの既存semanticsを優先する。

### Mobile regression

Chromiumを維持し、代表viewportは `390x844` 程度とする。

対象:

- files
- quizzes
- create
- create-multi
- play
- play/session
- results
- import/export dialog

最低限:

- 意図しないhorizontal overflowなし
- primary actionが操作可能
- navigation操作可能
- dialogがviewport外へ操作不能にはみ出さない
- 長いdialogは必要に応じて内部scroll可能
- 主要button/inputがclick/focus可能

必要に応じて以下の実測を利用する。

```js
document.documentElement.scrollWidth <=
  document.documentElement.clientWidth
```

Playwright project追加は必須ではない。対象spec内viewport設定でよい。

## 8.3 Ownership

```text
src/app/play/**
src/app/results/**
src/app/quizzes/create/page.tsx
src/app/quizzes/create-multi/page.tsx
related dialog components
a11y/mobile E2E
```

作成画面はa11y/mobile修正に限定する。

Files画面はLane B統合前に変更しない。Lane Dの統合順で最新mainを取り込んだ後、必要なa11y/mobile修正だけを行う。

新規dependencyは原則追加しない。

## 8.4 Local completion

- 主要quiz操作がkeyboardで完結
- color-only状態伝達なし
- 重要状態変化をscreen readerで理解可能
- mobile horizontal overflowなし
- dialog / primary action操作可能
- desktop回帰なし
- `npm run check`
- a11y/mobile targeted E2E

full E2EはPR CIへ委譲する。

---

# 9. ファイル所有ルール

| Area | Owner |
| --- | --- |
| `docs/plans/**`, backlog notice, `AGENTS.md`計画記述 | A |
| `.github/**`, `tsconfig.json`, Vitest config | A |
| `src/lib/quiz-export-import.ts` | A |
| files page/list/storage helper | B |
| `package.json`, `package-lock.json` | C |
| generate/extract API routes, server schemas | C |
| play/results/create/create-multi a11y/mobile | D |
| a11y/mobile E2E | D |

同じファイルを複数Laneが同時変更しない。

scope外問題を発見した場合は、その場でownerを越えて修正せず報告する。

README / maintenance docsは必要なLaneが変更してよいが、同じdocsファイルを複数Laneで触る必要が出た場合は先にownerを1 Laneへ寄せる。

---

# 10. Git worktree構成

```text
<parent>/
├─ local-learning-quiz-generator/              # main / integration only
├─ local-learning-quiz-generator-maintenance/  # A
├─ local-learning-quiz-generator-storage/      # B
├─ local-learning-quiz-generator-api/          # C
└─ local-learning-quiz-generator-ui-quality/   # D
```

元checkoutはmain同期・統合確認・最終validation専用とする。

## 10.1 Preflight

計画PRをmainへmerge後、元checkoutで実施する。

```powershell
git switch main
git fetch origin --prune
git pull --ff-only origin main
git status
git worktree prune
git worktree list
git branch --list
```

local branchに加えてremote branchも確認する。

```powershell
git branch -r --list "origin/chore/repository-hardening"
git branch -r --list "origin/feat/indexeddb-storage-management"
git branch -r --list "origin/refactor/api-request-validation"
git branch -r --list "origin/fix/ui-quality-a11y-mobile"
```

確認:

- working tree clean
- main == origin/main
- 同名worktreeなし
- 同名local branchなし
- 同名remote branchなし、または再利用すべき既存作業でないことを確認済み

既存branchがある場合、内容確認なしに`-b`で作り直さない。

## 10.2 Worktree作成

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

```powershell
git worktree list
```

各worktreeで:

```powershell
npm ci
```

Lane Cだけdependency変更時に:

```powershell
npm install zod
```

## 10.3 `.env` / secrets

- mock中心check/E2Eだけならsecretを複製しない
- real Gemini manual testが必要なLaneだけローカルenvを設定
- real secretをtracked fileへ入れない
- `.env*`実値をcommitしない
- AIエージェントへsecretを出力させない

---

# 11. AIエージェント実行ルール

各worktreeを別window / terminalで開いてよい。

```powershell
code ../local-learning-quiz-generator-maintenance
code ../local-learning-quiz-generator-storage
code ../local-learning-quiz-generator-api
code ../local-learning-quiz-generator-ui-quality
```

最低限の指示:

```text
このworktree内だけを変更すること。
他worktreeやmain checkoutを変更しないこと。
担当Lane外の変更は原則行わないこと。
Git操作（branch/commit/push/merge/rebase/PR作成）は行わないこと。
AGENTS.mdと本計画を読むこと。
本計画のtask status / priorityを過去計画より優先すること。
security / secrets / prohibited actionsはAGENTS.mdを遵守すること。
担当Laneのlocal completion条件まで実装・検証すること。
scope外問題は修正せず報告すること。
```

---

# 12. ローカル検証の並列数

推奨:

- AI実装: 最大4並列
- typecheck / lint / unit: 最大4並列
- build / `npm run check`: 最大2並列を目安
- Playwright E2E: 原則1 Laneずつ

PC性能に応じて減らす。

Playwrightの既定base URLは`http://localhost:3000`のため、E2Eを複数worktreeで同時実行しない。

E2E並列化のためだけにconfigを複雑化しない。

---

# 13. 品質責務

## 13.1 各Lane local completion

必須:

```powershell
npm run check
```

加えてLane-specific targeted tests / E2Eを実施する。

- A: export/import tests
- B: storage tests / storage E2E
- C: API validation tests
- D: a11y/mobile E2E

## 13.2 PR CI

各PRでGitHub Actionsの:

- CI
- E2E
- flaky 0

を確認する。

E2E workflowはCI環境で `CI=true` となり、flaky testをfailureとして扱う設定を利用する。

## 13.3 最終main

4 PR統合後、main checkoutで:

```powershell
git switch main
git fetch origin --prune
git pull --ff-only origin main
npm ci
npm run check
npm run test:e2e
```

を実施する。

ただし通常ローカルE2EはCIと同一のflaky判定契約ではないため、**最終的な `0 failed / 0 flaky` はGitHub Actions E2E workflowを `workflow_dispatch` でmainに対して実行して証明する。**

main pushで自動実行されるCIもgreenであることを確認する。

---

# 14. PR構成

### PR A

- Branch: `chore/repository-hardening`
- Title: `chore: リポジトリ設定と残バックログを整理`

### PR B

- Branch: `feat/indexeddb-storage-management`
- Title: `feat: IndexedDBストレージ容量管理を強化`

### PR C

- Branch: `refactor/api-request-validation`
- Title: `refactor: API入力検証をZod schemaへ統一`

### PR D

- Branch: `fix/ui-quality-a11y-mobile`
- Title: `fix: 主要画面のアクセシビリティとモバイル表示を改善`

---

# 15. main追従と統合

## 15.1 不要な逐次rebaseをしない

先行PRがmergeされても、実装途中の全Laneを即rebaseしない。

各Laneは:

1. 自Lane実装完了
2. ユーザーがcommit済み
3. 自Laneのレビュー・統合順が来る
4. その時だけ最新mainへrebase

とする。

```powershell
git fetch origin --prune
git rebase origin/main
npm ci
npm run check
```

その後Lane-specific targeted testsを再実行する。

full E2EはPR CIへ委譲する。

## 15.2 統合順

1. A
2. BまたはCのうち完成・レビュー可能な方
3. 残ったB/C
4. D

DはB/C双方がmainへ入った後に最新mainを取り込み、Files画面を含む最終a11y/mobile確認を行う。

---

# 16. 最終統合ゲート

4 PR統合後:

- mainの`npm run check`成功
- local full E2E成功
- main push CI成功
- E2E workflowをmainへmanual dispatchして成功
- CI環境でE2E `0 failed / 0 flaky`
- hydration errorなし
- IndexedDB blocked warningなし
- retryによるflaky判定なし
- storage tests成功
- API validation tests成功
- mobile/a11y tests成功

可能ならVercel preview / production相当でも主要導線を目視確認する。

---

# 17. 今回含めないタスク

以下は4 Lane完了後に再評価する。

- Recharts major migration
- 複数ファイル一括アップロード
- step-based progress
- クイズ一覧の複数選択 / 一括操作
- 学習分析拡張
- Gemini Files API / Interactions API移行
- PWA再実装
- Playwright Firefox / WebKit追加

major migration、新機能、将来拡張をhardening PRへ混在させない。

---

# 18. 条件付き別タスク: 公開運用の認証強化

`APP_ACCESS_TOKEN` はshared secretであり、個人利用・限定共有向けである。

不特定多数向け公開を行う場合は、本4 Laneとは別にP0/P1として:

- proper authentication
- server-side rate limiting
- user-owned Gemini API key

等を検討する。

公開要件がない段階で過剰な認証基盤を作らない。

---

# 19. Worktree cleanup

各PR merge後、不要になったworktreeを削除する。

```powershell
git worktree remove ../local-learning-quiz-generator-maintenance
git worktree remove ../local-learning-quiz-generator-storage
git worktree remove ../local-learning-quiz-generator-api
git worktree remove ../local-learning-quiz-generator-ui-quality
```

local branchも不要なら:

```powershell
git branch -d chore/repository-hardening
git branch -d feat/indexeddb-storage-management
git branch -d refactor/api-request-validation
git branch -d fix/ui-quality-a11y-mobile
```

---

# 20. 実行順まとめ

## Phase 0: 計画をmainへ統合

1. 本計画と`AGENTS.md`をレビュー
2. 計画PR merge
3. main更新

## Phase 1: Worktree構築

1. local / remote branch preflight
2. 4 worktree作成
3. 各worktree `npm ci`
4. 4 AIエージェント起動

## Phase 2: 並列実装

- A: repository / CI / docs / export
- B: IndexedDB storage
- C: Zod / API validation
- D: a11y / mobile

## Phase 3: Lane local completion

1. scope確認
2. `npm run check`
3. targeted tests
4. ユーザーがcommit

## Phase 4: main統合

```text
A -> (B or C) -> (remaining B or C) -> D
```

各Laneは自分の統合直前だけmainへrebaseする。

## Phase 5: final validation

1. main local `npm run check`
2. main local `npm run test:e2e`
3. main push CI green確認
4. E2E workflowをmainへ`workflow_dispatch`
5. CI環境で`0 failed / 0 flaky`確認

---

# 21. 成功条件

以下をすべて満たした時点で本並列改善フェーズは完了する。

- 4 PRが独立した責務を持つ
- cross-branchの不要な競合なし
- 過去バックログを現行queueとして誤読しない
- Lane A/CがAPI routeを同時編集しない
- main追従は各Lane統合直前の必要最小限
- IndexedDB容量逼迫を把握できる
- storage表示が削除等の主要操作後に更新される
- API request contractがZodで明確化される
- malformed JSON / unsupported MIME契約が明確
- current client contractのrequired / optional条件が明確
- Export 1.0 legacy互換を維持しつつ`exportType`を扱える
- 主要導線のa11y/mobile回帰が強化される
- mobile horizontal overflowを検出できる
- 対象CI warningが解消される
- main `npm run check`成功
- main local E2E成功
- main CI成功
- mainに対するE2E workflow dispatch成功
- CI環境でE2E `0 failed / 0 flaky`
- scope外の新機能・major migrationを混在させていない

この条件を満たした後、本計画はhistorical planとして扱い、Lane A-Dを再実行しない。
