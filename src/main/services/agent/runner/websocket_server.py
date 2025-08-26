"""
WebSocketServer - Handles FastAPI setup, WebSocket connections, and message routing
"""
import json
import asyncio
import base64
import os
from typing import Callable
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
import uvicorn

from google.genai.types import Blob
from google.adk.agents import LiveRequestQueue
from ..util.websocket_communication import set_websocket_connection, handle_websocket_response

# Global MCP port mapping loaded from environment variable
_mcp_port_mapping = None

def get_mcp_port_mapping():
    """Get the MCP port mapping that was loaded from environment variable"""
    global _mcp_port_mapping
    return _mcp_port_mapping or {}

def _load_mcp_port_mapping():
    """Load MCP port mapping from LUNA_MCP_PORTS environment variable"""
    global _mcp_port_mapping
    
    mcp_ports_json = os.environ.get('LUNA_MCP_PORTS', '{}')
    try:
        _mcp_port_mapping = json.loads(mcp_ports_json)
        print(f"[MCP] Loaded port mapping: {_mcp_port_mapping}")
    except json.JSONDecodeError as e:
        print(f"[MCP] Error parsing MCP ports from environment: {e}")
        _mcp_port_mapping = {}

# Load MCP port mapping when module is imported
_load_mcp_port_mapping()

