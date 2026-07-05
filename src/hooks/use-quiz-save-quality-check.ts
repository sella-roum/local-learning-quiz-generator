import { useState, useCallback } from "react";
import { checkQuizQuality } from "@/lib/quiz-quality";
import type { GenerateQuiz } from "@/lib/api-utils";

export function useQuizSaveQualityCheck() {
  const [qualityWarning, setQualityWarning] = useState<string | null>(null);
  const [qualityWarningConfirmed, setQualityWarningConfirmed] = useState(false);

  const resetQualityWarning = useCallback(() => {
    setQualityWarning(null);
    setQualityWarningConfirmed(false);
  }, []);

  const confirmOrBlockByQuality = useCallback(
    (quizzes: GenerateQuiz[]): { blocked: boolean; errorMessage?: string; warningMessage?: string } => {
      const qualityReports = quizzes.map((q) => checkQuizQuality(q));
      const errorReports = qualityReports.filter((r) => r.hasErrors);
      const warningReports = qualityReports.filter((r) => r.hasWarnings);

      if (errorReports.length > 0) {
        return {
          blocked: true,
          errorMessage: "保存できないクイズがあります。問題文、選択肢、正解番号を確認してください。",
        };
      }

      if (warningReports.length > 0 && !qualityWarningConfirmed) {
        const msg = `${warningReports.length}問に品質上の注意があります。例: 解説なし、問題文が短すぎる。内容を確認し、問題なければもう一度保存してください。`;
        setQualityWarning(msg);
        setQualityWarningConfirmed(true);
        return {
          blocked: true,
          warningMessage: msg,
        };
      }

      return { blocked: false };
    },
    [qualityWarningConfirmed]
  );

  const markWarningConfirmed = useCallback(() => {
    setQualityWarningConfirmed(true);
  }, []);

  return {
    qualityWarning,
    qualityWarningConfirmed,
    resetQualityWarning,
    confirmOrBlockByQuality,
    markWarningConfirmed,
  };
}
