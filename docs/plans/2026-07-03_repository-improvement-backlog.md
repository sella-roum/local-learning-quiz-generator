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

---

## 実装分割ルール

このドキュメントの推奨PR分割を原則とします。

- PR分割を変更する場合は、PR本文に「変更理由」「影響範囲」「検証範囲」を明記する。
- 複数PRをまとめる場合でも、各TASKの完了条件を省略してはならない。
- 「検討する」「必要に応じて」「方針決定する」のまま実装PRへ進めてはならない。
- 実装PRでは、このドキュメントに記載された固定仕様を優先する。
- 固定仕様を変更する場合は、先にこのドキュメントを更新する。

---

## レビュー反映方針

初版レビューと再レビューを踏まえ、以下を修正方針として固定します。

1. **AI API公開運用リスク対策はGemini更新より後回しにしない。**
   - 公開デプロイの可能性がある限り、Geminiモデル更新とAPI保護は同じ基盤PRで扱う。
   - モデルを新しくしても、API routeが無防備なままではGemini APIコストリスクが残る。

2. **`APP_ACCESS_TOKEN` はPR 1で実装する。**
   - docsで注意喚起するだけにはしない。
   - ただし、フロントからAPIを呼ぶ構造では完全な課金保護にはならない。
   - 個人利用・限定共有では簡易防御として扱う。
   - 不特定多数向け公開利用は、認証・サーバー側レート制限・ユーザー持ちAPIキー方式のいずれかが入るまで非推奨とする。

3. **Thinking設定はdocsだけ先行してenvを増やさない。**
   - 実装で読み込まないenvをREADMEや `.env.example` に追加しない。
   - `generateContent` 継続時はSDKで実際に使える設定のみ実装する。
   - Interactions APIへ移行する場合に、`thinking_level` を正式な設定として導入する。

4. **DB v3は設計止まりにしない。**
   - `analysisStatus` や `generationModel` を入れる場合は、Dexie version 3の実装、既存v2互換、UI側の未設定値ハンドリングまでセットで対応する。

5. **AI解析とファイル保存の分離はUXではなくデータ品質・障害耐性の問題として扱う。**
   - P3ではなくP1として扱う。
   - 解析状態追加と同じPRで扱う。

6. **`generationPrompt` 全文は保存しない。**
   - 元資料本文、生成prompt全文、Geminiへ送信したpayload全文はQuiz metadataに保存しない。
   - 保存するのはprompt version、生成options、生成モデル、生成日時などの追跡情報に限定する。

---

## 現時点の前提・決定事項

### 1. PDF上限は20MBへ統一する

- PDFファイルのアプリ上限は **20MB pre-base64** とする。
- README、UI、テスト、`src/lib/limits.ts`、AGENTS.md、関連docsの表記を20MBに揃える。
- 20MB PDFをBase64 inlineDataとして送信すると、実際のpayloadは20MBを超える可能性がある。
- 20MBは「常にGemini inlineDataで成功する保証」ではなく、「アプリとして受け付ける上限」として扱う。
- PR 2ではGemini Files API対応は実施しない。
- Files API移行は、TASK-104の条件を満たした場合に別TASKとして扱う。

### 2. Geminiは3系/Thinking前提で見直す

Google AI for Developers のModelsページでは、Stableモデルとして `gemini-3.5-flash` と `gemini-3.1-flash-lite` が掲載されている。

また、Gemini 3 / 2.5 系モデルはThinking processを使う前提で扱われている。Interactions APIでは `thinking_level` による制御が案内されている。

このため、現在の `gemini-2.0-flash` や `gemini-2.5-flash-preview-04-17` 前提の設定は古い。

### 3. すぐにInteractions APIへ全面移行しない

このリポジトリは現在 `@google/genai` の `ai.models.generateContent()` を使っているため、PR 1ではInteractions APIへ移行しない。

PR 1では以下のみ実施する。

1. 現行 `generateContent` 実装のまま、モデル名・Thinking対応判定・設定値を最新化する。
2. Interactions API向けの `thinking_level` envは追加しない。
3. Interactions API移行は別TASKとして扱う。

### 4. 公開運用前提を曖昧にしない

このアプリはローカルファーストだが、Vercel等へ公開デプロイされる可能性がある。

利用形態は以下に分ける。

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

### 固定仕様

- Primary model: `gemini-3.5-flash`
- Fallback model: `gemini-3.1-flash-lite`
- `gemini-2.0-flash` は現行デフォルトとして残さない。
- `gemini-2.5-flash-preview-04-17` は現行デフォルトとして残さない。

### 更新対象

以下は必ず更新する。

- `src/lib/server/gemini-config.ts`
- `.env.example`
- `README.md`
- `AGENTS.md`
- `docs/maintenance.md`
- `docs/security-and-privacy.md`

以下は古いモデル名が存在する場合のみ更新する。

- `docs/architecture.md`
- `docs/plans/**/*.md`

古いモデル名の扱い:

- 現行仕様としての `gemini-2.0-flash` / `gemini-2.5-flash-preview-04-17` は削除する。
- 過去経緯として残す場合は「過去仕様であり、現行デフォルトではない」と注記する。

### fallbackモデルの扱い

`gemini-3.1-flash-lite` は、Primary失敗時の代替として扱う。

- fallback使用時は、品質・出力傾向がPrimaryと変わる可能性がある。
- PR 1ではレスポンス全体の `{ data, meta }` 化は行わない。
- 既存レスポンス形式を維持し、top-level optional fieldとして以下だけ追加する。
  - `modelId?: string`
  - `fallbackUsed?: boolean`
