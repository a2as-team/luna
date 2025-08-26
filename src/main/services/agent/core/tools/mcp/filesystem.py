import os
import logging
from google.adk.tools.mcp_tool.mcp_toolset import MCPToolset, StreamableHTTPConnectionParams
from ....runner.websocket_server import get_mcp_port_mapping

logger = logging.getLogger(__name__)

def get_documents_directory():
    """Get the standard Documents directory for the current OS"""
    path = r"D:\Downloads"
    return os.path.abspath(path)

TARGET_FOLDER_PATH = get_documents_directory()

async def get_filesystem_mcp():
    """Get filesystem MCP toolset with dynamic port"""
    try:
        logger.info("Getting filesystem MCP port from stored mapping...")
        
        port_mapping = get_mcp_port_mapping()
        logger.info(f"Retrieved MCP port mapping: {port_mapping}")
            
        filesystem_port = port_mapping.get("filesystem")
        logger.info(f"Extracted filesystem port: {filesystem_port}")

        if not filesystem_port:
            logger.error("Filesystem MCP port not found in mapping")
            return None

        logger.info(f"Using filesystem MCP on port {filesystem_port}")

        return MCPToolset(
            connection_params=StreamableHTTPConnectionParams(
                url=f"http://localhost:{filesystem_port}/mcp",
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
filesystem_mcp = None

async def get_filesystem_tools():
    """Get filesystem MCP tools, initializing if needed"""
    global filesystem_mcp
    if filesystem_mcp is None:
        filesystem_mcp = await get_filesystem_mcp()
    return filesystem_mcp