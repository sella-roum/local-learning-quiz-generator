"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MainLayout } from "@/components/main-layout";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertCircle,
  Loader2,
  ArrowLeft,
} from "lucide-react";
import { db, type FileItem, type Quiz } from "@/lib/db";
import { generateQuizzes, type GenerateQuiz, getErrorCode } from "@/lib/api-utils";
import { TokenInputModal } from "@/components/token-input-modal";
import {
  normalizeGeneratedQuizzes,
  normalizeGeneratedQuiz,
} from "@/lib/quiz-normalizer";
import { shouldWarnBeforeGeneration } from "@/lib/file-analysis";
import { trimQuizzesToCount } from "@/lib/quiz-generation";
import { checkQuizQuality } from "@/lib/quiz-quality";
import { PROMPT_VERSIONS } from "@/lib/prompt-versions";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CategorySelector } from "@/components/quiz-generation/category-selector";
import { GeneratedQuizReview } from "@/components/quiz-generation/generated-quiz-review";
import { useQuizSaveQualityCheck } from "@/hooks/use-quiz-save-quality-check";
import {
  mergeUniqueGeneratedQuizzes,
} from "@/lib/quiz-dedupe";
import { MAX_REGENERATION_ATTEMPTS } from "@/lib/quiz-regeneration";
import { normalizeCategoryName } from "@/lib/category-management";

