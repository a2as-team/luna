from .filesystem import get_filesystem_tools

async def get_mcp_tools():
    """Get all MCP tools, initializing filesystem tools dynamically"""
    mcp_servers = []

    filesystem_tools = await get_filesystem_tools()
    if filesystem_tools:
        mcp_servers.append(filesystem_tools)

    return mcp_servers