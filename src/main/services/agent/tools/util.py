#!/usr/bin/env python3
"""
Utility tools for Luna AI Agent
Memory management and tool execution helpers
"""

import json
import uuid
import asyncio
from typing import List, Dict, Any, Optional
from datetime import datetime

from ..memory.memory_database import MemoryDatabase

# Get singleton memory database instance - handles both memories and tool executions
memory_db = MemoryDatabase.get_instance()

# Global WebSocket reference for communication
_current_websocket = None

# Global storage for pending responses
_pending_responses: Dict[str, asyncio.Future] = {}

def set_websocket_connection(websocket):
    """Called by WebSocketServer to provide WebSocket reference to tools"""
    global _current_websocket
    _current_websocket = websocket

def handle_websocket_response(response_data: Dict[str, Any]):
    """Handle incoming WebSocket response and resolve pending futures"""
    global _pending_responses
    
    request_id = response_data.get("request_id")
    if request_id and request_id in _pending_responses:
        future = _pending_responses.pop(request_id)
        if not future.done():
            future.set_result(response_data)

async def send_websocket_command(command_type: str, action: str, data: Dict[str, Any] = None) -> Dict[str, Any]:
    """
    Send a command to the main process via WebSocket.
    For 'list' actions (like get_reminders), waits for response with 5 second timeout.
    For other actions, fires and forgets.
    
    Args:
        command_type: The type of command (e.g., "reminder_request", "settings_request")
        action: The specific action to perform (e.g., "save", "list", "update", "delete")
        data: Optional data payload for the command
        
    Returns:
        dict: {"status": "success|error", "message": Optional[error_message], "data": Optional[response_data]}
    """
    global _current_websocket, _pending_responses
    
    if not _current_websocket:
        return {"status": "error", "message": "No WebSocket connection available"}
    
    try:
        request_id = str(uuid.uuid4())
        message = {
            "type": command_type,
            "action": action,
            "data": data or {},
            "request_id": request_id
        }
        
        # For 'list' actions (like get_reminders), wait for response
        if action == "list":
            # Create a future to wait for the response
            response_future = asyncio.Future()
            _pending_responses[request_id] = response_future
            
            try:
                # Send the message
                await _current_websocket.send_text(json.dumps(message))
                
                # Wait for response with 5 second timeout
                response = await asyncio.wait_for(response_future, timeout=5.0)
                
                # Check if the response indicates an error
                if response.get("status") == "error":
                    return {
                        "status": "error",
                        "message": response.get("message", "Unknown error from frontend")
                    }
                
                # Return the response data
                return {
                    "status": "success", 
                    "data": response.get("data", []),
                    "message": response.get("message", "Data retrieved successfully")
                }
                
            except asyncio.TimeoutError:
                # Clean up the pending response
                _pending_responses.pop(request_id, None)
                return {"status": "error", "message": "Timeout waiting for response"}
            except Exception as e:
                # Clean up the pending response
                _pending_responses.pop(request_id, None)
                raise e
        
        else:
            # For other actions (save, update, delete), fire and forget
            await _current_websocket.send_text(json.dumps(message))
            return {"status": "success", "message": "Command sent"}
        
    except Exception as e:
        print(f"Error sending WebSocket command: {e}")
        return {"status": "error", "message": f"Failed to send command: {str(e)}"}

def get_current_datetime() -> str:
    """
    Get the current date and time in ISO format using the system's local timezone.
    Use this tool whenever you need to know the current time for scheduling reminders,
    calculating relative times (like "in 2 hours", "tomorrow", "next week"), or 
    understanding temporal context.
    
    Returns:
        str: Current datetime in ISO format with local timezone (e.g., "2025-08-18T14:30:00-05:00")
        
    Example:
        - get_current_datetime() -> "2025-08-18T14:30:00-05:00"
        - Use this as reference for "remind me in 2 hours" -> add 2 hours to this time
        - Use this for "remind me tomorrow at 9 AM" -> next day at 9:00 AM
    """
    # Get current local time with timezone info
    current_time = datetime.now()
    # Return in ISO format with local timezone offset
    return current_time.isoformat()

def search_memory(query: str) -> Dict[str, Any]:
    """
    Search through past conversations and memories. You should use this to search for any information about the user that may be relevant to the current request, and should also be called if searching Google does not work.
    If the user asks you if you remember certain information or facts, you MUST call this tool. Only say you don't remember something if this tool yields no results.
    
    Args:
        query: What to search your memories for.
        
    Returns:
        dict: {"status": "success|no_memories|error", "memories": formatted_memories, "message": Optional[error_message]}
    """
    try:
        memories = memory_db.search_similar_memories(query, min_confidence=0.3)
        
        if memories:
            # Format memories for display
            memory_context = "\n".join([
                f"- {memory['memory']} (confidence: {memory['confidence']:.2f})" 
                for memory in memories
            ])
            return {"status": "success", "memories": memory_context}
        else:
            return {"status": "no_memories", "message": "No relevant memories found"}
        
    except Exception as e:
        print(f"Error searching memory: {e}")
        return {"status": "error", "message": f"Failed to search memory: {str(e)}"}


