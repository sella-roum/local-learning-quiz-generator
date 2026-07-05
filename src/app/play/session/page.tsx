"use client";

import { Badge } from "@/components/ui/badge";

import { useState, useEffect, useCallback, useRef } from "react";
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
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { db, type Quiz, type Result } from "@/lib/db";
import { shuffleArray } from "@/lib/random";
import { buildQuizResult, buildTimedOutResult } from "@/lib/result-save";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle,
  XCircle,
  HelpCircle,
  Timer,
  RefreshCw,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";

interface ShuffledOption {
  originalIndex: number;
  text: string;
}

export default function QuizSessionPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("sessionId");
  const category = searchParams.get("category") || "all";
  const count = Number.parseInt(searchParams.get("count") || "10");
  const timeLimit = Number.parseInt(searchParams.get("timeLimit") || "30");

  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [shuffledOptions, setShuffledOptions] = useState<ShuffledOption[]>([]);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [isSavingResult, setIsSavingResult] = useState(false);
  const [resultSaveError, setResultSaveError] = useState<string | null>(null);
  const [pendingResult, setPendingResult] = useState<Result | null>(null);

  const answerFinalizedRef = useRef(false);

  const shuffleQuizOptions = useCallback((quiz: Quiz) => {
    const options = quiz.options.map((text, index) => ({
      originalIndex: index,
      text,
    }));

    setShuffledOptions(shuffleArray(options));
  }, []);

  const fetchQuizzes = useCallback(async () => {
    try {
      if (!sessionId) {
        setError(
          "セッションIDが指定されていません。クイズ開始画面からやり直してください。"
        );
        setIsLoading(false);
        return;
      }

      const session = await db.sessions.get(sessionId);
      if (!session) {
        setError("セッションが見つかりません");
        setIsLoading(false);
        return;
      }

      const quizPromises = session.quizIds.map((id) => db.quizzes.get(id));
      const quizResults = await Promise.all(quizPromises);
      const validQuizzes = quizResults.filter(Boolean) as Quiz[];

      if (validQuizzes.length === 0) {
        setError("クイズが見つかりません");
        setIsLoading(false);
        return;
      }

      setQuizzes(validQuizzes);

      if (validQuizzes.length > 0) {
        shuffleQuizOptions(validQuizzes[0]);
      }

      setTimeLeft(timeLimit);
    } catch (error) {
      console.error("クイズの取得中にエラーが発生しました:", error);
      setError("クイズの取得中にエラーが発生しました");
    } finally {
      setIsLoading(false);
    }
  }, [shuffleQuizOptions, sessionId, timeLimit]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchQuizzes();
  }, [fetchQuizzes]);

  const saveAnswerResult = useCallback(
    async (result: Result): Promise<boolean> => {
      if (answerFinalizedRef.current) {
        return false;
      }

      answerFinalizedRef.current = true;
      setIsSavingResult(true);
      setResultSaveError(null);
      setPendingResult(result);

      try {
        await db.results.add(result);
        setResults((prev) => [...prev, result]);
        setPendingResult(null);
        return true;
      } catch (error) {
        console.error("結果の保存中にエラーが発生しました:", error);
        answerFinalizedRef.current = false;
        setResultSaveError("結果の保存に失敗しました。通信状態やブラウザ容量を確認し、再保存してください。");
        return false;
      } finally {
        setIsSavingResult(false);
      }
    },
    []
  );

  const handleTimeUp = useCallback(async () => {
    if (isAnswered || answerFinalizedRef.current) return;
    if (!sessionId) {
      setError("セッションIDが指定されていません。");
      return;
    }

    setIsAnswered(true);
    setIsCorrect(false);

    const currentQuiz = quizzes[currentIndex];
    const result = buildTimedOutResult({
      quizId: currentQuiz.id as number,
      sessionId,
    });

    await saveAnswerResult(result);
  }, [currentIndex, isAnswered, quizzes, sessionId, saveAnswerResult]);

  useEffect(() => {
    if (timeLeft === null || isAnswered || answerFinalizedRef.current) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(timer);
          if (!isAnswered && !answerFinalizedRef.current) {
            handleTimeUp();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeft, isAnswered, handleTimeUp]);

  const handleSelectOption = useCallback(
    async (optionIndex: number) => {
      if (answerFinalizedRef.current) return;
      if (!sessionId) {
        setError("セッションIDが指定されていません。");
        return;
      }

      const originalIndex = shuffledOptions[optionIndex].originalIndex;
      setSelectedOption(optionIndex);
      setIsAnswered(true);

      const currentQuiz = quizzes[currentIndex];
      const correct = originalIndex === currentQuiz.correctOptionIndex;
      setIsCorrect(correct);

      if (correct) {
        setScore((prev) => prev + 1);
        confetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 },
        });
      }

      const result = buildQuizResult({
        quizId: currentQuiz.id as number,
        selectedOptionIndex: originalIndex,
        correctOptionIndex: currentQuiz.correctOptionIndex,
        sessionId,
      });

      await saveAnswerResult(result);
    },
    [currentIndex, shuffledOptions, quizzes, sessionId, saveAnswerResult]
  );

  const handleRetrySaveResult = useCallback(async () => {
    if (!pendingResult) return;
    answerFinalizedRef.current = false;
    await saveAnswerResult(pendingResult);
  }, [pendingResult, saveAnswerResult]);

  const finishSession = useCallback(async () => {
    if (isSavingResult) return;
    if (resultSaveError) return;
    if (pendingResult) return;
    if (!sessionId) {
      setError("セッションIDが指定されていません。");
      return;
    }

    try {
      const sessionResults = await db.results
        .where("sessionId")
        .equals(sessionId)
        .toArray();

      await db.sessions.update(sessionId, {
        endedAt: new Date(),
        score: sessionResults.filter((r) => r.isCorrect).length,
      });

      router.push(`/results?sessionId=${sessionId}`);
    } catch (error) {
      console.error("セッション終了処理中にエラーが発生しました:", error);
      setError("セッション終了処理中にエラーが発生しました");
    }
  }, [isSavingResult, resultSaveError, pendingResult, sessionId, router]);

  const handleNextQuestion = useCallback(() => {
    if (isSavingResult) return;
    if (resultSaveError) return;
    if (pendingResult) return;

    if (currentIndex < quizzes.length - 1) {
      const nextIndex = currentIndex + 1;
      setCurrentIndex(nextIndex);
      answerFinalizedRef.current = false;
      setResultSaveError(null);
      setPendingResult(null);
      shuffleQuizOptions(quizzes[nextIndex]);
      setSelectedOption(null);
      setIsAnswered(false);
      setTimeLeft(timeLimit);
    } else {
      finishSession();
    }
  }, [
    currentIndex,
    quizzes,
    shuffleQuizOptions,
    timeLimit,
    finishSession,
    isSavingResult,
    resultSaveError,
    pendingResult,
  ]);

  if (isLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-[50vh]">
          <div className="text-center space-y-4">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
            <p className="text-lg font-medium">クイズを準備中...</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  if (error) {
    return (
      <MainLayout>
        <div className="space-y-6">
          <div className="page-header">
            <h2 className="page-title">クイズに挑戦</h2>
          </div>

          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>エラー</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>

          <Button onClick={() => router.push("/play")}>戻る</Button>
        </div>
      </MainLayout>
    );
  }

  if (quizzes.length === 0) {
    return (
      <MainLayout>
        <div className="space-y-6">
          <div className="page-header">
            <h2 className="page-title">クイズに挑戦</h2>
          </div>

          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>クイズがありません</AlertTitle>
            <AlertDescription>
              選択したカテゴリにクイズがありません。別のカテゴリを選択してください。
            </AlertDescription>
          </Alert>

          <Button onClick={() => router.push("/play")}>戻る</Button>
        </div>
      </MainLayout>
    );
  }

  const currentQuiz = quizzes[currentIndex];

  if (!currentQuiz) {
    return (
      <MainLayout>
        <div className="space-y-6">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>エラー</AlertTitle>
            <AlertDescription>
              現在のクイズを取得できませんでした。クイズ開始画面からやり直してください。
            </AlertDescription>
          </Alert>
          <Button onClick={() => router.push("/play")}>戻る</Button>
        </div>
      </MainLayout>
    );
  }

  const progress = ((currentIndex + 1) / quizzes.length) * 100;

  return (
    <MainLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="page-title">クイズに挑戦</h2>
            <p className="text-muted-foreground">
              問題 {currentIndex + 1} / {quizzes.length}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="bg-primary/10 text-primary">
                {currentQuiz.category || "一般"}
              </Badge>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-500" />
              <span className="font-medium">{score}</span>
            </div>
          </div>
        </div>

        <div className="relative">
          <Progress value={progress} className="h-2 w-full bg-muted" />
          <motion.div
            className="absolute top-0 left-0 h-2 bg-primary rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.5 }}
          />
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={currentIndex}
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -50 }}
            transition={{ duration: 0.3 }}
          >
            <Card className="border-2 overflow-hidden">
              <CardHeader className="bg-gradient-to-r from-background to-muted/50 pb-4">
                <div className="flex justify-between items-start">
                  <CardTitle className="text-xl">
                    {currentQuiz.question}
                  </CardTitle>
                  {timeLeft !== null && (
                    <div
                      className={`flex items-center gap-1 px-3 py-1 rounded-full ${
                        timeLeft > 10
                          ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                          : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                      }`}
                    >
                      <Timer className="h-4 w-4" />
                      <span className="font-medium">{timeLeft}</span>
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="pt-6">
                <div className="space-y-3">
                  {shuffledOptions.map((option, index) => (
                    <motion.div
                      key={index}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: index * 0.1 }}
                    >
                      <Button
                        key={index}
                        variant="outline"
                        className={`quiz-option h-auto justify-start text-left ${
                          isAnswered &&
                          option.originalIndex ===
                            currentQuiz.correctOptionIndex
                            ? "quiz-option-correct"
                            : isAnswered && index === selectedOption
                            ? "quiz-option-incorrect"
                            : selectedOption === index
                            ? "quiz-option-selected"
                            : ""
                        }`}
                        onClick={() => handleSelectOption(index)}
                        disabled={isAnswered}
                      >
                        <div className="flex items-center gap-3 w-full">
                          <div className="flex-shrink-0 flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary font-bold">
                            {String.fromCharCode(65 + index)}
                          </div>
                          <span className="flex-grow whitespace-normal break-words">
                            {option.text}
                          </span>
                          <div className="flex-shrink-0 ml-auto pl-2">
                            {isAnswered &&
                              option.originalIndex ===
                                currentQuiz.correctOptionIndex && (
                                <CheckCircle className="quiz-option-icon text-green-600 w-5 h-5" />
                              )}
                            {isAnswered &&
                              index === selectedOption &&
                              option.originalIndex !==
                                currentQuiz.correctOptionIndex && (
                                <XCircle className="quiz-option-icon text-red-600 w-5 h-5" />
                              )}
                          </div>
                        </div>
                      </Button>
                    </motion.div>
                  ))}
                </div>
              </CardContent>
              <CardFooter className="flex flex-col sm:flex-row sm:justify-between sm:items-center border-t bg-muted/20 p-4">
                {isAnswered ? (
                  <div className="flex-1 w-full">
                    {resultSaveError && (
                      <Alert
                        variant="destructive"
                        className="mb-2"
                      >
                        <AlertCircle className="h-4 w-4" />
                        <AlertTitle>保存エラー</AlertTitle>
                        <AlertDescription>
                          {resultSaveError}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleRetrySaveResult}
                            disabled={isSavingResult}
                            className="mt-2"
                            data-testid="retry-save-result-button"
                          >
                            <RefreshCw className="h-4 w-4 mr-1" />
                            再保存
                          </Button>
                        </AlertDescription>
                      </Alert>
                    )}
                    {!resultSaveError && (
                      <Alert
                        variant={isCorrect ? "default" : "destructive"}
                        className={`flex flex-col ${
                          isCorrect
                            ? "bg-green-100 dark:bg-green-900/30 border-green-300 dark:border-green-700"
                            : "bg-red-100 dark:bg-red-900/30"
                        }`}
                      >
                        <AlertTitle>
                          <div className="flex items-center gap-2">
                            {isCorrect ? (
                              <>
                                <CheckCircle className="h-4 w-4 text-green-600" />
                                <span className="font-bold text-green-700 dark:text-green-400">
                                  正解！
                                </span>
                              </>
                            ) : (
                              <>
                                <XCircle className="h-4 w-4 text-red-600" />
                                <span className="font-bold text-red-700 dark:text-red-400">
                                  不正解
                                </span>
                              </>
                            )}
                          </div>
                        </AlertTitle>
                        <AlertDescription
                          className={`text-left ${
                            isCorrect
                              ? "text-green-700 dark:text-green-400"
                              : "text-red-700 dark:text-red-400"
                          }`}
                        >
                          {isCorrect
                            ? "素晴らしい！正解です。"
                            : `正解は ${String.fromCharCode(
                                65 +
                                  shuffledOptions.findIndex(
                                    (o) =>
                                      o.originalIndex ===
                                      currentQuiz.correctOptionIndex
                                  )
                              )}: ${
                                currentQuiz.options[
                                  currentQuiz.correctOptionIndex
                                ]
                              } です。`}
                          {currentQuiz.explanation && (
                            <div
                              className={`mt-2 pt-2 border-t text-left ${
                                isCorrect
                                  ? "border-green-300 dark:border-green-700"
                                  : "border-red-300 dark:border-red-700"
                              }`}
                            >
                              <div className="flex items-center gap-1 mb-1">
                                <HelpCircle className="h-4 w-4" />
                                <span className="font-semibold">解説:</span>
                              </div>
                              {currentQuiz.explanation}
                            </div>
                          )}
                        </AlertDescription>
                      </Alert>
                    )}
                  </div>
                ) : (
                  <div className="flex-1 w-full"></div>
                )}

                {isAnswered && !resultSaveError && (
                  <Button
                    onClick={handleNextQuestion}
                    disabled={isSavingResult || !!pendingResult}
                    className="mt-4 w-full sm:mt-0 sm:w-auto sm:ml-4 bg-primary hover:bg-primary/90"
                    data-testid="next-question-button"
                  >
                    {isSavingResult ? (
                      "保存中..."
                    ) : currentIndex < quizzes.length - 1 ? (
                      <>
                        次の問題 <ArrowRight className="ml-2 h-4 w-4" />
                      </>
                    ) : (
                      "結果を見る"
                    )}
                  </Button>
                )}
              </CardFooter>
            </Card>
          </motion.div>
        </AnimatePresence>
      </div>
    </MainLayout>
  );
}
