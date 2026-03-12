export type PromptTextParams = {
  message: string;
  placeholder?: string;
  validate?: (value: string) => string | undefined;
};

export type ProgressHandle = {
  update: (message: string) => void;
  stop: (message?: string) => void;
};

export type LoginPrompter = {
  note: (message: string, title?: string) => Promise<void>;
  text: (params: PromptTextParams) => Promise<string>;
  progress: (label: string) => ProgressHandle;
};
