# Local Learning Quiz Generator 改善点バックログ

作成日: 2026-07-03
対象リポジトリ: `sella-roum/local-learning-quiz-generator`
作成ブランチ: `docs/repository-improvement-backlog-20260703`

## 目的

このドキュメントは、現状の `local-learning-quiz-generator` に残っている改善点を、後続のAIエージェント実装に渡せる粒度で整理するためのバックログです。

対象は、単なる機能追加ではなく、以下を含みます。

- セキュリティ / APIコスト保護
- Geminiモデル更新 / Thinking対応
- 入力上限 / PDF処理方針
- IndexedDBデータ品質
- URL取得方式
- テスト / CI / 運用性
- UX / 学習体験
- ドキュメント整合性

このドキュメントは、即時実装指示ではありません。各タスクは必要に応じて個別PRへ分割してください。

---

## レビュー反映方針

初版レビューを踏まえ、以下を修正方針として明確化します。

1. **AI API公開運用リスク対策はGemini更新より後回しにしない。**
   - 公開デプロイの可能性がある限り、Geminiモデル更新とAPI保護は同じ基盤PRで扱う。
   - モデルを新しくしても、API routeが無防備なままではGemini APIコストリスクが残る。

2. **`APP_ACCESS_TOKEN` は課金保護の完全対策ではない。**
   - フロントからAPIを呼ぶ構造では、フロント埋め込みトークンはDevTools等で確認できる。
   - 個人利用・限定共有では簡易防御として有効だが、公開アプリの課金保護としては不十分。
   - 公開運用する場合は、認証、サーバー側レート制限、ユーザーごとのAPIキー方式などを別途検討する。

3. **Thinking設定はdocsだけ先行してenvを増やさない。**
   - 実装で読み込まないenvをREADMEや `.env.example` に追加しない。
   - `generateContent` 継続時はSDKで実際に使える設定のみ実装する。
   - Interactions APIへ移行する場合に、`thinking_level` を正式な設定として導入する。

4. **DB v3は設計止まりにしない。**
   - `analysisStatus` や `generationModel` を入れる場合は、Dexie version 3の実装、既存v2互換、UI側の未設定値ハンドリングまでセットで対応する。

5. **AI解析とファイル保存の分離はUXではなくデータ品質・障害耐性の問題として扱う。**
   - P3ではなくP1へ移動し、解析状態追加と同じPRで扱う。

---

## 現時点の前提・決定事項

### 1. PDF上限は20MBへ統一する

以前の補正案では、Base64化後のリクエストサイズ余白を考慮してPDF上限を14MBにする案がありました。

ただし、現時点では以下の方針に統一します。

- PDFファイルのアプリ上限は **20MB pre-base64** とする。
- README、UI、テスト、`src/lib/limits.ts`、AGENTS.md、関連docsの表記を20MBに揃える。
- 20MB PDFをBase64 inlineDataとして送信すると、実際のpayloadは20MBを超える可能性がある。
- そのため、Gemini API側で413/上限超過/通信失敗が増える場合は、別タスクとしてGemini Files APIの利用を検討する。
- 20MBは「常にGemini inlineDataで成功する保証」ではなく、「アプリとして受け付ける上限」として扱う。

### 2. Geminiは3系/Thinking前提で見直す

Google AI for Developers のModelsページでは、Stableモデルとして `gemini-3.5-flash` と `gemini-3.1-flash-lite` が掲載されている。

また、Gemini 3 / 2.5 系モデルはThinking processを使う前提で扱われている。Interactions APIでは `thinking_level` による制御が案内されている。

このため、現在の `gemini-2.0-flash` や `gemini-2.5-flash-preview-04-17` 前提の設定は古い。

### 3. すぐにInteractions APIへ全面移行するかは別判断

Gemini公式ドキュメントではInteractions APIが一般提供され、最新機能・モデルへのアクセスに推奨されている。

ただし、このリポジトリは現在 `@google/genai` の `ai.models.generateContent()` を使っているため、即時移行は影響範囲が大きい。

まずは以下の順で進める。

1. 現行 `generateContent` 実装のまま、モデル名・Thinking対応判定・設定値を最新化する。
2. Interactions API移行可否を別タスクで調査する。
3. 移行する場合は、APIレスポンス形式、thought signatures、streaming、保存メタデータへの影響を整理してから実装する。

