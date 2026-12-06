export type LatexDiagnostic = {
  file: string;
  line: number | null;
  message: string;
  context?: string;
  severity: 'error' | 'warning';
};

export type CompileSuccess = {
  ok: true;
  pdfBase64: string;
  durationMs: number;
  warnings?: LatexDiagnostic[];
};

export type CompileFailure = {
  ok: false;
  error: string;
  errors: LatexDiagnostic[];
  rawLog: string;
  durationMs: number;
  aborted?: boolean;
};

export type CompileResponse = CompileSuccess | CompileFailure;

export type HealthResponse = {
  status: 'ok' | 'error';
  tectonic: {
    available: boolean;
    version?: string;
    error?: string;
  };
  packages?: {
    dir: string;
    files: string[];
  };
};
