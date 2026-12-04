export const MARK: string;
export interface GuardScope { projectDir: string; allowedTools: string[]; files?: string[]; sensitiveActions?: string[]; logFile?: string }
export function decide(call: { tool_name?: string; tool_input?: Record<string, unknown> }, scope: GuardScope): string | null;
