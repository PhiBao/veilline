import { useCallback, useState } from "react";
import type { Hex } from "viem";
import { type ClassifiedError, classifyError } from "../chain/errors.ts";

export type StepStatus = "pending" | "running" | "done" | "error";

export interface StepDef {
  id: string;
  label: string;
}

export interface StepState extends StepDef {
  status: StepStatus;
  detail?: string;
  txHash?: Hex;
}

export interface FlowApi {
  setStep: (id: string, patch: Partial<StepState>) => void;
}

export function useAction() {
  const [steps, setSteps] = useState<StepState[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<ClassifiedError | null>(null);
  const [result, setResult] = useState<unknown>(null);

  const run = useCallback(
    async <T>(defs: StepDef[], executor: (api: FlowApi) => Promise<T>): Promise<T | null> => {
      setSteps(defs.map((d) => ({ ...d, status: "pending" as StepStatus })));
      setError(null);
      setResult(null);
      setIsRunning(true);
      const api: FlowApi = {
        setStep: (id, patch) =>
          setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s))),
      };
      try {
        const out = await executor(api);
        setResult(out);
        setIsRunning(false);
        return out;
      } catch (e) {
        const classified = classifyError(e);
        setError(classified);
        setSteps((prev) =>
          prev.map((s) => (s.status === "running" ? { ...s, status: "error" } : s)),
        );
        setIsRunning(false);
        return null;
      }
    },
    [],
  );

  const reset = useCallback(() => {
    setSteps([]);
    setError(null);
    setResult(null);
    setIsRunning(false);
  }, []);

  return { steps, isRunning, error, result, run, reset };
}
