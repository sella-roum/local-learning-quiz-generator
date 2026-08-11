"use client";

import { useState, useEffect, useCallback } from "react";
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
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { db, type Quiz } from "@/lib/db";
import { useLiveQuery } from "dexie-react-hooks";
import { AlertCircle, CheckCircle } from "lucide-react";
import {
  buildCategorySummaries,
  renameCategory,
  mergeCategories,
  assignUncategorizedQuizzes,
  validateCategoryName,
  normalizeCategoryName,
  UNCATEGORIZED_LABEL,
} from "@/lib/category-management";

export default function CategoriesPage() {
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Rename state
  const [renameSource, setRenameSource] = useState("");
  const [renameTarget, setRenameTarget] = useState("");

  // Merge state
  const [mergeSource, setMergeSource] = useState("");
  const [mergeTarget, setMergeTarget] = useState("");

  // Assign uncategorized state
  const [assignTarget, setAssignTarget] = useState("");
  const [assignNewCategory, setAssignNewCategory] = useState("");

  const quizzes = useLiveQuery(() => db.quizzes.toArray(), []);
  const categories = quizzes ? buildCategorySummaries(quizzes) : [];
  const uncategorized = categories.find((c) => c.isUncategorized);
  const regularCategories = categories.filter((c) => !c.isUncategorized);

  const clearMessages = useCallback(() => {
    setError(null);
    setSuccessMessage(null);
  }, []);

  const handleRename = async () => {
    clearMessages();
    if (!renameSource || !renameTarget) {
      setError("変更元と新しいカテゴリ名を入力してください");
      return;
    }
    try {
      const count = await renameCategory(renameSource, renameTarget);
      setSuccessMessage(`カテゴリ名を変更しました（対象: ${count}問）`);
      setRenameSource("");
      setRenameTarget("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "カテゴリ名の変更に失敗しました");
    }
  };

  const handleMerge = async () => {
    clearMessages();
    if (!mergeSource || !mergeTarget) {
      setError("統合元と統合先を選択してください");
      return;
    }
    try {
      const count = await mergeCategories(mergeSource, mergeTarget);
      setSuccessMessage(`カテゴリを統合しました（対象: ${count}問）`);
      setMergeSource("");
      setMergeTarget("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "カテゴリ統合に失敗しました");
    }
  };

  const handleAssign = async () => {
    clearMessages();
    const targetName = assignNewCategory.trim()
      ? assignNewCategory.trim()
      : assignTarget;
    if (!targetName) {
      setError("整理先のカテゴリを選択または入力してください");
      return;
    }
    try {
      const count = await assignUncategorizedQuizzes(targetName);
      setSuccessMessage(`未分類クイズを整理しました（対象: ${count}問）`);
      setAssignTarget("");
      setAssignNewCategory("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "未分類クイズの整理に失敗しました");
    }
  };

  return (
    <MainLayout>
      <div className="space-y-8">
        <div className="page-header">
          <h2 className="page-title">カテゴリ管理</h2>
          <p className="page-description">
            保存済みクイズのカテゴリを整理します。カテゴリ削除は行わず、リネーム・統合・未分類整理のみ対応します。
          </p>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>エラー</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {successMessage && (
          <Alert>
            <CheckCircle className="h-4 w-4" />
            <AlertTitle>成功</AlertTitle>
            <AlertDescription>{successMessage}</AlertDescription>
          </Alert>
        )}

        {/* カテゴリ一覧 */}
        <Card>
          <CardHeader>
            <CardTitle>カテゴリ一覧</CardTitle>
          </CardHeader>
          <CardContent>
            {categories.length === 0 ? (
              <p className="text-muted-foreground">カテゴリがありません</p>
            ) : (
              <div className="space-y-2">
                {categories.map((cat) => (
                  <div
                    key={cat.name}
                    className="flex items-center justify-between p-3 rounded-lg border"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-medium">
                        {cat.isUncategorized ? (
                          <span className="text-muted-foreground">{cat.name}</span>
                        ) : (
                          cat.name
                        )}
                      </span>
                      {cat.isUncategorized && (
                        <Badge variant="outline" className="text-xs">
                          未分類
                        </Badge>
                      )}
                    </div>
                    <span className="text-sm text-muted-foreground">
                      {cat.quizCount}問
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* カテゴリ名変更 */}
        <Card>
          <CardHeader>
            <CardTitle>カテゴリ名変更</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>変更元カテゴリ</Label>
                <Select value={renameSource} onValueChange={setRenameSource}>
                  <SelectTrigger data-testid="rename-source-select">
                    <SelectValue placeholder="変更元を選択" />
                  </SelectTrigger>
                  <SelectContent>
                    {regularCategories.map((cat) => (
                      <SelectItem key={cat.name} value={cat.name}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>新しいカテゴリ名</Label>
                <Input
                  data-testid="rename-target-input"
                  value={renameTarget}
                  onChange={(e) => setRenameTarget(e.target.value)}
                  placeholder="新しいカテゴリ名を入力"
                />
              </div>
            </div>
          </CardContent>
          <CardFooter>
            <Button onClick={handleRename} disabled={!renameSource || !renameTarget} data-testid="rename-button">
              カテゴリ名を変更
            </Button>
          </CardFooter>
        </Card>

        {/* カテゴリ統合 */}
        <Card>
          <CardHeader>
            <CardTitle>カテゴリ統合</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>統合元カテゴリ</Label>
                <Select value={mergeSource} onValueChange={setMergeSource}>
                  <SelectTrigger data-testid="merge-source-select">
                    <SelectValue placeholder="統合元を選択" />
                  </SelectTrigger>
                  <SelectContent>
                    {regularCategories.map((cat) => (
                      <SelectItem key={cat.name} value={cat.name}>
                        {cat.name} ({cat.quizCount}問)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>統合先カテゴリ</Label>
                <Select value={mergeTarget} onValueChange={setMergeTarget}>
                  <SelectTrigger data-testid="merge-target-select">
                    <SelectValue placeholder="統合先を選択" />
                  </SelectTrigger>
                  <SelectContent>
                    {regularCategories
                      .filter((c) => c.name !== mergeSource)
                      .map((cat) => (
                        <SelectItem key={cat.name} value={cat.name}>
                          {cat.name} ({cat.quizCount}問)
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
          <CardFooter>
            <Button
              onClick={handleMerge}
              disabled={!mergeSource || !mergeTarget || mergeSource === mergeTarget}
              data-testid="merge-button"
            >
              カテゴリを統合
            </Button>
          </CardFooter>
        </Card>

        {/* 未分類クイズの整理 */}
        {uncategorized && uncategorized.quizCount > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>未分類クイズの整理</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  未分類クイズが{uncategorized.quizCount}問あります。
                  既存カテゴリへ割り当てるか、新しいカテゴリ名を入力して整理できます。
                </p>
                <div className="space-y-2">
                  <Label>整理先カテゴリ（既存）</Label>
                  <Select value={assignTarget} onValueChange={setAssignTarget}>
                    <SelectTrigger data-testid="assign-target-select">
                      <SelectValue placeholder="既存カテゴリを選択" />
                    </SelectTrigger>
                    <SelectContent>
                      {regularCategories.map((cat) => (
                        <SelectItem key={cat.name} value={cat.name}>
                          {cat.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>または新規カテゴリ名</Label>
                  <Input
                    data-testid="assign-new-category-input"
                    value={assignNewCategory}
                    onChange={(e) => setAssignNewCategory(e.target.value)}
                    placeholder="新しいカテゴリ名を入力"
                  />
                </div>
              </div>
            </CardContent>
            <CardFooter>
              <Button
                onClick={handleAssign}
                disabled={
                  !assignTarget && !assignNewCategory.trim()
                }
                data-testid="assign-button"
              >
                未分類を整理
              </Button>
            </CardFooter>
          </Card>
        )}
      </div>
    </MainLayout>
  );
}