- 正式なレスポンス形式統一はPR 5で実施する。

### fallback発動条件

PR 1ではfallbackの発動条件を以下に固定する。

- 429 / quota / rate limit系ではfallbackを試行する。
- 5xx / network / timeout系ではfallbackを試行する。
- Gemini応答のJSON parse失敗ではfallbackを試行する。
- 413 / payload too large系ではfallbackしない。
- 入力validation errorではfallbackしない。
- fallbackは最大1回のみ試行する。
- fallbackも失敗した場合は、fallback側の失敗を含むエラーを返す。

### `modelId` / `fallbackUsed` の扱い

PR 1では `modelId` / `fallbackUsed` は成功レスポンスにのみ追加する。

- Primary成功時: `modelId: "gemini-3.5-flash"`, `fallbackUsed: false`
- Fallback成功時: `modelId: "gemini-3.1-flash-lite"`, `fallbackUsed: true`
- Primary失敗後fallbackも失敗した場合、エラーレスポンスのmeta統一はPR 5で扱う。
- PR 1ではエラーレスポンスに `modelId` / `fallbackUsed` を追加しない。

### 完了条件

- `gemini-2.0-flash` がデフォルト設定として残っていない。
- `gemini-2.5-flash-preview-04-17` がデフォルト設定として残っていない。
- README / `.env.example` / 実装デフォルトが一致している。
- Primary成功時に `modelId: "gemini-3.5-flash"`, `fallbackUsed: false` が返る。
- fallback成功時に `modelId: "gemini-3.1-flash-lite"`, `fallbackUsed: true` が返る。
- 413 / validation errorでfallbackしない。
- fallbackは最大1回のみである。
- `npm run check` が成功する。

---

## TASK-102: Thinking設定をGemini 3系前提へ更新する

### 背景

現在の `supportsThinking()` は `gemini-2.5` または `thinking` を含むモデル名をThinking対応として扱っている。

Gemini 3系をPrimaryにする場合、この判定では `gemini-3.5-flash` をThinking対応として扱えない可能性がある。

また、現行実装は `thinkingBudget` を使っているが、Interactions API側の最新ドキュメントでは `thinking_level` が案内されている。

### 固定仕様

- PR 1では `generateContent` APIを継続する。
- PR 1ではInteractions APIへ移行しない。
- `GEMINI_THINKING_LEVEL` は追加しない。
- `supportsThinking()` は `gemini-3` / `gemini-2.5` / `thinking` を許可する。
- `GEMINI_ENABLE_THINKING` のデフォルトは `true` とする。

### `GEMINI_THINKING_BUDGET` の扱い

`GEMINI_THINKING_BUDGET` は以下をすべて満たす場合のみ維持する。

- `npm run check` が成功する。
- `npm test` が成功する。
- `gemini-3.5-flash` に対してThinking設定を付与する単体テストを追加し、期待するconfigが生成される。
- SDK型定義上、thinking設定が許容される。

上記を満たせない場合:

- `GEMINI_THINKING_BUDGET` は削除する。
- `GEMINI_ENABLE_THINKING` のみ残す。
- READMEには「ThinkingはGemini 3.5 Flashのデフォルト挙動に委ねる」と明記する。

### 完了条件

- Gemini 3系モデルでThinkingが無効化されない。
- SDKで明示的なThinking設定が可能な場合は、そのconfig生成をテストする。
- SDKで明示的なThinking設定ができない場合は、READMEに「Gemini 3.5 FlashのデフォルトThinking挙動に委ねる」と明記する。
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

### 固定仕様

PR 1では `APP_ACCESS_TOKEN` による簡易トークンチェックを実装する。

- サーバー側env名は `APP_ACCESS_TOKEN` とする。
- クライアントは `X-App-Access-Token` headerでトークンを送る。
- `NEXT_PUBLIC_APP_ACCESS_TOKEN` は使用禁止とする。
- localStorage keyは `local-learning-quiz-generator:app-access-token` とする。
- AI API呼び出し前にlocalStorageのtokenを確認する。
- localStorageにtokenが保存されている場合のみ、`X-App-Access-Token` headerを付与する。
- localStorageにtokenが未保存の場合でも、初回はAI APIを呼び出す。
- サーバーが401 `UNAUTHORIZED` を返した場合のみ、Token入力モーダルを表示する。
- 401時は保存済みtokenが誤っている可能性があるため、モーダル上で再入力できるようにする。
- 401時に保存済みtokenを自動削除しない。再入力が成功した場合のみ新しいtokenで上書きする。
- 401後のToken再入力に成功しても、元のAI APIリクエストは自動再実行しない。
- Token再入力後は、ユーザーに再度、解析または生成ボタンを押してもらう。
- サーバーが503 `CONFIGURATION_REQUIRED` を返した場合はToken入力欄を表示しない。
- 503時は「サーバー側のAPP_ACCESS_TOKENが未設定です。管理者またはデプロイ設定を確認してください」と表示する。
- 設定画面の新設はPR 1では行わない。
- AI API routeは、`APP_ACCESS_TOKEN` が設定されている場合、header不一致なら401を返す。
- `APP_ACCESS_TOKEN` はtrim後の非空文字列のみ有効設定として扱う。
- `APP_ACCESS_TOKEN` が空文字または空白のみの場合は未設定扱いとする。
- `X-App-Access-Token` もtrimして比較する。
- 本番環境で `APP_ACCESS_TOKEN` が未設定の場合、AI API routeは503 `CONFIGURATION_REQUIRED` を返す。
- 本番判定は `process.env.NODE_ENV === "production"` とする。
- Vercel preview環境もNext.js実行時はproduction buildになるため、`APP_ACCESS_TOKEN` 未設定なら503を返す。
- 開発環境で `APP_ACCESS_TOKEN` 未設定の場合は、token未保存でもAI APIを利用できる。

