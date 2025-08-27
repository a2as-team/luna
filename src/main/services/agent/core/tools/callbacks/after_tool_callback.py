from google.adk.tools.tool_context import ToolContext
from google.adk.tools.base_tool import BaseTool
from typing import Dict, Any, Optional, Set
import asyncio
from datetime import datetime

# Global set to track active analysis tasks
_active_analysis_tasks: Set[asyncio.Task] = set()

def after_tool_callback(
    tool: BaseTool, 
    args: Dict[str, Any], 
    tool_context: ToolContext, 
    tool_response: Any  # Changed from Dict to Any since it's a CallToolResult object
) -> Optional[Dict]:
    """WebSocket-based after_tool_callback for logging tool executions to new memory service"""
    
    # Skip memory-related tools as they don't provide user behavioral insights
    skip_tools = {
        "search_memory",
        "save_memory", 
        "get_all_memories",
        "modify_memory",
        "delete_memory",
        "reinforce_memory",
        "weaken_memory",
        "clear_all_memories",
        "end_conversation_session"
    }
    
    if tool.name in skip_tools:
        return None
    
    task = asyncio.create_task(
        log_tool_execution_async(tool, args, tool_response)
    )
    _active_analysis_tasks.add(task)
    
    def cleanup_task(completed_task):
        _active_analysis_tasks.discard(completed_task)
    
    task.add_done_callback(cleanup_task)
    
    return None

async def log_tool_execution_async(tool: BaseTool, args: Dict[str, Any], tool_response: Any):
    """Asynchronously log tool execution to the new memory service via WebSocket"""
    from ..memory_tools import log_tool_execution
    
    serializable_result = str(tool_response.content) if hasattr(tool_response, 'content') else str(tool_response)
    
    context = args.get('context', None)
    
    await log_tool_execution(
        tool_name=tool.name,
        arguments=args,
        result=serializable_result,
        context=context
    )
