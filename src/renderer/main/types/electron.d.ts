export {};

// Image file type declarations
declare module "*.png" {
    const content: string;
    export default content;
}

declare module "*.jpg" {
    const content: string;
    export default content;
}

declare module "*.jpeg" {
    const content: string;
    export default content;
}

declare module "*.gif" {
    const content: string;
    export default content;
}

declare module "*.svg" {
    const content: string;
    export default content;
}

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

// Weather types
interface WeatherData {
    temp: number;
    condition: string;
    description: string;
    icon: string;
    humidity: number;
    pressure: number;
    feelsLike: number;
    city: string;
    country: string;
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
    type?: "one-shot" | "repeatable";
    repeat_pattern?: "daily" | "weekly" | "monthly";
    repeat_interval?: number;
    end_date?: string;
    status: "active" | "completed" | "cancelled" | "inactive";
    created_at: string;
    updated_at: string;
}

interface ReminderData {
    title: string;
    description?: string;
    trigger_time: string;
    trigger_type: "one_time" | "recurring";
    type?: "one-shot" | "repeatable";
    repeat_pattern?: "daily" | "weekly" | "monthly";
    repeat_interval?: number;
    end_date?: string;
    status?: "active" | "completed" | "cancelled" | "inactive";
}

interface ReminderUpdates {
    title?: string;
    description?: string;
    trigger_time?: string;
    trigger_type?: "one_time" | "recurring";
    type?: "one-shot" | "repeatable";
    repeat_pattern?: "daily" | "weekly" | "monthly";
    repeat_interval?: number;
    end_date?: string | null;
    status?: "active" | "completed" | "cancelled" | "inactive";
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

declare global {
    interface Window {
        electron: {
            // === MEMORY OPERATIONS ===
            saveMemory: (data: { text: string; confidence?: number }) => void;
            updateMemory: (data: {
                id: string;
                updates: { text?: string; confidence?: number };
            }) => void;
            deleteMemory: (data: { id: string }) => void;
            clearAllMemories: () => void;
            listMemories: (query?: {
                minConfidence?: number;
                searchQuery?: string;
            }) => Promise<{
                memories?: Memory[];
                stats?: MemoryStats;
            }>;

            // === REMINDER OPERATIONS ===
            saveReminder: (data: ReminderData) => void;
            updateReminder: (data: {
                id: string;
                updates: ReminderUpdates;
            }) => void;
            deleteReminder: (data: { id: string }) => void;
            listReminders: () => Promise<EventsServiceResponse<Reminder[]>>;

            // === WORKSPACE OPERATIONS ===
            saveWorkspace: (data: {
                name?: string;
                description?: string;
                programs?: string[];
                links?: string[];
            }) => void;
            updateWorkspace: (data: {
                id: string;
                updates: {
                    name?: string;
                    description?: string;
                    programs?: string[];
                    links?: string[];
                };
            }) => void;
            deleteWorkspace: (data: { id: string }) => void;
            launchWorkspace: (data: { id: string }) => void;
            listWorkspaces: (query?: { searchQuery?: string }) => Promise<{
                stats?: WorkspaceStats;
                workspaces?: { status: string; data: Workspace[] };
            }>;

            // === AUTHENTICATION ===
            login: (credentials: LoginCredentials) => Promise<User>;
            register: (userData: RegisterData) => Promise<User>;
            logout: () => Promise<void>;
            getUserInfo: () => Promise<User>;
            getAuthStatus: () => Promise<{
                isAuthenticated: boolean;
            }>;

            // === SETTINGS ===
            getSetting: (key: string) => Promise<any>;
            getAllSettings: () => Promise<any>;
            updateSetting: (key: string, value: any) => void;

            // === WEATHER ===
            getWeather: (city?: string) => Promise<WeatherData>;

            getServerInitializationState: () => Promise<{
                initialized: boolean;
            }>;

            // === EVENT LISTENERS ===
            onServerInitializationChanged: (
                callback: (data: any) => void
            ) => void;
            onConnectionStateChanged: (callback: (data: any) => void) => void;
            onAuthenticationChanged: (
                callback: (data: {
                    isAuthenticated: boolean;
                    user: User | null;
                }) => void
            ) => void;
            removeServerInitializationChangedListener: (
                callback: (data: any) => void
            ) => void;
            removeConnectionStateChangedListener: (
                callback: (data: any) => void
            ) => void;
            removeAuthenticationChangedListener: (
                callback: (data: {
                    isAuthenticated: boolean;
                    user: User | null;
                }) => void
            ) => void;
        };
    }
}
