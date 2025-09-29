#!/usr/bin/env python3
"""
Memory management tools for Luna AI Agent
WebSocket-based communication with Electron main process
"""
from http import client
from typing import Dict, Any, Optional
from google.adk.tools import ToolContext
from ...util.websocket_communication import send_websocket_command

async def save_memory(text: str, tool_context: ToolContext) -> Dict[str, Any]:
    """
    Save important information to memory. This can include any preferences the user mentions 
    as well as general context knowledge that may be useful in a future conversation.
    
    Args:
        text: The information to save to memory

    Returns:
        dict: {"status": "success|error", "message": Optional[error_message]}
    """
    memory_data = {
        "text": text,
        "confidence": 0.5  # Start with medium confidence
    }
    
    client_id = tool_context.state.get("client_id")
    
    # Send command via WebSocket
    result = await send_websocket_command("memory_request", "save", memory_data, client_id)
    
    if result.get("status") == "success":
        return {"status": "success", "message": "Memory saved successfully"}
    else:
        return {"status": "error", "message": result.get("message", "Failed to save memory")}

async def get_all_memories(tool_context: ToolContext) -> Dict[str, Any]:
    """
    Get all memories about the user from past conversations and memories. You should use this to search for any information about the user that may be relevant to the current request, and should also be called if searching Google does not work.
    If the user asks you if you remember certain information or facts, you MUST call this tool. Only say you don't remember something if this tool yields no results.
    
    Returns:
        dict: {"status": "success|error", "memories": List[Dict], "message": Optional[error_message]}
    """
    client_id = tool_context.state.get("client_id")
    
    result = await send_websocket_command("memory_request", "list", {"minConfidence": 0.1}, client_id)
    
    if result.get("status") == "success":
        # Return in the expected format with memories data
        return {
            "status": "success",
            "memories": result.get("data", {}).get("memories", []),
            "count": result.get("data", {}).get("total", 0),
            "message": result.get("message", "Memories retrieved successfully")
        }
    else:
        return {"status": "error", "message": result.get("message", "Failed to retrieve memories"), "memories": []}

async def modify_memory(memory_id: str, new_text: Optional[str], new_confidence: Optional[float], tool_context: ToolContext) -> Dict[str, Any]:
    """
    Modify an existing memory's content or confidence. You should run get_all_memories first to fetch the relevant memory's ID, unless you already know it.
    
    Args:
        memory_id: ID of the memory to modify
        new_text: New memory text (optional)
        new_confidence: New confidence score (optional, 0.0-1.0)
        
    Returns:
        dict: {"status": "success|error", "message": Optional[error_message]}
    """
    if new_confidence is not None and (new_confidence < 0.0 or new_confidence > 1.0):
        return {"status": "error", "message": "Confidence must be between 0.0 and 1.0"}
    
    updates = {}
    if new_text is not None:
        updates["text"] = new_text
    if new_confidence is not None:
        updates["confidence"] = new_confidence
    
    if not updates:
        return {"status": "error", "message": "No updates provided"}
    
    memory_data = {
        "id": memory_id,
        "updates": updates
    }
    
    client_id = tool_context.state.get("client_id")
    
    # Send command via WebSocket
    result = await send_websocket_command("memory_request", "update", memory_data, client_id)
    
    if result.get("status") == "success":
        return {"status": "success", "message": f"Memory {memory_id} updated successfully"}
    else:
        return {"status": "error", "message": result.get("message", "Failed to update memory")}

async def reinforce_memory(memory_id: str, factor: Optional[float], tool_context: ToolContext) -> Dict[str, Any]:
    """
    Reinforce a memory by increasing its confidence.
    
    Args:
        memory_id: ID of the memory to reinforce
        factor: Reinforcement factor (0.0-1.0)
        
    Returns:
        dict: {"status": "success|error", "message": Optional[error_message]}
    """
    # Use default value if not provided
    if factor is None:
        factor = 0.1
        
    memory_data = {
        "id": memory_id,
        "factor": factor
    }
    
    client_id = tool_context.state.get("client_id")
    
    # Send command via WebSocket
    result = await send_websocket_command("memory_request", "reinforce", memory_data, client_id)
    return result

