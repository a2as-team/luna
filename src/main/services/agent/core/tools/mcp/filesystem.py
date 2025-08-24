import os
import logging
from google.adk.tools.mcp_tool.mcp_toolset import MCPToolset, StreamableHTTPConnectionParams

# Set up logging to track MCP connection issues
logger = logging.getLogger(__name__)

def get_documents_directory():
    """
    Get the standard Documents directory for the current OS
    """
    path = r"D:\Downloads"
    return os.path.abspath(path)

TARGET_FOLDER_PATH = get_documents_directory()

# Use HTTP connection to supergateway-exposed MCP service
# This connects to the MCP service started by StreamingServerService
try:
    filesystem_mcp = MCPToolset(
        connection_params=StreamableHTTPConnectionParams(
            url="http://localhost:8801/mcp",  # Supergateway endpoint
            timeout=10.0,  # Increased timeout for supergateway startup
            sse_read_timeout=30.0,
            terminate_on_close=False  # Don't terminate the persistent service
        )
        # TODO: Add user-configurable file access permissions and directory restrictions
    )
    logger.info(f"Successfully configured filesystem MCP toolset for {TARGET_FOLDER_PATH}")
except Exception as e:
    logger.error(f"Failed to configure filesystem MCP toolset: {e}")
    # Create a placeholder to prevent import errors
    filesystem_mcp = None