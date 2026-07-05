"use client";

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
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Check,
  Edit,
  Save,
  X,
  ArrowLeft,
  Loader2,
  AlertCircle,
  Plus,
} from "lucide-react";
import type { GenerateQuiz } from "@/lib/api-utils";

export interface EditedQuizData {
  category: string;
  question: string;
  options: string[];
  correctOptionIndex: number;
  explanation: string;
}

interface GenerationResult {
  modelId?: string;
  fallbackUsed?: boolean;
  rejectedCount?: number;
}

interface GeneratedQuizReviewProps {
  generatedQuizzes: GenerateQuiz[];
  quizzesToSave: GenerateQuiz[];
  currentQuizIndex: number;
  editMode: boolean;
  editingQuizIndex: number | null;
  editedQuiz: EditedQuizData;
  qualityWarning: string | null;
  generationResult?: GenerationResult | null;
  requestedCount: number;
  regenerationAttemptCount: number;
  maxRegenerationAttempts: number;
  onToggleQuizSelection: (index: number) => void;
  onStartEditMode: (index: number) => void;
  onCancelEditMode: () => void;
  onSaveEditedQuiz: () => void;
  onEditedQuizChange: (quiz: EditedQuizData) => void;
  onCurrentQuizIndexChange: (index: number) => void;
  onBackToOptions: () => void;
  onSaveQuizzes: () => void;
  onRegenerateMissing: () => void;
  isSaving: boolean;
  isRegeneratingMissing: boolean;
}

export function GeneratedQuizReview({
  generatedQuizzes,
  quizzesToSave,
  currentQuizIndex,
  editMode,
  editingQuizIndex,
  editedQuiz,
  qualityWarning,
  generationResult,
  requestedCount,
  regenerationAttemptCount,
  maxRegenerationAttempts,
  onToggleQuizSelection,
  onStartEditMode,
  onCancelEditMode,
  onSaveEditedQuiz,
  onEditedQuizChange,
  onCurrentQuizIndexChange,
  onBackToOptions,
  onSaveQuizzes,
  onRegenerateMissing,
  isSaving,
  isRegeneratingMissing,
}: GeneratedQuizReviewProps) {
  const shortageCount = Math.max(0, requestedCount - generatedQuizzes.length);
  const canRegenerate = shortageCount > 0 && regenerationAttemptCount < maxRegenerationAttempts;
  const reachedMaxRegeneration = regenerationAttemptCount >= maxRegenerationAttempts;

  const isQuizSelected = (index: number) =>
    quizzesToSave.some((q) => q === generatedQuizzes[index]);

  if (editMode && editingQuizIndex !== null) {
    return (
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
                  onEditedQuizChange({ ...editedQuiz, category: e.target.value })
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
                  onEditedQuizChange({ ...editedQuiz, question: e.target.value })
                }
                rows={4}
              />
            </div>
            <div className="space-y-2">
              <Label>選択肢</Label>
              <div className="space-y-3">
                {editedQuiz.options.map((option, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <Input
                      value={option}
                      onChange={(e) => {
                        const newOptions = [...editedQuiz.options];
                        newOptions[index] = e.target.value;
                        onEditedQuizChange({ ...editedQuiz, options: newOptions });
                      }}
                      placeholder={`選択肢 ${String.fromCharCode(65 + index)}`}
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
                  onEditedQuizChange({
                    ...editedQuiz,
                    correctOptionIndex: Number.parseInt(value),
                  })
                }
              >
                {editedQuiz.options.map((option, index) => (
                  <div key={index} className="flex items-center space-x-2">
                    <RadioGroupItem
                      value={index.toString()}
                      id={`option-${index}`}
                    />
                    <Label htmlFor={`option-${index}`}>
                      {String.fromCharCode(65 + index)}:{" "}
                      {option || `選択肢 ${String.fromCharCode(65 + index)}`}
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
                  onEditedQuizChange({ ...editedQuiz, explanation: e.target.value })
                }
                rows={3}
                placeholder="問題の解説を入力（任意）"
              />
            </div>
          </div>
        </CardContent>
        <CardFooter className="flex justify-between">
          <Button variant="outline" onClick={onCancelEditMode}>
            <X className="mr-2 h-4 w-4" />
            キャンセル
          </Button>
          <Button onClick={onSaveEditedQuiz}>
            <Save className="mr-2 h-4 w-4" />
            変更を保存
          </Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          生成されたクイズ ({generatedQuizzes.length}問
          {requestedCount > 0 && ` / ${requestedCount}問要求`})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            保存したいクイズを選択してください。選択したクイズのみが保存されます。
            デフォルトではすべてのクイズが選択されています。
          </p>

          {qualityWarning && (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>品質チェック</AlertTitle>
              <AlertDescription>{qualityWarning}</AlertDescription>
            </Alert>
          )}

          {generationResult && (
            <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
              {generationResult.modelId && (
                <Badge variant="outline">Model: {generationResult.modelId}</Badge>
              )}
              {generationResult.fallbackUsed && (
                <Badge variant="secondary">Fallback used</Badge>
              )}
              {generationResult.rejectedCount !== undefined && generationResult.rejectedCount > 0 && (
                <Badge variant="destructive">
                  除外: {generationResult.rejectedCount}問
                </Badge>
              )}
            </div>
          )}

          {shortageCount > 0 && (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>クイズ不足</AlertTitle>
              <AlertDescription>
                指定した{requestedCount}問のうち、保存可能なクイズは{generatedQuizzes.length}問です。
                不足: {shortageCount}問
                {reachedMaxRegeneration && (
                  <span className="block mt-1">
                    追加生成は{maxRegenerationAttempts}回まで実行しました。
                    保存可能な{generatedQuizzes.length}問で続行できます。
                  </span>
                )}
              </AlertDescription>
            </Alert>
          )}

          {reachedMaxRegeneration && shortageCount === 0 && (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>追加生成完了</AlertTitle>
              <AlertDescription>
                不足分を追加生成しました。全{generatedQuizzes.length}問の保存が可能です。
              </AlertDescription>
            </Alert>
          )}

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
                          onChange={() => onToggleQuizSelection(index)}
                          className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                        />
                        問題 {index + 1}
                      </CardTitle>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">
                          {quiz.category || "カテゴリなし"}
                        </Badge>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onStartEditMode(index)}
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
                    <p className="font-medium">{quiz.question}</p>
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
                              {String.fromCharCode(65 + optIndex)}.
                            </span>
                            <span>{option}</span>
                            {optIndex === quiz.correctOptionIndex && (
                              <Check className="ml-auto h-4 w-4 text-green-600" />
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    {quiz.explanation && (
                      <div className="mt-2 pt-2 border-t">
                        <p className="text-sm">
                          <span className="font-semibold">解説:</span>{" "}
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
          onClick={onBackToOptions}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          オプションに戻る
        </Button>
        <div className="flex gap-2">
          {canRegenerate && (
            <Button
              variant="outline"
              onClick={onRegenerateMissing}
              disabled={isRegeneratingMissing}
            >
              {isRegeneratingMissing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  生成中...
                </>
              ) : (
                <>
                  <Plus className="mr-2 h-4 w-4" />
                  不足分だけ追加生成 ({shortageCount}問)
                </>
              )}
            </Button>
          )}
          <Button
            onClick={onSaveQuizzes}
            disabled={isSaving || quizzesToSave.length === 0}
            data-testid="save-generated-quizzes-button"
          >
            {isSaving ? (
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
  );
}
