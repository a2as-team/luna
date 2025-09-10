export {};

// === CORE TYPES ===

// Authentication types
interface User {
    id: number;
    username: string;
    tier: string;
    email?: string;
    is_active: boolean;
    created_at: string;
}

interface AuthResponse {
    access_token: string;
    token_type: string;
    user_id: number;
    username: string;
    tier: string;
}

interface LoginCredentials {
    username: string;
    password: string;
}

interface RegisterData {
    username: string;
    password: string;
    email?: string;
    tier?: "free" | "premium" | "enterprise";
}

// Memory types
interface Memory {
    id: string;
    memory: string;
    confidence: number;
    created_at: string;
    last_updated: string;
}

interface MemoryStats {
    total: number;
    averageConfidence: number;
    highConfidenceCount: number;
    lowConfidenceCount: number;
    executionCount: number;
    uniqueToolsUsed: number;
    topTools: Record<string, number>;
    lastAnalysis: string | null;
    analysisInProgress: boolean;
    memories: Memory[];
}

// Events service wrapped responses
interface EventsServiceResponse<T = any> {
    status: "success" | "error";
    data?: T;
    message?: string;
}

// === REQUEST TYPES ===

// Memory request types (destructured by events service as { action, ...requestData })
type MemoryRequestData =
    | { action: "save"; text: string; confidence?: number }
    | { action: "list"; minConfidence?: number }
    | { action: "search"; query: string; minConfidence?: number }
    | {
          action: "update";
          id: string;
          updates: { text?: string; confidence?: number };
      }
    | { action: "reinforce"; id: string; factor?: number }
    | {
          action: "weaken";
          id: string;
          factor?: number;
          autoCleanupThreshold?: number;
      }
    | { action: "delete"; id: string }
    | { action: "clear_all" }
    | { action: "stats" }
    | {
          action: "log_tool_execution";
          tool: string;
          arguments?: any;
          result?: string;
          context?: string;
      };

declare global {
    interface Window {
        electron: {
            // === MEMORY ===
            handleMemoryRequest: (data: MemoryRequestData) => Promise<
                EventsServiceResponse<{
                    memories?: Memory[];
                    memory?: Memory;
                    stats?: MemoryStats;
                    total?: number;
                }>
            >;

            // === AUTHENTICATION ===
            authRegister: (userData: RegisterData) => Promise<AuthResponse>;
            authLogin: (credentials: LoginCredentials) => Promise<AuthResponse>;
            authGetCurrentUser: (token: string) => Promise<User>;
            authRefreshToken: (token: string) => Promise<AuthResponse>;
            authCheckTokenRefresh: (token: string) => Promise<boolean>;
            authGetToken: () => Promise<string | null>;
            authClearToken: () => Promise<void>;
            authIsAuthenticated: () => Promise<boolean>;
        };
    }
}