class WebSocketServer:
    """Handles WebSocket connections and message routing for dual voice/text sessions"""
    
    def __init__(self, agent_runner, log_info: Callable[[str], None] = None, log_error: Callable[[str], None] = None):
        self.agent_runner = agent_runner
        self.app = FastAPI(title="Luna AI Streaming Server")
        self.log_info = log_info
        self.log_error = log_error
        
        # Single connection tracking (Luna AI only has one Electron renderer)
        self.current_websocket: WebSocket = None
        self.current_client_id: str = None
        
        # Session state tracking
        self.voice_session_active = False
        self.text_session_active = False
        self.voice_events_task = None
        self.text_events_task = None
        
        # Setup routes directly in constructor
        self._setup_routes()
    
    def _setup_routes(self):
        """Set up WebSocket routes"""
        
        @self.app.websocket("/ws")
        async def websocket_endpoint(websocket: WebSocket):
            """Main WebSocket endpoint for both voice and text sessions"""
            await websocket.accept()
            self.current_websocket = websocket
            self.current_client_id = "luna"  # Fixed client ID since Luna is single-user
            
            # Provide websocket reference to util.py tools
            set_websocket_connection(websocket)
            
            try:
                self.log_info("[WEBSOCKET] Connection established, waiting for session initialization...")
                
                # Handle multiple session types in a loop
                while True:
                    try:
                        message_json = await websocket.receive_text()
                        message = json.loads(message_json)
                        message_type = message.get("type", "")
                        
                        # Route messages based on type
                        if message_type == "start_voice_session":
                            await self._handle_voice_session_start(websocket, message)
                        elif message_type == "start_text_session":
                            await self._handle_text_session_start(websocket, message)
                        elif message_type == "text_action":
                            await self._handle_text_action(websocket, message)
                        elif message_type == "stop_voice_session":
                            await self._handle_voice_session_stop()
                        elif message_type == "stop_text_session":
                            await self._handle_text_session_stop()
                        elif message_type in ["voice_content", "text_content", "audio", "video"]:
                            await self._route_session_message(message)
                        elif message_type.endswith("_response"):
                            # Handle response messages (from frontend back to Python tools)
                            handle_websocket_response(message)
                        else:
                            # For other message types, route to session handler
                            await self._route_session_message(message)
                            
                    except WebSocketDisconnect:
                        self.log_info("[WEBSOCKET] Client disconnected")
                        break
                    except json.JSONDecodeError as e:
                        self.log_error(f"[WEBSOCKET] Invalid JSON received: {e}")
                    except Exception as e:
                        self.log_error(f"[WEBSOCKET] Error processing message: {e}")
                        break
                        
            except Exception as e:
                self.log_error(f"[WEBSOCKET] Fatal error: {e}")
            finally:
                await self._cleanup_all_sessions()
                
        @self.app.get("/")
        async def root():
            """Root endpoint with server info"""
            return {
                "name": "Luna AI Streaming Server",
                "version": "1.0.0",
                "status": "running",
                "endpoints": {
                    "health": "/health",
                    "websocket": "ws://localhost:8765/"
                },
                "description": "WebSocket server for Luna AI agent communication"
            }
                
        @self.app.get("/health")
        async def health_check():
            """Health check endpoint"""
            return {
                "status": "healthy", 
                "active_connections": 1 if self.current_websocket else 0,
                "voice_session_active": self.voice_session_active,
                "text_session_active": self.text_session_active
            }

    async def _handle_voice_session_start(self, websocket: WebSocket, message: dict):
        """Start voice session with live streaming"""
        if self.voice_session_active:
            self.log_error("[WEBSOCKET] Voice session already active")
            await websocket.send_text(json.dumps({"error": "Voice session already active"}))
            return
            
        try:
            initial_message = message.get("initial_message")
            memories = message.get("memories", [])  # Get memories from the message
            
            if initial_message:
                self.log_info(f"[WEBSOCKET] Starting voice session with initial message: {initial_message[:50]}...")
            else:
                self.log_info("[WEBSOCKET] Starting voice session without initial message")
            
            self.log_info(f"[WEBSOCKET] Voice session starting with {len(memories)} memories")
            
            # Start voice conversation with memories
            live_events, live_request_queue = await self.agent_runner.start_voice_conversation(initial_message, memories=memories)
            self.voice_session_active = True
            
            # Create message sender callback for voice agent
            async def voice_message_sender(message: dict):
                try:
                    # Tag messages with session type
                    message["session"] = "voice"
                    await websocket.send_text(json.dumps(message))
                except Exception as e:
                    self.log_error(f"[WEBSOCKET] Voice send error: {e}")
            
            # Start voice event processing task
            self.voice_events_task = asyncio.create_task(
                self.agent_runner.process_voice_events(live_events, voice_message_sender)
            )
            
            # Store live_request_queue for voice session
            self.voice_live_request_queue = live_request_queue
            
            await websocket.send_text(json.dumps({
                "type": "voice_session_started",
                "status": "success",
                "memories_loaded": len(memories)
            }))
            
        except Exception as e:
            self.log_error(f"[WEBSOCKET] Error starting voice session: {e}")
            await websocket.send_text(json.dumps({
                "type": "voice_session_error",
                "error": str(e)
            }))

    async def _handle_text_session_start(self, websocket: WebSocket, message: dict):
        """Start text session for single request/response"""
        try:
            action = message.get("action")
            selected_text = message.get("selected_text")
            additional_prompt = message.get("additional_prompt")
            memories = message.get("memories", [])  # Get memories from the message
            
            if not action or not selected_text:
                await websocket.send_text(json.dumps({
                    "type": "text_session_error",
                    "error": "Missing action or selected_text"
                }))
                return
            
            self.log_info(f"[WEBSOCKET] Processing text action: {action} for text: {selected_text[:50]}...")
            
            # Initialize text session if not already active
            if not self.text_session_active:
                await self.agent_runner.start_text_conversation(memories=memories)
                self.text_session_active = True
                
                self.log_info(f"[WEBSOCKET] Text session started with {len(memories)} memories loaded")
            
            # Process the text action
            result = await self.agent_runner.process_text_action(action, selected_text, additional_prompt)
            
            # Send result back
            await websocket.send_text(json.dumps({
                "type": "text_session_result",
                "action": action,
                "result": result,
                "status": "success"
            }))
            
        except Exception as e:
            self.log_error(f"[WEBSOCKET] Error processing text action: {e}")
            await websocket.send_text(json.dumps({
                "type": "text_session_error",
                "error": str(e)
            }))

    async def _handle_text_action(self, websocket: WebSocket, message: dict):
        """Handle text overlay actions with different behaviors"""
        try:
            action = message.get("action")
            text = message.get("text")
            additional_prompt = message.get("additional_prompt")
            memories = message.get("memories", [])  # Get memories from the message
            
            if not action or not text:
                await websocket.send_text(json.dumps({
                    "type": "error",
                    "error": "Missing action or text"
                }))
                return
            
            self.log_info(f"[WEBSOCKET] Processing text overlay action: {action}")
            
            # Initialize text session if not already active (persistent for all actions)
            if not self.text_session_active:
                await self.agent_runner.start_text_conversation(memories=memories)
                self.text_session_active = True
                self.log_info(f"[WEBSOCKET] Text session started for overlay action with {len(memories)} memories")
            
            # All actions use streaming - the difference is how the frontend handles the response
            await self._stream_text_response(websocket, action, text, additional_prompt)
                
        except Exception as e:
            self.log_error(f"[WEBSOCKET] Error processing text action: {e}")
            await websocket.send_text(json.dumps({
                "type": "error",
                "error": str(e)
            }))


    async def _stream_text_response(self, websocket: WebSocket, action: str, text: str, additional_prompt: str = None):
        """Stream text response for chat/explain actions"""
        try:
            # Use the agent runner to get a streaming async generator
            async_gen = await self.agent_runner.stream_text_action(action, text, additional_prompt)
            
            # Stream the response in real-time
            async for event in async_gen:
                if hasattr(event, 'content') and event.content and hasattr(event.content, 'parts'):
                    for part in event.content.parts:
                        if hasattr(part, 'text') and part.text:
                            # Send each text chunk as it arrives
                            await websocket.send_text(json.dumps({
                                "type": "chunk",
                                "data": part.text
                            }))
            
            # Send completion signal
            await websocket.send_text(json.dumps({
                "type": "complete",
                "data": ""
            }))
            
        except Exception as e:
            await websocket.send_text(json.dumps({
                "type": "error",
                "error": str(e)
            }))

    async def _handle_voice_session_stop(self):
        """Stop voice session"""
        if not self.voice_session_active:
            return
            
        try:
            # Cancel voice events task
            if self.voice_events_task and not self.voice_events_task.done():
                self.voice_events_task.cancel()
                try:
                    await self.voice_events_task
                except asyncio.CancelledError:
                    pass
            
            # End voice conversation
            await self.agent_runner.end_voice_conversation()
            self.voice_session_active = False
            self.voice_events_task = None
            self.voice_live_request_queue = None
            
            self.log_info("[WEBSOCKET] Voice session stopped")
            
        except Exception as e:
            self.log_error(f"[WEBSOCKET] Error stopping voice session: {e}")

    async def _handle_text_session_stop(self):
        """Stop text session"""
        if not self.text_session_active:
            return
            
        try:
            await self.agent_runner.end_text_conversation()
            self.text_session_active = False
            self.log_info("[WEBSOCKET] Text session stopped")
            
        except Exception as e:
            self.log_error(f"[WEBSOCKET] Error stopping text session: {e}")

    async def _route_session_message(self, message: dict):
        """Route messages to appropriate active session"""
        message_type = message.get("type", "")
        
        # Route voice-related messages
        if message_type in ["voice_content", "audio", "video"]:
            if not self.voice_session_active or not hasattr(self, 'voice_live_request_queue'):
                self.log_error("[WEBSOCKET] Voice message received but no active voice session")
                return
                
            mime_type = message.get("mime_type", "")
            data = message.get("data", "")
            
            if message_type == "voice_content":
                content = message.get("content", "")
                self.log_info(f"[WEBSOCKET] Sending voice content: {content[:50]}...")
                await self.agent_runner.send_voice_content(content)
                
            elif (message_type == "audio" and mime_type == "audio/pcm") or \
                 (message_type == "video" and mime_type == "image/jpeg"):
                decoded_data = base64.b64decode(data)
                self.voice_live_request_queue.send_realtime(Blob(data=decoded_data, mime_type=mime_type))
        
        # Route text-related messages 
        elif message_type == "text_content":
            # Text content is handled via start_text_session, not ongoing messaging
            self.log_error("[WEBSOCKET] Unexpected text_content message - use start_text_session instead")

    async def _cleanup_all_sessions(self):
        """Clean up all active sessions"""
        try:
            # Stop voice session
            await self._handle_voice_session_stop()
            
            # Stop text session
            await self._handle_text_session_stop()
            
            # Clear connection references
            self.current_websocket = None
            self.current_client_id = None
            set_websocket_connection(None)
            
            self.log_info("[WEBSOCKET] All sessions cleaned up")
            
        except Exception as e:
            self.log_error(f"[WEBSOCKET] Error during cleanup: {e}")

    async def start_server(self, host: str = "localhost", port: int = 8765):
        """Start the FastAPI server"""
        config = uvicorn.Config(
            self.app,
            host=host,
            port=port,
            log_level="critical",
            access_log=False,
            use_colors=False
        )
        server = uvicorn.Server(config)
        await server.serve()
