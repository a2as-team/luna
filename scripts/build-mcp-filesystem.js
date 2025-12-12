#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const esbuild = require("esbuild");

const PACKAGE_NAME = "@modelcontextprotocol/server-filesystem";

function ensureDir(dirPath) {
    fs.mkdirSync(dirPath, { recursive: true });
}

function resolvePackageRoot() {
    const pkgJsonPath = require.resolve(`${PACKAGE_NAME}/package.json`, {
        paths: [process.cwd()],
    });
    return path.dirname(pkgJsonPath);
}

function resolvePackageBinEntry(packageRoot) {
    const pkgJson = JSON.parse(
        fs.readFileSync(path.join(packageRoot, "package.json"), "utf8")
    );

    const binEntry = pkgJson.bin;
    if (!binEntry) {
        throw new Error(`${PACKAGE_NAME} has no bin entry`);
    }

    if (typeof binEntry === "string") {
        return binEntry;
    }

    if (typeof binEntry === "object") {
        // Prefer the named binary if present, else first entry.
        return (
            binEntry["mcp-server-filesystem"] ||
            binEntry[pkgJson.name] ||
            Object.values(binEntry)[0]
        );
    }

    throw new Error(`${PACKAGE_NAME} has unsupported bin type`);
}

async function main() {
    const packageRoot = resolvePackageRoot();
    const binRelative = resolvePackageBinEntry(packageRoot);
    const entryPoint = path.resolve(packageRoot, binRelative);

    const outDir = path.resolve(
        process.cwd(),
        "assets",
        "servers",
        "filesystem"
    );
    const outFile = path.join(outDir, "mcp-server-filesystem.mjs");

    ensureDir(outDir);

    console.log(`[build:mcp-filesystem] Bundling from: ${entryPoint}`);
    console.log(`[build:mcp-filesystem] Output: ${outFile}`);

    await esbuild.build({
        entryPoints: [entryPoint],
        outfile: outFile,
        bundle: true,
        platform: "node",
        // The upstream server uses top-level await; emit ESM to support it.
        format: "esm",
        target: "node18",
        sourcemap: false,
        logLevel: "info",
        external: ["fsevents"],
        banner: {
            js: "#!/usr/bin/env node",
        },
    });

    console.log("[build:mcp-filesystem] Done");
}

main().catch((err) => {
    console.error("[build:mcp-filesystem] Failed:", err);
    process.exit(1);
});
