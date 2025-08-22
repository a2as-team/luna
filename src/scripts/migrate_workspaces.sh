#!/bin/bash
# Drop workspaces table from Luna memory database
# This script cleans up the old workspace table since we now use electron-store

echo "Luna AI - Workspace Table Cleanup Script"
echo "========================================"

# Check if Python is available
if ! command -v python &> /dev/null; then
    echo "❌ Python is not available in PATH"
    echo "Please ensure Python is installed and available"
    exit 1
fi

# Get the script directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PYTHON_SCRIPT="$SCRIPT_DIR/drop_workspaces_table.py"

# Check if the Python script exists
if [ ! -f "$PYTHON_SCRIPT" ]; then
    echo "❌ Python script not found: $PYTHON_SCRIPT"
    exit 1
fi

echo "Running workspace table cleanup..."
echo ""

# Run the Python script with all arguments passed through
python "$PYTHON_SCRIPT" "$@"

# Check exit code
if [ $? -eq 0 ]; then
    echo ""
    echo "✅ Workspace table cleanup completed successfully"
    echo "Workspaces are now managed via electron-store"
else
    echo ""
    echo "❌ Cleanup failed - check error messages above"
    exit 1
fi
