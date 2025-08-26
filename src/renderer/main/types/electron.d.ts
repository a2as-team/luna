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

interface AutomationResponse {
    success: boolean;
    error?: string;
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
            // === IPC COMMUNICATION ===
            send: (
                channel: "show-orb" | "hide-orb" | "update-setting",
                ...args: any[]
            ) => void;
            receive: (
                channel: "error" | "start-proactive-session",
                func: (...args: any[]) => void
            ) => void;
            removeListener: (channel: string) => void;
            invoke: (name: string, ...args: any[]) => Promise<any>;

            // === BASIC SERVICES ===
            reportError: (error: string, source: string) => Promise<void>;
            getAsset: (
                assetName: string,
                assetType?: string | null
            ) => Promise<string>;
            getKey: (keyName: string) => Promise<string | null>;

            // === SETTINGS ===
            getAllSettings: () => Promise<any>;
            getSetting: (key: string) => Promise<any>;
            updateSetting: (key: string, value: any) => void;

            // === SCREEN CAPTURE ===
            getScreenSources: () => Promise<ScreenSource[]>;
            getPrimaryScreenSource: () => Promise<ScreenSource>;

            // === REMINDERS ===
            // Direct service responses (not wrapped by events service)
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
            // Events service wrapped responses
            handleWorkspaceRequest: (data: WorkspaceRequestData) => Promise<
                EventsServiceResponse<{
                    workspaces?: Workspace[];
                    workspace?: Workspace;
                    stats?: WorkspaceStats;
                    total?: number;
                }>
            >;

            // === MEMORY ===
            // Events service wrapped responses
            handleMemoryRequest: (data: MemoryRequestData) => Promise<
                EventsServiceResponse<{
                    memories?: Memory[];
                    memory?: Memory;
                    stats?: MemoryStats;
                    total?: number;
                }>
            >;

            getMCPPortMapping: () => Promise<Record<string, number>>;

            // === TEXT OVERLAY ===
            // Separate handlers (not in events service)
            showTextOverlay: (data: {
                text: string;
                position: { x: number; y: number };
            }) => Promise<void>;
            hideTextOverlay: () => Promise<void>;
            onShowTextOverlay: (
                callback: (data: {
                    text: string;
                    position: { x: number; y: number };
                }) => void
            ) => () => void;
            onHideTextOverlay: (callback: () => void) => () => void;

            // === AUTOMATION ===
            // Direct service response (not wrapped by events service)
            automationReplaceText: (
                newText: string
            ) => Promise<AutomationResponse>;
        };
    }
}