async def weaken_memory(memory_id: str, factor: Optional[float], auto_cleanup_threshold: Optional[float], tool_context: ToolContext) -> Dict[str, Any]:
    """
    Weaken a memory by decreasing its confidence.
    
    Args:
        memory_id: ID of the memory to weaken
        factor: Weakening factor (0.0-1.0)
        auto_cleanup_threshold: Auto-delete if confidence drops below this
        
    Returns:
        dict: {"status": "success|error", "message": Optional[error_message]}
    """
    # Use default values if not provided
    if factor is None:
        factor = 0.2
    if auto_cleanup_threshold is None:
        auto_cleanup_threshold = 0.1
        
    memory_data = {
        "id": memory_id,
        "factor": factor,
        "autoCleanupThreshold": auto_cleanup_threshold
    }
    
    client_id = tool_context.state.get("client_id")
    
    # Send command via WebSocket
    result = await send_websocket_command("memory_request", "weaken", memory_data, client_id)
    return result

async def delete_memory(memory_id: str, tool_context: ToolContext) -> Dict[str, Any]:
    """
    Permanently delete a memory from the database.
    
    Args:
        memory_id: ID of the memory to delete
        
    Returns:
        dict: {"status": "success|error", "message": Optional[error_message]}
    """
    memory_data = {"id": memory_id}
    
    client_id = tool_context.state.get("client_id")
    
    # Send command via WebSocket
    result = await send_websocket_command("memory_request", "delete", memory_data, client_id)
    return result

async def clear_all_memories(tool_context: ToolContext) -> Dict[str, Any]:
    """
    Clear all memories from the database. Useful for debugging and cleanup.
    
    Returns:
        Dict containing the operation result
    """
    client_id = tool_context.state.get("client_id")
    
    # Send command via WebSocket
    result = await send_websocket_command("memory_request", "clear_all", {}, client_id)
    return result

memory_tools = [
    save_memory,
    get_all_memories,
    modify_memory,
    reinforce_memory,
    weaken_memory,
    delete_memory,
    clear_all_memories,
]

#!/usr/bin/env python3
"""
Reminder management tools for Luna AI Agent
"""
from typing import Dict, Any, Optional
from datetime import datetime
from google.adk.tools import ToolContext

from ...util.websocket_communication import send_websocket_command