def save_memory(text: str) -> Dict[str, Any]:
    """
    Save important information to memory. This can include any preferences the user mentions 
    as well as general context knowledge that may be useful in a future conversation.
    
    Args:
        text: The information to save to memory

    Returns:
        dict: {"status": "success|error", "message": Optional[error_message]}
    """
    try:
        memory_id = memory_db.add_memory(
            memory=text,
            confidence=0.5  # Start with medium confidence
        )
        
        return {"status": "success", "id": memory_id}
        
    except Exception as e:
        print(f"Error saving memory: {e}")
        return {"status": "error", "message": str(e)}


def get_all_memories() -> Dict[str, Any]:
    """
    Get all memories from the database.
    
    Args:
        user_id: The user ID to get memories for (maintained for compatibility)
        
    Returns:
        dict: {"status": "success|error", "memories": List[Dict], "message": Optional[error_message]}
    """
    try:
        memories = memory_db.get_memories(min_confidence=0.1)  # Get almost all memories
        
        return {"status": "success", "memories": memories, "count": len(memories)}
        
    except Exception as e:
        print(f"Error retrieving memories: {e}")
        return {"status": "error", "message": str(e), "memories": []}


def modify_memory(memory_id: int, new_text: str, new_confidence: Optional[float]) -> Dict[str, Any]:
    """
    Modify an existing memory's content or confidence.
    
    Args:
        memory_id: ID of the memory to modify
        new_text: New memory text (optional)
        new_confidence: New confidence score (optional, 0.0-1.0)
        
    Returns:
        dict: {"status": "success|error", "message": Optional[error_message]}
    """
    # Check if memory exists by trying to get it
    memories = memory_db.get_memories(min_confidence=0.0)
    memory_exists = any(m['id'] == memory_id for m in memories)
    
    if not memory_exists:
        return {"status": "error", "message": f"Memory with ID {memory_id} not found"}
    
    # Use MemoryDatabase's built-in methods where possible
    if new_confidence is not None:
        if not 0.0 <= new_confidence <= 1.0:
            return {"status": "error", "message": "Confidence must be between 0.0 and 1.0"}
        
        # Get current memory to check current confidence
        current_memory = next((m for m in memories if m['id'] == memory_id), None)
        current_conf = current_memory['confidence']
        
        if new_confidence > current_conf:
            # Reinforce to increase confidence
            factor = (new_confidence - current_conf) / (1.0 - current_conf) if current_conf < 1.0 else 0
            memory_db.reinforce_memory(memory_id, factor)
        elif new_confidence < current_conf:
            # Weaken to decrease confidence
            factor = (current_conf - new_confidence) / current_conf if current_conf > 0 else 0
            memory_db.weaken_memory(memory_id, factor)
    
    # Update text using the new method
    if new_text is not None:
        success = memory_db.update_memory_content(memory_id, new_text)
        if not success:
            return {"status": "error", "message": "Failed to update memory content"}
    
    return {"status": "success", "message": f"Memory {memory_id} updated successfully"}


def delete_memory(memory_id: int) -> Dict[str, Any]:
    """
    Permanently delete a memory from the database.
    
    Args:
        memory_id: ID of the memory to delete
        
    Returns:
        dict: {"status": "success|error", "message": Optional[error_message]}
    """
    # Check if memory exists
    memories = memory_db.get_memories(min_confidence=0.0)
    memory_exists = any(m['id'] == memory_id for m in memories)
    
    if not memory_exists:
        return {"status": "error", "message": f"Memory with ID {memory_id} not found"}
    
    # Use weaken_memory with factor 1.0 to force deletion
    result = memory_db.weaken_memory(memory_id, factor=1.0, auto_cleanup_threshold=1.0)
    
    if result == "deleted":
        return {"status": "success", "message": f"Memory {memory_id} deleted successfully"}
    else:
        return {"status": "error", "message": f"Failed to delete memory {memory_id}"}


def stop_streaming(function_name: str):
    """Stop the streaming

    Args:
        function_name: The name of the streaming function to stop.
    """
    pass


