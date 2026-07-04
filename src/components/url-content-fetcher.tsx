"use client";

import type React from "react";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { db, type FileItem } from "@/lib/db";
import { extractKeywordsAndSummary, fetchUrlContent } from "@/lib/api-utils";
import { PROMPT_VERSIONS } from "@/lib/prompt-versions";
import { Loader2, Globe, LinkIcon } from "lucide-react";
import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { PrivacyNotice } from "@/components/privacy-notice";

interface UrlContentFetcherProps {
  onFetchComplete: (fileItem?: FileItem) => void;
  onError: (error: string, err?: unknown) => void;
}

export function UrlContentFetcher({
  onFetchComplete,
  onError,
}: UrlContentFetcherProps) {
  const [url, setUrl] = useState("");
  const [isFetching, setIsFetching] = useState(false);
  const [progress, setProgress] = useState(0);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUrl(e.target.value);
    setValidationError(null);
  };

  const validateUrl = (url: string): boolean => {
    try {
      new URL(url);
      return true;
    } catch (e) {
      return false;
    }
  };

  const fetchContent = async () => {
    if (!url.trim()) {
      setValidationError("URLを入力してください");
      return;
    }

    if (!validateUrl(url)) {
      setValidationError("有効なURLを入力してください");
      return;
    }

    setIsFetching(true);
    setProgress(10);

    try {
      setProgress(30);

      // /api/fetch-url 経由でURL本文を取得
      const { content, normalizedUrl } = await fetchUrlContent(url);

      setProgress(50);

      // ファイル名を生成（APIから返った normalizedUrl を使用）
      const urlObj = new URL(normalizedUrl);
      const fileName = `${urlObj.hostname}${
        urlObj.pathname === "/" ? "" : urlObj.pathname
      }.txt`;

      // テキストファイルとして扱う
      const file = new File([content], fileName, { type: "text/plain" });

      setProgress(50);

      // 先にファイルをIndexedDBに保存
      const now = new Date();
      const fileItem: FileItem = {
        name: fileName,
        type: "text/plain",
        size: content.length,
        blob: file,
        extractedText: content,
        keywords: [],
        summary: "",
        structure: "",
        uploadedAt: now,
        analysisStatus: "pending",
        analysisStartedAt: now,
        analysisPromptVersion: PROMPT_VERSIONS.keywordSummary,
      };

      const fileId = await db.files.add(fileItem);
      fileItem.id = fileId;

      setProgress(60);

      // AI解析を実行
      try {
        const result = await extractKeywordsAndSummary(file, content);

        await db.files.update(fileId, {
          keywords: result.keywords,
          summary: result.summary,
          structure: result.structure,
          analysisStatus: "success",
          analysisError: undefined,
          analysisModel: result.modelId,
          analysisPromptVersion: PROMPT_VERSIONS.keywordSummary,
          analyzedAt: new Date(),
        });

        fileItem.keywords = result.keywords;
        fileItem.summary = result.summary;
        fileItem.structure = result.structure;
        fileItem.analysisStatus = "success";
        fileItem.analysisModel = result.modelId;
        fileItem.analyzedAt = new Date();
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : "AI解析に失敗しました";
        await db.files.update(fileId, {
          analysisStatus: "failed",
          analysisError: errorMessage,
        });
        fileItem.analysisStatus = "failed";
        fileItem.analysisError = errorMessage;
        // ファイル保存は成功として扱う
        onFetchComplete(fileItem);
        onError(
          `ファイルは保存しましたが、AI解析に失敗しました。後で再解析できます。: ${errorMessage}`,
          error
        );
        setIsFetching(false);
        setProgress(0);
        setUrl("");
        return;
      }

      setProgress(100);

      // 入力フィールドをリセット
      setUrl("");

      // 完了時にファイル情報を渡す
      onFetchComplete(fileItem);
    } catch (error) {
      console.error("Webページの取得中にエラーが発生しました:", error);
      onError(
        error instanceof Error
          ? error.message
          : "Webページの取得中にエラーが発生しました",
        error
      );
      onFetchComplete(); // エラー時も完了を通知
    } finally {
      setIsFetching(false);
      setProgress(0);
    }
  };

  return (
    <div className="space-y-4">
      <PrivacyNotice type="url" />
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <Input
            type="url"
            placeholder="https://example.com"
            value={url}
            onChange={handleUrlChange}
            disabled={isFetching}
            className="flex-1"
          />
          <Button onClick={fetchContent} disabled={isFetching}>
            {isFetching ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                取得中
              </>
            ) : (
              <>
                <Globe className="mr-2 h-4 w-4" />
                取得
              </>
            )}
          </Button>
        </div>
        {validationError && (
          <p className="text-sm text-destructive">{validationError}</p>
        )}
      </div>

      {isFetching && (
        <motion.div
          className="space-y-3 p-4 rounded-lg border bg-card"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <div className="flex-1">
              <p className="text-sm font-medium">Webページ取得中...</p>
              <p className="text-xs text-muted-foreground">
                コンテンツを取得しています。しばらくお待ちください。
              </p>
            </div>
            <span className="text-sm font-medium">{progress}%</span>
          </div>
          <Progress value={progress} className="h-2 w-full" />
        </motion.div>
      )}

      <Card className="bg-muted/50">
        <CardContent className="p-4">
          <div className="flex items-start gap-2 text-sm text-muted-foreground">
            <LinkIcon className="h-4 w-4 mt-0.5 flex-shrink-0" />
            <p>
              URLを入力してWebページのコンテンツを取得します。取得したコンテンツはテキストファイルとして保存され、クイズ作成に利用できます。
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