async def save_reminder(tool_context: ToolContext, title: str, description: str, trigger_time: str, repeat_pattern: Optional[str] = None) -> Dict[str, Any]:
    """
    Create a new reminder for the user that will trigger at the specified time. If a repeat pattern is not explicitly stated (e.g. weekly), assume the user means a one-shot reminder.
    
    Use this tool when the user asks you to remind them of something at a specific time.
    IMPORTANT: Always call get_current_datetime() first to get the current time as reference
    when parsing relative time expressions like "in 2 hours", "tomorrow", "next week".
    
    Args:
        title: Brief title for the reminder (e.g., "call mom", "take medication")
        description: More detailed description of what to remind about
        trigger_time: When to trigger the reminder in ISO 8601 format (e.g., "2025-08-18T18:00:00Z")
        repeat_pattern: Optional repeat pattern: "daily", "weekly", "monthly", or None for one-shot
        tool_context: ADK ToolContext containing client_id in state
        
    Returns:
        dict: {"status": "success|error", "reminder": reminder_object, "message": Optional[error_message]}
        
    Examples:
        - User: "Remind me to call my mom at 6 PM"
        - First call get_current_datetime() to know today's date
        - save_reminder("call mom", "Call mom", "2025-08-18T18:00:00Z")
        
        - User: "Remind me to take my vitamins every morning at 8 AM"
        - save_reminder("take vitamins", "Take daily vitamins", "2025-08-19T08:00:00Z", "daily")
        
        - User: "Remind me in 2 hours to check my email"
        - First call get_current_datetime() to get current time, then add 2 hours
        - save_reminder("check email", "Check email", "2025-08-18T16:30:00Z")
    """
    try:
        # Extract client_id from ToolContext
        client_id = tool_context.state.get("client_id")
        if not client_id:
            return {"status": "error", "message": "Client ID not found in ToolContext"}
        
        # Validate ISO 8601 format and check if time is in the future
        try:
            trigger_datetime = datetime.fromisoformat(trigger_time.replace('Z', '+00:00'))
            current_datetime = datetime.now()
            
            # For one-shot reminders, ensure the trigger time is in the future
            if not repeat_pattern and trigger_datetime <= current_datetime:
                return {"status": "error", "message": "Cannot set reminder for a time in the past. Please choose a future date and time."}
                
        except ValueError:
            return {"status": "error", "message": "Invalid datetime format. Use ISO 8601 format (e.g., '2025-08-18T18:00:00Z')"}
        
        reminder_data = {
            "title": title,
            "description": description,
            "trigger_time": trigger_time,
            "type": "repeatable" if repeat_pattern else "one-shot",
            "repeat_pattern": repeat_pattern,
            "status": "active"
        }
        
        # Send command via WebSocket with client_id
        result = await send_websocket_command("reminder_request", "save", reminder_data, client_id)
        return result
            
    except Exception as e:
        return {"status": "error", "message": f"Failed to save reminder: {str(e)}"}


async def get_reminders(tool_context: ToolContext) -> Dict[str, Any]:
    """
    Retrieve all of the user's reminders to provide context or help manage them.
    
    Use this tool when:
    - User asks "What reminders do I have?"
    - User wants to see their scheduled reminders
    - You need context about existing reminders before creating new ones
    - User asks to modify or delete existing reminders
    
    Args:
        tool_context: ADK ToolContext containing client_id in state
        
    Returns:
        dict: {"status": "success|error", "reminders": List[reminder_objects], "message": Optional[error_message]}
        
    Example reminder object:
        {
            "id": "uuid-123",
            "title": "call mom",
            "description": "Call mom",
            "trigger_time": "2025-08-18T18:00:00Z",
            "type": "one-shot",
            "status": "active",
            "created_at": "2025-08-18T10:00:00Z"
        }
    """
    try:
        # Extract client_id from ToolContext
        client_id = tool_context.state.get("client_id")
        if not client_id:
            return {"status": "error", "message": "Client ID not found in ToolContext"}
        
        # Send command via WebSocket and wait for response
        result = await send_websocket_command("reminder_request", "list", {}, client_id)
        
        if result.get("status") == "success":
            # Return in the expected format with reminders data
            return {
                "status": "success",
                "reminders": result.get("data", []),
                "message": result.get("message", "Reminders retrieved successfully")
            }
        else:
            return result
            
    except Exception as e:
        return {"status": "error", "message": f"Failed to get reminders: {str(e)}"}


