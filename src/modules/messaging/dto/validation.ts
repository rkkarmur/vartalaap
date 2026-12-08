import { z } from "zod";
import { ValidationError } from "../../../shared/domain/app-error";

export function parseWithSchema<TOutput, TInput = unknown>(
  schema: z.ZodType<TOutput, z.ZodTypeDef, TInput>,
  input: unknown,
  label = "Request payload"
): TOutput {
  const result = schema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.length > 0 ? issue.path.join(".") : undefined,
      message: issue.message,
    }));
    throw new ValidationError(`${label} validation failed`, details);
  }
  return result.data;
}