### 4. 公開運用前提を曖昧にしない

このアプリはローカルファーストだが、Vercel等へ公開デプロイされる可能性がある。

そのため、以後のタスクでは以下を区別する。

- ローカル利用
- 個人利用 / 限定共有
- 不特定多数に近い公開利用

公開利用を許容する場合、簡易トークンだけでは不十分であり、認証・レート制限・ユーザー持ちAPIキー方式のいずれかが必要になる。

---

## 優先度定義

| 優先度 | 意味 |
| --- | --- |
| P0 | 放置するとAPIコスト濫用、データ破損、公開運用事故、主要機能停止につながるもの |
| P1 | 実用運用・継続開発にほぼ必須のもの |
| P2 | 保守性、テスト容易性、運用品質を上げるもの |
| P3 | UX、学習体験、拡張性を高めるもの |

---

# P0: 最優先対応

## TASK-101: Geminiモデル設定を3系へ更新する

### 背景

現在、README / `.env.example` / 実装デフォルトのGeminiモデル設定に不整合がある。

- `.env.example` は `gemini-2.0-flash` を案内している。
- `src/lib/server/gemini-config.ts` は `gemini-2.5-flash-preview-04-17` をデフォルトにしている。
- 現在のGemini APIモデル一覧ではGemini 3系がCurrentとして扱われている。

この状態では、環境変数未設定時・READMEどおり設定した時・本番環境で異なる挙動になりやすい。

### 対応内容

- `src/lib/server/gemini-config.ts` のデフォルトを更新する。
  - Primary: `gemini-3.5-flash`
  - Fallback: `gemini-3.1-flash-lite`
- `.env.example` を同じ値へ更新する。
- READMEのEnvironment Variables表を更新する。
- `docs/maintenance.md`、`AGENTS.md`、必要に応じて設計docsも更新する。
- 古いモデル名の残存を検索して削除または注釈付きで退避する。

### fallbackモデルの扱い

`gemini-3.1-flash-lite` は、Primary失敗時の代替として扱う。

- fallback使用時は、品質・出力傾向がPrimaryと変わる可能性がある。
- fallbackで成功した場合、APIレスポンスmetaに `fallbackUsed: true` と実際の `modelId` を含める。
- 保存されるQuiz metadataにも実際に使用した `modelId` を保存できるようにする。
- 最小対応として、PR 1ではAPIレスポンスに `modelId` / `fallbackUsed` を返せる形まで入れる。

### 完了条件

- `gemini-2.0-flash` がデフォルト設定として残っていない。
- `gemini-2.5-flash-preview-04-17` がデフォルト設定として残っていない。
- README / `.env.example` / 実装デフォルトが一致している。
- APIレスポンスで実際に使った `modelId` が確認できる。
- fallback使用時に `fallbackUsed: true` が返る。
- `npm run check` が成功する。

---

## TASK-102: Thinking設定をGemini 3系前提へ更新する

### 背景

現在の `supportsThinking()` は `gemini-2.5` または `thinking` を含むモデル名をThinking対応として扱っている。

Gemini 3系をPrimaryにする場合、この判定では `gemini-3.5-flash` をThinking対応として扱えない可能性がある。

また、現行実装は `thinkingBudget` を使っているが、Interactions API側の最新ドキュメントでは `thinking_level` が案内されている。

### 対応内容

- `supportsThinking()` をGemini 3系対応にする。
- 現行 `generateContent` APIで使えるThinking設定を確認し、`thinkingBudget` 継続可否を判断する。
- `GEMINI_ENABLE_THINKING` のデフォルトを見直す。
- 実装で使わない `GEMINI_THINKING_LEVEL` は `.env.example` / README に追加しない。
- Interactions APIへ移行する場合のみ、`thinking_level` を正式設定として導入する。

### 推奨方針

短期対応では、以下を採用する。

- `GEMINI_ENABLE_THINKING=true`
- `supportsThinking()` は `gemini-3` / `gemini-2.5` / `thinking` を許可
- `GEMINI_THINKING_BUDGET` は現行SDKで実行確認できる場合のみ維持する
- `GEMINI_THINKING_LEVEL` はdocsだけ先行して追加しない

### 完了条件