async def update_reminder(reminder_id: str, updates: Dict[str, Any], original_reminder: Optional[Dict[str, Any]], tool_context: ToolContext) -> Dict[str, Any]:
    """
    Update an existing reminder's properties.
    
    Use this tool when the user wants to modify an existing reminder.
    First call get_reminders() to see available reminders and their IDs.
    
    Args:
        reminder_id: The ID of the reminder to update
        updates: Dictionary of fields to update (title, description, trigger_time, status, etc.)
        original_reminder: Optional original reminder data (used for validation when updating trigger_time)
        tool_context: ADK ToolContext containing client_id in state
        
    Returns:
        dict: {"status": "success|error", "reminder": updated_reminder, "message": Optional[error_message]}
        
    Examples:
        - User: "Change my 6 PM reminder to 7 PM"
        - First get_reminders(), find the reminder, then:
        - update_reminder("uuid-123", {"trigger_time": "2025-08-18T19:00:00Z"}, original_reminder)
        
        - User: "Disable my daily vitamin reminder"
        - update_reminder("uuid-456", {"status": "inactive"})
    """
    try:
        # Extract client_id from ToolContext
        client_id = tool_context.state.get("client_id")
        if not client_id:
            return {"status": "error", "message": "Client ID not found in ToolContext"}
        
        if not reminder_id:
            return {"status": "error", "message": "Reminder ID is required"}
        
        # Validate trigger_time if it's being updated
        if "trigger_time" in updates:
            try:
                trigger_datetime = datetime.fromisoformat(updates["trigger_time"].replace('Z', '+00:00'))
                current_datetime = datetime.now()
                
                # For one-shot reminders, ensure the trigger time is in the future
                # Check if this is a one-shot reminder using original reminder data
                is_one_shot = (original_reminder and 
                             original_reminder.get("type") == "one-shot" and 
                             not original_reminder.get("repeat_pattern"))
                
                if is_one_shot and trigger_datetime <= current_datetime:
                    return {"status": "error", "message": "Cannot set reminder for a time in the past. Please choose a future date and time."}
                    
            except ValueError:
                return {"status": "error", "message": "Invalid datetime format. Use ISO 8601 format (e.g., '2025-08-18T18:00:00Z')"}
        
        request_data = {
            "reminder_id": reminder_id,
            "updates": updates
        }
        
        # Send command via WebSocket with client_id
        result = await send_websocket_command("reminder_request", "update", request_data, client_id)
        return result
            
    except Exception as e:
        return {"status": "error", "message": f"Failed to update reminder: {str(e)}"}


async def delete_reminder(reminder_id: str, tool_context: ToolContext) -> Dict[str, Any]:
    """
    Permanently delete a reminder.
    
    Use this tool when the user wants to remove a reminder completely.
    First call get_reminders() to see available reminders and their IDs.
    
    Args:
        reminder_id: The ID of the reminder to delete
        tool_context: ADK ToolContext containing client_id in state
        
    Returns:
        dict: {"status": "success|error", "message": Optional[error_message]}
        
    Examples:
        - User: "Delete my reminder about calling mom"
        - First get_reminders(), find the reminder, then:
        - delete_reminder("uuid-123")
    """
    try:
        # Extract client_id from ToolContext
        client_id = tool_context.state.get("client_id")
        if not client_id:
            return {"status": "error", "message": "Client ID not found in ToolContext"}
        
        if not reminder_id:
            return {"status": "error", "message": "Reminder ID is required"}
        
        request_data = {"reminder_id": reminder_id}
        
        # Send command via WebSocket with client_id
        result = await send_websocket_command("reminder_request", "delete", request_data, client_id)
        return result
            
    except Exception as e:
        return {"status": "error", "message": f"Failed to delete reminder: {str(e)}"}


# Export reminder tools
reminder_tools = [
    save_reminder,
    get_reminders,
    update_reminder,
    delete_reminder
]

#!/usr/bin/env python3
"""
Workspace management tools for Luna AI Agent
WebSocket-based communication with Electron main process
"""
from typing import List, Dict, Any, Optional
from google.adk.tools import ToolContext
from ...util.websocket_communication import send_websocket_command

async def create_workspace(name: str, programs: Optional[List[str]] = None, description: Optional[str] = None, links: Optional[List[str]] = None, tool_context: ToolContext = None) -> Dict[str, Any]:
    """
    Create a new workspace by finding and saving the specified programs and browser links.
    The workspace is saved to the database for future use. Use launch_workspace() to actually launch it.

    After creating the workspace, ask the user: "Would you like me to launch this workspace now?"
    If they say yes, use launch_workspace() to start the programs and open the links.
    
    Args:
        name: Name for the workspace
        programs: List of program names to search for and include in the workspace (optional)
        description: Optional description for the workspace
        links: List of browser links/URLs to open in the default browser (optional)

    Returns:
        Dict containing workspace creation results (does not launch programs/links)
    """
    workspace_data = {
        "programs": programs or [],
        "name": name,
        "description": description,
        "links": links or []
    }
    
    client_id = tool_context.state.get("client_id") if tool_context else None
    
    # Send command via WebSocket
    result = await send_websocket_command("workspace_request", "create", workspace_data, client_id)
    return result

