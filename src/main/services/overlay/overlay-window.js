const { BrowserWindow, screen } = require("electron");

/**
 * @class OverlayWindow
 * @description Service for creating and managing overlay windows
 */
class OverlayWindow {
    /**
     * @description Creates an instance of OverlayWindow.
     */
    constructor() {
        this.window = null;
    }

    /**
     * @description Show the overlay window with selected text
     * @param {string} selectedText - The text to display in the overlay
     */
    show(selectedText) {
        if (this.window) {
            this.window.destroy();
        }

        const cursorPosition = screen.getCursorScreenPoint();
        const currentDisplay = screen.getDisplayNearestPoint(cursorPosition);

        const overlayWidth = 300;
        const overlayHeight = 200;
        const textHeightOffset = 25;
        const horizontalOffset = overlayWidth / 2;

        let x = cursorPosition.x - horizontalOffset;
        let y = cursorPosition.y - overlayHeight - textHeightOffset;

        const workArea = currentDisplay.workArea;

        if (x < workArea.x) {
            x = workArea.x + 10;
        }

        if (x + overlayWidth > workArea.x + workArea.width) {
            x = workArea.x + workArea.width - overlayWidth - 10;
        }

        if (y < workArea.y) {
            y = cursorPosition.y + textHeightOffset;

            if (y + overlayHeight > workArea.y + workArea.height) {
                y = workArea.y + workArea.height - overlayHeight - 10;
            }
        }

        if (y + overlayHeight > workArea.y + workArea.height) {
            y = workArea.y + workArea.height - overlayHeight - 10;
        }

        this.window = new BrowserWindow({
            width: overlayWidth,
            height: overlayHeight,
            x: x,
            y: y,
            frame: false,
            alwaysOnTop: true,
            skipTaskbar: true,
            transparent: true,
            resizable: false,
            webPreferences: {
                nodeIntegration: true,
                contextIsolation: false,
            },
        });

        const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <style>
            body {
              margin: 0;
              padding: 20px;
              background: rgba(30, 30, 30, 0.95);
              border-radius: 8px;
              border: 1px solid #444;
              color: white;
              font-family: system-ui;
              font-size: 14px;
            }
            .text-preview {
              margin-bottom: 16px;
              padding: 12px;
              background: rgba(255, 255, 255, 0.1);
              border-radius: 4px;
              max-height: 80px;
              overflow-y: auto;
              word-break: break-word;
            }
            .actions {
              display: flex;
              gap: 8px;
              flex-wrap: wrap;
            }
            button {
              padding: 8px 12px;
              background: #007acc;
              color: white;
              border: none;
              border-radius: 4px;
              cursor: pointer;
              font-size: 12px;
            }
            button:hover {
              background: #005a9e;
            }
          </style>
        </head>
        <body>
          <div class="text-preview">${selectedText.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>
          <div class="actions">
            <button onclick="window.close()">Explain</button>
            <button onclick="window.close()">Chat</button>
            <button onclick="window.close()">Generate</button>
            <button onclick="window.close()">Rewrite</button>
          </div>
          <script>
            window.addEventListener('blur', () => {
              window.close();
            });
            
            document.addEventListener('keydown', (e) => {
              if (e.key === 'Escape') {
                window.close();
              }
            });
          </script>
        </body>
      </html>
    `;

        this.window.loadURL(
            `data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`
        );
        this.window.show();

        setTimeout(() => {
            if (this.window && !this.window.isDestroyed()) {
                this.window.close();
            }
        }, 10000);

        this.window.on("closed", () => {
            this.window = null;
        });
    }

    /**
     * @description Destroy the overlay window
     */
    destroy() {
        if (this.window && !this.window.isDestroyed()) {
            this.window.destroy();
        }
    }
}

let overlayWindow = null;

/**
 * @description Get the singleton overlay window instance.
 * @returns {OverlayWindow} The overlay window instance.
 */
function getOverlayWindow() {
    if (!overlayWindow) {
        overlayWindow = new OverlayWindow();
    }
    return overlayWindow;
}

module.exports = { getOverlayWindow };
