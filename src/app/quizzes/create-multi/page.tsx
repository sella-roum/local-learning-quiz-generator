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
  FileText,
} from "lucide-react";
import { db, type FileItem, type Quiz } from "@/lib/db";
import { generateQuizzes, type GenerateQuiz, getErrorCode } from "@/lib/api-utils";
import { TokenInputModal } from "@/components/token-input-modal";
import {
  normalizeGeneratedQuizzes,
  normalizeGeneratedQuiz,
} from "@/lib/quiz-normalizer";
import {
  distributeQuizCount,
  trimQuizzesToCount,
} from "@/lib/quiz-generation";
import { shouldWarnBeforeGeneration } from "@/lib/file-analysis";
import { checkQuizQuality } from "@/lib/quiz-quality";
import { PROMPT_VERSIONS } from "@/lib/prompt-versions";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CategorySelector } from "@/components/quiz-generation/category-selector";
import { GeneratedQuizReview } from "@/components/quiz-generation/generated-quiz-review";
import { useQuizSaveQualityCheck } from "@/hooks/use-quiz-save-quality-check";
import { mergeUniqueGeneratedQuizzes } from "@/lib/quiz-dedupe";
import { MAX_REGENERATION_ATTEMPTS } from "@/lib/quiz-regeneration";
import { normalizeCategoryName } from "@/lib/category-management";