async def launch_workspace(name: str, tool_context: ToolContext = None) -> Dict[str, Any]:
    """
    Launch an existing workspace by name.
    
    Args:
        name: Name of the workspace to launch
        
    Returns:
        Dict containing launch results
    """
    workspace_data = {"name": name}
    
    client_id = tool_context.state.get("client_id") if tool_context else None
    
    # Send command via WebSocket
    result = await send_websocket_command("workspace_request", "launch", workspace_data, client_id)
    return result

async def list_workspaces(tool_context: ToolContext = None) -> Dict[str, Any]:
    """
    List all saved workspaces.
    
    Returns:
        Dict containing list of workspaces
    """
    client_id = tool_context.state.get("client_id") if tool_context else None
    
    # Send command via WebSocket and wait for response
    result = await send_websocket_command("workspace_request", "list", {}, client_id)
    
    if result.get("status") == "success":
        # Return in the expected format with workspaces data
        return {
            "status": "success",
            "workspaces": result.get("data", {}).get("workspaces", []),
            "total": result.get("data", {}).get("total", 0),
            "message": result.get("message", "Workspaces retrieved successfully")
        }
    else:
        return result

async def search_workspaces(query: str, tool_context: ToolContext = None) -> Dict[str, Any]:
    """
    Search for workspaces by name, description, programs, or links.
    
    Args:
        query: Search query
        
    Returns:
        Dict containing search results
    """
    search_data = {"query": query}
    
    client_id = tool_context.state.get("client_id") if tool_context else None
    
    # Send command via WebSocket and wait for response
    result = await send_websocket_command("workspace_request", "search", search_data, client_id)
    
    if result.get("status") == "success":
        # Return in the expected format with search results
        return {
            "status": "success",
            "query": query,
            "workspaces": result.get("data", {}).get("workspaces", []),
            "total": result.get("data", {}).get("total", 0),
            "message": result.get("message", "Search completed successfully")
        }
    else:
        return result

async def delete_workspace(name: str, tool_context: ToolContext = None) -> Dict[str, Any]:
    """
    Delete a workspace by name.
    
    Args:
        name: Name of the workspace to delete
        
    Returns:
        Dict containing deletion result
    """
    workspace_data = {"name": name}
    
    client_id = tool_context.state.get("client_id") if tool_context else None
    
    # Send command via WebSocket
    result = await send_websocket_command("workspace_request", "delete", workspace_data, client_id)
    return result

async def clear_all_workspaces(tool_context: ToolContext = None) -> Dict[str, Any]:
    """
    Clear all workspaces from the database. Useful for debugging and cleanup.
    
    Returns:
        Dict containing the operation result
    """
    client_id = tool_context.state.get("client_id") if tool_context else None
    
    # Send command via WebSocket
    result = await send_websocket_command("workspace_request", "clear_all", {}, client_id)
    return result

async def get_workspace_stats(tool_context: ToolContext = None) -> Dict[str, Any]:
    """
    Get statistics about the workspace database for debugging.
    
    Returns:
        Dict containing workspace statistics
    """
    client_id = tool_context.state.get("client_id") if tool_context else None
    
    # Send command via WebSocket and wait for response
    result = await send_websocket_command("workspace_request", "stats", {}, client_id)
    
    if result.get("status") == "success":
        # Return in the expected format with stats data
        return {
            "status": "success",
            "stats": result.get("data", {}),
            "message": result.get("message", "Stats retrieved successfully")
        }
    else:
        return result

# Export workspace tools
workspace_tools = [
    create_workspace,
    launch_workspace,
    list_workspaces,
    search_workspaces,
    delete_workspace,
    clear_all_workspaces,
    get_workspace_stats
]
