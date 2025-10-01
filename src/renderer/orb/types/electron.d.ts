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
    memories: Memory[];
}

// Workspace types
interface Workspace {
    id: string;
    name: string;
    description?: string;
    programs: string[];
    programPaths?: (string | null)[];
    links: string[];
    usage_count: number;
    created_at: string;
    last_used: string | null;
    getServerInitializationState: () => Promise<{
        initialized: boolean;
    }>;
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
            // === AUDIO/VIDEO STREAMING ===
            sendAudio: (data: any) => void;
            sendVideo: (data: any) => void;

            // === SCREEN CAPTURE ===
            getScreenSources: () => Promise<ScreenSource[]>;

            // === SESSION MANAGEMENT ===
            endSession: () => void;

            // === EVENT LISTENERS ===
            onServerInitializationChanged: (
                callback: (data: any) => void
            ) => void;
            onStopAudioPlayback: (callback: (data: any) => void) => void;
            onServerAudio: (callback: (data: any) => void) => void;
            onUnmute: (callback: () => void) => void;
            removeServerInitializationChangedListener: (
                callback: (data: any) => void
            ) => void;
            removeStopAudioPlaybackListener: (
                callback: (data: any) => void
            ) => void;
        };
    }
}