### 対象API route

PR 1では以下のAPI routeに必ず適用する。

- `/api/generate-quiz`
- `/api/extract-keywords-summary`

URL取得API `/api/fetch-url` はPR 3で新規実装するため、PR 3の時点で同じ認証ヘルパーを適用する。

### エラー仕様

- token不一致: 401 `UNAUTHORIZED`
- 本番環境で `APP_ACCESS_TOKEN` 未設定: 503 `CONFIGURATION_REQUIRED`
- Gemini quota/rate limit系: 429 `AI_RATE_LIMITED`
- Gemini payload上限系: 413 `AI_PAYLOAD_TOO_LARGE`
- Geminiその他失敗: 502 `AI_PROVIDER_ERROR`

### 注意

- この方式は個人利用 / 限定共有向けの簡易防御である。
- 不特定多数向け公開利用の完全な課金保護ではない。
- READMEにこの制約を明記する。

### 完了条件

- PR 1で `APP_ACCESS_TOKEN` チェックが実装されている。
- `NEXT_PUBLIC_APP_ACCESS_TOKEN` が追加されていない。
- token保存済みの場合のみ `X-App-Access-Token` headerが付与される。
- token未保存でも初回AI API呼び出しが行われる。
- 401時のみToken入力モーダルが表示される。
- Token再入力後に元リクエストが自動再実行されない。
- 503時はToken入力欄を表示せず、管理者向け設定エラーとして表示される。
- `APP_ACCESS_TOKEN` と `X-App-Access-Token` がtrim比較される。
- 空文字または空白のみの `APP_ACCESS_TOKEN` は未設定扱いになる。
- 開発環境で `APP_ACCESS_TOKEN` 未設定の場合、token未保存でもAI APIが利用できる。
- localStorage keyが `local-learning-quiz-generator:app-access-token` で統一されている。
- 本番判定が `process.env.NODE_ENV === "production"` で統一されている。
- 本番環境で `APP_ACCESS_TOKEN` 未設定の場合、AI API routeが503を返す。
- token不一致時に401を返す。
- 401/413/429/502/503のユーザー向けエラー表示が整備されている。
- READMEに簡易トークンの限界が明記されている。

---

## TASK-104: PDF上限を20MBへ完全統一する

### 背景

現状、READMEや過去docsに14MB方針が残っている一方、実装では20MBが設定されている。

今回の決定として、PDF上限は20MB pre-base64に統一する。

### 固定仕様

- `src/lib/limits.ts` の `maxPdfBytes` は20MBのまま維持する。
- READMEのPDF上限表を20MBに更新する。
- PDF Processing Policy の説明を20MB方針に更新する。
- `AGENTS.md` に残る14MB記述を20MBへ更新する。
- `docs/plans/2026-06-25_review-feedback-adjustments.md` など、14MB方針を残す文書には「過去判断・現在は20MBへ変更」と追記する。
- テストは20MB前提へ統一する。
- PR 2ではGemini Files API対応は実施しない。

### Files API検討条件

以下のいずれかを満たした場合、別TASKとしてGemini Files API移行を起票する。

- 18MB以上20MB以下のPDFで、手動確認3件中2件以上がpayload上限または通信上限系エラーで失敗する。
- Gemini APIから413 / `PAYLOAD_TOO_LARGE` / `request entity too large` 相当のエラーが確認される。

### 完了条件

- リポジトリ内のPDF上限表記が20MBで統一されている。
- 14MBが現行仕様として残っていない。
- 20MB近辺の失敗可能性がREADMEに明記されている。
- Files APIはPR 2に含まれていない。

---

## TASK-105: 外部送信・保存範囲のプライバシー説明を正確化する

### 背景

このアプリはIndexedDBにローカル保存するが、AI解析・クイズ生成時にはファイル内容をアプリAPI route経由でGemini APIへ送信する。

「IndexedDBに保存される」「サーバーに保存しない」という説明だけでは、外部送信されないと誤読される可能性がある。

### 固定仕様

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

### 固定仕様

PR 3ではサーバーAPI方式を採用する。

