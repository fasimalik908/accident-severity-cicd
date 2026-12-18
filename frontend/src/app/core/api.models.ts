/** Types for the PHP REST API (see docs/capstone/CONTRACT.md and backend-php/README.md). */

export interface User {
  id: number;
  name: string;
  email: string;
  created_at: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  token_type: string;
  expires_at: string;
  user: User;
}

/** Body of a successful POST /api/predict (HTTP 201). */
export interface PredictionResponse {
  record_id: number;
  created_at: string;
  prediction: number;
  label: string;
  classes: number[];
  probabilities: number[];
  task: string;
  model_version: string;
  disclaimer: string;
}

export interface RecordSummary {
  id: number;
  prediction: number;
  label: string;
  model_version: string;
  created_at: string;
}

export interface RecordPage {
  items: RecordSummary[];
  page: number;
  per_page: number;
  total: number;
}

export interface RecordDetail {
  id: number;
  input: Record<string, string | number | boolean>;
  prediction: number;
  label: string;
  classes: number[];
  probabilities: number[];
  model_version: string;
  created_at: string;
}

export interface SeverityLevel {
  level: number;
  label: string;
  meaning: string;
}

export interface Catalog {
  severity_levels: SeverityLevel[];
  deployed_model: Record<string, unknown> | null;
  research: {
    title: string;
    dataset: string;
    base_paper: string;
    deployed_model_note: string;
    paper_results: {
      final_model_macro_f1: number;
      final_model_accuracy: number;
      base_paper_macro_f1: number;
    };
  };
}

export interface ClassProbability {
  label: string;
  percent: number;
  predicted: boolean;
}

/** One row per class, probability rounded to one decimal percent. */
export function toProbabilityRows(
  classes: readonly number[],
  probabilities: readonly number[],
  prediction: number,
): ClassProbability[] {
  return classes.map((cls, i) => ({
    label: `Severity ${cls}`,
    percent: Math.round((probabilities[i] ?? 0) * 1000) / 10,
    predicted: cls === prediction,
  }));
}
