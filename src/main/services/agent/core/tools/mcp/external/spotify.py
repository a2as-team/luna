import os
import logging
from google.adk.tools.mcp_tool.mcp_toolset import MCPToolset, StreamableHTTPConnectionParams

from .....runner.websocket_server import get_mcp_port_mapping

logger = logging.getLogger(__name__)

async def get_spotify_mcp():
    """Get Spotify MCP toolset with dynamic port"""
    try:
        port_mapping = get_mcp_port_mapping()
            
        spotify_port = port_mapping.get("spotify")

        if not spotify_port:
            logger.error("Spotify MCP port not found in mapping")
            return None

        return MCPToolset(
            connection_params=StreamableHTTPConnectionParams(
                url=f"http://localhost:{spotify_port}/mcp",
                timeout=10.0,
                sse_read_timeout=30.0,
                terminate_on_close=False
            )
        )
    except Exception as e:
        logger.error(f"Failed to configure filesystem MCP toolset: {e}")
        logger.error(f"Exception details: {type(e).__name__}: {str(e)}")
        return None

# Lazy initialization
spotify_mcp = None

async def get_spotify_tools():
    """Get filesystem MCP tools, initializing if needed"""
    global spotify_mcp
    if spotify_mcp is None:
        spotify_mcp = await get_spotify_mcp()
    return spotify_mcp