- `/api/fetch-url` を実装する。
- `/api/fetch-url` はNode.js runtimeで実装する。
- Edge runtimeはDNS解決やtimeout制御の制約があるため採用しない。
- クライアント直fetch方式は採用しない。
- 既存のクライアント直fetch実装は削除する。
- URL取得は必ずアプリAPI route経由に統一する。
- `/api/fetch-url` にはPR 1で作成した認証ヘルパーを適用する。
- `/api/fetch-url` の上流取得先はJina Readerに固定する。
- `/api/fetch-url` は対象URLをアプリサーバーから直接fetchしない。
- Jina Reader経由であっても、localhost/private IP/link-localに該当するURLはアプリ側で拒否する。
- Jina Reader側の安全対策には完全依存しない。
- `validateTargetUrl(rawUrl: string)` でURL validationを行う。
- `validateTargetUrl()` は正規化済みの対象URL文字列を返す。
- `validateTargetUrl()` は不正URLの場合にtyped errorをthrowする。
- API route側でtyped errorをcatchし、400 `URL_VALIDATION_ERROR` を返す。
- private/localhost拒否も400 `URL_VALIDATION_ERROR` とする。
- `https://r.jina.ai/` で始まる入力の拒否は `validateTargetUrl()` で行う。
- 対象URLをJina Readerへ渡すURL生成は `buildJinaReaderUrl(validatedTargetUrl: string)` の専用関数に切り出す。
- `buildJinaReaderUrl()` はvalidation済みURLのみを受け取る。
- `buildJinaReaderUrl()` はURL validation、fetch、DNS解決を行わない。
- `buildJinaReaderUrl()` では二重prefixを禁止する。
- Jina Reader URLの具体フォーマットは、PR 3実装時に既存実装または最新仕様を確認して固定する。
- 確認したJina Reader URLフォーマットは `buildJinaReaderUrl()` の単体テストに明記する。
- `buildJinaReaderUrl()` のテストには、通常URL、日本語URL、query付きURL、すでにJina Reader URLの入力拒否を含める。
- クライアントはJina Readerを直接呼ばない。
- DNS解決ベースのprivate IPチェックは、Node.js runtimeで安定実装でき、timeout制御を含めてもUX劣化が小さい場合に実施する。
- DNS解決を行う場合も、対象URL本文取得のためではなく、SSRF緩和のvalidation目的でのみ行う。
- DNS解決で得たIPに対してHTTP fetchしてはならない。
- DNS解決による遅延・timeout・実装複雑性が大きい場合は、PR 3ではhostname/IP literalベースの拒否に留める。
- DNS解決を省略する場合も、Jina Reader側の安全対策に完全依存しているとは扱わず、READMEとPR本文に残リスクを明記する。
- 本文取得はJina Reader経由に限定する。
- `docs/architecture.md` のAPI route一覧を実装と一致させる。

### 完了条件

- docsと実装でURL取得方式が一致している。
- URL取得にtimeoutがある。
- `http:` / `https:` 以外を拒否する。
- 不正URL時に400 `URL_VALIDATION_ERROR` を返す。
- 取得本文の最大サイズを超えた場合に明確なエラーを返す。
- クライアントから `https://r.jina.ai/` を直接fetchしていない。
- `/api/fetch-url` が対象URLを直接fetchしていない。
- `/api/fetch-url` がNode.js runtimeで動く。
- Jina Reader URL生成が専用関数に分離されている。
- URL validationが `validateTargetUrl()` に分離されている。
- `validateTargetUrl()` と `buildJinaReaderUrl()` の責務が混在していない。
- 二重prefixを作らないテストがある。
- Jina Reader URLが入力された場合に拒否するテストがある。
- 通常URL、日本語URL、query付きURLのJina Reader URL生成テストがある。
- DNS解決を省略する場合、READMEとPR本文に残リスクが明記されている。

---

## TASK-202: AI解析失敗時の扱いを成功扱いにしない

### 背景

現在、AI解析に失敗しても `extractKeywordsAndSummary()` がエラー用キーワードを返し、ファイルが成功扱いで保存される可能性がある。

この状態では、解析失敗ファイルが通常ファイルとして混ざり、後続のクイズ生成品質を下げる。

### 固定仕様

PR 4では以下を実装する。

- アップロード直後にファイルをIndexedDBへ保存する。
- 保存直後、解析を自動で1回開始する。
- 解析開始時は `analysisStatus: "pending"` とする。
- 解析開始時は `analysisStartedAt` を保存する。
- 解析開始時は `analysisPromptVersion: "keyword-summary-v1"` を保存する。
- 解析開始時は `analysisError` をクリアする。
- 成功時は `analysisStatus: "success"` とし、`analyzedAt` を保存する。
- 成功時は `analysisError` をクリアする。
- 失敗時は `analysisStatus: "failed"` とし、`analysisError` を保存する。
- 失敗時のみ「再解析」ボタンを表示する。
- 手動解析モードのON/OFF設定は実装しない。
- クイズ生成画面では `analysisStatus: "failed"` のファイルを警告する。
- `analysisStatus: "pending"` かつ `analysisStartedAt` から10分以上経過したファイルは、一覧表示時に「解析中断」として扱う。
- 解析中断状態では「再解析」ボタンを表示する。
- 解析中断状態を表示するために、新しいstatus値は追加しない。保存値は `pending` のまま、UI表示上だけ「解析中断」とする。
- 解析中断判定はクライアント現在時刻で行う。
- テストでは現在時刻を固定して判定する。
- `analysisStatus: "failed"` または解析中断状態のファイルからのクイズ生成は許可する。
- ただし、生成前に警告を表示し、ユーザー確認後に続行する。

### 再解析時の更新ルール

再解析開始時:

- `analysisStatus` を `pending` に更新する。
- `analysisStartedAt` を現在時刻で上書きする。
- `analysisPromptVersion` を現在の解析prompt versionで上書きする。
- `analysisError` をクリアする。
- `analyzedAt` は成功時まで更新しない。

再解析成功時:

- `analysisStatus` を `success` に更新する。
- `analyzedAt` を現在時刻で保存する。
- `analysisError` をクリアする。
- `analysisModel` を実際に使用したモデルで保存する。

再解析失敗時:

- `analysisStatus` を `failed` に更新する。
- `analysisError` を保存する。
- `analyzedAt` は更新しない。

### 追加フィールド

`FileItem` に以下を追加する。

- `analysisStatus?: "pending" | "success" | "failed"`
- `analysisError?: string`
- `analysisModel?: string`
- `analysisPromptVersion?: string`
- `analysisStartedAt?: Date`
- `analyzedAt?: Date`

### Date保存方針

