#!/usr/bin/env node

const fs = require("fs");
const path = require("path");

const SOURCE_PNG = path.resolve(
    __dirname,
    "..",
    "assets",
    "images",
    "luna-tray.png"
);
const TARGET_ICO = path.resolve(
    __dirname,
    "..",
    "assets",
    "images",
    "luna-tray.ico"
);

async function main() {
    if (!fs.existsSync(SOURCE_PNG)) {
        console.error(
            `[build-icons] Cannot find source image at ${SOURCE_PNG}`
        );
        process.exit(1);
    }

    const pngToIco = (await import("png-to-ico")).default;
    console.log(`[build-icons] Generating ${TARGET_ICO} from ${SOURCE_PNG}`);

    try {
        const icoBuffer = await pngToIco(SOURCE_PNG);
        fs.writeFileSync(TARGET_ICO, icoBuffer);
        console.log("[build-icons] Icon generated successfully");
    } catch (error) {
        console.error("[build-icons] Failed to generate icon:", error.message);
        process.exit(1);
    }
}

main();
