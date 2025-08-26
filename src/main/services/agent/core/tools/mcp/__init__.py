from .filesystem import get_filesystem_tools
from .external.notion import notion_mcp

async def get_mcp_tools():
    """Get all MCP tools, initializing filesystem tools dynamically"""
    filesystem_tools = await get_filesystem_tools()
    mcp_servers = []
    if filesystem_tools:
        mcp_servers.append(filesystem_tools)
    # Add other MCP servers here as needed
    return mcp_servers