- Gemini 3系モデルでもThinking設定が有効化できる。
- 古い2.5専用判定が残っていない。
- READMEに、現在実装で使われるThinking envだけが記載されている。
- Thinking tokenによりコストが増える可能性がdocsに明記されている。
- SDK未対応のenvをdocsだけに追加していない。

---

## TASK-103: AI APIルートの公開運用リスクを制御する

### 背景

このアプリはローカルファーストだが、Gemini APIキーはサーバー側環境変数として保持される。

公開デプロイした場合、第三者が `/api/generate-quiz` や `/api/extract-keywords-summary` を直接叩き、Gemini APIコストを発生させる可能性がある。

CORSヘッダーはブラウザ制御の補助であり、APIコスト保護としては不十分。

### 重要な制約

`APP_ACCESS_TOKEN` のようなフロントから送る固定トークンは、公開アプリでは完全な保護策にならない。

理由:

- ブラウザに渡した値はDevTools等で確認できる。
- 静的な共有トークンは漏えい後に使い回される。
- 不特定多数がアクセスできる公開アプリでは、トークンは課金保護ではなく簡易的な誤用防止に留まる。

### 対応方針

利用形態別に対策を分ける。

#### ローカル利用

- 追加認証なしでも許容する。
- READMEに「ローカル利用前提」と明記する。

#### 個人利用 / 限定共有

- `APP_ACCESS_TOKEN` による簡易トークンを許容する。
- API routeはトークン不一致なら401を返す。
- READMEに「簡易防御であり、公開アプリの課金保護ではない」と明記する。

#### 公開利用

以下のいずれかを必須にする。

- 認証付きアプリ化
- サーバー側レート制限
- ユーザー持ちGemini APIキー方式
- 利用者ごとの日次上限

### PR 1での短期対応

- API routeに簡易トークンチェックを入れる、または公開利用しないことをREADMEに明確化する。
- `APP_ACCESS_TOKEN` を入れる場合は、フロント埋め込みでは完全保護にならないことをdocsへ明記する。
- 401エラー時のフロント表示を整える。
- 429/RESOURCE_EXHAUSTED等のGemini APIエラー表示を整理する。

### 完了条件

- 認証なしでAI API routeを叩けない、または公開運用しないことが明確に文書化されている。
- READMEにAPIコスト保護の注意がある。
- `APP_ACCESS_TOKEN` が完全な課金保護ではないことが明記されている。
- 401/429などのユーザー向けエラー表示が整備されている。

---

## TASK-104: PDF上限を20MBへ完全統一する

### 背景

現状、READMEや過去docsに14MB方針が残っている一方、実装では20MBが設定されている。

今回の決定として、PDF上限は20MB pre-base64に統一する。

### 対応内容

- `src/lib/limits.ts` の `maxPdfBytes` は20MBのまま維持する。
- READMEのPDF上限表を20MBに更新する。
- PDF Processing Policy の説明を20MB方針に更新する。
- `AGENTS.md` に残る14MB記述を20MBへ更新する。
- `docs/plans/2026-06-25_review-feedback-adjustments.md` など、14MB方針を残す文書がある場合は「過去判断・現在は20MBへ変更」と追記するか、参照時に混乱しないよう注意書きを追加する。
- テストが20MB前提であることを確認する。

### 注意点

- 20MB PDFをBase64化するとpayloadは約26.7MB相当になる。
- Gemini inlineData側の実効上限により、20MB近いPDFでは失敗する可能性がある。
- 失敗が多い場合はGemini Files APIへ移行する。

### 完了条件

- リポジトリ内のPDF上限表記が20MBで統一されている。
- 14MBが現行仕様として残っていない。
- 20MB近辺の失敗可能性がREADMEに明記されている。

---

## TASK-105: 外部送信・保存範囲のプライバシー説明を正確化する

### 背景

このアプリはIndexedDBにローカル保存するが、AI解析・クイズ生成時にはファイル内容をアプリAPI route経由でGemini APIへ送信する。

「IndexedDBに保存される」「サーバーに保存しない」という説明だけでは、外部送信されないと誤読される可能性がある。

### 対応内容

README / `docs/security-and-privacy.md` / UIの文言を以下の趣旨へ統一する。