export default function CreateQuizPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fileId = searchParams.get("fileId");

  const [file, setFile] = useState<FileItem | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTokenModal, setShowTokenModal] = useState(false);
  const [generatedQuizzes, setGeneratedQuizzes] = useState<GenerateQuiz[]>([]);
  const [generationResult, setGenerationResult] = useState<{
    modelId?: string;
    fallbackUsed?: boolean;
    rejectedCount: number;
  } | null>(null);
  const [currentQuizIndex, setCurrentQuizIndex] = useState(0);
  const [editedQuiz, setEditedQuiz] = useState<{
    category: string;
    question: string;
    options: string[];
    correctOptionIndex: number;
    explanation: string;
  }>({
    category: "",
    question: "",
    options: ["", "", "", ""],
    correctOptionIndex: 0,
    explanation: "",
  });
  const [generationOptions, setGenerationOptions] = useState({
    count: 5,
    difficulty: "medium" as "easy" | "medium" | "hard",
    category: "",
    prompt: "",
  });
  const [newCategory, setNewCategory] = useState("");
  const [activeTab, setActiveTab] = useState("options");
  const [quizzesToSave, setQuizzesToSave] = useState<GenerateQuiz[]>([]);
  const [editMode, setEditMode] = useState(false);
  const [editingQuizIndex, setEditingQuizIndex] = useState<number | null>(null);
  const [analysisWarningConfirmed, setAnalysisWarningConfirmed] = useState(false);
  const [regenerationAttemptCount, setRegenerationAttemptCount] = useState(0);
  const [isRegeneratingMissing, setIsRegeneratingMissing] = useState(false);

  const {
    qualityWarning,
    resetQualityWarning,
    confirmOrBlockByQuality,
  } = useQuizSaveQualityCheck();

  // ファイルIDからファイル情報を取得
  useEffect(() => {
    if (fileId) {
      const fetchFile = async () => {
        try {
          const fileData = await db.files.get(Number(fileId));
          if (fileData) {
            setFile(fileData);
          } else {
            setError("指定されたファイルが見つかりませんでした");
          }
        } catch (error) {
          console.error("ファイル情報の取得中にエラーが発生しました:", error);
          setError("ファイル情報の取得中にエラーが発生しました");
        }
      };

      fetchFile();
    }
  }, [fileId]);

  // クイズを自動生成する関数
  const handleGenerateQuizzes = useCallback(async () => {
    if (!file) return;

    // 解析失敗/中断ファイルの場合は警告を表示
    if (shouldWarnBeforeGeneration(file) && !analysisWarningConfirmed) {
      setError(
        `このファイルの解析に失敗しているか、解析が中断されています。解析結果が不足しているため、生成品質が下がる可能性があります。もう一度「クイズを自動生成」をクリックすると続行します。`
      );
      setAnalysisWarningConfirmed(true);
      return;
    }
    setAnalysisWarningConfirmed(false);

    setIsLoading(true);
    setError(null);
    resetQualityWarning();
    setGeneratedQuizzes([]);
    setQuizzesToSave([]);
    setEditMode(false);
    setEditingQuizIndex(null);
    setCurrentQuizIndex(0);
    setRegenerationAttemptCount(0);

    try {
      // クイズを生成
      const fileObject = new File([file.blob], file.name, { type: file.type });

      // ファイルの内容を取得
      let fileContent: string | ArrayBuffer;

      if (file.type === "application/pdf") {
        // PDFファイルの場合は、テキスト抽出内容があればそれを使用し、なければファイル自体を使用
        fileContent = file.extractedText || "";
      } else if (file.type.startsWith("text/")) {
        // テキストファイルの場合
        fileContent = file.extractedText || "";
      } else if (file.type.startsWith("image/")) {
        // 画像ファイルの場合はBlobからArrayBufferを取得
        fileContent = await file.blob.arrayBuffer();
      } else {
        throw new Error("サポートされていないファイル形式です");
      }

      const rawCategory =
        generationOptions.category === "__new__"
          ? newCategory
          : generationOptions.category;
      const effectiveCategory = normalizeCategoryName(rawCategory || "") || "一般";

      const genResult = await generateQuizzes(
        fileObject,
        fileContent,
        file.keywords,
        file.summary || "",
        file.structure || "",
        {
          ...generationOptions,
          category: effectiveCategory,
        }
      );

      setGenerationResult({
        modelId: genResult.modelId,
        fallbackUsed: genResult.fallbackUsed,
        rejectedCount: genResult.rejectedCount,
      });

      // ファイル情報を各クイズに追加
      const quizzesWithFileInfo = genResult.quizzes.map((quiz) => ({
        ...quiz,
        fileId: file.id,
        fileName: file.name,
        generationModel: genResult.modelId,
        fallbackUsed: genResult.fallbackUsed,
      }));

      // 正規化: options を string[] に統一し、不正なデータを除外
      const {
        quizzes: normalizedQuizzes,
        rejectedCount: localRejectedCount,
      } = normalizeGeneratedQuizzes(quizzesWithFileInfo, {
        fileId: file.id,
        fileName: file.name,
        category: effectiveCategory,
        difficulty: generationOptions.difficulty,
      });

      const totalRejected = genResult.rejectedCount + localRejectedCount;
      const limitedQuizzes = trimQuizzesToCount(
        normalizedQuizzes,
        generationOptions.count
      );

      if (limitedQuizzes.length === 0) {
        setError(
          "保存可能なクイズが生成されませんでした。条件を変えて再生成してください。"
        );
        setIsLoading(false);
        return;
      }

      if (totalRejected > 0) {
        setError(
          `生成結果に保存できないクイズが含まれていたため、${totalRejected}問を除外しました。`
        );
      }

      setGeneratedQuizzes(limitedQuizzes);
      setQuizzesToSave(limitedQuizzes);

      if (limitedQuizzes.length > 0) {
        setCurrentQuizIndex(0);
        setEditedQuiz({
          category: limitedQuizzes[0].category || effectiveCategory,
          question: limitedQuizzes[0].question,
          options: [...limitedQuizzes[0].options],
          correctOptionIndex: limitedQuizzes[0].correctOptionIndex,
          explanation: limitedQuizzes[0].explanation || "",
        });
        setActiveTab("review");
      }

    } catch (error) {
      console.error("クイズ生成中にエラーが発生しました:", error);
      if (getErrorCode(error) === "UNAUTHORIZED") {
        setShowTokenModal(true);
        setIsLoading(false);
        return;
      }
      setError(
        error instanceof Error
          ? error.message
          : "クイズ生成中にエラーが発生しました"
      );
    } finally {
      setIsLoading(false);
    }
  }, [generationOptions, newCategory, file, analysisWarningConfirmed, resetQualityWarning]);

  // クイズを保存する関数
  const handleSaveQuizzes = useCallback(async () => {
    setError(null);

    if (quizzesToSave.length === 0) {
      setError("保存するクイズがありません");
      return;
    }

    try {
      setIsLoading(true);

      const rawCategory =
        generationOptions.category === "__new__"
          ? newCategory
          : generationOptions.category;
      const effectiveCategory = normalizeCategoryName(rawCategory || "") || "一般";

      // 保存前に1件ずつ正規化（fileId/fileNameを維持するため）
      const normalizedQuizzes: GenerateQuiz[] = [];
      let rejectedCount = 0;

      for (const quiz of quizzesToSave) {
        const { quiz: normalized } = normalizeGeneratedQuiz(quiz, {
          fileId: quiz.fileId,
          fileName: quiz.fileName,
          category: effectiveCategory,
          difficulty: generationOptions.difficulty,
        });

        if (normalized) {
          normalizedQuizzes.push(normalized);
        } else {
          rejectedCount++;
        }
      }

      if (normalizedQuizzes.length === 0) {
        setError("保存可能なクイズがありません。クイズの内容を確認してください。");
        setIsLoading(false);
        return;
      }

      if (rejectedCount > 0) {
        setError(
          `一部のクイズに不備があります（${rejectedCount}問）。内容を確認して修正するか、選択を解除してください。`
        );
        setIsLoading(false);
        return;
      }

      // 保存前品質チェック（共通hook）
      const qualityCheck = confirmOrBlockByQuality(normalizedQuizzes);
      if (qualityCheck.blocked) {
        if (qualityCheck.errorMessage) {
          setError(qualityCheck.errorMessage);
        }
        setIsLoading(false);
        return;
      }

      // 正規化済みクイズをDB保存（生成メタデータを含む）
      const quizzes = normalizedQuizzes.map((quiz) => ({
        fileId: quiz.fileId,
        category: quiz.category || "",
        question: quiz.question,
        options: quiz.options,
        correctOptionIndex: quiz.correctOptionIndex,
        explanation: quiz.explanation || "",
        createdAt: new Date(),
        updatedAt: new Date(),
        sourceFileName: file?.name,
        generationModel: quiz.generationModel,
        generationPromptVersion: PROMPT_VERSIONS.quizGeneration,
        generationOptions: {
          difficulty: generationOptions.difficulty,
          requestedCount: generationOptions.count,
        },
        generatedAt: new Date(),
        generationSource: "single-file" as const,
        fallbackUsed: quiz.fallbackUsed,
      }));

      await db.quizzes.bulkAdd(quizzes as Quiz[]);
      router.push("/quizzes");
    } catch (error) {
      console.error("クイズの保存中にエラーが発生しました:", error);
      setError("クイズの保存中にエラーが発生しました");
    } finally {
      setIsLoading(false);
    }
  }, [quizzesToSave, generationOptions.category, generationOptions.difficulty, generationOptions.count, newCategory, confirmOrBlockByQuality, router, file]);

  // 不足分追加生成
  const handleRegenerateMissing = useCallback(async () => {
    if (!file || isRegeneratingMissing) return;
    if (regenerationAttemptCount >= MAX_REGENERATION_ATTEMPTS) return;

    const shortage = Math.max(
      0,
      generationOptions.count - generatedQuizzes.length
    );
    if (shortage <= 0) return;

    setIsRegeneratingMissing(true);
    setError(null);

    try {
      const fileObject = new File([file.blob], file.name, { type: file.type });

      let fileContent: string | ArrayBuffer;
      if (file.type === "application/pdf" || file.type.startsWith("text/")) {
        fileContent = file.extractedText || "";
      } else {
        fileContent = await file.blob.arrayBuffer();
      }

      const rawCategory =
        generationOptions.category === "__new__"
          ? newCategory
          : generationOptions.category;
      const effectiveCategory = normalizeCategoryName(rawCategory || "") || "一般";

      const genResult = await generateQuizzes(
        fileObject,
        fileContent,
        file.keywords,
        file.summary || "",
        file.structure || "",
        {
          ...generationOptions,
          count: shortage,
          category: effectiveCategory,
        }
      );

      const quizzesWithFileInfo = genResult.quizzes.map((quiz) => ({
        ...quiz,
        fileId: file.id,
        fileName: file.name,
        generationModel: genResult.modelId,
        fallbackUsed: genResult.fallbackUsed,
      }));

      const { quizzes: normalizedQuizzes } = normalizeGeneratedQuizzes(
        quizzesWithFileInfo,
        {
          fileId: file.id,
          fileName: file.name,
          category: effectiveCategory,
          difficulty: generationOptions.difficulty,
        }
      );

      // 既存クイズとの重複を除外して、今回追加できる候補だけを抽出
      const { merged: candidateMerged } = mergeUniqueGeneratedQuizzes(
        generatedQuizzes,
        normalizedQuizzes
      );
      const uniqueAdditions = candidateMerged.slice(generatedQuizzes.length);
      const newlyAdded = trimQuizzesToCount(uniqueAdditions, shortage);
      const mergedGenerated = [...generatedQuizzes, ...newlyAdded];
      resetQualityWarning();
      setGeneratedQuizzes(mergedGenerated);

      // generatedQuizzesへ実際に追加されたものだけを保存対象へ追加
      const { merged: mergedSave } = mergeUniqueGeneratedQuizzes(
        quizzesToSave,
        newlyAdded
      );
      setQuizzesToSave(mergedSave);

      setRegenerationAttemptCount((prev) => prev + 1);

      const newShortage = Math.max(0, generationOptions.count - mergedGenerated.length);

      if (newShortage > 0) {
        if (regenerationAttemptCount + 1 >= MAX_REGENERATION_ATTEMPTS) {
          setError(
              `追加生成は${MAX_REGENERATION_ATTEMPTS}回まで実行しました。保存可能な${mergedGenerated.length}問で続行できます。`
          );
        } else {
          setError(
            `追加生成後も不足しています（不足: ${newShortage}問）。もう一度追加生成できます。`
          );
        }
      } else {
        setError(null);
      }
    } catch (error) {
      console.error("追加生成中にエラーが発生しました:", error);
      setError(
        error instanceof Error
          ? error.message
          : "追加生成中にエラーが発生しました"
      );
    } finally {
      setIsRegeneratingMissing(false);
    }
  }, [
    file,
    generationOptions,
    newCategory,
    generatedQuizzes,
    quizzesToSave,
    regenerationAttemptCount,
    isRegeneratingMissing,
    resetQualityWarning,
  ]);

  // クイズの選択状態を切り替える
  const toggleQuizSelection = (index: number) => {
    resetQualityWarning();
    setQuizzesToSave((prev) => {
      const isSelected = prev.some((q) => q === generatedQuizzes[index]);

      if (isSelected) {
        return prev.filter((q) => q !== generatedQuizzes[index]);
      } else {
        return [...prev, generatedQuizzes[index]];
      }
    });
  };

  // 編集モードを開始
  const startEditMode = (index: number) => {
    const quiz = generatedQuizzes[index];
    setEditingQuizIndex(index);
    setEditedQuiz({
      category: quiz.category || "",
      question: quiz.question,
      options: [...quiz.options],
      correctOptionIndex: quiz.correctOptionIndex,
      explanation: quiz.explanation || "",
    });
    setEditMode(true);
  };

  // 編集モードを終了
  const cancelEditMode = () => {
    setEditMode(false);
    setEditingQuizIndex(null);
  };

  // 編集内容を保存
  const saveEditedQuiz = () => {
    if (editingQuizIndex === null) return;

    setError(null);
    resetQualityWarning();

    const originalQuiz = generatedQuizzes[editingQuizIndex];

    // 編集内容を正規化で検証
    const rawQuiz = {
      ...originalQuiz,
      category: editedQuiz.category,
      question: editedQuiz.question,
      options: editedQuiz.options.map((option) => option.trim()),
      correctOptionIndex: editedQuiz.correctOptionIndex,
      explanation: editedQuiz.explanation,
    };

    const { quiz: normalized } = normalizeGeneratedQuiz(rawQuiz, {
      fileId: originalQuiz.fileId,
      fileName: originalQuiz.fileName,
      difficulty: generationOptions.difficulty,
    });

    if (!normalized) {
      setError(
        "編集内容に不備があります。問題文、4つの選択肢、正解を確認してください。"
      );
      return;
    }

    // 編集内容の品質チェック
    const qualityReport = checkQuizQuality(normalized);
    if (qualityReport.hasErrors) {
      setError(
        "編集内容に不備があります。問題文、4つの選択肢、正解を確認してください。"
      );
      return;
    }
    const updatedQuizzes = [...generatedQuizzes];
    updatedQuizzes[editingQuizIndex] = normalized;

    setGeneratedQuizzes(updatedQuizzes);

    // 選択済みのクイズも更新
    const isSelected = quizzesToSave.some((q) => q === generatedQuizzes[editingQuizIndex]);
    if (isSelected) {
      const updatedSaveQuizzes = [...quizzesToSave];
      const saveIndex = updatedSaveQuizzes.findIndex(
        (q) => q === generatedQuizzes[editingQuizIndex]
      );
      if (saveIndex !== -1) {
        updatedSaveQuizzes[saveIndex] = normalized;
        setQuizzesToSave(updatedSaveQuizzes);
      }
    }

    setEditMode(false);
    setEditingQuizIndex(null);
  };

  return (
    <MainLayout>
      <div className="space-y-6">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">クイズ作成</h2>
          <p className="text-muted-foreground">
            ファイルの内容からAIを使って4択クイズを生成します。
          </p>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>エラー</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {qualityWarning && (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>品質チェック</AlertTitle>
            <AlertDescription>{qualityWarning}</AlertDescription>
          </Alert>
        )}

        {file ? (
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="space-y-6"
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="options">生成オプション</TabsTrigger>
              <TabsTrigger
                value="review"
                disabled={generatedQuizzes.length === 0}
              >
                クイズ確認・編集
              </TabsTrigger>
            </TabsList>

            <TabsContent value="options" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>ソースファイル: {file.name}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <div>
                      <span className="font-semibold">ファイルタイプ:</span>{" "}
                      {file.type}
                    </div>
                    {file.summary && (
                      <div>
                        <span className="font-semibold">概要:</span>{" "}
                        <p className="text-sm">{file.summary}</p>
                      </div>
                    )}
                    <div>
                      <span className="font-semibold">キーワード:</span>{" "}
                      {file.keywords.map((keyword, index) => (
                        <Badge variant="outline" key={index}>
                          {keyword}
                        </Badge>
                      ))}
                    </div>
                    {file.structure && (
                      <div>
                        <span className="font-semibold">構成:</span>{" "}
                        <p className="text-sm">{file.structure}</p>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>クイズ生成オプション</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="count">生成数</Label>
                      <Select
                        value={generationOptions.count.toString()}
                        onValueChange={(value) =>
                          setGenerationOptions({
                            ...generationOptions,
                            count: Number.parseInt(value),
                          })
                        }
                      >
                        <SelectTrigger id="count">
                          <SelectValue placeholder="生成数を選択" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="1">1問</SelectItem>
                          <SelectItem value="3">3問</SelectItem>
                          <SelectItem value="5">5問</SelectItem>
                          <SelectItem value="10">10問</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="difficulty">難易度</Label>
                      <Select
                        value={generationOptions.difficulty}
                        onValueChange={(value: "easy" | "medium" | "hard") =>
                          setGenerationOptions({
                            ...generationOptions,
                            difficulty: value,
                          })
                        }
                      >
                        <SelectTrigger id="difficulty">
                          <SelectValue placeholder="難易度を選択" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="easy">簡単</SelectItem>
                          <SelectItem value="medium">普通</SelectItem>
                          <SelectItem value="hard">難しい</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2 sm:col-span-2">
                      <CategorySelector
                        value={generationOptions.category}
                        newCategory={newCategory}
                        onValueChange={(value) =>
                          setGenerationOptions({ ...generationOptions, category: value })
                        }
                        onNewCategoryChange={setNewCategory}
                      />
                    </div>

                    <div className="space-y-2 sm:col-span-2">
                      <Label htmlFor="prompt">カスタムプロンプト（任意）</Label>
                      <Textarea
                        id="prompt"
                        value={generationOptions.prompt}
                        onChange={(e) =>
                          setGenerationOptions({
                            ...generationOptions,
                            prompt: e.target.value,
                          })
                        }
                        placeholder="AIに特定の指示を与えたい場合に入力してください（例：「歴史的な出来事に焦点を当てた問題を作成してください」）"
                        rows={3}
                      />
                      <p className="text-xs text-muted-foreground">
                        特定の内容や形式でクイズを生成したい場合に指示を入力できます。空欄の場合は自動的に適切な問題が生成されます。
                      </p>
                    </div>
                  </div>
                </CardContent>
                <CardFooter>
                  <Button
                    variant="outline"
                    onClick={handleGenerateQuizzes}
                    disabled={
                      isLoading ||
                      (generationOptions.category === "__new__" &&
                        !newCategory.trim())
                    }
                    data-testid="generate-quiz-button"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        生成中...
                      </>
                    ) : (
                      "クイズを自動生成"
                    )}
                  </Button>
                </CardFooter>
              </Card>
            </TabsContent>

            <TabsContent value="review" className="space-y-6">
              {generatedQuizzes.length > 0 && (
                <GeneratedQuizReview
                  generatedQuizzes={generatedQuizzes}
                  quizzesToSave={quizzesToSave}
                  currentQuizIndex={currentQuizIndex}
                  editMode={editMode}
                  editingQuizIndex={editingQuizIndex}
                  editedQuiz={editedQuiz}
                  qualityWarning={qualityWarning}
                  generationResult={generationResult}
                  requestedCount={generationOptions.count}
                  regenerationAttemptCount={regenerationAttemptCount}
                   maxRegenerationAttempts={MAX_REGENERATION_ATTEMPTS}
                  onToggleQuizSelection={toggleQuizSelection}
                  onStartEditMode={startEditMode}
                  onCancelEditMode={cancelEditMode}
                  onSaveEditedQuiz={saveEditedQuiz}
                  onEditedQuizChange={setEditedQuiz}
                   onCurrentQuizIndexChange={setCurrentQuizIndex}
                   onBackToOptions={() => setActiveTab("options")}
                   onSaveQuizzes={handleSaveQuizzes}
                  onRegenerateMissing={handleRegenerateMissing}
                  isSaving={isLoading}
                  isRegeneratingMissing={isRegeneratingMissing}
                />
              )}
            </TabsContent>
          </Tabs>
        ) : (
          <p className="text-muted-foreground">
            ファイルが見つかりませんでした。ファイル管理画面からファイルを選択してください。
          </p>
        )}
      </div>

      <TokenInputModal
        open={showTokenModal}
        onClose={() => setShowTokenModal(false)}
      />
    </MainLayout>
  );
}
