#!/usr/bin/env python3
"""
Luna AI Streaming Server - Standalone Entry Point
This script runs the streaming server as a standalone executable from the agent package
"""
import os
import sys
import asyncio
import logging
import warnings
from dotenv import load_dotenv

# Suppress known deprecation warnings from third-party libraries
warnings.filterwarnings(
    "ignore",
    message="websockets.legacy is deprecated",
    category=DeprecationWarning,
    module="websockets.legacy"
)
warnings.filterwarnings(
    "ignore", 
    message="websockets.server.WebSocketServerProtocol is deprecated",
    category=DeprecationWarning,
    module="uvicorn.protocols.websockets.websockets_impl"
)
warnings.filterwarnings(
    "ignore",
    message=r"The `session\.send` method is deprecated.*",
    category=DeprecationWarning,
    module="google.adk.models.gemini_llm_connection"
)

# Configure logging
original_stdout = None
original_stderr = None

def configure_logging():
    """Configure selective logging - silence libraries but preserve our explicit logs"""
    global original_stdout, original_stderr
    
    original_stdout = sys.stdout
    original_stderr = sys.stderr

def log_info(message: str):
    """Log info message to original stdout (visible to Node.js)"""
    if original_stdout:
        print(message, file=original_stdout, flush=True)
    else:
        print(message, file=sys.stdout, flush=True)

def log_error(message: str):
    """Log error message to original stderr (visible to Node.js)"""
    if original_stderr:
        print(message, file=original_stderr, flush=True)
    else:
        print(message, file=sys.stderr, flush=True)

configure_logging()

from agent.runner.agent_runner import AgentRunner
from agent.runner.websocket_server import WebSocketServer

load_dotenv()

PORT = 8765

async def create_server():
    """Create and configure the server components"""
    # Create AgentRunner instance with loggers in constructor
    agent_runner = AgentRunner(log_info, log_error)
    
    # Create WebSocketServer with loggers directly
    websocket_server = WebSocketServer(agent_runner, log_info, log_error)
    
    return websocket_server

async def start_streaming_server_async(host: str = "localhost", port: int = PORT):
    """Async method to start the server with minimal output"""
    streaming_server = await create_server()
    await streaming_server.start_server(host, port)

def main():
    """Main entry point for the standalone server"""
    print("Starting Luna AI Streaming Server...")
    
    # Default configuration
    host = os.getenv('LUNA_HOST', 'localhost')
    port = int(os.getenv('LUNA_PORT', '8765'))
    
    print(f"Server will start on {host}:{port}")
    
    try:
        asyncio.run(start_streaming_server_async(host, port))
    except KeyboardInterrupt:
        print("\nServer stopped by user")
    except Exception as e:
        print(f"Server error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()
