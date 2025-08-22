#!/usr/bin/env python3
"""
Workspace management tools for Luna AI Agent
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

async def send_websocket_command(command_type: str, action: str, data: Dict[str, Any] = None) -> Dict[str, Any]:
    """
    Send a command to the main process via WebSocket.
    For 'list' actions, waits for response with 5 second timeout.
    For other actions, fires and forgets.
    
    Args:
        command_type: The type of command (e.g., "workspace_request")
        action: The specific action to perform (e.g., "create", "launch", "list", "delete")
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
            # For other actions (create, launch, delete), fire and forget
            await _current_websocket.send_text(json.dumps(message))
            return {"status": "success", "message": "Command sent"}
        
    except Exception as e:
        print(f"Error sending WebSocket command: {e}")
        return {"status": "error", "message": f"Failed to send command: {str(e)}"}

async def create_workspace(programs: List[str], name: Optional[str] = None, description: Optional[str] = None, links: Optional[List[str]] = None) -> Dict[str, Any]:
    """
    Create a new workspace by finding and saving the specified programs and browser links.
    The workspace is saved to the database for future use. Use launch_workspace() to actually launch it.

    After creating the workspace, ask the user: "Would you like me to launch this workspace now?"
    If they say yes, use launch_workspace() to start the programs and open the links.
    
    Args:
        programs: List of program names to search for and include in the workspace
        name: Optional name for the workspace (auto-generated if not provided)
        description: Optional description for the workspace
        links: Optional list of browser links/URLs to open in the default browser
        
    Returns:
        Dict containing workspace creation results (does not launch programs/links)
    """
    workspace_data = {
        "programs": programs or [],
        "name": name,
        "description": description,
        "links": links or []
    }
    
    # Send command via WebSocket
    result = await send_websocket_command("workspace_request", "create", workspace_data)
    return result

async def launch_workspace(name: str) -> Dict[str, Any]:
    """
    Launch an existing workspace by name.
    
    Args:
        name: Name of the workspace to launch
        
    Returns:
        Dict containing launch results
    """
    workspace_data = {"name": name}
    
    # Send command via WebSocket
    result = await send_websocket_command("workspace_request", "launch", workspace_data)
    return result

async def list_workspaces() -> Dict[str, Any]:
    """
    List all saved workspaces.
    
    Returns:
        Dict containing list of workspaces
    """
    # Send command via WebSocket and wait for response
    result = await send_websocket_command("workspace_request", "list", {})
    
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

async def search_workspaces(query: str) -> Dict[str, Any]:
    """
    Search for workspaces by name, description, programs, or links.
    
    Args:
        query: Search query
        
    Returns:
        Dict containing search results
    """
    search_data = {"query": query}
    
    # Send command via WebSocket and wait for response
    result = await send_websocket_command("workspace_request", "search", search_data)
    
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

async def delete_workspace(name: str) -> Dict[str, Any]:
    """
    Delete a workspace by name.
    
    Args:
        name: Name of the workspace to delete
        
    Returns:
        Dict containing deletion result
    """
    workspace_data = {"name": name}
    
    # Send command via WebSocket
    result = await send_websocket_command("workspace_request", "delete", workspace_data)
    return result

async def clear_all_workspaces() -> Dict[str, Any]:
    """
    Clear all workspaces from the database. Useful for debugging and cleanup.
    
    Returns:
        Dict containing the operation result
    """
    # Send command via WebSocket
    result = await send_websocket_command("workspace_request", "clear_all", {})
    return result

async def get_workspace_stats() -> Dict[str, Any]:
    """
    Get statistics about the workspace database for debugging.
    
    Returns:
        Dict containing workspace statistics
    """
    # Send command via WebSocket and wait for response
    result = await send_websocket_command("workspace_request", "stats", {})
    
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