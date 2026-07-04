export interface ApiSuccessBody<TData = unknown> {
  data: TData;
  meta: {
    modelId?: string;
    fallbackUsed?: boolean;
    rejectedCount?: number;
    elapsedMs?: number;
  };
}

export interface ApiErrorBody {
  error: {
    message: string;
    code: string;
    status: number;
    retryable?: boolean;
  };
}

export function createSuccessResponse<TData>(
  data: TData,
  meta: ApiSuccessBody["meta"] = {}
): ApiSuccessBody<TData> {
  return { data, meta };
}

export function createErrorResponse(
  message: string,
  code: string,
  status: number,
  retryable?: boolean
): ApiErrorBody {
  return {
    error: { message, code, status, ...(retryable !== undefined ? { retryable } : {}) },
  };
}
