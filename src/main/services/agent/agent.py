import logging
from google.adk.agents import Agent
from google.adk.tools import google_search

from .util import load_env
from .tools import get_async_tools
from .prompts import luna_prompt
from .tools.callbacks import after_tool_callback

logging.getLogger("google_adk.google.adk.tools.base_authenticated_tool").setLevel(logging.ERROR)

async def get_agent_async():
    """Creates an ADK Agent equipped with MCP tools and tool logging asynchronously"""
    
    print("Initializing agent session")

    # Load Luna-specific environment when needed
    load_env('luna')
    
    # Get all tools including MCP tools asynchronously
    all_tools = [google_search] + await get_async_tools()
    
    agent = Agent(
        name="luna",
        model="gemini-2.5-flash-live-preview",
        description="A multimodal AI agent that can monitor video streams, answer questions, provide information, and assist with various tasks including UI automation. Has persistent memory capabilities and learns from usage patterns to provide proactive suggestions.",
        instruction=luna_prompt,
        tools=all_tools,
        after_tool_callback=after_tool_callback
    )
    
    return agent

async def get_text_agent_async():
    """Creates text-only ADK Agent for overlay processing - raw LLM without tools"""
    
    print("Initializing text agent session")

    # Load same environment for consistency
    load_env('luna')
    
    # Text-only agent - raw LLM without any tools
    agent = Agent(
        name="text_luna",
        model="gemini-2.5-flash",  # Standard flash, NOT live-preview
        description="Text processing agent for Luna AI overlay system. Raw LLM for text processing without external tools.",
        instruction=luna_prompt,  # Shared prompts for consistency
        tools=[],  # No tools - raw LLM only
        after_tool_callback=after_tool_callback  # Shared memory logging
    )
    
    return agent