> ファイル本体、生成クイズ、履歴はブラウザのIndexedDBに保存されます。ただし、AI解析・クイズ生成時には、対象ファイル内容がアプリのAPI routeを経由してGoogle Gemini APIへ送信されます。アプリ側サーバーには永続保存しません。

### 完了条件

- README、security docs、UIで外部送信説明が一致している。
- 「外部送信されない」と誤読される表現が残っていない。
- PDF、画像、テキスト、URL取得本文それぞれの外部送信先が説明されている。

---

# P1: 実用化に必要な対応

## TASK-201: URL取得方式を実装とdocsで統一する

### 背景

設計docsでは `/api/fetch-url` が存在する前提になっているが、実装ではクライアントから `https://r.jina.ai/` を直接fetchしている。

この不整合は、AIエージェントによる後続実装時の混乱原因になる。

### 対応方針

以下のどちらかを選ぶ。

#### 案A: サーバーAPI化する

- `/api/fetch-url` を実装する。
- クライアントはアプリAPIだけを呼ぶ。
- サーバー側でURL scheme制限、timeout、サイズ制限、エラー整形を行う。

#### 案B: クライアント直fetchを正とする

- `docs/architecture.md` から `/api/fetch-url` を削除する。
- URL取得はクライアントからJina Readerへ直接送信する設計として明記する。

### 推奨方針

案Aを推奨する。

理由:

- URL scheme制限を実装しやすい。
- タイムアウト制御を一元化しやすい。
- 将来的なログ・監査・レート制限と整合する。
- UI側の責務が軽くなる。

### 完了条件

- docsと実装でURL取得方式が一致している。
- URL取得にtimeoutがある。
- `http:` / `https:` 以外を拒否する。
- 取得本文の最大サイズを超えた場合に明確なエラーを返す。

---

## TASK-202: AI解析失敗時の扱いを成功扱いにしない

### 背景

現在、AI解析に失敗しても `extractKeywordsAndSummary()` がエラー用キーワードを返し、ファイルが成功扱いで保存される可能性がある。

この状態では、解析失敗ファイルが通常ファイルとして混ざり、後続のクイズ生成品質を下げる。

### 対応内容

- `FileItem` に解析状態を追加する。
  - `analysisStatus?: "pending" | "success" | "failed"`
  - `analysisError?: string`
  - `analysisModel?: string`
  - `analyzedAt?: Date`
- ファイル保存とAI解析の責務を分離する。
- ファイル保存だけを先に完了できるようにする。
- 解析は自動開始または手動開始を選べるようにする。
- ファイル一覧に解析中/成功/失敗を表示する。
- 解析失敗ファイルには「再解析」ボタンを出す。
- クイズ生成画面では解析失敗ファイルを警告する。

### 推奨方針

ファイルは保存し、AI解析は別状態として管理する。

理由:

- 大きなファイルの再アップロードを避けられる。
- API一時障害から回復しやすい。
- ユーザーがファイル保存とAI解析を分けて理解できる。
- 解析失敗を成功扱いとして混入させずに済む。

### 完了条件

- AI解析失敗が成功扱いで見えなくなる。
- 解析失敗ファイルを一覧で識別できる。
- 再解析できる。
- 解析失敗ファイルからクイズ生成する場合、明確な警告が出る。
- AI API一時障害があってもファイル保存はできる。

---

## TASK-203: Quiz生成メタデータを保存する

### 背景

現在の `Quiz` には、どのGeminiモデルで生成されたか、どのdifficulty/promptで生成されたかが保存されていない。

モデル更新やプロンプト改善を行う場合、過去クイズの品質比較や原因分析が難しくなる。

### 対応内容

`Quiz` に以下の任意フィールドを追加する。

- `sourceFileName?: string`
- `generationModel?: string`
- `generationDifficulty?: "easy" | "medium" | "hard"`
- `generationPrompt?: string`
- `generatedAt?: Date`
- `generationSource?: "single-file" | "multi-file" | "import" | "manual"`
- `fallbackUsed?: boolean`

APIレスポンスにも `modelId` / `fallbackUsed` を含める。

### 完了条件

- 新規生成クイズに生成モデルが保存される。
- fallbackで生成されたクイズを後から識別できる。
- importしたクイズは `generationSource: "import"` などで区別できる。
- 既存データは壊れない。
- DB version update方針がdocsに追記されている。

---

