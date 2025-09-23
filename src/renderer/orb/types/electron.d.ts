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

// Workspace types
interface Workspace {
    id: string;
    name: string;
    description?: string;
    programs: string[];
    links: string[];
    usage_count: number;
    created_at: string;
    last_used: string | null;
}

interface WorkspaceStats {
    total: number;
    averageUsage: number;
    mostUsed?: Workspace;
    leastUsed?: Workspace;
    totalLaunches: number;
}

// Reminder types
interface Reminder {
    id: string;
    title: string;
    description?: string;
    trigger_time: string;
    trigger_type: "one_time" | "recurring";
    recurring_pattern?: string;
    status: "active" | "completed" | "cancelled";
    created_at: string;
    updated_at: string;
}

interface ReminderData {
    title: string;
    description?: string;
    trigger_time: string;
    trigger_type: "one_time" | "recurring";
    recurring_pattern?: string;
    status?: "active" | "completed" | "cancelled";
}

interface ReminderUpdates {
    title?: string;
    description?: string;
    trigger_time?: string;
    trigger_type?: "one_time" | "recurring";
    recurring_pattern?: string;
    status?: "active" | "completed" | "cancelled";
}

// Screen source types
interface ScreenSource {
    id: string;
    name: string;
    display_id: string;
    thumbnail: string | null;
}

// Service response types (direct from services)
interface ReminderServiceResponse {
    status: "success" | "error";
    reminder?: Reminder;
    message?: string;
}

interface ReminderDeleteResponse {
    status: "success" | "error";
    message?: string;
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

// Workspace request types (destructured by events service as { action, ...requestData })
type WorkspaceRequestData =
    | {
          action: "create";
          name?: string;
          description?: string;
          programs?: string[];
          links?: string[];
      }
    | { action: "launch"; name?: string; id?: string }
    | { action: "list" }
    | { action: "search"; query: string }
    | { action: "delete"; name?: string; id?: string }
    | { action: "clear_all" }
    | { action: "stats" };

// Browser automation request types
type BrowserAutomationRequestData = {
    type: "browser";
    action: "get" | "save" | "live_url";
    data?: {
        context_id?: string;
        live_url?: string;
    };
};

declare global {
    interface Window {
        electron: {
            // === IPC COMMUNICATION ===
            send: (
                channel: "show-orb" | "hide-orb" | "notify-auth-success",
                ...args: any[]
            ) => void;
            receive: (
                channel:
                    | "error"
                    | "start-proactive-session"
                    | "auth-success"
                    | "auth-logout",
                func: (...args: any[]) => void
            ) => void;

            // === BASIC SERVICES ===
            reportError: (error: string, source: string) => Promise<void>;
            getKey: (keyName: string) => Promise<string | null>;

            // === SCREEN CAPTURE ===
            getScreenSources: () => Promise<ScreenSource[]>;

            // === REMINDERS ===
            saveReminder: (
                reminderData: ReminderData
            ) => Promise<ReminderServiceResponse>;
            getAllReminders: () => Promise<Reminder[]>;
            updateReminder: (
                id: string,
                updates: ReminderUpdates
            ) => Promise<ReminderServiceResponse>;
            deleteReminder: (id: string) => Promise<ReminderDeleteResponse>;

            // === WORKSPACES ===
            handleWorkspaceRequest: (data: WorkspaceRequestData) => Promise<
                EventsServiceResponse<{
                    workspaces?: Workspace[];
                    workspace?: Workspace;
                    stats?: WorkspaceStats;
                    total?: number;
                }>
            >;

            // === MEMORY ===
            handleMemoryRequest: (data: MemoryRequestData) => Promise<
                EventsServiceResponse<{
                    memories?: Memory[];
                    memory?: Memory;
                    stats?: MemoryStats;
                    total?: number;
                }>
            >;

            // === MCP ===
            callMCPService: (payload: {
                mcp_name: string;
                data?: any;
            }) => Promise<EventsServiceResponse<any>>;

            // === BROWSER AUTOMATION ===
            handleBrowserAutomationRequest: (
                data: BrowserAutomationRequestData
            ) => Promise<
                EventsServiceResponse<{
                    context_id?: string;
                    live_url?: string;
                    window_opened?: boolean;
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
