#!/usr/bin/env python3
"""
Luna AI Multi-Client Streaming Server - Standalone Entry Point
This script runs the streaming server as a standalone executable supporting multiple clients
"""
import logging
import sys
import asyncio
import os
from pathlib import Path
from dotenv import load_dotenv, find_dotenv

import colorama
from colorama import Fore, Style

colorama.init(autoreset=False)

class ColorFormatter(logging.Formatter):
    """Custom formatter to add colors to log output"""

    def format(self, record):
        time_str = self.formatTime(record, self.datefmt)

        level_str = record.levelname
        if record.levelno >= logging.ERROR:
            colored_level = f"{Fore.RED}[{level_str}]{Style.RESET_ALL}"
        elif record.levelno >= logging.WARNING:
            colored_level = f"{Fore.YELLOW}[{level_str}]{Style.RESET_ALL}"
        elif record.levelno >= logging.INFO:
            colored_level = f"{Fore.GREEN}[{level_str}]{Style.RESET_ALL}"
        else:
            colored_level = f"{Fore.BLUE}[{level_str}]{Style.RESET_ALL}"

        message_str = record.getMessage()
        colored_message = f"{Fore.WHITE}{message_str}{Style.RESET_ALL}"

        colored_time = f"{Fore.LIGHTBLACK_EX}[{time_str}]{Style.RESET_ALL}"

        return f"{colored_time} {colored_level} {colored_message}"

# Configure logging for deployment
logging.basicConfig(
    level=logging.INFO,
    handlers=[]  # Clear default handlers
)

root_logger = logging.getLogger()
root_logger.setLevel(logging.INFO)

for handler in root_logger.handlers[:]:
    root_logger.removeHandler(handler)

console_handler = logging.StreamHandler(sys.stdout)
console_handler.setFormatter(ColorFormatter(datefmt="%H:%M:%S"))

root_logger.addHandler(console_handler)

logger = logging.getLogger(__name__)

SERVER_PACKAGE_ROOT = Path(__file__).resolve().parent.parent
if str(SERVER_PACKAGE_ROOT) not in sys.path:
    sys.path.insert(0, str(SERVER_PACKAGE_ROOT))

from src.runner.websocket_server import WebSocketServer

env_file = os.getenv("LUNA_ENV_FILE")

if env_file:
    candidate = Path(env_file)
    if not candidate.exists():
        env_file = None
    else:
        env_file = str(candidate)

if not env_file:
    env_file = find_dotenv(usecwd=True) or None

if not env_file:
    reference_root = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parents[0]))
    repo_root_env = reference_root
    # Attempt to walk up to project root when running from source
    try:
        repo_root_env = Path(__file__).resolve().parents[3] / ".env"
    except Exception:
        repo_root_env = reference_root.parent / ".env"

    if repo_root_env.exists():
        env_file = str(repo_root_env)

load_dotenv(env_file if env_file else None)

async def start_streaming_server_async():
    """Async method to start the server"""
    try:
        streaming_server = WebSocketServer()
        
        host = os.getenv("HOST", "127.0.0.1")
        port = int(os.getenv("PORT", "8080"))
        
        logger.info(f"Starting Luna AI Multi-Client Server on {host}:{port}")
        logger.info("Ready to accept multiple concurrent client connections")
        
        await streaming_server.start_server(host=host, port=port)
        
    except Exception as e:
        logger.error(f"Failed to start server: {e}")
        sys.exit(1)

def main():
    """Main entry point for the standalone server"""
    try:
        asyncio.run(start_streaming_server_async())
    except KeyboardInterrupt:
        logger.info("Server stopped by user")
    except Exception as e:
        logger.error(f"Server error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()