def end_conversation_session():
    """End the current conversation session gracefully when the user indicates they are finished.
    
    Use this tool when you detect that the user's conversation has naturally concluded. 
    Look for these conversational cues:
    
    **Clear Ending Signals:**
    - "Thanks, that's all I needed"
    - "Perfect, goodbye" / "Bye" / "See you later"
    - "That solved my problem, thank you"
    - "I'm done for now" / "I'm all set"
    - "Great, I have everything I need"
    
    **Satisfaction & Closure:**
    - User expresses satisfaction with your help
    - Problem has been completely resolved
    - User thanks you and doesn't ask follow-up questions
    - User indicates they're leaving or ending the session
    
    **When NOT to use:**
    - User asks follow-up questions
    - User seems to want to continue the conversation
    - You're in the middle of a multi-step task
    - User hasn't expressed satisfaction or closure
    
    This will mark the session for graceful closure after you finish your current response.
    The session will end after you complete your turn (e.g., saying "You're welcome, goodbye!").
    """
    print("ENDING CONVERSATION")
    return "Session marked for graceful closure after current response completes."


async def save_reminder(title: str, description: str, trigger_time: str, repeat_pattern: Optional[str] = None) -> Dict[str, Any]:
    """
    Create a new reminder for the user that will trigger at the specified time.
    
    Use this tool when the user asks you to remind them of something at a specific time.
    IMPORTANT: Always call get_current_datetime() first to get the current time as reference
    when parsing relative time expressions like "in 2 hours", "tomorrow", "next week".
    
    Args:
        title: Brief title for the reminder (e.g., "call mom", "take medication")
        description: More detailed description of what to remind about
        trigger_time: When to trigger the reminder in ISO 8601 format (e.g., "2025-08-18T18:00:00Z")
        repeat_pattern: Optional repeat pattern: "daily", "weekly", "monthly", or None for one-shot
        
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
        
        # Send command via WebSocket
        result = await send_websocket_command("reminder_request", "save", reminder_data)
        return result
            
    except Exception as e:
        print(f"Error in save_reminder: {e}")
        return {"status": "error", "message": f"Failed to save reminder: {str(e)}"}


async def get_reminders() -> Dict[str, Any]:
    """
    Retrieve all of the user's reminders to provide context or help manage them.
    
    Use this tool when:
    - User asks "What reminders do I have?"
    - User wants to see their scheduled reminders
    - You need context about existing reminders before creating new ones
    - User asks to modify or delete existing reminders
    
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
        # Send command via WebSocket and wait for response
        result = await send_websocket_command("reminder_request", "list", {})
        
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
        print(f"Error in get_reminders: {e}")
        return {"status": "error", "message": f"Failed to get reminders: {str(e)}"}


async def update_reminder(reminder_id: str, updates: Dict[str, Any], original_reminder: Dict[str, Any]) -> Dict[str, Any]:
    """
    Update an existing reminder's properties.
    
    Use this tool when the user wants to modify an existing reminder.
    First call get_reminders() to see available reminders and their IDs.
    
    Args:
        reminder_id: The ID of the reminder to update
        updates: Dictionary of fields to update (title, description, trigger_time, status, etc.)
        original_reminder: Optional original reminder data (used for validation when updating trigger_time)
        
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
        
        # Send command via WebSocket
        result = await send_websocket_command("reminder_request", "update", request_data)
        return result
            
    except Exception as e:
        print(f"Error in update_reminder: {e}")
        return {"status": "error", "message": f"Failed to update reminder: {str(e)}"}


async def delete_reminder(reminder_id: str) -> Dict[str, Any]:
    """
    Permanently delete a reminder.
    
    Use this tool when the user wants to remove a reminder completely.
    First call get_reminders() to see available reminders and their IDs.
    
    Args:
        reminder_id: The ID of the reminder to delete
        
    Returns:
        dict: {"status": "success|error", "message": Optional[error_message]}
        
    Examples:
        - User: "Delete my reminder about calling mom"
        - First get_reminders(), find the reminder, then:
        - delete_reminder("uuid-123")
    """
    try:
        if not reminder_id:
            return {"status": "error", "message": "Reminder ID is required"}
        
        request_data = {"reminder_id": reminder_id}
        
        # Send command via WebSocket
        result = await send_websocket_command("reminder_request", "delete", request_data)
        return result
            
    except Exception as e:
        print(f"Error in delete_reminder: {e}")
        return {"status": "error", "message": f"Failed to delete reminder: {str(e)}"}


# Export the tools
util_tools = [
    get_current_datetime,
    search_memory,
    save_memory,
    get_all_memories,
    modify_memory,
    delete_memory,
    stop_streaming,
    end_conversation_session,
    save_reminder,
    get_reminders,
    update_reminder,
    delete_reminder
]