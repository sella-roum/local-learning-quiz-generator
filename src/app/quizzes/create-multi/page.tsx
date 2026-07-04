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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Check,
  ChevronsUpDown,
  AlertCircle,
  Loader2,
  Save,
  Plus,
  FileText,
  Edit,
  X,
  ArrowLeft,
} from "lucide-react";
import { cn } from "@/lib/utils";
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
import { checkQuizQuality } from "@/lib/quiz-quality";
import { shouldWarnBeforeGeneration } from "@/lib/file-analysis";
import { PROMPT_VERSIONS } from "@/lib/prompt-versions";
import { useLiveQuery } from "dexie-react-hooks";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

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
  const [openCategorySelect, setOpenCategorySelect] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [activeTab, setActiveTab] = useState("options");
  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const [quizzesToSave, setQuizzesToSave] = useState<GenerateQuiz[]>([]);
  const [editMode, setEditMode] = useState(false);
  const [editingQuizIndex, setEditingQuizIndex] = useState<number | null>(null);
  const [qualityWarning, setQualityWarning] = useState<string | null>(null);
  const [qualityWarningConfirmed, setQualityWarningConfirmed] = useState(false);
  const [analysisWarningConfirmed, setAnalysisWarningConfirmed] = useState(false);

  // 既存のカテゴリを取得
  const categories = useLiveQuery(async () => {
    const quizzes = await db.quizzes.toArray();
    const categorySet = new Set(
      quizzes.map((quiz) => quiz.category).filter(Boolean)
    );
    return Array.from(categorySet);
  }, []);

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
    setQualityWarningConfirmed(false);
    setGeneratedQuizzes([]);
    setQuizzesToSave([]);

    try {
      let allQuizzes: GenerateQuiz[] = [];
      let totalRejected = 0;

      // 各ファイルに割り振る問題数を計算
      const quizCountsByFile = distributeQuizCount(
        generationOptions.count,
        files.length
      );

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
            category:
              generationOptions.category === "新規カテゴリを作成"
                ? newCategory
                : generationOptions.category,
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
          category:
            generationOptions.category === "新規カテゴリを作成"
              ? newCategory
              : generationOptions.category,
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
          category:
            allQuizzes[0].category ||
            (generationOptions.category === "新規カテゴリを作成"
              ? newCategory
              : generationOptions.category),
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
  }, [files, generationOptions, newCategory, analysisWarningConfirmed]);

  // クイズを保存する関数
  const handleSaveQuizzes = useCallback(async () => {
    setError(null);
    setQualityWarning(null);

    if (quizzesToSave.length === 0) {
      setError("保存するクイズがありません");
      return;
    }

    try {
      setIsLoading(true);

      // 保存前に1件ずつ正規化（fileId/fileNameを維持するため）
      const normalizedQuizzes: GenerateQuiz[] = [];
      let rejectedCount = 0;

      for (const quiz of quizzesToSave) {
        const { quiz: normalized } = normalizeGeneratedQuiz(quiz, {
          fileId: quiz.fileId,
          fileName: quiz.fileName,
          category:
            generationOptions.category === "新規カテゴリを作成"
              ? newCategory
              : generationOptions.category,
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

      // 保存前品質チェック
      const qualityReports = normalizedQuizzes.map((q) =>
        checkQuizQuality(q)
      );
      const errorReports = qualityReports.filter((r) => r.hasErrors);
      const warningReports = qualityReports.filter((r) => r.hasWarnings);

      if (errorReports.length > 0) {
        setError(
          "保存できないクイズがあります。問題文、選択肢、正解番号を確認してください。"
        );
        setIsLoading(false);
        return;
      }

      if (warningReports.length > 0 && !qualityWarningConfirmed) {
        setQualityWarning(
          `${warningReports.length}問に品質上の注意があります。例: 解説なし、問題文が短すぎる。内容を確認し、問題なければもう一度保存してください。`
        );
        setQualityWarningConfirmed(true);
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
  }, [quizzesToSave, generationOptions.category, generationOptions.difficulty, generationOptions.count, newCategory, qualityWarningConfirmed, router]);

  // カテゴリ選択の処理
  const handleCategorySelect = (category: string) => {
    if (category === "新規カテゴリを作成") {
      setGenerationOptions({
        ...generationOptions,
        category,
      });
    } else {
      setGenerationOptions({
        ...generationOptions,
        category,
      });
      setOpenCategorySelect(false);
    }
  };

  // クイズの選択状態を切り替える
  const toggleQuizSelection = (index: number) => {
    setQualityWarningConfirmed(false);
    setQuizzesToSave((prev) => {
      const isSelected = prev.some((q) => q === generatedQuizzes[index]);

      if (isSelected) {
        return prev.filter((q) => q !== generatedQuizzes[index]);
      } else {
        return [...prev, generatedQuizzes[index]];
      }
    });
  };

  // クイズが選択されているかチェック
  const isQuizSelected = (index: number) => {
    return quizzesToSave.some((q) => q === generatedQuizzes[index]);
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
    setQualityWarning(null);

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
    if (qualityReport.hasWarnings) {
      setQualityWarning("保存前に品質上の注意があります。");
    }

    const updatedQuizzes = [...generatedQuizzes];
    updatedQuizzes[editingQuizIndex] = normalized;

    setGeneratedQuizzes(updatedQuizzes);

    // 選択済みのクイズも更新
    if (isQuizSelected(editingQuizIndex)) {
      const updatedSaveQuizzes = [...quizzesToSave];
      const saveIndex = updatedSaveQuizzes.findIndex(
        (q) => q === generatedQuizzes[editingQuizIndex]
      );
      if (saveIndex !== -1) {
        updatedSaveQuizzes[saveIndex] = normalized;
        setQuizzesToSave(updatedSaveQuizzes);
      }
    }

    setQualityWarningConfirmed(false);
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
                      <Label>カテゴリ</Label>
                      <div className="flex gap-2">
                        <Popover
                          open={openCategorySelect}
                          onOpenChange={setOpenCategorySelect}
                        >
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              role="combobox"
                              aria-expanded={openCategorySelect}
                              className="w-full justify-between"
                            >
                              {generationOptions.category ===
                              "新規カテゴリを作成"
                                ? "新規カテゴリを作成"
                                : generationOptions.category}
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-full p-0">
                            <Command>
                              <CommandInput placeholder="カテゴリを検索..." />
                              <CommandList>
                                <CommandEmpty>
                                  カテゴリが見つかりません
                                </CommandEmpty>
                                <CommandGroup>
                                  {categories?.map((category) => (
                                    <CommandItem
                                      key={category}
                                      value={category}
                                      onSelect={() =>
                                        handleCategorySelect(category)
                                      }
                                    >
                                      <Check
                                        className={cn(
                                          "mr-2 h-4 w-4",
                                          generationOptions.category ===
                                            category
                                            ? "opacity-100"
                                            : "opacity-0"
                                        )}
                                      />
                                      {category}
                                    </CommandItem>
                                  ))}
                                  <CommandItem
                                    value="新規カテゴリを作成"
                                    onSelect={() => {
                                      handleCategorySelect(
                                        "新規カテゴリを作成"
                                      );
                                      setOpenCategorySelect(false);
                                    }}
                                  >
                                    <Plus className="mr-2 h-4 w-4" />
                                    新規カテゴリを作成
                                  </CommandItem>
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                      </div>
                    </div>

                    {generationOptions.category === "新規カテゴリを作成" && (
                      <div className="space-y-2 sm:col-span-2">
                        <Label htmlFor="newCategory">新規カテゴリ名</Label>
                        <Input
                          id="newCategory"
                          value={newCategory}
                          onChange={(e) => setNewCategory(e.target.value)}
                          placeholder="新しいカテゴリ名を入力"
                        />
                      </div>
                    )}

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
                      (generationOptions.category === "新規カテゴリを作成" &&
                        !newCategory) ||
                      generationOptions.category === ""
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
                <>
                  {editMode && editingQuizIndex !== null ? (
                    <Card>
                      <CardHeader>
                        <CardTitle>クイズ編集</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-4">
                          <div className="space-y-2">
                            <Label htmlFor="category">カテゴリ</Label>
                            <Input
                              id="category"
                              value={editedQuiz.category}
                              onChange={(e) =>
                                setEditedQuiz({
                                  ...editedQuiz,
                                  category: e.target.value,
                                })
                              }
                              placeholder="カテゴリを入力"
                            />
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="question">問題文</Label>
                            <Textarea
                              id="question"
                              value={editedQuiz.question}
                              onChange={(e) =>
                                setEditedQuiz({
                                  ...editedQuiz,
                                  question: e.target.value,
                                })
                              }
                              rows={4}
                            />
                          </div>

                          <div className="space-y-2">
                            <Label>選択肢</Label>
                            <div className="space-y-3">
                              {editedQuiz.options.map((option, index) => (
                                <div
                                  key={index}
                                  className="flex items-center gap-2"
                                >
                                  <Input
                                    value={option}
                                    onChange={(e) => {
                                      const newOptions = [
                                        ...editedQuiz.options,
                                      ];
                                      newOptions[index] = e.target.value;
                                      setEditedQuiz({
                                        ...editedQuiz,
                                        options: newOptions,
                                      });
                                    }}
                                    placeholder={`選択肢 ${String.fromCharCode(
                                      65 + index
                                    )}`}
                                  />
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-2">
                            <Label>正解の選択肢</Label>
                            <RadioGroup
                              value={editedQuiz.correctOptionIndex.toString()}
                              onValueChange={(value) =>
                                setEditedQuiz({
                                  ...editedQuiz,
                                  correctOptionIndex: Number.parseInt(value),
                                })
                              }
                            >
                              {editedQuiz.options.map((option, index) => (
                                <div
                                  key={index}
                                  className="flex items-center space-x-2"
                                >
                                  <RadioGroupItem
                                    value={index.toString()}
                                    id={`option-${index}`}
                                  />
                                  <Label htmlFor={`option-${index}`}>
                                    {String.fromCharCode(65 + index)}:{" "}
                                    {option ||
                                      `選択肢 ${String.fromCharCode(
                                        65 + index
                                      )}`}
                                  </Label>
                                </div>
                              ))}
                            </RadioGroup>
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="explanation">解説</Label>
                            <Textarea
                              id="explanation"
                              value={editedQuiz.explanation}
                              onChange={(e) =>
                                setEditedQuiz({
                                  ...editedQuiz,
                                  explanation: e.target.value,
                                })
                              }
                              rows={3}
                              placeholder="問題の解説を入力（任意）"
                            />
                          </div>
                        </div>
                      </CardContent>
                      <CardFooter className="flex justify-between">
                        <Button variant="outline" onClick={cancelEditMode}>
                          <X className="mr-2 h-4 w-4" />
                          キャンセル
                        </Button>
                        <Button onClick={saveEditedQuiz}>
                          <Save className="mr-2 h-4 w-4" />
                          変更を保存
                        </Button>
                      </CardFooter>
                    </Card>
                  ) : (
                    <Card>
                      <CardHeader>
                        <CardTitle>
                          生成されたクイズ ({generatedQuizzes.length}問)
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-4">
                          <p className="text-sm text-muted-foreground">
                            保存したいクイズを選択してください。選択したクイズのみが保存されます。
                            デフォルトではすべてのクイズが選択されています。
                          </p>
                          <div className="grid grid-cols-1 gap-4">
                            {generatedQuizzes.map((quiz, index) => (
                              <Card
                                key={index}
                                className={`border-2 ${
                                  isQuizSelected(index)
                                    ? "border-primary bg-primary/5"
                                    : "border-muted"
                                }`}
                              >
                                <CardHeader className="p-4 pb-2 flex flex-row items-start gap-2">
                                  <div className="flex-1">
                                    <div className="flex items-center justify-between">
                                      <CardTitle className="text-base flex items-center gap-2">
                                        <input
                                          type="checkbox"
                                          checked={isQuizSelected(index)}
                                          onChange={() =>
                                            toggleQuizSelection(index)
                                          }
                                          className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                                        />
                                        問題 {index + 1}
                                      </CardTitle>
                                      <div className="flex items-center gap-2">
                                        <Badge variant="outline">
                                          {quiz.fileName || "不明なファイル"}
                                        </Badge>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => startEditMode(index)}
                                          className="h-8 w-8 p-0"
                                        >
                                          <Edit className="h-4 w-4" />
                                          <span className="sr-only">編集</span>
                                        </Button>
                                      </div>
                                    </div>
                                  </div>
                                </CardHeader>
                                <CardContent className="p-4 pt-2">
                                  <div className="space-y-3">
                                    <p className="font-medium">
                                      {quiz.question}
                                    </p>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      {quiz.options.map((option, optIndex) => (
                                        <div
                                          key={optIndex}
                                          className={`p-2 rounded border ${
                                            optIndex === quiz.correctOptionIndex
                                              ? "bg-green-100 dark:bg-green-900/30 border-green-300 dark:border-green-700"
                                              : "bg-muted/50"
                                          }`}
                                        >
                                          <div className="flex items-center">
                                            <span className="font-bold mr-2 text-primary">
                                              {String.fromCharCode(
                                                65 + optIndex
                                              )}
                                              .
                                            </span>
                                            <span>{option}</span>
                                            {optIndex ===
                                              quiz.correctOptionIndex && (
                                              <Check className="ml-auto h-4 w-4 text-green-600" />
                                            )}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                    {quiz.explanation && (
                                      <div className="mt-2 pt-2 border-t">
                                        <p className="text-sm">
                                          <span className="font-semibold">
                                            解説:
                                          </span>{" "}
                                          {quiz.explanation}
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                </CardContent>
                              </Card>
                            ))}
                          </div>
                        </div>
                      </CardContent>
                      <CardFooter className="flex justify-between">
                        <Button
                          variant="outline"
                          onClick={() => setActiveTab("options")}
                        >
                          <ArrowLeft className="mr-2 h-4 w-4" />
                          オプションに戻る
                        </Button>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            onClick={() => router.push("/quizzes")}
                          >
                            キャンセル
                          </Button>
                          <Button
                            onClick={handleSaveQuizzes}
                            disabled={isLoading || quizzesToSave.length === 0}
                          >
                            {isLoading ? (
                              <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                保存中...
                              </>
                            ) : (
                              <>
                                <Save className="mr-2 h-4 w-4" />
                                選択したクイズを保存 ({quizzesToSave.length}問)
                              </>
                            )}
                          </Button>
                        </div>
                      </CardFooter>
                    </Card>
                  )}
                </>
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