- `analysisStartedAt` / `analyzedAt` / `generatedAt` はIndexedDB上ではDateとして保存する。
- PR 4時点ではFileItemをexport対象にしないため、`analysisStartedAt` / `analyzedAt` / `analysisPromptVersion` はexportしない。
- FileItemを含む完全バックアップを実装する場合は別TASKで扱う。

### 完了条件

- AI解析失敗が成功扱いで見えなくなる。
- 解析失敗ファイルを一覧で識別できる。
- 解析中断ファイルを一覧で識別できる。
- 再解析できる。
- 再解析開始時に `analysisError` がクリアされる。
- 再解析成功時に `analysisModel` / `analyzedAt` が更新される。
- `analysisPromptVersion: "keyword-summary-v1"` が保存される。
- 解析失敗/中断ファイルからクイズ生成する場合、警告とユーザー確認が出る。
- AI API一時障害があってもファイル保存はできる。

---

## TASK-203: Quiz生成メタデータを保存する

### 背景

現在の `Quiz` には、どのGeminiモデルで生成されたか、どのdifficulty/prompt versionで生成されたかが保存されていない。

モデル更新やプロンプト改善を行う場合、過去クイズの品質比較や原因分析が難しくなる。

### 固定仕様

`generationPrompt` 全文は保存しない。

代わりに、`Quiz` に以下の任意フィールドを追加する。

```ts
{
  sourceFileName?: string;
  generationModel?: string;
  generationPromptVersion?: string;
  generationOptions?: {
    difficulty?: "easy" | "medium" | "hard";
    requestedCount?: number;
  };
  generatedAt?: Date;
  generationSource?: "single-file" | "multi-file" | "import" | "manual";
  fallbackUsed?: boolean;
}
```

初期prompt versionは以下に固定する。

- quiz generation: `quiz-generation-v1`
- keyword/summary extraction: `keyword-summary-v1`

以下は保存しない。

- 元資料本文
- 生成prompt全文
- Geminiへ送信したpayload全文
- PDF/画像のBase64本文

### APIレスポンス

- PR 1では既存レスポンス形式を維持し、top-level optional fieldとして `modelId` / `fallbackUsed` を追加する。
- PR 5では正式に `{ data, meta }` 形式へ移行する。
- PR 5では既存フロントをすべて新形式へ対応させる。

### export / import方針

PR 5時点のexport対象はQuizのみとする。

- FileItemはexport対象外とする。
- `analysisStartedAt` / `analyzedAt` / `analysisPromptVersion` はexportしない。
- Quizの `generatedAt` はexport時にISO stringへ変換する。
- import時はQuizの `generatedAt` のISO stringをDateへ復元する。
- Date復元に失敗した場合、`generatedAt` は未設定として扱い、import自体は失敗させない。
- 完全バックアップでFileItemをexport対象にする場合は、別TASKで扱う。

### DB version運用

- PR 4でDB version 3を追加する。
- PR 5で追加するQuiz metadataは、DB indexに追加しない限りversion 3のまま扱う。
- PR 5で新しいindexを追加する場合のみversion 4へ上げる。
- PR 5でversion 4へ上げる場合も、PR 4と同じ非破壊migrationルールを適用する。

### 完了条件

- 新規生成クイズに生成モデルが保存される。
- fallbackで生成されたクイズを後から識別できる。
- importしたクイズは `generationSource: "import"` で区別できる。
- 新規生成クイズに `generationPromptVersion: "quiz-generation-v1"` が保存される。
- keyword/summary extractionのprompt versionはFileItemの `analysisPromptVersion` に保存される。
- prompt全文やpayload全文がQuiz metadataに保存されていない。
- Quiz exportに `generatedAt` がISO stringとして含まれる。
- Quiz import時に `generatedAt` がDateへ復元される。
- FileItemがexport対象外であることがREADMEに明記されている。
- 既存データは壊れない。
- DB version update方針がdocsに追記されている。

---

## TASK-204: DB v3 migrationを実装し、既存IndexedDBデータの互換性を保証する

### 背景

`analysisStatus` や `generationModel` などを追加する場合、Dexie schema versionを上げる必要がある。

現状はversion 2のみで、upgrade処理がない。

### 固定仕様

- `src/lib/db.ts` にversion 3を追加する。
- 既存データに破壊的変更をしない。
- 新規フィールドはすべて任意項目として追加する。
- 既存ファイルは `analysisStatus` 未設定として扱い、UI側で「旧データ」として安全に表示できるようにする。
- 既存クイズは `generationModel` 未設定でも表示・プレイ・exportできるようにする。
- migration policyを `docs/data-model.md` に追記する。

### DB version運用

- PR 4ではDB version 3を追加する。
- PR 4ではFileItemの解析状態追加をversion 3で扱う。
- PR 5でQuiz metadataを追加する場合、DB indexを追加しない限りversion 3のまま扱う。
- PR 5で新しいindexを追加する場合のみversion 4へ上げる。
- version 4を追加する場合も、既存record削除・必須フィールド追加は禁止する。

### migrationで禁止すること

- `db.files.clear()`
- `db.quizzes.clear()`
- `db.sessions.clear()`
- `db.results.clear()`
- 既存recordの削除
- 必須フィールド追加による旧データの読み込み不能化

### 完了条件

- 既存IndexedDB v2データを保持したままアプリが起動する。
- version 3追加後も既存クイズ・履歴が表示できる。
- 新規フィールド未設定でもUIが落ちない。
- export/importがv2相当データとv3相当データを扱える。
- Date型フィールドの保存方針が実装されている。
- migration失敗時に既存データを破壊しない。
- migrationに関するユニット/統合テスト方針がある。

