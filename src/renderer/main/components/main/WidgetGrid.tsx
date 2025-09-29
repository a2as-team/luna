import React, { useState, useEffect, forwardRef, useImperativeHandle, useRef } from "react";
import GridLayout from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import { WidgetDeleteButton } from "./WidgetDeleteButton";
import { TextWidget } from "./widgets/TextWidget";
import { TimeWidget } from "./widgets/TimeWidget";
import { ReminderWidget } from "./widgets/ReminderWidget";
import { WeatherWidget } from "./widgets/WeatherWidget";

interface WidgetGridProps {
  editMode: boolean;
  setEditMode: React.Dispatch<React.SetStateAction<boolean>>;
  onReminderClick?: () => void;
}

export interface WidgetGridRef {
  addWidget: (type: "reminder" | "time" | "text" | "weather") => void;
  resetLayout: () => void;
  exportLayout: () => WidgetItem[];
  importLayout: (layout: WidgetItem[]) => void;
}

interface WidgetItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  type: "reminder" | "time" | "text" | "weather";
}

const WidgetGrid = forwardRef<WidgetGridRef, WidgetGridProps>(({ editMode, setEditMode, onReminderClick }, ref) => {
  const defaultWidgets: WidgetItem[] = [
    { i: "1", x: 3, y: 7, w: 4, h: 3, type: "reminder" },
    { i: "2", x: 3, y: 2, w: 4, h: 2, type: "time" },
    { i: "3", x: 3, y: 4, w: 4, h: 1, type: "text" },
    { i: "4", x: 4, y: 5, w: 2, h: 2, type: "weather" }
  ];

  // Initialize widgets from localStorage or use defaults
  const [widgets, setWidgets] = useState<WidgetItem[]>(() => {
    try {
      const saved = localStorage.getItem("luna-widget-layout");
      if (saved) {
        const parsedWidgets = JSON.parse(saved);
        // Validate the saved data structure
        if (Array.isArray(parsedWidgets) && parsedWidgets.every(widget => 
          widget.i && typeof widget.x === 'number' && typeof widget.y === 'number' &&
          typeof widget.w === 'number' && typeof widget.h === 'number' && widget.type
        )) {
          console.log('Loaded saved widget layout:', parsedWidgets);
          return parsedWidgets;
        }
      }
    } catch (error) {
      console.warn('Failed to load saved widget layout:', error);
    }
    console.log('Using default widget layout');
    return defaultWidgets;
  });

  // Create ref for GridLayout to directly manipulate it
  const gridLayoutRef = useRef<any>(null);
  
  const currentWidth = useRef(window.innerWidth);
  const currentRowHeight = useRef(window.innerHeight / 14 - 5);

  useEffect(() => {
    const handleResize = () => {
      const newWidth = window.innerWidth;
      const newHeight = window.innerHeight;
      const newRowHeight = newHeight / 14 - 5;
      
      if (newWidth !== currentWidth.current || newRowHeight !== currentRowHeight.current) {
        currentWidth.current = newWidth;
        currentRowHeight.current = newRowHeight;
        
        if (gridLayoutRef.current) {
          gridLayoutRef.current.setState({
            width: newWidth,
            rowHeight: newRowHeight
          });
        }
      }
    };

    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, []); // Empty dependency array - only run once

  // Enhanced save system with validation and error handling
  const saveWidgets = (data: WidgetItem[]) => {
    try {
      // Validate data before saving
      if (!Array.isArray(data)) {
        throw new Error('Widget data must be an array');
      }
      
      // Ensure all widgets have required properties
      const validatedData = data.map(widget => ({
        i: widget.i,
        x: Math.max(0, Math.round(widget.x)),
        y: Math.max(0, Math.round(widget.y)),
        w: Math.max(1, Math.round(widget.w)),
        h: Math.max(1, Math.round(widget.h)),
        type: widget.type
      }));

      setWidgets(validatedData);
      localStorage.setItem("luna-widget-layout", JSON.stringify(validatedData));
      console.log('Widget layout saved successfully:', validatedData);
    } catch (error) {
      console.error('Failed to save widget layout:', error);
      // Still update state even if save fails
      setWidgets(data);
    }
  };

  // Reset to default layout function
  const resetToDefaultLayout = () => {
    console.log('Resetting to default widget layout');
    saveWidgets(defaultWidgets);
  };

  // Remove the old localStorage loading effect since we handle it in useState
  // Load from storage - removed as it's now handled in useState initializer

  // Auto-save mechanism - debounced to prevent excessive saves
  useEffect(() => {
    const autoSaveTimer = setTimeout(() => {
      if (widgets.length > 0) {
        try {
          localStorage.setItem("luna-widget-layout", JSON.stringify(widgets));
          console.log('Auto-saved widget layout');
        } catch (error) {
          console.warn('Auto-save failed:', error);
        }
      }
    }, 1000); // Auto-save 1 second after last change

    return () => clearTimeout(autoSaveTimer);
  }, [widgets]);

  // Backup system - save to a backup key periodically
  useEffect(() => {
    const backupInterval = setInterval(() => {
      if (widgets.length > 0) {
        try {
          const backup = {
            layout: widgets,
            timestamp: Date.now(),
            version: '1.0'
          };
          localStorage.setItem("luna-widget-layout-backup", JSON.stringify(backup));
          console.log('Widget layout backup created');
        } catch (error) {
          console.warn('Backup creation failed:', error);
        }
      }
    }, 5 * 60 * 1000); // Backup every 5 minutes

    return () => clearInterval(backupInterval);
  }, [widgets]);

  const handleLayoutChange = (newLayout: any) => {
    saveWidgets(
      widgets.map(w => {
        const updated = newLayout.find((l: any) => l.i === w.i);
        return updated ? { ...w, ...updated } : w;
      })
    );
  };

  const deleteWidget = (id: string) => {
    saveWidgets(widgets.filter(w => w.i !== id));
  };

    const addWidget = (type: WidgetItem["type"]) => { //LEETCODE AHHHHH QUESTION
        const id = Date.now().toString();
        const gridCols = 10;
        const gridRows = 12;
        const widgetW = type === "text" ? 4 : type === "time" ? 4 : type === "reminder" ? 4 : type === "weather" ? 4 : 4;
        const widgetH = type === "text" ? 1 : type === "time" ? 2 : type === "reminder" ? 3 : type === "weather" ? 2 : 2;

        // Convert current widgets into an occupancy map
        const occupied = Array.from({ length: gridRows }, () =>
            Array(gridCols).fill(false)
        );

        widgets.forEach(w => {
            for (let row = w.y; row < w.y + w.h && row < gridRows; row++) {
            for (let col = w.x; col < w.x + w.w && col < gridCols; col++) {
                occupied[row][col] = true;
            }
            }
        });

        // Find first open space that fits widget size
        let posX = 0, posY = 0;
        let found = false;
        outer: 
        for (let y = 0; y <= gridRows - widgetH; y++) {
            for (let x = 0; x <= gridCols - widgetW; x++) {
                let fits = true;
                for (let dy = 0; dy < widgetH; dy++) {
                    for (let dx = 0; dx < widgetW; dx++) {
                        if (occupied[y + dy][x + dx]) {
                            fits = false;
                            break;
                        }
                    }
                    if (!fits) break;
                }
                if (fits) {
                    posX = x;
                    posY = y;
                    found = true;
                    break outer;
                }
            }
        }

        if (!found) {
            console.warn("No space left for new widget");
            alert("No space left for new widget");
            return; // exit without adding
        }

        const newWidget: WidgetItem = {
            i: id,
            x: posX,
            y: posY,
            w: widgetW,
            h: widgetH,
            type
        };

        saveWidgets([...widgets, newWidget]);
    };

    // Export current layout for backup/sharing
    const exportLayout = (): WidgetItem[] => {
        return [...widgets];
    };

    // Import layout from backup/sharing
    const importLayout = (layout: WidgetItem[]) => {
        try {
            if (Array.isArray(layout) && layout.length > 0) {
                saveWidgets(layout);
                console.log('Layout imported successfully');
            } else {
                throw new Error('Invalid layout data');
            }
        } catch (error) {
            console.error('Failed to import layout:', error);
            alert('Failed to import layout. Using current layout.');
        }
    };

    useImperativeHandle(ref, () => ({
        addWidget,
        resetLayout: resetToDefaultLayout,
        exportLayout,
        importLayout
    }));

    const renderWidget = (w: WidgetItem) => {
        let content;
        if (w.type === "reminder") content = <ReminderWidget editMode={editMode} onClick={onReminderClick} />;
        if (w.type === "time") content = <TimeWidget editMode={editMode} />;
        if (w.type === "text") content = <TextWidget editMode={editMode} variant="greeting" />;
        if (w.type === "weather") content = <WeatherWidget editMode={editMode} />;

        return (
        <div key={w.i} className="relative select-none">
            {editMode && (
            <div className="absolute -top-2 -left-2 z-20 pointer-events-auto">
                <WidgetDeleteButton onClick={() => deleteWidget(w.i)} />
            </div>
            )}
            {content}
        </div>
        );
    };

    return (
        <div className="fixed inset-0 z-10 mt-10 pointer-events-none">
            <GridLayout
                ref={gridLayoutRef}
                className="layout h-full w-full pointer-events-auto"
                layout={widgets.map(({ type, ...layout }) => layout)}
                cols={10}
                rowHeight={currentRowHeight.current}
                width={currentWidth.current}
                maxRows={12}
                isDraggable={editMode}
                isResizable={editMode}
                onLayoutChange={handleLayoutChange}
                compactType={null}
                preventCollision={true}
                margin={[8, 8]}
                containerPadding={[16, 16]}
                resizeHandles={["se"]}
            >
            {widgets.map(renderWidget)}
            </GridLayout>
        </div>
  );
});

export default WidgetGrid;
