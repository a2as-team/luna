#!/usr/bin/env python3
"""
Global WebSocket communication module for Luna AI Agent
Unified WebSocket communication functions used by all tool modules
"""
import asyncio
import json
import uuid
from typing import Dict, Any, Optional

# Global WebSocket state
_current_websocket = None
_pending_responses: Dict[str, asyncio.Future] = {}

def set_websocket_connection(websocket):
    """Set the global WebSocket connection reference"""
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
        command_type: The type of command (e.g., "memory_request", "reminder_request")
        action: The specific action to perform (e.g., "save", "search", "list", "delete")
        data: Optional data payload for the command
        
    Returns:
        dict: {"status": "success|error", "message": Optional[error_message], "data": Optional[response_data]}
    """
    global _current_websocket, _pending_responses
    
    if not _current_websocket:
        return {"status": "error", "message": "No WebSocket connection available"}
    
    request_id = str(uuid.uuid4())
    message = {
        "type": command_type,
        "action": action,
        "data": data or {},
        "request_id": request_id
    }
    
    # For 'list', 'search', and 'read' actions, wait for response
    if action in ['list', 'search', 'read']:
        future = asyncio.Future()
        _pending_responses[request_id] = future
        
        await _current_websocket.send_text(json.dumps(message))
        
        response = await asyncio.wait_for(future, timeout=15.0)
        
        return response
    else:
        # Fire and forget for other actions
        await _current_websocket.send_text(json.dumps(message))
        return {"status": "success"}