---

## TASK-205: APIレスポンス形式を統一する

### 背景

AI API routeの成功レスポンス・エラーレスポンスに統一的なmetaがない。

今後、モデルID、fallback有無、rejectedCount、処理時間、エラー分類を扱うにはレスポンス形式を揃える必要がある。

### PR境界

PR 1ではレスポンス全体の `{ data, meta }` 化は行わない。

PR 1では既存レスポンス形式を維持し、top-level optional fieldとして以下だけ追加する。

- `modelId?: string`
- `fallbackUsed?: boolean`

PR 5で正式に `{ data, meta }` 形式へ移行する。

### PR 5での固定仕様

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

### 固定仕様

- `http:` / `https:` のみ許可する。
- 空白・制御文字を拒否する。
- URL正規化後の値を使う。
- Jina Readerに渡すURLを本番ログに出さない。

初期実装では以下を拒否する。

- `localhost`
- `127.0.0.0/8`
- `10.0.0.0/8`
- `172.16.0.0/12`
- `192.168.0.0/16`
- `169.254.0.0/16`
- `::1`
- `fc00::/7`
- `fe80::/10`

DNS解決ベースのprivate IPチェックは、Node.js runtimeで安定実装でき、timeout制御を含めてもUX劣化が小さい場合に実施する。

DNS解決ベースの厳密チェックをPR 3で実装しない場合は、以下を必須にする。

- hostnameベースで `localhost` を拒否する。
- IP literalのprivate/loopback/link-localを拒否する。
- DNS解決ベースの厳密チェックを別TASKとして起票する。
- READMEに「初期実装はhostname/IP literalベースのSSRF緩和であり、DNS rebinding等の厳密対策は別TASK」と明記する。
- PR本文に「実装しない理由」「使用runtime」「代替として実装した拒否内容」「DNS rebinding等の残リスク」「後続TASK名」を明記する。

### 完了条件

- `data:`、`file:`、`javascript:` が拒否される。
- `localhost` とprivate IP literalが拒否される。
- 不正URLで外部fetchしない。
- DNS解決ベースチェックを省略した場合、READMEとPR本文に残リスクと後続TASKが明記されている。

---

## TASK-302: URL取得にtimeoutとサイズ上限を入れる

### 固定仕様

- timeout: 15秒
- 最大本文長: `AI_INPUT_LIMITS.maxUrlTextChars`、現行100,000文字
- 100,000文字を超える場合はsilent truncateしない。
- 100,000文字を超える場合は `URL_CONTENT_TOO_LARGE` としてエラー表示する。
- Content-Length判定はJina ReaderレスポンスのContent-Lengthを対象とする。
- 対象URLの元レスポンスContent-Lengthは、アプリサーバーでは直接取得しない。
- Jina ReaderレスポンスのContent-Lengthが取得できる場合、`Content-Length > 400_000` bytes なら本文取得前に `URL_CONTENT_TOO_LARGE` を返す。
- Jina ReaderレスポンスのContent-Lengthが取得できない場合は、可能な限りstreamで読み取り、100,000文字を超えた時点で読み取りを中断し、`URL_CONTENT_TOO_LARGE` を返す。
- streamで本文を読み取る場合、マルチバイト文字のchunk境界分断に対応する。
- Node.js runtimeでは `StringDecoder` または `TextDecoder` のstream decodeを使う。
- 単純な `chunk.toString()` による文字列結合は禁止する。
- 文字数上限判定はdecode後の文字列長で行う。
- runtime都合でstream中断が難しい場合は、PR本文に理由を明記し、取得後判定とする。
- timeout時は `URL_FETCH_TIMEOUT` としてエラー表示する。
- 取得失敗時は `URL_FETCH_FAILED` としてエラー表示する。

### 完了条件

- 外部サービス応答遅延でUIが長時間固まらない。
- 巨大ページ取得でメモリを過剰消費しない。
- 100,000文字超過時にsilent truncateされない。
- Jina Readerレスポンスの `Content-Length > 400_000` bytes の場合、本文取得前に拒否される。
- 対象URLの元レスポンスContent-Lengthを直接取得していない。
- stream読み取りでマルチバイト文字が壊れない。
- `chunk.toString()` による単純結合が使われていない。
- stream中断を実装しない場合、PR本文に理由が明記されている。

---

## TASK-303: クイズ抽出のshuffleをFisher-Yatesへ統一する

### 背景

現在、クイズ開始時に `sort(() => Math.random() - 0.5)` によるランダム化が使われている。

これは偏りが出やすく、一般に推奨されない。

### 固定仕様

- 共通 `shuffleArray()` を `src/lib/random.ts` へ切り出す。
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

### 固定仕様

- 回答保存処理を共通関数化する。
- `useRef` で回答確定済みフラグを持つ。
- 時間切れ・クリックのどちらから呼んでも1回しか保存しない。
- 問題切り替え時に回答確定済みrefを必ず `false` へリセットする。
- refリセットは `currentQuestion.id` または `currentQuestionIndex` の変更を契機に行う。
- 第一候補は `useEffect` でのrefリセットとする。
- 代替として、問題表示コンポーネントに `key={currentQuestion.id}` を付与して再マウントさせてもよい。
- 保存失敗時は画面上にエラーを表示し、次の問題へ進ませない。
- 保存失敗時は「再保存」ボタンを表示する。
- 自動リトライは実装しない。
- 再保存成功時のみ次の問題へ進める。