## TASK-204: DB v3 migrationを実装し、既存IndexedDBデータの互換性を保証する

### 背景

`analysisStatus` や `generationModel` などを追加する場合、Dexie schema versionを上げる必要がある。

現状はversion 2のみで、upgrade処理がない。

### 対応内容

- `src/lib/db.ts` にversion 3を追加する。
- 既存データに破壊的変更をしない。
- 新規フィールドは任意項目として追加する。
- 既存ファイルは `analysisStatus` 未設定として扱い、UI側で「旧データ」として安全に表示できるようにする。
- 既存クイズは `generationModel` 未設定でも表示・プレイ・exportできるようにする。
- migration policyを `docs/data-model.md` に追記する。

### 完了条件

- 既存IndexedDB v2データを保持したままアプリが起動する。
- version 3追加後も既存クイズ・履歴が表示できる。
- 新規フィールド未設定でもUIが落ちない。
- export/importがv2相当データとv3相当データを扱える。
- migration失敗時に既存データを破壊しない。
- migrationに関するユニット/統合テスト方針がある。

---

## TASK-205: APIレスポンス形式を統一する

### 背景

AI API routeの成功レスポンス・エラーレスポンスに統一的なmetaがない。

今後、モデルID、fallback有無、rejectedCount、処理時間、エラー分類を扱うにはレスポンス形式を揃える必要がある。

### 対応内容

成功レスポンスを以下の形へ寄せる。

```ts
{
  data: unknown,
  meta: {
    modelId?: string;
    fallbackUsed?: boolean;
    rejectedCount?: number;
    elapsedMs?: number;
  }
}
```

エラーレスポンスを以下の形へ寄せる。

```ts
{
  error: {
    message: string;
    code: string;
    status: number;
    retryable?: boolean;
  }
}
```

### 完了条件

- `generate-quiz` と `extract-keywords-summary` のレスポンス形が統一されている。
- フロント側のエラー表示が新形式に対応している。
- `modelId` / `fallbackUsed` がフロントで利用できる。
- 既存UIが壊れない。

---

# P2: 保守性・テスト・運用品質

## TASK-301: URL validationを強化する

### 対応内容

- `http:` / `https:` のみ許可する。
- 空白・制御文字を拒否する。
- URL正規化後の値を使う。
- localhost/private IPなどを許可するか方針決定する。
- Jina Readerに渡すURLをログに出す場合は本番で抑制する。

### 完了条件

- `data:`、`file:`、`javascript:` が拒否される。
- 不正URLで外部fetchしない。

---

## TASK-302: URL取得にtimeoutとサイズ上限を入れる

### 対応内容

- AbortControllerでtimeoutを設定する。
- レスポンス本文の最大文字数を超えたら中断する。
- Content-Lengthが取得できる場合は事前に拒否する。
- ユーザー向けエラーを整備する。

### 完了条件

- 外部サービス応答遅延でUIが長時間固まらない。
- 巨大ページ取得でメモリを過剰消費しない。

---

## TASK-303: クイズ抽出のshuffleをFisher-Yatesへ統一する

### 背景

現在、クイズ開始時に `sort(() => Math.random() - 0.5)` によるランダム化が使われている。

これは偏りが出やすく、一般に推奨されない。

### 対応内容

- 共通 `shuffleArray()` を `src/lib/random.ts` などへ切り出す。
- クイズ開始時のIDシャッフルにFisher-Yatesを使う。
- session pageの選択肢shuffleも共通関数へ寄せる。
- ユニットテストを追加する。

### 完了条件

- `sort(() => Math.random() - 0.5)` が残っていない。
- shuffle処理が共通化されている。

---

## TASK-304: 回答保存処理の二重実行を防ぐ

### 背景

時間切れ処理と選択肢クリック処理が別々に結果保存を行っている。

React state反映前の競合により、まれに二重保存の余地がある。

### 対応内容

- 回答保存処理を共通関数化する。
- `useRef` で回答確定済みフラグを持つ。
- 時間切れ・クリックのどちらから呼んでも1回しか保存しない。
- 保存失敗時のリトライ方針を決める。

### 完了条件

- 1問につきresultが1件だけ保存される。
- 時間切れとクリックが同時発生しても二重保存しない。

---

## TASK-305: E2Eテストを主要フローへ拡張する

### 背景

