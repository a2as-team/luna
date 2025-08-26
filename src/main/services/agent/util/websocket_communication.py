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
    
    print(f"[DEBUG] handle_websocket_response called with: {response_data}")
    
    request_id = response_data.get("request_id")
    print(f"[DEBUG] Extracted request_id: {request_id}")
    print(f"[DEBUG] Current pending responses: {list(_pending_responses.keys())}")
    
    if request_id and request_id in _pending_responses:
        print(f"[DEBUG] Found matching pending response for {request_id}")
        future = _pending_responses.pop(request_id)
        if not future.done():
            print(f"[DEBUG] Resolving future with response")
            future.set_result(response_data)
        else:
            print(f"[DEBUG] Future was already done")
    else:
        print(f"[DEBUG] No matching pending response found for {request_id}")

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
    
    print(f"[DEBUG] send_websocket_command called: {command_type}, {action}")
    
    if not _current_websocket:
        print("[DEBUG] No WebSocket connection available")
        return {"status": "error", "message": "No WebSocket connection available"}
    
    request_id = str(uuid.uuid4())
    message = {
        "type": command_type,
        "action": action,
        "data": data or {},
        "request_id": request_id
    }
    
    print(f"[DEBUG] Created message: {message}")
    
    # For 'list' and 'search' actions, wait for response
    if action in ['list', 'search']:
        print(f"[DEBUG] Action is '{action}', waiting for response")
        future = asyncio.Future()
        _pending_responses[request_id] = future
        
        print(f"[DEBUG] Added to pending responses: {request_id}")
        print(f"[DEBUG] Sending message via WebSocket")
        
        await _current_websocket.send_text(json.dumps(message))
        
        print(f"[DEBUG] Message sent, waiting for response with 15s timeout")
        response = await asyncio.wait_for(future, timeout=15.0)
        
        print(f"[DEBUG] Received response: {response}")
        return response
    else:
        print(f"[DEBUG] Action is '{action}', fire and forget")
        # Fire and forget for other actions
        await _current_websocket.send_text(json.dumps(message))
        return {"status": "success"}