### 完了条件

- 1問につきresultが1件だけ保存される。
- 時間切れとクリックが同時発生しても二重保存しない。
- 問題切り替え後に回答確定済みrefがリセットされる。
- 2問目以降も回答できる。
- 保存失敗時にユーザーが結果未保存のまま進まない。
- 保存失敗時に手動再保存できる。

---

## TASK-305: E2Eテストを主要フローへ拡張する

### 背景

現状のE2Eはホーム表示とナビゲーション中心で、主要機能を検証できていない。

### 固定仕様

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

### Token扱い

- E2Eでは原則 `APP_ACCESS_TOKEN` を未設定にし、development/test環境としてtoken不要で実行する。
- production buildでE2Eする場合は、test用 `APP_ACCESS_TOKEN` を設定し、localStorageに同じtokenをseedする。
- API routeを `page.route()` でmockする場合でも、tokenあり/なしのどちらを検証しているかをテスト名に明記する。

### 完了条件

- APIキーなしでE2Eが実行できる。
- 主要ユーザーフローの退行を検出できる。
- UI操作ベースとDB seedベースの使い分けがdocsにある。
- E2Eでのtoken扱いがREADMEまたはテストコメントに明記されている。

---

## TASK-306: CIにE2E専用workflowを追加する

### 固定仕様

- E2Eを必須CIには入れない。
- `.github/workflows/e2e.yml` を `workflow_dispatch` 専用で追加する。
- PR label連動は実装しない。
- Playwright browser installを含める。
- trace artifactは失敗時のみ保存する。

### 完了条件

- E2EをGitHub Actions上から手動実行できる。
- 失敗時にtraceを確認できる。
- 通常PRの必須CI時間を増やしていない。

---

## TASK-307: API route入力検証をzodでschema化する

### 背景

現在のAPI入力検証は手書き条件分岐が多い。

今後、model設定、metadata、auth、rate limit情報が増えると保守しづらくなる。

### 固定仕様

- TASK-307はPR 5に含める。
- PR 1にはzod schema化を含めない。
- zodを採用する。
- `src/lib/server/schemas/` にrequest schemaを配置する。
- `generate-quiz` request schemaを定義する。
- `extract-keywords-summary` request schemaを定義する。
- validation errorは `VALIDATION_ERROR` で統一する。
- zod追加によるserver dependency増加を許容する。
- zod schemaでrequest bodyの構造・型・必須項目を検証する。
- ビジネスルール上の上限値チェックは既存の `AI_INPUT_LIMITS` を参照するrefineとしてschemaに含める。
- API route内にはschema parse後の業務処理のみ残す。

### 完了条件

- API routeで手書きvalidationが減っている。
- 不正入力時のエラー形式が統一されている。
- schemaがAPI routeから分離されている。
- `AI_INPUT_LIMITS` とschema validationの上限値が二重管理されていない。

---

## TASK-308: IndexedDB容量管理を強化する

### 背景

PDF/画像をIndexedDBに保存するため、ブラウザquotaに達する可能性がある。

現在は保存済みファイル容量表示はあるが、quota推定や警告はない。

### 固定仕様

- `navigator.storage.estimate()` を使い、使用量とquotaを表示する。
- 使用量がquotaの80%以上の場合、ファイル一覧画面に警告を表示する。
- quotaまたはusageのどちらかが取得できない場合、80%警告は表示しない。
- quotaまたはusageのどちらかが取得できない場合、保存済みファイル合計サイズのみ表示する。
- ファイル一覧にサイズ降順ソートを追加する。
- 大容量ファイル削除導線を追加する。
- storage estimateが取得できないブラウザでは、保存済みファイル合計サイズのみ表示する。

### 完了条件

- ユーザーがストレージ逼迫を事前に把握できる。
- quota/usageが取れる場合のみ80%警告が表示される。
- quota/usageが不完全な場合は保存済みファイル合計サイズのみ表示される。
- 大容量ファイルを特定しやすい。

---

## TASK-309: import/exportの対象範囲を明確化する

### 背景

現状のexportはクイズ中心で、ファイル本体・学習履歴・セッションは対象外。

README上も、完全バックアップなのかクイズのみなのかが曖昧に読める可能性がある。

### 固定仕様

- READMEに「現在のexport対象はクイズのみ」と明記する。
- PR 5でexport形式に `exportType: "quizzes"` を追加する。
- PR 5時点のexport対象はQuizのみとする。
- FileItemはexport対象外とする。
- FileItemの `analysisStartedAt` / `analyzedAt` / `analysisPromptVersion` はexportしない。
- Quizの `generatedAt` はexport時にISO stringへ変換する。
- import時はQuizの `generatedAt` をDateへ復元する。
- Date復元に失敗した場合、`generatedAt` は未設定として扱い、import自体は失敗させない。
- 完全バックアップ機能は実装しない。
- 完全バックアップは別TASKとして扱う。

### 完了条件

- ユーザーがexport対象を誤解しない。
- 完全バックアップ未対応であることが明記されている。
- export JSONに `exportType: "quizzes"` が含まれる。
- FileItemがexportされない。
- Quizの `generatedAt` がexport/importで維持される。

---

## TASK-310: 不要import・設定の整理

### 固定仕様

TASK-310では以下を実施する。

- API routeの未使用importを削除する。
- `src/`, `tests/`, `app/`, `components/`, `lib/` 配下に `.js` / `.jsx` が存在するか確認する。
- `.js` / `.jsx` が存在しない場合、`allowJs: false` に変更する。
- `.js` / `.jsx` が存在する場合、`allowJs: true` を維持し、該当ファイル一覧と維持理由を `docs/maintenance.md` に追記する。
- ESLint強化はこのTASKでは実装しない。別TASKに分離する。

