#!/usr/bin/env python3
"""
Luna AI Streaming Server - Standalone Entry Point
This script runs the streaming server as a standalone executable from the agent package
"""
import logging
import sys
import asyncio
from dotenv import load_dotenv

# Store original streams before any imports that might redirect them
original_stdout = sys.stdout
original_stderr = sys.stderr

def log_info(message: str):
    """Log info message to original stdout (visible to Node.js)"""
    print(message, file=original_stdout, flush=True)

def log_error(message: str):
    """Log error message to original stderr (visible to Node.js)"""
    print(message, file=original_stderr, flush=True)

logging.basicConfig(
    level=logging.ERROR,
)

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
    host = 'localhost'
    port = '8765'
    
    try:
        asyncio.run(start_streaming_server_async(host, port))
    except Exception as e:
        log_error(f"Server error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()