現状のE2Eはホーム表示とナビゲーション中心で、主要機能を検証できていない。

### 対応内容

Gemini APIをmockし、以下のE2Eを追加する。

1. ファイルアップロード
2. AI解析mock成功
3. クイズ生成mock成功
4. 生成クイズ保存
5. クイズプレイ開始
6. 回答保存
7. 結果画面表示
8. import/export roundtrip

### mock戦略

E2Eは以下の2系統に分ける。

#### 最小UIフローE2E

- Playwrightの `page.route()` で `/api/extract-keywords-summary` と `/api/generate-quiz` をmockする。
- UI操作でファイル追加、生成、保存、プレイ、結果表示まで確認する。
- APIキーなしで実行できる。

#### 高速DB seed E2E

- IndexedDBにテスト用クイズ・セッションデータをseedする。
- プレイ画面、結果画面、import/exportなど、AI APIに依存しない画面を高速に検証する。

### 完了条件

- APIキーなしでE2Eが実行できる。
- 主要ユーザーフローの退行を検出できる。
- UI操作ベースとDB seedベースの使い分けがdocsにある。
- CIに入れるか、手動workflowとして実行できる。

---

## TASK-306: CIにE2E専用workflowを追加する

### 対応内容

- `.github/workflows/e2e.yml` を追加する。
- `workflow_dispatch` で手動実行可能にする。
- 必要に応じてPR label付きの場合のみ実行する。
- Playwright browser installを含める。
- trace artifactを保存する。

### 完了条件

- E2Eを必要なタイミングでGitHub Actions上から実行できる。
- 失敗時にtraceを確認できる。

---

## TASK-307: API route入力検証をzodでschema化する

### 背景

現在のAPI入力検証は手書き条件分岐が多い。

今後、model設定、metadata、auth、rate limit情報が増えると保守しづらくなる。

### 対応内容

- zodを採用する。
- `src/lib/server/schemas/` にrequest schemaを配置する。
- `generate-quiz` request schemaを定義する。
- `extract-keywords-summary` request schemaを定義する。
- validation errorは `VALIDATION_ERROR` で統一する。
- zod追加によるserver dependency増加を許容する。

### 完了条件

- API routeで手書きvalidationが減っている。
- 不正入力時のエラー形式が統一されている。
- schemaがAPI routeから分離されている。

---

## TASK-308: IndexedDB容量管理を強化する

### 背景

PDF/画像をIndexedDBに保存するため、ブラウザquotaに達する可能性がある。

現在は保存済みファイル容量表示はあるが、quota推定や警告はない。

### 対応内容

- `navigator.storage.estimate()` を使い、使用量とquotaを表示する。
- 80%超などで警告する。
- ファイル一覧でサイズ降順ソートを追加する。
- 大容量ファイル削除導線を整備する。

### 完了条件

- ユーザーがストレージ逼迫を事前に把握できる。
- 大容量ファイルを特定しやすい。

---

## TASK-309: import/exportの対象範囲を明確化する

### 背景

現状のexportはクイズ中心で、ファイル本体・学習履歴・セッションは対象外。

README上も、完全バックアップなのかクイズのみなのかが曖昧に読める可能性がある。

### 対応内容

- READMEに「現在のexport対象はクイズのみ」と明記する。
- 将来の「完全バックアップ」機能を別タスク化する。
- export形式に `exportType: "quizzes"` を追加するか検討する。

### 完了条件

- ユーザーがexport対象を誤解しない。
- 完全バックアップ未対応であることが明記されている。

---

## TASK-310: 不要import・設定の整理

### 対応内容

- API routeの未使用importを削除する。
- `allowJs: true` の必要性を見直す。
- `skipLibCheck: true` の理由をdocsに明記する。
- ESLintで未使用importをより厳格に検出するか検討する。

### 完了条件

- 不要importが残っていない。
- TypeScript設定の意図がdocsに残っている。

---

# P3: UX・学習体験・拡張性

## TASK-401: 間違えた問題だけ復習できるようにする

### 対応内容

- 結果画面から不正解問題だけ再挑戦できる導線を追加する。
- `play` 画面に「弱点復習」モードを追加する。
- 直近N回で間違えた問題を抽出する。

### 完了条件

- 不正解問題だけを再学習できる。
- 通常クイズと復習クイズが区別できる。

