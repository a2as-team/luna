#!/usr/bin/env python3
"""
Memory management tools for Luna AI Agent
WebSocket-based communication with Electron main process
"""

import json
import uuid
import asyncio
from typing import List, Dict, Any, Optional

# Global WebSocket reference for communication (shared from util.py)
_current_websocket = None

# Global storage for pending responses (shared from util.py)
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

async def send_websocket_command(command_type: str, action: str, data: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Send a command to the main process via WebSocket.
    For 'list' and 'search' actions, waits for response with 5 second timeout.
    For other actions, fires and forgets.
    
    Args:
        command_type: The type of command (e.g., "memory_request")
        action: The specific action to perform (e.g., "save", "search", "list", "delete")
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
        
        # For 'list' and 'search' actions, wait for response
        if action in ["list", "search", "stats"]:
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
                    "data": response.get("data", {}),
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

async def search_memory(query: str) -> Dict[str, Any]:
    """
    Search through past conversations and memories. You should use this to search for any information about the user that may be relevant to the current request, and should also be called if searching Google does not work.
    If the user asks you if you remember certain information or facts, you MUST call this tool. Only say you don't remember something if this tool yields no results.
    
    Args:
        query: What to search your memories for.
        
    Returns:
        dict: {"status": "success|no_memories|error", "memories": formatted_memories, "message": Optional[error_message]}
    """
    search_data = {
        "query": query,
        "minConfidence": 0.3
    }
    
    # Send command via WebSocket and wait for response
    result = await send_websocket_command("memory_request", "search", search_data)
    
    if result.get("status") == "success":
        memories = result.get("data", {}).get("memories", [])
        
        if memories:
            # Format memories for display
            memory_context = "\n".join([
                f"- {memory['memory']} (confidence: {memory['confidence']:.2f})" 
                for memory in memories
            ])
            return {"status": "success", "memories": memory_context}
        else:
            return {"status": "no_memories", "message": "No relevant memories found"}
    else:
        return {"status": "error", "message": result.get("message", "Failed to search memories")}

async def save_memory(text: str) -> Dict[str, Any]:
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
    
    # Send command via WebSocket
    result = await send_websocket_command("memory_request", "save", memory_data)
    
    if result.get("status") == "success":
        return {"status": "success", "message": "Memory saved successfully"}
    else:
        return {"status": "error", "message": result.get("message", "Failed to save memory")}

async def get_all_memories() -> Dict[str, Any]:
    """
    Get all memories from the database.
        
    Returns:
        dict: {"status": "success|error", "memories": List[Dict], "message": Optional[error_message]}
    """
    # Send command via WebSocket and wait for response
    result = await send_websocket_command("memory_request", "list", {"minConfidence": 0.1})
    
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

async def modify_memory(memory_id: str, new_text: Optional[str], new_confidence: Optional[float]) -> Dict[str, Any]:
    """
    Modify an existing memory's content or confidence.
    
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
    
    # Send command via WebSocket
    result = await send_websocket_command("memory_request", "update", memory_data)
    
    if result.get("status") == "success":
        return {"status": "success", "message": f"Memory {memory_id} updated successfully"}
    else:
        return {"status": "error", "message": result.get("message", "Failed to update memory")}

async def reinforce_memory(memory_id: str, factor: Optional[float]) -> Dict[str, Any]:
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
    
    # Send command via WebSocket
    result = await send_websocket_command("memory_request", "reinforce", memory_data)
    return result

async def weaken_memory(memory_id: str, factor: Optional[float], auto_cleanup_threshold: Optional[float]) -> Dict[str, Any]:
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
    
    # Send command via WebSocket
    result = await send_websocket_command("memory_request", "weaken", memory_data)
    return result

async def delete_memory(memory_id: str) -> Dict[str, Any]:
    """
    Permanently delete a memory from the database.
    
    Args:
        memory_id: ID of the memory to delete
        
    Returns:
        dict: {"status": "success|error", "message": Optional[error_message]}
    """
    memory_data = {"id": memory_id}
    
    # Send command via WebSocket
    result = await send_websocket_command("memory_request", "delete", memory_data)
    return result

async def clear_all_memories() -> Dict[str, Any]:
    """
    Clear all memories from the database. Useful for debugging and cleanup.
    
    Returns:
        Dict containing the operation result
    """
    # Send command via WebSocket
    result = await send_websocket_command("memory_request", "clear_all", {})
    return result

async def log_tool_execution(tool_name: str, arguments: Dict[str, Any], result: str, context: Optional[str]) -> Dict[str, Any]:
    """
    Log a tool execution for pattern analysis.
    
    Args:
        tool_name: Name of the tool that was executed
        arguments: Arguments passed to the tool
        result: Result returned by the tool
        context: Optional context information
        
    Returns:
        Dict containing the operation result
    """
    execution_data = {
        "tool": tool_name,
        "arguments": arguments,
        "result": result,
        "context": context
    }
    
    # Send command via WebSocket
    result = await send_websocket_command("memory_request", "log_tool_execution", execution_data)
    return result

memory_tools = [
    search_memory,
    save_memory,
    get_all_memories,
    modify_memory,
    reinforce_memory,
    weaken_memory,
    delete_memory,
    clear_all_memories,
    log_tool_execution,
]