### 完了条件

- 不要importが残っていない。
- TypeScript設定の意図がdocsに残っている。
- `allowJs` の維持または変更理由が明確になっている。

---

# P3: UX・学習体験・拡張性

## TASK-401: 間違えた問題だけ復習できるようにする

### 固定仕様

- 直近3回の完了セッションを対象に、不正解だったquizIdを抽出する。
- 結果画面から不正解問題だけ再挑戦できる導線を追加する。
- `play` 画面に「弱点復習」モードを追加する。
- 復習対象が0件の場合は「直近3回の完了セッションに不正解問題はありません」と表示する。

### 完了条件

- 不正解問題だけを再学習できる。
- 通常クイズと復習クイズが区別できる。
- 直近3回という対象範囲がUIまたはヘルプ文言で分かる。

---

## TASK-402: カテゴリ管理を追加する

### 背景

カテゴリは現在、既存クイズから動的抽出されるだけで、統合・リネーム・削除ができない。

### 固定仕様

- カテゴリ一覧画面を追加する。
- カテゴリ名変更をサポートする。
- カテゴリ統合をサポートする。
- 未分類クイズの整理導線を追加する。
- カテゴリ削除は実装しない。
- カテゴリ統合時は、統合元カテゴリのクイズを統合先カテゴリへ更新する。

### 完了条件

- クイズ数が増えてもカテゴリを整理できる。
- カテゴリ統合でクイズが削除されない。

---

## TASK-403: 単一/複数クイズ作成画面の共通化

### 背景

単一ファイル作成と複数ファイル作成で、生成・編集・保存・品質チェック処理が重複している。

### 固定仕様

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

### 固定仕様

- 不足分だけ追加生成するボタンを追加する。
- 不足分の再生成は最大2回までとする。
- 重複判定は既存のduplicate key生成ロジックを使う。
- 2回再生成しても不足する場合は、保存可能な件数で続行する。
- 保存可能な件数で続行する場合、ユーザーに不足件数を表示する。

### 完了条件

- 指定数に満たない場合に、ユーザーが不足分を補いやすい。
- 最大再生成回数を超えて無限に生成し続けない。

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
- TASK-103
- TASK-205 のうち `modelId` / `fallbackUsed` のtop-level optional field追加のみ

目的:

- 古いGeminiモデル設定を排除する。
- Thinking前提の設定へ更新する。
- 公開デプロイ時のGemini APIコストリスクを放置しない。
- fallback利用を後続タスクで追跡できるようにする。

PR 1で実施しないこと:

- Interactions API移行
- `{ data, meta }` 形式への全面移行
- zod schema化
- `/api/fetch-url` 実装
- DB v3 migration
- 設定画面の新設

## PR 2: PDF 20MB統一・プライバシー文言修正

対象タスク:

- TASK-104
- TASK-105

目的:

- PDF上限の矛盾を解消する。
- 外部送信説明を正確化する。

PR 2で実施しないこと:

- Gemini Files API対応
- AI API認証方式の変更
- URL取得方式変更

## PR 3: URL取得方式統一

対象タスク:

- TASK-201
- TASK-301
- TASK-302

目的:

- URL取得の実装とdocsを一致させる。
- URL取得を安全・安定にする。

PR 3で実施しないこと:

- E2E workflow追加
- Geminiモデル設定変更
- DB v3 migration

## PR 4: 解析状態 + ファイル保存/解析分離 + DB v3

対象タスク:

- TASK-202
- TASK-204

目的:

- AI解析失敗を成功扱いにしない。
- ファイル保存とAI解析を分離する。
- 既存IndexedDBデータの互換性を維持する。

PR 4で実施しないこと:

- Quiz生成メタデータ保存
- `{ data, meta }` 形式への全面移行
- E2E workflow追加
- FileItemを含む完全バックアップ

## PR 5: 生成メタデータ + APIレスポンスmeta統一 + zod schema化

対象タスク:

- TASK-203
- TASK-205 の残り
- TASK-307
- TASK-309

目的:

- AI生成物の追跡性を上げる。
- 生成モデル、fallback有無、生成条件を保存できるようにする。
- API request/responseの形式を統一する。
- export対象がクイズのみであることを明確化する。

PR 5で実施しないこと:

- prompt全文保存
- payload全文保存
- FileItem export
- 完全バックアップ機能

DB version方針:

- PR 4で追加したversion 3を基本的に維持する。
- PR 5でQuiz metadataをDB indexへ追加しない場合、version 3のまま扱う。
- PR 5で新しいindexを追加する場合のみversion 4へ上げる。
- version 4へ上げる場合も、既存record削除・必須フィールド追加は禁止する。

## PR 6: テスト/E2E強化

対象タスク:

- TASK-305
- TASK-306

目的:

- 主要ユーザーフローの退行検出を可能にする。

PR 6で実施しないこと:

- E2Eの必須CI化
- PR label連動

## PR 7: 保守性・小規模品質改善

対象タスク:

- TASK-303
- TASK-304
- TASK-308
- TASK-310

目的:

- ランダム化、回答保存、容量管理、TypeScript設定の品質を上げる。

## PR 8: UX・学習体験改善

対象タスク:

- TASK-401
- TASK-402
- TASK-403
- TASK-404

目的:

- 復習、カテゴリ管理、画面共通化、再生成導線を整備する。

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