---

## TASK-402: カテゴリ管理を追加する

### 背景

カテゴリは現在、既存クイズから動的抽出されるだけで、統合・リネーム・削除ができない。

### 対応内容

- カテゴリ一覧画面を追加する。
- カテゴリ名変更をサポートする。
- カテゴリ統合をサポートする。
- 未分類クイズの整理導線を追加する。

### 完了条件

- クイズ数が増えてもカテゴリを整理できる。

---

## TASK-403: 単一/複数クイズ作成画面の共通化

### 背景

単一ファイル作成と複数ファイル作成で、生成・編集・保存・品質チェック処理が重複している。

### 対応内容

- 生成結果レビューUIを共通コンポーネント化する。
- 保存前品質チェックを共通hook化する。
- category selectorを共通化する。
- 差分は「入力ファイル数」と「生成数配分」のみに寄せる。

### 完了条件

- 同じ修正を単一/複数画面に二重実装しなくてよい。
- 挙動差分が仕様として明確になる。

---

## TASK-404: 生成数不足時の再生成導線を追加する

### 背景

AI応答の不正形式や品質チェックで指定問題数より少なくなることがある。

現在は不足警告に留まり、不足分だけ再生成する導線が弱い。

### 対応内容

- 不足分だけ追加生成するボタンを追加する。
- 既存生成済み問題と重複しないよう、プロンプトに既存問題を渡すか、保存前に重複除外する。
- 再生成回数上限を設ける。

### 完了条件

- 指定数に満たない場合に、ユーザーが不足分を補いやすい。

---

# ドキュメント修正対象

以下のファイルは優先的に整合性を取る。

- `README.md`
- `.env.example`
- `AGENTS.md`
- `docs/architecture.md`
- `docs/data-model.md`
- `docs/security-and-privacy.md`
- `docs/maintenance.md`
- `docs/plans/2026-06-25_review-feedback-adjustments.md`

---

# 推奨PR分割

## PR 1: AI API保護 + Gemini 3系・Thinking設定更新

対象タスク:

- TASK-101
- TASK-102
- TASK-103 の短期対策
- TASK-205 のうち `modelId` / `fallbackUsed` の最小meta対応

目的:

- 古いGeminiモデル設定を排除する。
- Thinking前提の設定へ更新する。
- 公開デプロイ時のGemini APIコストリスクを放置しない。
- fallback利用を後続タスクで追跡できるようにする。

## PR 2: PDF 20MB統一・プライバシー文言修正

対象タスク:

- TASK-104
- TASK-105

目的:

- PDF上限の矛盾を解消する。
- 外部送信説明を正確化する。

## PR 3: URL取得方式統一

対象タスク:

- TASK-201
- TASK-301
- TASK-302

目的:

- URL取得の実装とdocsを一致させる。
- URL取得を安全・安定にする。

## PR 4: 解析状態 + ファイル保存/解析分離 + DB v3

対象タスク:

- TASK-202
- TASK-204

目的:

- AI解析失敗を成功扱いにしない。
- ファイル保存とAI解析を分離する。
- 既存IndexedDBデータの互換性を維持する。

## PR 5: 生成メタデータ + APIレスポンスmeta統一

対象タスク:

- TASK-203
- TASK-205 の残り

目的:

- AI生成物の追跡性を上げる。
- 生成モデル、fallback有無、生成条件を保存できるようにする。

## PR 6: テスト/E2E強化

対象タスク:

- TASK-305
- TASK-306

目的:

- 主要ユーザーフローの退行検出を可能にする。

---

# 最優先の次アクション

次に実装するなら、以下を推奨する。

1. **PR 1: AI API保護 + Gemini 3系・Thinking設定更新**
2. **PR 2: PDF 20MB統一・プライバシー文言修正**
3. **PR 3: URL取得方式統一**

理由:

- Geminiモデル設定が古いままだと、AI品質・コスト・失敗調査がすべてブレる。
- ただし、Gemini API routeが無防備なままモデル更新だけを進めると、公開デプロイ時のコストリスクを残す。
- PDF上限と外部送信説明は、ユーザー説明と実装仕様の信頼性に直結する。
- URL取得方式のdocs/実装不一致は、後続のセキュリティ・UX・テスト設計を不安定にする。
