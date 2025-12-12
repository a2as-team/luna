const esbuild = require("esbuild");
const path = require("path");
const fs = require("fs");

const sourceDir = path.resolve(__dirname, "../supergateway-patched");
const entryPoint = path.join(sourceDir, "src/index.ts");
const outDir = path.resolve(__dirname, "../assets/supergateway");
const outFile = path.join(outDir, "index.js");

if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
}

console.log("Bundling supergateway...");

esbuild
    .build({
        entryPoints: [entryPoint],
        bundle: true,
        platform: "node",
        target: "node18",
        outfile: outFile,
        format: "cjs",
        external: [
            // Add any native modules here if necessary
            "fsevents",
        ],
        banner: {
            js: "#!/usr/bin/env node",
        },
    })
    .then(() => {
        console.log("Supergateway bundled successfully at:", outFile);
    })
    .catch((err) => {
        console.error("Bundling failed:", err);
        process.exit(1);
    });