export default function CreateMultiQuizPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fileIds = searchParams.getAll("fileId");

  const [files, setFiles] = useState<FileItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTokenModal, setShowTokenModal] = useState(false);
  const [generatedQuizzes, setGeneratedQuizzes] = useState<GenerateQuiz[]>([]);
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
  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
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
    if (fileIds.length > 0) {
      const fetchFiles = async () => {
        try {
          const fileData = await Promise.all(
            fileIds.map((id) => db.files.get(Number(id)))
          );
          const validFiles = fileData.filter(Boolean) as FileItem[];

          if (validFiles.length > 0) {
            setFiles(validFiles);
          } else {
            setError("指定されたファイルが見つかりませんでした");
          }
        } catch (error) {
          console.error("ファイル情報の取得中にエラーが発生しました:", error);
          setError("ファイル情報の取得中にエラーが発生しました");
        }
      };

      fetchFiles();
    }
  }, [fileIds]);

  // クイズを自動生成する関数
  const handleGenerateQuizzes = useCallback(async () => {
    if (files.length === 0) return;

    // 解析失敗/中断ファイルの場合は警告
    const problematicFiles = files.filter((f) => shouldWarnBeforeGeneration(f));
    if (problematicFiles.length > 0 && !analysisWarningConfirmed) {
      const names = problematicFiles.slice(0, 3).map((f) => f.name).join(", ");
      const suffix = problematicFiles.length > 3 ? ` 他${problematicFiles.length - 3}件` : "";
      setError(
        `${problematicFiles.length}件のファイルの解析に失敗しているか、解析が中断されています (${names}${suffix})。解析結果が不足しているため、生成品質が下がる可能性があります。もう一度「クイズを自動生成」をクリックすると続行します。`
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
      let allQuizzes: GenerateQuiz[] = [];
      let totalRejected = 0;

      // 各ファイルに割り振る問題数を計算
      const quizCountsByFile = distributeQuizCount(
        generationOptions.count,
        files.length
      );

      const rawCategory =
        generationOptions.category === "__new__"
          ? newCategory
          : generationOptions.category;
      const effectiveCategory = normalizeCategoryName(rawCategory || "") || "一般";

      // 各ファイルからクイズを生成
      for (let fileIndex = 0; fileIndex < files.length; fileIndex++) {
        const file = files[fileIndex];
        const quizCountForFile = quizCountsByFile[fileIndex] ?? 0;

        if (quizCountForFile <= 0) {
          continue;
        }

        // ファイルの内容を取得
        let fileContent: string | ArrayBuffer;

        if (
          file.type.startsWith("text/") ||
          file.type === "application/pdf"
        ) {
          fileContent = file.extractedText || "";
        } else {
          // 画像ファイルの場合はBlobからArrayBufferを取得
          fileContent = await file.blob.arrayBuffer();
        }

        // クイズを生成
        const fileObject = new File([file.blob], file.name, {
          type: file.type,
        });

        const genResult = await generateQuizzes(
          fileObject,
          fileContent,
          file.keywords,
          file.summary || "",
          file.structure || "",
          {
            ...generationOptions,
            count: quizCountForFile,
            category: effectiveCategory,
          }
        );

        totalRejected += genResult.rejectedCount;

        // ファイル情報と生成メタデータを各クイズに追加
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

        totalRejected += localRejectedCount;

        // 割当数を超えた分をトリミング
        const trimmedForFile = trimQuizzesToCount(
          normalizedQuizzes,
          quizCountForFile
        );
        allQuizzes = [...allQuizzes, ...trimmedForFile];
      }

      // 全体でも最大数を超えないようにトリミング
      allQuizzes = trimQuizzesToCount(allQuizzes, generationOptions.count);

      if (allQuizzes.length === 0) {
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

      if (allQuizzes.length < generationOptions.count) {
        setError(
          `指定した${generationOptions.count}問のうち、保存可能なクイズは${allQuizzes.length}問でした。不足分はAI応答形式または品質チェックにより除外されました。`
        );
      }

      setGeneratedQuizzes(allQuizzes);
      setQuizzesToSave(allQuizzes);

      if (allQuizzes.length > 0) {
        setCurrentQuizIndex(0);
        setEditedQuiz({
          category: allQuizzes[0].category || effectiveCategory,
          question: allQuizzes[0].question,
          options: [...allQuizzes[0].options],
          correctOptionIndex: allQuizzes[0].correctOptionIndex,
          explanation: allQuizzes[0].explanation || "",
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
  }, [files, generationOptions, newCategory, analysisWarningConfirmed, resetQualityWarning]);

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
        sourceFileName: quiz.fileName,
        generationModel: quiz.generationModel,
        generationPromptVersion: PROMPT_VERSIONS.quizGeneration,
        generationOptions: {
          difficulty: generationOptions.difficulty,
          requestedCount: generationOptions.count,
        },
        generatedAt: new Date(),
        generationSource: "multi-file" as const,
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
  }, [quizzesToSave, generationOptions.category, generationOptions.difficulty, generationOptions.count, newCategory, confirmOrBlockByQuality, router]);

  // 不足分追加生成
  const handleRegenerateMissing = useCallback(async () => {
    if (files.length === 0 || isRegeneratingMissing) return;
    if (regenerationAttemptCount >= MAX_REGENERATION_ATTEMPTS) return;

    const shortage = Math.max(
      0,
      generationOptions.count - generatedQuizzes.length
    );
    if (shortage <= 0) return;

    setIsRegeneratingMissing(true);
    setError(null);

    try {
      const quizCountsByFile = distributeQuizCount(shortage, files.length);
      const rawCategory =
        generationOptions.category === "__new__"
          ? newCategory
          : generationOptions.category;
      const effectiveCategory = normalizeCategoryName(rawCategory || "") || "一般";

      let newQuizzes: GenerateQuiz[] = [];

      for (let fileIndex = 0; fileIndex < files.length; fileIndex++) {
        const file = files[fileIndex];
        const quizCountForFile = quizCountsByFile[fileIndex] ?? 0;

        if (quizCountForFile <= 0) continue;

        let fileContent: string | ArrayBuffer;
        if (file.type.startsWith("text/") || file.type === "application/pdf") {
          fileContent = file.extractedText || "";
        } else {
          fileContent = await file.blob.arrayBuffer();
        }

        const fileObject = new File([file.blob], file.name, { type: file.type });

        const genResult = await generateQuizzes(
          fileObject,
          fileContent,
          file.keywords,
          file.summary || "",
          file.structure || "",
          {
            ...generationOptions,
            count: quizCountForFile,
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

        const existingForDedupe = [...generatedQuizzes, ...newQuizzes];
        const { merged: candidateMerged } = mergeUniqueGeneratedQuizzes(
          existingForDedupe,
          normalizedQuizzes
        );
        const uniqueForFile = candidateMerged.slice(existingForDedupe.length);
        const limitedForFile = trimQuizzesToCount(
          uniqueForFile,
          quizCountForFile
        );
        newQuizzes = [...newQuizzes, ...limitedForFile];
      }

      newQuizzes = trimQuizzesToCount(newQuizzes, shortage);

      // 重複を除外して既存のgeneratedQuizzesへ追加
      const { merged: mergedGenerated } = mergeUniqueGeneratedQuizzes(
        generatedQuizzes,
        newQuizzes
      );
      const newlyAdded = mergedGenerated.slice(generatedQuizzes.length);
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
    files,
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
          <h2 className="text-3xl font-bold tracking-tight">
            複数ファイルからクイズ作成
          </h2>
          <p className="text-muted-foreground">
            選択した複数のファイルからAIを使って4択クイズを生成します。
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

        {files.length > 0 ? (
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
                  <CardTitle>選択したファイル ({files.length}件)</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {files.map((file, index) => (
                        <Card
                          key={file.id}
                          className={`border ${
                            index === selectedFileIndex ? "border-primary" : ""
                          }`}
                        >
                          <CardHeader className="p-3 pb-2">
                            <CardTitle className="text-sm flex items-center gap-2">
                              <FileText className="h-4 w-4 text-primary" />
                              <span className="truncate">{file.name}</span>
                            </CardTitle>
                          </CardHeader>
                          <CardContent className="p-3 pt-0 text-xs">
                            <div>
                              <span className="font-semibold">キーワード:</span>{" "}
                              <div className="flex flex-wrap gap-1 mt-1">
                                {file.keywords
                                  .slice(0, 3)
                                  .map((keyword, idx) => (
                                    <Badge
                                      key={idx}
                                      variant="outline"
                                      className="text-xs"
                                    >
                                      {keyword}
                                    </Badge>
                                  ))}
                                {file.keywords.length > 3 && (
                                  <Badge variant="outline" className="text-xs">
                                    +{file.keywords.length - 3}
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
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
                      <Label htmlFor="count">生成数 (合計)</Label>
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
                          <SelectItem value="3">3問</SelectItem>
                          <SelectItem value="5">5問</SelectItem>
                          <SelectItem value="10">10問</SelectItem>
                          <SelectItem value="15">15問</SelectItem>
                          <SelectItem value="20">20問</SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">
                        選択ファイルへできるだけ均等に配分し、合計
                        {generationOptions.count}問の保存候補を生成します。
                      </p>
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
                  generationResult={null}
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
